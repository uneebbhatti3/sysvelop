import "server-only";
import { randomBytes } from "node:crypto";
import { site } from "@/content/site";
import { createMailer, smtpConfig } from "./campaign/mailer";
import { escapeHtml } from "./campaign/template";
import { db } from "./db";
import { newId } from "./id";
import { siteUrl } from "./seo";
import {
  CATEGORY_LABELS,
  COMPENSATION_LABELS,
  compensationSummary,
  formatLongDate,
  type CompensationType,
  type EmployeeCategory,
  type EmployeeRecord,
  type EmployeeStatus,
  type JobOfferRecord,
  type OfferStatus,
} from "./hr-schema";

const token = () => randomBytes(24).toString("base64url");

function tableMissing(e: unknown) {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "42P01" || code === "42703";
}

function isoDate(d: Date | string | null): string | null {
  if (!d) return null;
  if (typeof d === "string") return d.slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function isoTimestamp(d: Date | string | null): string | null {
  if (!d) return null;
  if (typeof d === "string") return d;
  return d.toISOString();
}

type RawEmployee = {
  id: string;
  employee_code: string;
  full_name: string;
  email: string;
  phone: string;
  cnic_or_id: string;
  address: string;
  designation: string;
  department: string;
  category: EmployeeCategory;
  work_mode: string;
  compensation_type: CompensationType;
  salary_amount: string;
  commission_rate: string;
  joining_date: Date | string;
  probation_period: string;
  reporting_to: string;
  terms: string;
  status: EmployeeStatus;
  appointment_number: string;
  appointment_token: string;
  appointment_sent_at: Date | string | null;
  source_offer_id: string | null;
  created_at: Date | string;
};

type RawOffer = {
  id: string;
  offer_number: string;
  share_token: string;
  candidate_name: string;
  candidate_email: string;
  candidate_phone: string;
  candidate_address: string;
  designation: string;
  department: string;
  category: EmployeeCategory;
  work_mode: string;
  compensation_type: CompensationType;
  salary_amount: string;
  commission_rate: string;
  joining_date: Date | string;
  expires_at: Date | string | null;
  probation_period: string;
  reporting_to: string;
  terms: string;
  status: OfferStatus;
  sent_at: Date | string | null;
  signed_name: string;
  signed_cnic_or_id: string;
  signature_data: string;
  signed_at: Date | string | null;
  declined_reason: string;
  reviewed_at: Date | string | null;
  employee_id: string | null;
  created_at: Date | string;
};

function mapEmployee(r: RawEmployee): EmployeeRecord {
  return {
    id: r.id,
    employeeCode: r.employee_code,
    fullName: r.full_name,
    email: r.email,
    phone: r.phone,
    cnicOrId: r.cnic_or_id,
    address: r.address,
    designation: r.designation,
    department: r.department,
    category: r.category,
    workMode: r.work_mode,
    compensationType: r.compensation_type,
    salaryAmount: r.salary_amount,
    commissionRate: r.commission_rate,
    joiningDate: isoDate(r.joining_date) ?? "",
    probationPeriod: r.probation_period,
    reportingTo: r.reporting_to,
    terms: r.terms,
    status: r.status,
    appointmentNumber: r.appointment_number,
    appointmentToken: r.appointment_token,
    appointmentSentAt: isoTimestamp(r.appointment_sent_at),
    sourceOfferId: r.source_offer_id,
    createdAt: isoTimestamp(r.created_at) ?? "",
  };
}

function mapOffer(r: RawOffer): JobOfferRecord {
  return {
    id: r.id,
    offerNumber: r.offer_number,
    shareToken: r.share_token,
    candidateName: r.candidate_name,
    candidateEmail: r.candidate_email,
    candidatePhone: r.candidate_phone,
    candidateAddress: r.candidate_address,
    designation: r.designation,
    department: r.department,
    category: r.category,
    workMode: r.work_mode,
    compensationType: r.compensation_type,
    salaryAmount: r.salary_amount,
    commissionRate: r.commission_rate,
    joiningDate: isoDate(r.joining_date) ?? "",
    expiresAt: isoDate(r.expires_at),
    probationPeriod: r.probation_period,
    reportingTo: r.reporting_to,
    terms: r.terms,
    status: r.status,
    sentAt: isoTimestamp(r.sent_at),
    signedName: r.signed_name,
    signedCnicOrId: r.signed_cnic_or_id,
    signatureData: r.signature_data,
    signedAt: isoTimestamp(r.signed_at),
    declinedReason: r.declined_reason,
    reviewedAt: isoTimestamp(r.reviewed_at),
    employeeId: r.employee_id,
    createdAt: isoTimestamp(r.created_at) ?? "",
  };
}

export async function listEmployees(): Promise<EmployeeRecord[] | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const rows = await db()<RawEmployee[]>`select * from employees order by created_at desc`;
    return rows.map(mapEmployee);
  } catch (e) {
    if (tableMissing(e)) return null;
    throw e;
  }
}

export async function getEmployee(id: string): Promise<EmployeeRecord | null> {
  const [row] = await db()<RawEmployee[]>`select * from employees where id = ${id}`;
  return row ? mapEmployee(row) : null;
}

export async function getEmployeeByToken(appointmentToken: string): Promise<EmployeeRecord | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const [row] = await db()<RawEmployee[]>`select * from employees where appointment_token = ${appointmentToken}`;
    return row ? mapEmployee(row) : null;
  } catch (e) {
    if (tableMissing(e)) return null;
    throw e;
  }
}

export async function listOffers(): Promise<JobOfferRecord[] | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const rows = await db()<RawOffer[]>`select * from job_offers order by created_at desc`;
    return rows.map(mapOffer);
  } catch (e) {
    if (tableMissing(e)) return null;
    throw e;
  }
}

export async function getOffer(id: string): Promise<JobOfferRecord | null> {
  const [row] = await db()<RawOffer[]>`select * from job_offers where id = ${id}`;
  return row ? mapOffer(row) : null;
}

export async function getOfferByToken(shareToken: string): Promise<JobOfferRecord | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const [row] = await db()<RawOffer[]>`select * from job_offers where share_token = ${shareToken}`;
    return row ? mapOffer(row) : null;
  } catch (e) {
    if (tableMissing(e)) return null;
    throw e;
  }
}

export async function countSignedOffers(): Promise<number> {
  if (!process.env.DATABASE_URL) return 0;
  try {
    const [{ count }] = await db()<{ count: number }[]>`select count(*)::int as count from job_offers where status = 'SIGNED'`;
    return count;
  } catch (e) {
    if (tableMissing(e)) return 0;
    throw e;
  }
}

export async function nextEmployeeCodes() {
  const year = new Date().getFullYear();
  const [{ count }] = await db()<{ count: number }[]>`select count(*)::int as count from employees`;
  const seq = String(count + 1).padStart(3, "0");
  const suffix = randomBytes(2).toString("hex").toUpperCase();
  return {
    employeeCode: `SV-EMP-${seq}-${suffix}`,
    appointmentNumber: `SV-APP-${year}-${seq}-${suffix}`,
    appointmentToken: token(),
  };
}

export async function nextOfferCodes() {
  const year = new Date().getFullYear();
  const [{ count }] = await db()<{ count: number }[]>`select count(*)::int as count from job_offers`;
  const seq = String(count + 1).padStart(3, "0");
  const suffix = randomBytes(2).toString("hex").toUpperCase();
  return {
    offerNumber: `SV-OFR-${year}-${seq}-${suffix}`,
    shareToken: token(),
  };
}

export async function createEmployeeRecord(input: {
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
  sourceOfferId?: string | null;
}): Promise<EmployeeRecord> {
  const id = newId();
  const codes = await nextEmployeeCodes();
  const [row] = await db()<RawEmployee[]>`
    insert into employees (
      id, employee_code, full_name, email, phone, cnic_or_id, address,
      designation, department, category, work_mode,
      compensation_type, salary_amount, commission_rate,
      joining_date, probation_period, reporting_to, terms, status,
      appointment_number, appointment_token, source_offer_id
    ) values (
      ${id}, ${codes.employeeCode}, ${input.fullName}, ${input.email}, ${input.phone}, ${input.cnicOrId}, ${input.address},
      ${input.designation}, ${input.department}, ${input.category}, ${input.workMode},
      ${input.compensationType}, ${input.salaryAmount}, ${input.commissionRate},
      ${input.joiningDate}, ${input.probationPeriod}, ${input.reportingTo}, ${input.terms}, ${input.status},
      ${codes.appointmentNumber}, ${codes.appointmentToken}, ${input.sourceOfferId ?? null}
    )
    returning *
  `;
  return mapEmployee(row);
}

function publicBaseUrl() {
  return (process.env.MAIL_LINK_URL || siteUrl()).replace(/\/$/, "");
}

/** Emails the official Job Appointment Order to the employee. Returns { sent, error? }. */
export async function sendAppointmentEmail(employee: EmployeeRecord): Promise<{ sent: boolean; error?: string }> {
  const smtp = smtpConfig();
  if (!smtp.password && smtp.host !== "localhost" && smtp.host !== "127.0.0.1") {
    return { sent: false, error: "SMTP_PASSWORD is not configured on this server." };
  }
  const link = `${publicBaseUrl()}/hr/appointment/${employee.appointmentToken}`;
  const comp = compensationSummary(employee);
  const subject = `Job Appointment Order — ${employee.designation} (${employee.appointmentNumber})`;
  const text = [
    `Dear ${employee.fullName},`,
    "",
    `Welcome to ${site.name}! Your official Job Appointment Order (${employee.appointmentNumber}) has been issued.`,
    "",
    `Employee ID: ${employee.employeeCode}`,
    `Position: ${employee.designation} (${CATEGORY_LABELS[employee.category]})`,
    employee.department ? `Department: ${employee.department}` : "",
    `Work Mode: ${employee.workMode}`,
    `Joining Date: ${formatLongDate(employee.joiningDate)}`,
    `Compensation (${COMPENSATION_LABELS[employee.compensationType]}): ${comp}`,
    "",
    `View and download your official Appointment Letter (PDF):`,
    link,
    "",
    `Regards,`,
    `${site.name} HR`,
    `${site.contactEmail} | ${site.phone.display}`,
  ]
    .filter((line, i, arr) => line !== "" || arr[i - 1] !== "")
    .join("\n");

  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;line-height:1.6;color:#1b1b1b;max-width:600px;margin:0 auto;padding:24px">
    <h2 style="margin:0 0 12px">${escapeHtml(site.name)} — Job Appointment Order</h2>
    <p>Dear <strong>${escapeHtml(employee.fullName)}</strong>,</p>
    <p>Welcome to ${escapeHtml(site.name)}! Your official Job Appointment Order (<strong>${escapeHtml(employee.appointmentNumber)}</strong>) has been issued.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px">
      <tr><td style="padding:6px 0;color:#555">Employee ID</td><td style="padding:6px 0"><strong>${escapeHtml(employee.employeeCode)}</strong></td></tr>
      <tr><td style="padding:6px 0;color:#555">Designation</td><td style="padding:6px 0">${escapeHtml(employee.designation)} (${escapeHtml(CATEGORY_LABELS[employee.category])})</td></tr>
      ${employee.department ? `<tr><td style="padding:6px 0;color:#555">Department</td><td style="padding:6px 0">${escapeHtml(employee.department)}</td></tr>` : ""}
      <tr><td style="padding:6px 0;color:#555">Work Mode</td><td style="padding:6px 0">${escapeHtml(employee.workMode)}</td></tr>
      <tr><td style="padding:6px 0;color:#555">Joining Date</td><td style="padding:6px 0">${escapeHtml(formatLongDate(employee.joiningDate))}</td></tr>
      <tr><td style="padding:6px 0;color:#555">Compensation</td><td style="padding:6px 0">${escapeHtml(comp)}</td></tr>
    </table>
    <p style="margin:24px 0">
      <a href="${escapeHtml(link)}" style="display:inline-block;background:#1b1b1b;color:#fff;text-decoration:none;padding:12px 20px;border-radius:4px;font-weight:600">
        View &amp; Download Appointment Letter
      </a>
    </p>
    <p style="font-size:12px;color:#666">Or open this link: <a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>
    <hr style="border:none;border-top:1px solid #e5e5e5;margin:24px 0" />
    <p style="font-size:12px;color:#666">${escapeHtml(site.name)} HR · ${escapeHtml(site.contactEmail)} · ${escapeHtml(site.phone.display)}</p>
  </body></html>`;

  try {
    const mailer = createMailer(smtp);
    await mailer.verify();
    await mailer.send({
      from: { name: `${site.name} HR`, address: smtp.user },
      to: { name: employee.fullName, address: employee.email },
      subject,
      text,
      html,
      headers: {},
    });
    await db()`update employees set appointment_sent_at = now(), updated_at = now() where id = ${employee.id}`;
    return { sent: true };
  } catch (e) {
    return { sent: false, error: e instanceof Error ? e.message.slice(0, 200) : "Email could not be sent." };
  }
}

/** Emails the Job Offer Letter link to the candidate for review & e-signature. */
export async function sendOfferEmail(offer: JobOfferRecord): Promise<{ sent: boolean; error?: string }> {
  const smtp = smtpConfig();
  if (!smtp.password && smtp.host !== "localhost" && smtp.host !== "127.0.0.1") {
    return { sent: false, error: "SMTP_PASSWORD is not configured on this server." };
  }
  const link = `${publicBaseUrl()}/hr/offer/${offer.shareToken}`;
  const comp = compensationSummary(offer);
  const subject = `Job Offer Letter — ${offer.designation} at ${site.name} (${offer.offerNumber})`;
  const text = [
    `Dear ${offer.candidateName},`,
    "",
    `We are pleased to offer you the position of ${offer.designation} (${CATEGORY_LABELS[offer.category]}) at ${site.name}.`,
    "",
    `Offer Number: ${offer.offerNumber}`,
    `Joining Date: ${formatLongDate(offer.joiningDate)}`,
    `Work Mode: ${offer.workMode}`,
    `Compensation (${COMPENSATION_LABELS[offer.compensationType]}): ${comp}`,
    offer.expiresAt ? `Offer Valid Until: ${formatLongDate(offer.expiresAt)}` : "",
    "",
    `Please review and sign your official offer letter online:`,
    link,
    "",
    `Regards,`,
    `${site.name} HR`,
    `${site.contactEmail} | ${site.phone.display}`,
  ]
    .filter((line, i, arr) => line !== "" || arr[i - 1] !== "")
    .join("\n");

  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;line-height:1.6;color:#1b1b1b;max-width:600px;margin:0 auto;padding:24px">
    <h2 style="margin:0 0 12px">${escapeHtml(site.name)} — Job Offer Letter</h2>
    <p>Dear <strong>${escapeHtml(offer.candidateName)}</strong>,</p>
    <p>We are pleased to offer you the position of <strong>${escapeHtml(offer.designation)}</strong> (${escapeHtml(CATEGORY_LABELS[offer.category])}) at ${escapeHtml(site.name)}.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px">
      <tr><td style="padding:6px 0;color:#555">Offer Number</td><td style="padding:6px 0"><strong>${escapeHtml(offer.offerNumber)}</strong></td></tr>
      <tr><td style="padding:6px 0;color:#555">Work Mode</td><td style="padding:6px 0">${escapeHtml(offer.workMode)}</td></tr>
      <tr><td style="padding:6px 0;color:#555">Joining Date</td><td style="padding:6px 0">${escapeHtml(formatLongDate(offer.joiningDate))}</td></tr>
      <tr><td style="padding:6px 0;color:#555">Compensation</td><td style="padding:6px 0">${escapeHtml(comp)}</td></tr>
      ${offer.expiresAt ? `<tr><td style="padding:6px 0;color:#555">Valid Until</td><td style="padding:6px 0">${escapeHtml(formatLongDate(offer.expiresAt))}</td></tr>` : ""}
    </table>
    <p style="margin:24px 0">
      <a href="${escapeHtml(link)}" style="display:inline-block;background:#1b1b1b;color:#fff;text-decoration:none;padding:12px 20px;border-radius:4px;font-weight:600">
        Review &amp; Sign Offer Letter
      </a>
    </p>
    <p style="font-size:12px;color:#666">Or open this link: <a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>
    <hr style="border:none;border-top:1px solid #e5e5e5;margin:24px 0" />
    <p style="font-size:12px;color:#666">${escapeHtml(site.name)} HR · ${escapeHtml(site.contactEmail)} · ${escapeHtml(site.phone.display)}</p>
  </body></html>`;

  try {
    const mailer = createMailer(smtp);
    await mailer.verify();
    await mailer.send({
      from: { name: `${site.name} HR`, address: smtp.user },
      to: { name: offer.candidateName, address: offer.candidateEmail },
      subject,
      text,
      html,
      headers: {},
    });
    await db()`update job_offers set sent_at = now(), status = case when status = 'DRAFT' then 'SENT' else status end, updated_at = now() where id = ${offer.id}`;
    return { sent: true };
  } catch (e) {
    return { sent: false, error: e instanceof Error ? e.message.slice(0, 200) : "Email could not be sent." };
  }
}
