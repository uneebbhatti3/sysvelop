import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/seo";
import { MAX_ROWS, checkLeads, countDataRows, fileProblem, parseCsv, type Mapping } from "./csv";
import { createMailer, smtpConfig } from "./mailer";
import { lookupEmails, tick } from "./store";
import type { Sender } from "./template";

/** On a local server (`npm run dev`) without MAIL_SEND_ENABLED=true, every email goes to the signed-in admin. */
export const testMode = () => process.env.NODE_ENV !== "production" && process.env.MAIL_SEND_ENABLED !== "true";

const whole = (value: string | undefined, fallback: number) => (/^\d+$/.test(value ?? "") ? Number(value) : fallback);

export function mailSettings() {
  const smtp = smtpConfig();
  const address = (process.env.MAIL_POSTAL_ADDRESS ?? "").trim();
  const sender: Sender = { from: smtp.user, postalAddress: address || (testMode() ? "[Postal address not set yet]" : ""), siteUrl: process.env.MAIL_LINK_URL || siteUrl() };
  return {
    smtp,
    sender,
    dailyCap: whole(process.env.MAIL_DAILY_CAP, 50),
    // Send immediately without artificial per-email delays.
    intervalSeconds: 0,
    timeZone: process.env.ADMIN_TIMEZONE || "UTC",
  };
}

/** Why campaigns can't be sent from this server. Empty means they can. */
export function sendingProblems(): string[] {
  const { smtp, sender } = mailSettings();
  const local = smtp.host === "localhost" || smtp.host === "127.0.0.1";
  const password = !smtp.password && !local && "SMTP_PASSWORD is not set.";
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

/** One sending run with this server's settings. */
export function runTick(budgetMs: number, redirectTo?: string) {
  const { smtp, sender, dailyCap, intervalSeconds, timeZone } = mailSettings();
  return tick(db(), { mailer: createMailer(smtp), sender, dailyCap, intervalSeconds, timeZone, budgetMs, redirectTo });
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
