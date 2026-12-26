// Template placeholders and the message built for one lead.
// No path aliases or Next.js imports: the unit tests run this file directly.
import { emailCopy } from "../../content/email.ts";
import { oneLine } from "./csv.ts";

export const PLACEHOLDERS = ["name", "company_name"] as const;
export type Values = { name: string; companyName: string };

const TOKEN = /\{\{\s*([^{}]*?)\s*\}\}/g;
const known = (key: string) => (PLACEHOLDERS as readonly string[]).includes(key);

/** Why the template can't be sent. Empty means it can. */
export function templateProblems(
  subject: string,
  body: string,
  { subjectOptional = false, bodyOptional = false }: { subjectOptional?: boolean; bodyOptional?: boolean } = {},
): string[] {
  const problems: string[] = [];
  if (!subjectOptional && !subject.trim()) problems.push("Write a subject.");
  if (!bodyOptional && !body.trim()) problems.push("Write a message.");
  for (const text of [subject, body]) {
    for (const [, key] of text.matchAll(TOKEN)) if (!known(key)) problems.push(`Unknown placeholder {{${key}}}.`);
    if (/\{\{|\}\}/.test(text.replace(TOKEN, ""))) problems.push("A placeholder is missing a bracket.");
  }
  return [...new Set(problems)];
}

/** Throws rather than send a gap or a raw placeholder. */
export function render(text: string, values: Values) {
  return text.replace(TOKEN, (_, key: string) => {
    const value = key === "name" ? values.name : key === "company_name" ? values.companyName : null;
    if (value === null) throw new Error(`Unknown placeholder {{${key}}}.`);
    if (!value.trim()) throw new Error(`No value for {{${key}}}.`);
    return value;
  });
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const LINK_PATTERN = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()]+|www\.[^\s<>()]+)/gi;

/** Escapes text for HTML while turning safe http(s) URLs and markdown links into clickable anchors. */
export function linkifyHtml(raw: string): string {
  const parts: string[] = [];
  let last = 0;

  for (const match of raw.matchAll(LINK_PATTERN)) {
    const start = match.index ?? 0;
    if (start > last) {
      parts.push(escapeHtml(raw.slice(last, start)).replace(/\n/g, "<br>"));
    }

    if (match[1] && match[2]) {
      const label = match[1];
      const href = match[2];
      parts.push(
        `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="color:#003cff;text-decoration:underline">${escapeHtml(label)}</a>`,
      );
      last = start + match[0].length;
    } else if (match[3]) {
      const rawUrl = match[3];
      const trimmed = rawUrl.replace(/[.,;:!?)]+$/, "");
      const trailing = rawUrl.slice(trimmed.length);
      const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      parts.push(
        `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="color:#003cff;text-decoration:underline">${escapeHtml(trimmed)}</a>${escapeHtml(trailing)}`,
      );
      last = start + rawUrl.length;
    }
  }

  if (last < raw.length) {
    parts.push(escapeHtml(raw.slice(last)).replace(/\n/g, "<br>"));
  }
  return parts.join("");
}

export type Sender = { from: string; postalAddress: string; siteUrl: string };
export type Message = {
  from: { name: string; address: string };
  to: { name: string; address: string };
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string | { prepared: true; value: string }>;
};

/** One message for one person. `token` identifies them in the unsubscribe links. */
export function buildMessage(
  template: { subject: string; body: string },
  lead: Values & { email: string; emailSubject?: string; emailContent?: string },
  token: string,
  sender: Sender,
): Message {
  const base = sender.siteUrl.replace(/\/$/, "");
  const link = `${base}/unsubscribe/${token}`;
  // Per-lead subject and email content override the campaign template when provided.
  const rawSubject = lead.emailSubject?.trim() ? lead.emailSubject : template.subject;
  if (!rawSubject.trim()) throw new Error("No subject for this recipient.");
  const rawBody = lead.emailContent?.trim() ? lead.emailContent : template.body;
  if (!rawBody.trim()) throw new Error("No message content for this recipient.");
  // The body is plain text; the HTML version is made from it, with everything escaped.
  const body = render(rawBody.replace(/\r\n?/g, "\n"), lead).trim();
  const text = [body, "", "--", `${emailCopy.footer} ${link}`, sender.postalAddress].join("\n").trim();
  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => `<p>${linkifyHtml(p)}</p>`)
    .join("");
  const footer = `<p style="color:#666;font-size:12px">${escapeHtml(emailCopy.footer)} <a href="${escapeHtml(link)}">${escapeHtml(link)}</a><br>${escapeHtml(sender.postalAddress)}</p>`;

  return {
    from: { name: "Sysvelop", address: sender.from },
    to: { name: oneLine(lead.name), address: lead.email },
    subject: oneLine(render(rawSubject, lead)),
    text,
    html: `<!doctype html><html><body style="font-family:Arial,sans-serif;line-height:1.5">${paragraphs}${footer}</body></html>`,
    headers: {
      // prepared: keep nodemailer from re-folding the long URL.
      "List-Unsubscribe": { prepared: true, value: `<${base}/api/unsubscribe/${token}>, <mailto:${sender.from}?subject=unsubscribe>` },
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
