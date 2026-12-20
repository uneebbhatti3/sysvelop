// CSV parsing and lead validation. Runs in the browser (column mapping) and on the server.
// No path aliases or Next.js imports: the unit tests run this file directly.

export const MAX_CSV_BYTES = 1024 * 1024;
export const MAX_ROWS = 2000;
export const MAX_BODY_LENGTH = 10_000;

export const FIELDS = ["name", "company_name", "email"] as const;
export const OPTIONAL_FIELDS = ["email_subject", "email_content"] as const;
export type Field = (typeof FIELDS)[number];
export type OptionalField = (typeof OPTIONAL_FIELDS)[number];
export type MappingField = Field | OptionalField;
export type Mapping = Record<Field, number> & { email_subject?: number; email_content?: number };
export type Lead = { row: number; name: string; companyName: string; email: string; emailSubject?: string; emailContent?: string };
export type RejectReason = "missing field" | "invalid email" | "duplicate" | "unsubscribed" | "already emailed" | "too long";
export type Rejected = Lead & { reason: RejectReason };

/** RFC 4180: quoted fields may hold commas, line breaks and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (src[i + 1] === '"') field += src[++i];
      else quoted = false;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      rows.push([...row, field]);
      row = [];
      field = "";
    } else field += c;
  }
  if (quoted) throw new Error("A quoted value is never closed. Check the file and try again.");
  if (field !== "" || row.length) rows.push([...row, field]);
  return rows;
}

/** Why the whole file can't be used, or null. */
export function fileProblem(text: string): string | null {
  if (new TextEncoder().encode(text).length > MAX_CSV_BYTES) return "The file is larger than 1 MB.";
  if (text.includes("\uFFFD")) return "The file is not UTF-8. In Excel, save it as “CSV UTF-8”.";
  return null;
}

const ALIASES: Record<MappingField, string[]> = {
  name: ["name", "fullname", "contactname", "firstname", "contact"],
  company_name: ["companyname", "company", "business", "businessname", "organisation", "organization"],
  email: ["email", "emailaddress", "mail", "contactemail"],
  email_subject: ["emailsubject", "subject", "subjectline", "mailsubject"],
  email_content: ["emailcontent", "content", "emailbody", "body", "message", "emailmessage", "pitch", "customemail", "emailtext"],
};

/** Best guess from the header row. -1 means "not mapped". */
export function guessMapping(headers: string[]): Mapping {
  const keys = headers.map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));
  const find = (field: MappingField) => {
    for (const alias of ALIASES[field]) {
      const at = keys.indexOf(alias);
      if (at >= 0) return at;
    }
    return -1;
  };
  return {
    name: find("name"),
    company_name: find("company_name"),
    email: find("email"),
    email_subject: find("email_subject"),
    email_content: find("email_content"),
  };
}

// Deliberately narrow: no spaces, commas, brackets or quotes, so one cell can never become two
// recipients or a second header.
const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;
export const isEmail = (s: string) => s.length <= 254 && EMAIL.test(s);

/** One line: control characters (line breaks included) become spaces. */
export const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim();

/** Multi-line plain text: normalizes line breaks and strips other control characters. */
export const multiLine = (s: string) =>
  s
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u2028\u2029]+/g, " ")
    .trim();

/** `rows` includes the header row. Blank rows are ignored. `row` is the line in a spreadsheet. */
export function checkLeads(
  rows: string[][],
  mapping: Mapping,
  { suppressed = new Set<string>(), emailed = new Set<string>() }: { suppressed?: Set<string>; emailed?: Set<string> } = {},
) {
  const valid: Lead[] = [];
  const rejected: Rejected[] = [];
  const seen = new Set<string>();
  const subjectIndex = mapping.email_subject ?? -1;
  const contentIndex = mapping.email_content ?? -1;

  rows.slice(1).forEach((cells, i) => {
    if (cells.every((c) => !c.trim())) return;
    const get = (f: Field) => oneLine(cells[mapping[f]] ?? "");
    const emailSubject = subjectIndex >= 0 ? oneLine(cells[subjectIndex] ?? "") : "";
    const emailContent = contentIndex >= 0 ? multiLine(cells[contentIndex] ?? "") : "";
    const lead: Lead = {
      row: i + 2,
      name: get("name"),
      companyName: get("company_name"),
      email: get("email").toLowerCase(),
      ...(emailSubject ? { emailSubject } : {}),
      ...(emailContent ? { emailContent } : {}),
    };
    const reject = (reason: RejectReason) => rejected.push({ ...lead, reason });

    if (!lead.name || !lead.companyName || !lead.email) return reject("missing field");
    if (!isEmail(lead.email)) return reject("invalid email");
    if (
      lead.name.length > 100 ||
      lead.companyName.length > 120 ||
      (lead.emailSubject && lead.emailSubject.length > 200) ||
      (lead.emailContent && lead.emailContent.length > MAX_BODY_LENGTH)
    ) {
      return reject("too long");
    }
    if (seen.has(lead.email)) return reject("duplicate");
    seen.add(lead.email);
    if (suppressed.has(lead.email)) return reject("unsubscribed");
    if (emailed.has(lead.email)) return reject("already emailed");
    valid.push(lead);
  });

  return { valid, rejected };
}

export const countDataRows = (rows: string[][]) => rows.slice(1).filter((r) => r.some((c) => c.trim())).length;
