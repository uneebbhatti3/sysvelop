import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/seo";
import { MAX_ROWS, checkLeads, countDataRows, fileProblem, parseCsv, type Mapping } from "./csv";
import { decryptSecret } from "./crypto";
import { createMailer, smtpConfig } from "./mailer";
import { lookupEmails, tick, type SenderAccount } from "./store";
import type { Sender } from "./template";

/** On a local server (`npm run dev`) without MAIL_SEND_ENABLED=true, every email goes to the signed-in admin. */
export const testMode = () => process.env.NODE_ENV !== "production" && process.env.MAIL_SEND_ENABLED !== "true";

export type AdminMailSender = {
  id: string;
  label: string;
  email: string;
  host: string;
  port: number;
  dailyLimit: number;
  enabled: boolean;
  position: number;
  cooldownUntil: string | null;
  lastError: string;
  sentToday: number;
};

type SenderRow = {
  id: string;
  label: string;
  email: string;
  host: string;
  port: number;
  password_enc: string;
  daily_limit: number;
  enabled: boolean;
  position: number;
  cooldown_until: Date | null;
  last_error: string;
};

export function mailSettings() {
  const smtp = smtpConfig();
  const address = (process.env.MAIL_POSTAL_ADDRESS ?? "").trim();
  const sender: Sender = { from: smtp.user, postalAddress: address || (testMode() ? "[Postal address not set yet]" : ""), siteUrl: process.env.MAIL_LINK_URL || siteUrl() };
  return {
    smtp,
    sender,
    // No global daily email cap (0 = unlimited; per-sender limits apply when configured).
    dailyCap: 0,
    // Send immediately without artificial per-email delays.
    intervalSeconds: 0,
    timeZone: process.env.ADMIN_TIMEZONE || "UTC",
  };
}

/** Enabled DB sender accounts with decrypted passwords and mailers, in priority order. */
export async function listEnabledSenderAccounts(): Promise<SenderAccount[]> {
  const rows = await ifReady(() => db()<SenderRow[]>`
    select id, label, email, host, port, password_enc, daily_limit, enabled, position, cooldown_until, last_error
    from mail_senders
    where enabled = true
    order by position asc, created_at asc
  `);
  if (!rows || !rows.length) return [];
  const accounts: SenderAccount[] = [];
  for (const r of rows) {
    try {
      const password = decryptSecret(r.password_enc);
      accounts.push({
        id: r.id,
        email: r.email,
        dailyLimit: r.daily_limit,
        cooldownUntil: r.cooldown_until,
        mailer: createMailer({ host: r.host, port: r.port, user: r.email, password }),
      });
    } catch {
      console.error("campaigns: sender_decrypt_failed");
    }
  }
  return accounts;
}

/** All configured sender accounts for the admin UI (never includes password_enc). */
export async function listSendersForAdmin(): Promise<AdminMailSender[] | null> {
  const { timeZone } = mailSettings();
  return ifReady(async () => {
    const rows = await db()<(Omit<SenderRow, "password_enc"> & { sent_today: number })[]>`
      select s.id, s.label, s.email, s.host, s.port, s.daily_limit, s.enabled, s.position, s.cooldown_until, s.last_error,
        (
          select count(*)::int from campaign_recipients r
          where r.sender_email = s.email
            and r.sent_at >= date_trunc('day', now() at time zone ${timeZone}) at time zone ${timeZone}
        ) as sent_today
      from mail_senders s
      order by s.position asc, s.created_at asc
    `;
    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      email: r.email,
      host: r.host,
      port: r.port,
      dailyLimit: r.daily_limit,
      enabled: r.enabled,
      position: r.position,
      cooldownUntil: r.cooldown_until ? r.cooldown_until.toISOString() : null,
      lastError: r.last_error,
      sentToday: r.sent_today,
    }));
  });
}

/** Returns SMTP config for the preferred enabled DB sender, else first enabled DB sender, else env SMTP. */
export async function activeSmtpConfig(preferredEmail?: string) {
  const pref = preferredEmail?.trim().toLowerCase() ?? "";
  const rows = await ifReady(() =>
    pref
      ? db()<SenderRow[]>`
          select id, label, email, host, port, password_enc, daily_limit, enabled, position, cooldown_until, last_error
          from mail_senders
          where enabled = true
          order by (case when lower(email) = ${pref} then 0 else 1 end), position asc, created_at asc
          limit 1
        `
      : db()<SenderRow[]>`
          select id, label, email, host, port, password_enc, daily_limit, enabled, position, cooldown_until, last_error
          from mail_senders
          where enabled = true
          order by position asc, created_at asc
          limit 1
        `,
  );
  if (rows && rows.length > 0) {
    try {
      const r = rows[0];
      return { host: r.host, port: r.port, user: r.email, password: decryptSecret(r.password_enc) };
    } catch {
      console.error("campaigns: sender_decrypt_failed");
    }
  }
  return mailSettings().smtp;
}

/** Why campaigns can't be sent from this server. Empty means they can. */
export async function sendingProblems(): Promise<string[]> {
  const { smtp, sender } = mailSettings();
  const dbSenders = await ifReady(() => db()<{ count: number }[]>`select count(*)::int as count from mail_senders where enabled = true`);
  const hasDbSender = Boolean(dbSenders && dbSenders[0]?.count > 0);
  const local = smtp.host === "localhost" || smtp.host === "127.0.0.1";
  const password = !hasDbSender && !smtp.password && !local && "Add a sender account (or set SMTP_PASSWORD).";
  // Test mode only ever emails the admin, so it needs nothing else.
  if (testMode()) return [password].filter((p): p is string => Boolean(p));
  return [
    // Set in production only, so a development machine can never email leads.
    process.env.MAIL_SEND_ENABLED !== "true" && "Sending is off on this server (MAIL_SEND_ENABLED is not true).",
    password,
    !sender.postalAddress && "MAIL_POSTAL_ADDRESS is not set.",
    !sender.siteUrl.startsWith("https://") && !local && "Unsubscribe links need the live https address: set MAIL_LINK_URL (or NEXT_PUBLIC_SITE_URL).",
  ].filter((p): p is string => Boolean(p));
}

/** One sending run with this server's settings. Uses DB sender pool with failover when configured. */
export async function runTick(budgetMs: number, redirectTo?: string) {
  const { smtp, sender, dailyCap, intervalSeconds, timeZone } = mailSettings();
  const senders = await listEnabledSenderAccounts();
  const mailer = senders.length > 0 ? senders[0].mailer : createMailer(smtp);
  return tick(db(), { mailer, senders, sender, dailyCap, intervalSeconds, timeZone, budgetMs, redirectTo });
}

/** Proof that a test of exactly this subject and message was sent. */
export const testProof = (subject: string, body: string) =>
  createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "").update(JSON.stringify(["campaign-test", subject, body])).digest("base64url");

export function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Parses an uploaded CSV and sorts its rows, using the suppression list. */
export async function reviewCsv(csv: string, mapping: Mapping) {
  const problem = fileProblem(csv);
  if (problem) return { error: problem };
  let rows: string[][];
  try {
    rows = parseCsv(csv);
  } catch (e) {
    return { error: (e as Error).message };
  }
  if (countDataRows(rows) === 0) return { error: "The file has a header but no rows." };
  if (countDataRows(rows) > MAX_ROWS) return { error: `The file has more than ${MAX_ROWS} rows. Split it.` };
  if (Object.values(mapping).some((column) => column !== undefined && column >= rows[0].length)) return { error: "Choose the columns again." };

  const known = await lookupEmails(db(), checkLeads(rows, mapping).valid.map((l) => l.email));
  return checkLeads(rows, mapping, { suppressed: known.suppressed });
}

/** Resolves to null before the migration has run. */
export async function ifReady<T>(read: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    return await read();
  } catch (e) {
    if ((e as { code?: string }).code === "42P01") return null;
    throw e;
  }
}
