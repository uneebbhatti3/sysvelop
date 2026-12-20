import { z } from "zod";

export const EMPLOYEE_CATEGORIES = ["STAFF", "ENGINEER", "INTERN", "COMMISSION"] as const;
export type EmployeeCategory = (typeof EMPLOYEE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<EmployeeCategory, string> = {
  STAFF: "Staff",
  ENGINEER: "Engineer",
  INTERN: "Internee",
  COMMISSION: "Commission-based (per order)",
};

export const EMPLOYEE_STATUSES = ["ACTIVE", "ON_LEAVE", "TERMINATED"] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const EMPLOYEE_STATUS_LABELS: Record<EmployeeStatus, string> = {
  ACTIVE: "Active",
  ON_LEAVE: "On leave",
  TERMINATED: "Terminated",
};

export const COMPENSATION_TYPES = ["MONTHLY_SALARY", "STIPEND", "COMMISSION_PER_ORDER", "HYBRID"] as const;
export type CompensationType = (typeof COMPENSATION_TYPES)[number];

export const COMPENSATION_LABELS: Record<CompensationType, string> = {
  MONTHLY_SALARY: "Monthly salary",
  STIPEND: "Internship stipend",
  COMMISSION_PER_ORDER: "Commission per order",
  HYBRID: "Base salary + Commission",
};

export const OFFER_STATUSES = ["DRAFT", "SENT", "SIGNED", "CONVERTED", "DECLINED"] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

export const OFFER_STATUS_LABELS: Record<OfferStatus, string> = {
  DRAFT: "Draft",
  SENT: "Sent — awaiting signature",
  SIGNED: "Signed — ready for review",
  CONVERTED: "Approved & converted",
  DECLINED: "Declined",
};

export const WORK_MODES = ["Remote", "On-site", "Hybrid"] as const;

const line = (max: number, message: string) =>
  z
    .string()
    .transform((s) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim())
    .pipe(z.string().min(1, message).max(max, message));

const optionalLine = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim())
    .pipe(z.string().max(max))
    .optional()
    .default("");

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.");
const optionalIsoDate = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Choose a valid date.")
  .optional()
  .default("");

export const employeeSchema = z.object({
  fullName: line(120, "Enter the employee's full name."),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  phone: optionalLine(40),
  cnicOrId: optionalLine(60),
  address: optionalLine(400),
  designation: line(120, "Enter the designation / role title."),
  department: optionalLine(80),
  category: z.enum(EMPLOYEE_CATEGORIES),
  workMode: optionalLine(40).transform((v) => v || "Remote"),
  compensationType: z.enum(COMPENSATION_TYPES),
  salaryAmount: optionalLine(80),
  commissionRate: optionalLine(120),
  joiningDate: isoDate,
  probationPeriod: optionalLine(80),
  reportingTo: optionalLine(120),
  terms: z.string().trim().max(6000).optional().default(""),
  status: z.enum(EMPLOYEE_STATUSES).optional().default("ACTIVE"),
  sendEmail: z.boolean().optional().default(true),
});

export const offerSchema = z.object({
  candidateName: line(120, "Enter the candidate's full name."),
  candidateEmail: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  candidatePhone: optionalLine(40),
  candidateAddress: optionalLine(400),
  designation: line(120, "Enter the designation / role title."),
  department: optionalLine(80),
  category: z.enum(EMPLOYEE_CATEGORIES),
  workMode: optionalLine(40).transform((v) => v || "Remote"),
  compensationType: z.enum(COMPENSATION_TYPES),
  salaryAmount: optionalLine(80),
  commissionRate: optionalLine(120),
  joiningDate: isoDate,
  expiresAt: optionalIsoDate,
  probationPeriod: optionalLine(80),
  reportingTo: optionalLine(120),
  terms: z.string().trim().max(6000).optional().default(""),
  sendEmail: z.boolean().optional().default(true),
});

export const signOfferSchema = z.object({
  action: z.enum(["sign", "decline"]),
  signedName: optionalLine(120),
  signedCnicOrId: optionalLine(60),
  candidatePhone: optionalLine(40),
  candidateAddress: optionalLine(400),
  signatureData: z
    .string()
    .max(300_000)
    .refine((v) => v === "" || v.startsWith("data:image/png;base64,"), "Invalid signature image.")
    .optional()
    .default(""),
  declinedReason: optionalLine(400),
});

export type EmployeeRecord = {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  cnicOrId: string;
  address: string;
  designation: string;
  department: string;
  category: EmployeeCategory;
  workMode: string;
  compensationType: CompensationType;
  salaryAmount: string;
  commissionRate: string;
  joiningDate: string;
  probationPeriod: string;
  reportingTo: string;
  terms: string;
  status: EmployeeStatus;
  appointmentNumber: string;
  appointmentToken: string;
  appointmentSentAt: string | null;
  sourceOfferId: string | null;
  createdAt: string;
};

export type JobOfferRecord = {
  id: string;
  offerNumber: string;
  shareToken: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  candidateAddress: string;
  designation: string;
  department: string;
  category: EmployeeCategory;
  workMode: string;
  compensationType: CompensationType;
  salaryAmount: string;
  commissionRate: string;
  joiningDate: string;
  expiresAt: string | null;
  probationPeriod: string;
  reportingTo: string;
  terms: string;
  status: OfferStatus;
  sentAt: string | null;
  signedName: string;
  signedCnicOrId: string;
  signatureData: string;
  signedAt: string | null;
  declinedReason: string;
  reviewedAt: string | null;
  employeeId: string | null;
  createdAt: string;
};

export function compensationSummary(c: { compensationType: CompensationType; salaryAmount: string; commissionRate: string }) {
  if (c.compensationType === "COMMISSION_PER_ORDER") {
    return c.commissionRate ? `Commission-based: ${c.commissionRate}` : "Commission-based per order";
  }
  if (c.compensationType === "HYBRID") {
    return [c.salaryAmount, c.commissionRate].filter(Boolean).join(" + ") || "Base salary + Commission";
  }
  if (c.compensationType === "STIPEND") {
    return c.salaryAmount ? `Stipend: ${c.salaryAmount}` : "Internship stipend";
  }
  return c.salaryAmount || "Monthly salary";
}

export function formatLongDate(iso: string | null | undefined) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return "";
  const datePart = iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${datePart}T00:00:00Z`),
  );
}
