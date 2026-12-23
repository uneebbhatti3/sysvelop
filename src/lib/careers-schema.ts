import { z } from "zod";
import { applyForm } from "@/content/careers";

// Careers validation (task.md, Task 1), shared by the API and the browser forms.

export const JOB_KINDS = ["JOB", "INTERNSHIP"] as const;
export const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACT"] as const;
export const APPLICATION_STATUSES = ["NEW", "REVIEWED", "SHORTLISTED", "REJECTED"] as const;
export type ApplicationStatusValue = (typeof APPLICATION_STATUSES)[number];
export const STATUS_LABELS: Record<ApplicationStatusValue, string> = {
  NEW: "New",
  REVIEWED: "Reviewed",
  SHORTLISTED: "Shortlisted",
  REJECTED: "Rejected",
};

/** Vercel rejects request bodies over 4.5 MB, so the CV stays under that with the other fields. */
export const CV_MAX_BYTES = 4 * 1024 * 1024;
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export type FieldErrors = Record<string, string>;

/** First message per top-level field ("responsibilities.2" reports as "responsibilities"). */
export function zodFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
  return errors;
}

// Control characters are stripped: single-line fields lose line breaks too.
const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
const multiLine = (s: string) =>
  s.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();

const line = (max: number, message: string) => z.string().transform(oneLine).pipe(z.string().max(max, message));
const required = (max: number, message: string) => line(max, message).pipe(z.string().min(1, message));
const text = (min: number, max: number, message: string) =>
  z.string().transform(multiLine).pipe(z.string().min(min, message).max(max, message));

const DOMAIN = /^([a-z0-9-]+\.)+[a-z]{2,}$/i;
// http(s) only, so a stored link can never run script when the admin opens it.
const webUrl = (message: string, hostname: RegExp = DOMAIN) =>
  z.string().transform(oneLine).pipe(z.url({ protocol: /^https?$/, hostname, error: message }).max(300, message));

/** Turns a role title into its address: "Frontend Developer (Intern)" → "frontend-developer-intern". */
export function slugify(title: string) {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}

// Admin: one job or internship listing.
const listItems = (noun: string) =>
  z.array(required(300, `Keep each ${noun} under 300 characters, or remove the empty row.`)).max(20, `Add at most 20 ${noun}s.`);

export const listingSchema = z.object({
  title: required(120, "Enter a title of up to 120 characters."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.string().min(1, "Enter the address for this role.").max(80, "Keep the address under 80 characters.").regex(SLUG_PATTERN, "Use lowercase letters, numbers and single hyphens only.")),
  kind: z.enum(JOB_KINDS, "Choose job or internship."),
  employmentType: z.enum(EMPLOYMENT_TYPES, "Choose full-time, part-time or contract."),
  location: required(100, "Enter a location of up to 100 characters."),
  summary: z.string().transform(multiLine).pipe(z.string().min(1, "Enter a summary.")),
  about: z.string().transform(multiLine).pipe(z.string().min(1, "Describe the role.")),
  responsibilities: listItems("responsibility").min(1, "Add at least one responsibility."),
  requirements: listItems("requirement").min(1, "Add at least one requirement."),
  niceToHave: listItems("nice-to-have item"),
  compensation: z.string().transform(multiLine),
  closesAt: z.union([z.literal(""), z.iso.date("Enter a valid date.")]),
  published: z.boolean(),
});
export type ListingInput = z.input<typeof listingSchema>;
export type ListingData = z.output<typeof listingSchema>;

// Public: an application. Values arrive as multipart form fields (strings).
const v = applyForm.validation;
export const applicationSchema = z.object({
  fullName: required(100, v.fullName),
  email: line(254, v.email).pipe(z.email(v.email)),
  whatsapp: z
    .string()
    .transform((s) => s.replace(/[\s().-]/g, ""))
    .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, v.whatsapp)),
  location: required(100, v.location),
  portfolioUrl: webUrl(v.portfolioUrl),
  linkedinUrl: webUrl(v.linkedinUrl, /^([a-z0-9-]+\.)*linkedin\.com$/i),
  githubUrl: z.union([z.literal(""), webUrl(v.githubUrl, /^(www\.)?github\.com$/i)]),
  coverLetter: text(0, 4000, v.coverLetter),
  availability: line(100, v.availability),
  consent: z.literal("on", v.consent),
  // Honeypot. Real people never see or fill it.
  website: z.string().max(200).optional(),
});
export type ApplicationData = z.output<typeof applicationSchema>;

/** Checks the file itself, not just its name or type: a real PDF starts with "%PDF-". */
export async function cvProblem(file: unknown): Promise<string | null> {
  if (!(file instanceof Blob) || file.size === 0) return v.cvMissing;
  if (file.size > CV_MAX_BYTES) return v.cvSize;
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  return String.fromCharCode(...head) === "%PDF-" ? null : v.cvType;
}
