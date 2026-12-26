// Campaign reads, writes and the sending engine. Every function takes the postgres.js client, so
// the tests can run them against a throwaway schema with a mocked mailer.
// No path aliases or Next.js imports: the unit tests run this file directly.
import { randomBytes } from "node:crypto";
import type { Sql } from "postgres";
import { newId } from "../id.ts";
import type { Lead } from "./csv.ts";
import type { Mailer } from "./mailer.ts";
import { buildMessage, type Sender } from "./template.ts";

export type CampaignStatus = "SENDING" | "PAUSED" | "CANCELLED" | "COMPLETED";
export type RecipientStatus = "PENDING" | "SENDING" | "SENT" | "FAILED" | "SKIPPED";
export type CampaignAction = "pause" | "resume" | "cancel" | "retry";

export const MAX_ERRORS = 5;
const MAX_ATTEMPTS = 3;
const MAYBE_SENT = "May have been sent.";
const INTERRUPTED = "Interrupted while sending. It may have been sent.";

/** A failed row whose message may have gone out. Retry leaves it alone, so nobody gets it twice. */
export const isMaybeSent = (error: string) => error.startsWith(MAYBE_SENT) || error === INTERRUPTED;

/** Marks a campaign made in test mode. The live sender never touches one. */
export const TEST_KEY = "test:";

const token = () => randomBytes(32).toString("base64url");

/** Which of these addresses must not be queued. */
export async function lookupEmails(sql: Sql, emails: string[]) {
  if (!emails.length) return { suppressed: new Set<string>(), emailed: new Set<string>() };
  const suppressed = await sql<{ email: string }[]>`select email from suppressions where email in ${sql(emails)}`;
  // Sent, possibly sent, or still waiting to be sent in a campaign that hasn't been cancelled.
  const emailed = await sql<{ email: string }[]>`
    select distinct r.email from campaign_recipients r join campaigns c on c.id = r.campaign_id
    where r.email in ${sql(emails)} and c.request_key not like ${TEST_KEY + "%"}
      and (r.status in ('PENDING', 'SENDING', 'SENT') or r.error like ${MAYBE_SENT + "%"} or r.error = ${INTERRUPTED})
  `;
  return { suppressed: new Set(suppressed.map((r) => r.email)), emailed: new Set(emailed.map((r) => r.email)) };
}

/** Queues one row per lead. The same requestKey always gives back the same campaign. */
export async function createCampaign(
  sql: Sql,
  c: { requestKey: string; name: string; subject: string; body: string; senderEmail?: string; leads: Lead[] },
): Promise<string> {
  return sql.begin(async (tx) => {
    const t = tx as unknown as Sql;
    const [made] = await t<{ id: string }[]>`
      insert into campaigns (id, request_key, name, subject, body, sender_email)
      values (${newId()}, ${c.requestKey}, ${c.name}, ${c.subject}, ${c.body}, ${c.senderEmail ?? ""})
      on conflict (request_key) do nothing
      returning id
    `;
    if (!made) {
      const [existing] = await t<{ id: string }[]>`select id from campaigns where request_key = ${c.requestKey}`;
      return existing.id;
    }
    const rows = c.leads.map((lead, position) => ({
      id: newId(),
      campaign_id: made.id,
      position,
      email: lead.email.toLowerCase(),
      name: lead.name,
      company_name: lead.companyName,
      email_subject: lead.emailSubject ?? "",
      email_content: lead.emailContent ?? "",
      unsubscribe_token: token(),
    }));
    await t`insert into campaign_recipients ${t(rows)} on conflict (campaign_id, email) do nothing`;
    return made.id;
  }) as Promise<string>;
}

/** False when the campaign isn't in a state that allows the action. */
export async function changeCampaign(sql: Sql, id: string, action: CampaignAction): Promise<boolean> {
  if (action === "pause") {
    return (await sql`update campaigns set status = 'PAUSED', note = '' where id = ${id} and status = 'SENDING'`).count > 0;
  }
  if (action === "resume") {
    const { count } = await sql`update campaigns set status = 'SENDING', note = '' where id = ${id} and status = 'PAUSED'`;
    if (count) await sql`update mail_state set errors = 0`;
    return count > 0;
  }
  if (action === "cancel") {
    const { count } = await sql`update campaigns set status = 'CANCELLED', note = '' where id = ${id} and status in ('SENDING', 'PAUSED')`;
    if (count) {
      await sql`update campaign_recipients set status = 'SKIPPED', error = 'Cancelled', updated_at = now() where campaign_id = ${id} and status = 'PENDING'`;
    }
    return count > 0;
  }
  const { count } = await sql`
    update campaign_recipients r set status = 'PENDING', error = '', attempts = 0, updated_at = now()
    from campaigns c
    where c.id = r.campaign_id and c.id = ${id} and c.status <> 'CANCELLED' and r.status = 'FAILED'
      and r.error not like ${MAYBE_SENT + "%"} and r.error <> ${INTERRUPTED}
  `;
  if (count) {
    await sql`update campaigns set status = 'SENDING', note = '' where id = ${id} and status = 'COMPLETED'`;
    await sql`update mail_state set errors = 0`;
  }
  return count > 0;
}

export async function suppress(sql: Sql, email: string, reason: string) {
  const address = email.trim().toLowerCase();
  await sql`insert into suppressions (email, reason) values (${address}, ${reason}) on conflict (email) do nothing`;
  await sql`
    update campaign_recipients set status = 'SKIPPED', error = 'Unsubscribed', updated_at = now()
    where email = ${address} and status = 'PENDING'
  `;
}

export async function emailForToken(sql: Sql, value: string): Promise<string | null> {
  const [row] = await sql<{ email: string }[]>`select email from campaign_recipients where unsubscribe_token = ${value}`;
  return row?.email ?? null;
}

/** False when the link is unknown. */
export async function unsubscribe(sql: Sql, value: string) {
  const email = await emailForToken(sql, value);
  if (!email) return false;
  await suppress(sql, email, "unsubscribe link");
  return true;
}

export type SenderAccount = {
  id: string;
  email: string;
  dailyLimit: number;
  cooldownUntil: Date | null;
  mailer: Mailer;
};

export type TickOptions = {
  mailer: Mailer;
  senders?: SenderAccount[];
  sender: Sender;
  dailyCap: number;
  intervalSeconds: number;
  /** IANA name: the daily cap counts from midnight here. */
  timeZone: string;
  budgetMs: number;
  /**
   * Test mode (localhost): only test campaigns are handled, and every message goes to this address
   * instead of the lead. Without it, only real campaigns are handled.
   */
  redirectTo?: string;
};
export type TickResult = { sent: number; stopped: "busy" | "idle" | "cap" | "waiting" | "paused" | "smtp" };

type SmtpError = { code?: string; responseCode?: number; message?: string };
type Claimed = {
  id: string;
  email: string;
  name: string;
  company_name: string;
  email_subject: string;
  email_content: string;
  unsubscribe_token: string;
  attempts: number;
  subject: string;
  body: string;
};

const errorText = (e: unknown) => String((e as SmtpError)?.message ?? e).slice(0, 300);
const isAuth = (e: unknown) => {
  const { code, responseCode } = e as SmtpError;
  return code === "EAUTH" || responseCode === 530 || responseCode === 535;
};
const isLimitError = (e: unknown) => {
  const { responseCode, message } = e as SmtpError;
  if (responseCode && responseCode >= 400 && responseCode < 500) return true;
  return /limit|quota|too many|exceeded|rate|throttl|try again later|daily|hourly/i.test(String(message ?? ""));
};

/** SQL condition: campaigns this run may handle. `column` is the request_key column to test. */
const mine = (sql: Sql, o: TickOptions, column = "request_key") =>
  o.redirectTo ? sql`${sql(column)} like ${TEST_KEY + "%"}` : sql`${sql(column)} not like ${TEST_KEY + "%"}`;

const pauseAll = (sql: Sql, o: TickOptions, note: string) =>
  sql`update campaigns set status = 'PAUSED', note = ${note.slice(0, 400)} where status = 'SENDING' and ${mine(sql, o)}`;

/** Counts an SMTP error. True when it was one too many and sending is now paused. */
async function countError(sql: Sql, o: TickOptions, e: unknown) {
  const [{ errors }] = await sql<{ errors: number }[]>`update mail_state set errors = errors + 1 returning errors`;
  if (errors < MAX_ERRORS) return false;
  await pauseAll(sql, o, `Stopped after ${MAX_ERRORS} SMTP errors in a row. Last: ${errorText(e)}`);
  return true;
}

async function setRecipient(sql: Sql, id: string, status: RecipientStatus, error = "", senderEmail = "") {
  await sql`
    update campaign_recipients
    set status = ${status}, error = ${error}, updated_at = now(),
      sent_at = ${status === "SENT" ? sql`now()` : null},
      sender_email = ${status === "SENT" ? senderEmail : sql`sender_email`}
    where id = ${id}
  `;
}

async function cooldownSender(sql: Sql, senderId: string, hours: number, error: string) {
  await sql`
    update mail_senders
    set cooldown_until = now() + make_interval(hours => ${hours}), last_error = ${error.slice(0, 300)}, updated_at = now()
    where id = ${senderId}
  `;
}

/**
 * Sends what the throttle and the daily cap allow, within the time budget. Safe to call as often as
 * you like: a lease lets one caller work at a time, and each row is claimed before it is sent, so a
 * message goes out at most once.
 */
export async function tick(sql: Sql, o: TickOptions): Promise<TickResult> {
  const lease = await sql`
    update mail_state set locked_until = now() + interval '3 minutes'
    where id and (locked_until is null or locked_until < now())
  `;
  if (!lease.count) return { sent: 0, stopped: "busy" };

  const started = Date.now();
  let sent = 0;
  let verified = false;
  const multiSenders = o.senders && o.senders.length > 0 ? o.senders : null;
  const verifiedIds = new Set<string>();
  const cooldowns = new Map<string, number>();
  if (multiSenders) {
    for (const s of multiSenders) {
      if (s.cooldownUntil) cooldowns.set(s.id, s.cooldownUntil.getTime());
    }
  }
  const stop = (stopped: TickResult["stopped"]) => ({ sent, stopped });

  async function pickSender(preferredEmail = ""): Promise<SenderAccount | null> {
    if (!multiSenders) return null;
    const nowMs = Date.now();
    const pref = preferredEmail.trim().toLowerCase();
    const ordered = pref
      ? [
          ...multiSenders.filter((s) => s.email.toLowerCase() === pref),
          ...multiSenders.filter((s) => s.email.toLowerCase() !== pref),
        ]
      : multiSenders;
    for (const s of ordered) {
      if ((cooldowns.get(s.id) ?? 0) > nowMs) continue;
      if (s.dailyLimit > 0) {
        const [{ used }] = await sql<{ used: number }[]>`
          select count(*)::int as used from campaign_recipients r join campaigns c on c.id = r.campaign_id
          where r.sent_at >= date_trunc('day', now() at time zone ${o.timeZone}) at time zone ${o.timeZone}
            and r.sender_email = ${s.email}
            and ${mine(sql, o, "c.request_key")}
        `;
        if (used >= s.dailyLimit) continue;
      }
      return s;
    }
    return null;
  }

  try {
    // We hold the lease, so anything still marked SENDING was abandoned by a crashed run.
    await setInterrupted(sql);

    for (;;) {
      const [{ waiting }] = await sql<{ waiting: boolean }[]>`
        select exists (
          select 1 from campaign_recipients r join campaigns c on c.id = r.campaign_id
          where r.status = 'PENDING' and c.status = 'SENDING' and ${mine(sql, o, "c.request_key")}
        ) as waiting
      `;
      if (!waiting) {
        await sql`
          update campaigns c set status = 'COMPLETED'
          where c.status = 'SENDING'
            and not exists (select 1 from campaign_recipients r where r.campaign_id = c.id and r.status in ('PENDING', 'SENDING'))
        `;
        return stop("idle");
      }

      if (!multiSenders && o.dailyCap > 0) {
        const [{ today }] = await sql<{ today: number }[]>`
          select count(*)::int as today from campaign_recipients r join campaigns c on c.id = r.campaign_id
          where r.sent_at >= date_trunc('day', now() at time zone ${o.timeZone}) at time zone ${o.timeZone}
            and ${mine(sql, o, "c.request_key")}
        `;
        if (today >= o.dailyCap) return stop("cap");
      }

      let activeSender: SenderAccount | null = null;
      if (multiSenders) {
        const [nextCamp] = await sql<{ sender_email: string }[]>`
          select c.sender_email from campaign_recipients r join campaigns c on c.id = r.campaign_id
          where r.status = 'PENDING' and c.status = 'SENDING' and ${mine(sql, o, "c.request_key")}
          order by c.created_at, r.position
          limit 1
        `;
        activeSender = await pickSender(nextCamp?.sender_email ?? "");
        if (!activeSender) return stop("cap");
      }

      if (o.intervalSeconds > 0) {
        const [{ wait }] = await sql<{ wait: number }[]>`
          select greatest(0, coalesce(extract(epoch from next_send_at - now()) * 1000, 0))::int as wait from mail_state
        `;
        if (Date.now() - started + wait >= o.budgetMs) return stop("waiting");
        if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
      } else if (Date.now() - started >= o.budgetMs) {
        return stop("waiting");
      }

      if (activeSender) {
        if (!verifiedIds.has(activeSender.id)) {
          try {
            await activeSender.mailer.verify();
            verifiedIds.add(activeSender.id);
          } catch (e) {
            const hours = isAuth(e) ? 6 : 1;
            await cooldownSender(sql, activeSender.id, hours, errorText(e));
            cooldowns.set(activeSender.id, Date.now() + hours * 3_600_000);
            continue;
          }
        }
      } else if (!verified) {
        try {
          await o.mailer.verify();
          verified = true;
        } catch (e) {
          if (isAuth(e)) {
            await pauseAll(sql, o, `SMTP sign-in failed. Check SMTP_USER and SMTP_PASSWORD. ${errorText(e)}`);
            return stop("paused");
          }
          return stop((await countError(sql, o, e)) ? "paused" : "smtp");
        }
      }

      const [row] = await sql<Claimed[]>`
        update campaign_recipients r set status = 'SENDING', attempts = r.attempts + 1, updated_at = now()
        from campaigns c
        where c.id = r.campaign_id and r.id = (
          select r2.id from campaign_recipients r2 join campaigns c2 on c2.id = r2.campaign_id
          where r2.status = 'PENDING' and c2.status = 'SENDING' and ${mine(sql, o, "c2.request_key")}
          order by c2.created_at, r2.position
          limit 1
          for update of r2 skip locked
        )
        returning r.id, r.email, r.name, r.company_name, r.email_subject, r.email_content, r.unsubscribe_token, r.attempts, c.subject, c.body
      `;
      if (!row) return stop("idle");

      const [blocked] = await sql`select 1 from suppressions where email = ${row.email}`;
      if (blocked) {
        await setRecipient(sql, row.id, "SKIPPED", "Unsubscribed");
        continue;
      }

      const effectiveSender = activeSender ? { ...o.sender, from: activeSender.email } : o.sender;
      const activeMailer = activeSender ? activeSender.mailer : o.mailer;

      let message;
      try {
        // A test message carries a dead unsubscribe link, so clicking it can't suppress the lead.
        const unsubscribeToken = o.redirectTo ? "test" : row.unsubscribe_token;
        message = buildMessage(
          row,
          { name: row.name, companyName: row.company_name, email: row.email, emailSubject: row.email_subject, emailContent: row.email_content },
          unsubscribeToken,
          effectiveSender,
        );
        if (o.redirectTo) message.to.address = o.redirectTo;
      } catch (e) {
        await setRecipient(sql, row.id, "FAILED", errorText(e));
        continue;
      }

      await sql`update mail_state set next_send_at = now() + make_interval(secs => ${o.intervalSeconds})`;
      try {
        await activeMailer.send(message);
      } catch (e) {
        const code = (e as SmtpError).responseCode ?? 0;
        if (activeSender && (isAuth(e) || isLimitError(e))) {
          // Put the lead back so the next active sender sends it immediately.
          await sql`update campaign_recipients set status = 'PENDING', attempts = greatest(0, attempts - 1), updated_at = now() where id = ${row.id}`;
          const hours = isAuth(e) ? 6 : 1;
          await cooldownSender(sql, activeSender.id, hours, errorText(e));
          cooldowns.set(activeSender.id, Date.now() + hours * 3_600_000);
          continue;
        }
        if (isAuth(e)) {
          await setRecipient(sql, row.id, "PENDING");
          await pauseAll(sql, o, `SMTP sign-in failed. Check SMTP_USER and SMTP_PASSWORD. ${errorText(e)}`);
          return stop("paused");
        }
        // 4xx: the server said no for now, so it is safe to try again. No reply at all: unknown.
        if (code >= 400 && code < 500) await setRecipient(sql, row.id, row.attempts < MAX_ATTEMPTS ? "PENDING" : "FAILED", errorText(e));
        else await setRecipient(sql, row.id, "FAILED", code ? errorText(e) : `${MAYBE_SENT} ${errorText(e)}`);
        if (await countError(sql, o, e)) return stop("paused");
        continue;
      }
      await setRecipient(sql, row.id, "SENT", "", effectiveSender.from);
      if (activeSender) {
        await sql`update mail_senders set last_error = '', cooldown_until = null where id = ${activeSender.id} and (last_error <> '' or cooldown_until is not null)`;
      }
      await sql`update mail_state set errors = 0`;
      sent++;
    }
  } finally {
    await sql`update mail_state set locked_until = null`;
  }
}

async function setInterrupted(sql: Sql) {
  await sql`update campaign_recipients set status = 'FAILED', error = ${INTERRUPTED}, updated_at = now() where status = 'SENDING'`;
}
