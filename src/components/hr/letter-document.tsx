import { site } from "@/content/site";
import {
  CATEGORY_LABELS,
  COMPENSATION_LABELS,
  compensationSummary,
  formatLongDate,
  type EmployeeRecord,
  type JobOfferRecord,
} from "@/lib/hr-schema";
import { cn } from "@/lib/utils";
import { LogoImage } from "@/components/shared/logo";

function LetterHeader({ title, refNumber, issuedDate }: { title: string; refNumber: string; issuedDate: string }) {
  return (
    <header className="flex flex-col gap-6 border-b-2 border-[#1b1b1b] pb-6 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex flex-col gap-2">
        <LogoImage className="h-7 w-auto self-start" />
        <address className="text-sm leading-relaxed text-[#555] not-italic">
          <span className="font-medium text-[#1b1b1b]">{site.name}</span>
          <span className="block">{site.contactEmail}</span>
          <span className="block">{site.phone.display}</span>
        </address>
      </div>
      <div className="sm:text-right">
        <h1 className="display text-3xl tracking-[-0.03em] text-[#1b1b1b]">{title}</h1>
        <dl className="mt-2 grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-sm sm:justify-end">
          <dt className="text-[#555]">Reference</dt>
          <dd className="font-medium break-all">{refNumber}</dd>
          <dt className="text-[#555]">Date</dt>
          <dd>{formatLongDate(issuedDate)}</dd>
        </dl>
      </div>
    </header>
  );
}

function DetailGrid({ rows }: { rows: [string, string][] }) {
  const visible = rows.filter(([, value]) => Boolean(value));
  return (
    <dl className="mt-6 grid gap-x-8 gap-y-3 rounded-md border border-[#e2e2e2] bg-[#fafafa] p-5 text-sm sm:grid-cols-2">
      {visible.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs font-medium tracking-wide text-[#666] uppercase">{label}</dt>
          <dd className="mt-0.5 font-medium break-words text-[#1b1b1b]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function CeoSignatureBlock({ issuedDate }: { issuedDate?: string }) {
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/ceo-signature.png" alt="Signature of Muhammad Abdullah, CEO" className="h-16 w-auto object-contain object-left" />
      <p className="mt-2 font-semibold text-[#1b1b1b]">Muhammad Abdullah</p>
      <p className="text-xs font-medium text-[#444]">CEO (Chief Executive Officer)</p>
      <p className="text-xs text-[#666]">{site.name}</p>
      {issuedDate ? <p className="mt-2 text-xs text-[#666]">Issued on {formatLongDate(issuedDate)}</p> : null}
    </div>
  );
}

export function AppointmentLetterDocument({ employee, className }: { employee: EmployeeRecord; className?: string }) {
  const comp = compensationSummary(employee);
  const isCommission = employee.compensationType === "COMMISSION_PER_ORDER";
  const isIntern = employee.category === "INTERN";

  return (
    <article
      className={cn("invoice-document relative bg-white p-6 text-[#1b1b1b] sm:p-10", className)}
      aria-label={`Job Appointment Order ${employee.appointmentNumber}`}
    >
      <LetterHeader
        title="Job Appointment Order"
        refNumber={employee.appointmentNumber}
        issuedDate={employee.createdAt || employee.joiningDate}
      />

      <section className="mt-8 text-sm leading-relaxed">
        <p className="font-medium">To,</p>
        <p className="mt-1 text-base font-semibold">{employee.fullName}</p>
        <p className="text-[#555]">{employee.email}</p>
        {employee.phone ? <p className="text-[#555]">{employee.phone}</p> : null}
        {employee.cnicOrId ? <p className="text-[#555]">ID / CNIC: {employee.cnicOrId}</p> : null}
        {employee.address ? <p className="whitespace-pre-line text-[#555]">{employee.address}</p> : null}
      </section>

      <section className="mt-6 space-y-4 text-sm leading-relaxed">
        <p>
          Dear <strong>{employee.fullName}</strong>,
        </p>
        <p>
          We are pleased to formally appoint you as <strong>{employee.designation}</strong> ({CATEGORY_LABELS[employee.category]}) at{" "}
          <strong>{site.name}</strong>, effective from <strong>{formatLongDate(employee.joiningDate)}</strong>. Your appointment is governed by the
          details and terms set out below.
        </p>

        <DetailGrid
          rows={[
            ["Employee ID", employee.employeeCode],
            ["Designation", employee.designation],
            ["Category", CATEGORY_LABELS[employee.category]],
            ["Department", employee.department],
            ["Work Mode", employee.workMode],
            ["Joining Date", formatLongDate(employee.joiningDate)],
            ["Compensation Structure", COMPENSATION_LABELS[employee.compensationType]],
            ["Compensation / Rate", comp],
            ["Probation / Duration", employee.probationPeriod],
            ["Reporting To", employee.reportingTo],
          ]}
        />

        <div className="space-y-2.5 pt-2">
          <h2 className="text-xs font-semibold tracking-[0.14em] text-[#555] uppercase">Terms of Appointment</h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-[#333]">
            {isCommission ? (
              <li>
                <strong>Commission-Per-Order Basis:</strong> Your engagement is strictly commission-based per completed and paid order ({comp}).
                Commission payouts are settled upon verified client payment and project delivery milestones as agreed with management.
              </li>
            ) : isIntern ? (
              <li>
                <strong>Internship Engagement:</strong> You will work closely with the {site.name} team to contribute to live systems and deliverables
                under mentorship. Performance will be reviewed at the conclusion of the internship period.
              </li>
            ) : (
              <li>
                <strong>Duties &amp; Responsibilities:</strong> You will diligently perform the duties associated with the role of{" "}
                {employee.designation} and follow reasonable instructions issued by management.
              </li>
            )}
            <li>
              <strong>Confidentiality &amp; IP:</strong> All client data, source code, designs, credentials, and business records accessed or produced
              during your association with {site.name} remain the exclusive confidential property of {site.name}.
            </li>
            <li>
              <strong>Conduct &amp; Policies:</strong> You agree to uphold professional standards, workplace policies, and timely communication with
              clients and team members.
            </li>
          </ol>
          {employee.terms ? (
            <div className="mt-3 rounded-md border border-[#e5e5e5] bg-[#fafafa] p-4 whitespace-pre-wrap text-[#333]">{employee.terms}</div>
          ) : null}
        </div>

        <p className="pt-2">
          We welcome you to <strong>{site.name}</strong> and look forward to building great work together.
        </p>
      </section>

      <footer className="mt-12 grid gap-8 border-t border-[#e5e5e5] pt-8 text-sm sm:grid-cols-2">
        <CeoSignatureBlock issuedDate={employee.createdAt || employee.joiningDate} />
        <div>
          <p className="font-semibold">Employee Acknowledgement</p>
          <p className="mt-1 text-xs text-[#666]">{employee.fullName} ({employee.employeeCode})</p>
          <div className="mt-14 border-b border-[#999]" />
          <p className="mt-1 text-xs text-[#666]">Signature &amp; Date</p>
        </div>
      </footer>
    </article>
  );
}

export function OfferLetterDocument({ offer, className }: { offer: JobOfferRecord; className?: string }) {
  const comp = compensationSummary(offer);
  const isCommission = offer.compensationType === "COMMISSION_PER_ORDER";
  const stamp =
    offer.status === "CONVERTED"
      ? "APPROVED"
      : offer.status === "SIGNED"
        ? "SIGNED"
        : offer.status === "DECLINED"
          ? "DECLINED"
          : null;

  return (
    <article
      className={cn("invoice-document relative bg-white p-6 text-[#1b1b1b] sm:p-10", className)}
      aria-label={`Job Offer Letter ${offer.offerNumber}`}
    >
      {stamp ? (
        <p
          className={cn(
            "invoice-stamp absolute top-3 right-3 rotate-[-6deg] rounded-md border-2 px-3 py-1 text-xs font-semibold tracking-[0.2em] uppercase sm:top-5 sm:right-5",
            stamp === "DECLINED" ? "border-red-700 text-red-800" : "border-emerald-700 text-emerald-800",
          )}
        >
          {stamp}
        </p>
      ) : null}

      <LetterHeader title="Job Offer Letter" refNumber={offer.offerNumber} issuedDate={offer.createdAt || offer.joiningDate} />

      <section className="mt-8 text-sm leading-relaxed">
        <p className="font-medium">To,</p>
        <p className="mt-1 text-base font-semibold">{offer.candidateName}</p>
        <p className="text-[#555]">{offer.candidateEmail}</p>
        {offer.candidatePhone ? <p className="text-[#555]">{offer.candidatePhone}</p> : null}
        {offer.candidateAddress ? <p className="whitespace-pre-line text-[#555]">{offer.candidateAddress}</p> : null}
      </section>

      <section className="mt-6 space-y-4 text-sm leading-relaxed">
        <p>
          Dear <strong>{offer.candidateName}</strong>,
        </p>
        <p>
          We are delighted to offer you the position of <strong>{offer.designation}</strong> ({CATEGORY_LABELS[offer.category]}) at{" "}
          <strong>{site.name}</strong>. Please review the key terms of this offer below and sign electronically to confirm your acceptance.
        </p>

        <DetailGrid
          rows={[
            ["Designation", offer.designation],
            ["Category", CATEGORY_LABELS[offer.category]],
            ["Department", offer.department],
            ["Work Mode", offer.workMode],
            ["Proposed Joining Date", formatLongDate(offer.joiningDate)],
            ["Offer Valid Until", offer.expiresAt ? formatLongDate(offer.expiresAt) : ""],
            ["Compensation Structure", COMPENSATION_LABELS[offer.compensationType]],
            ["Compensation / Rate", comp],
            ["Probation / Duration", offer.probationPeriod],
            ["Reporting To", offer.reportingTo],
          ]}
        />

        <div className="space-y-2 pt-2">
          <h2 className="text-xs font-semibold tracking-[0.14em] text-[#555] uppercase">Key Terms</h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-[#333]">
            {isCommission ? (
              <li>
                This offer is on a commission-per-order basis ({comp}). Upon your acceptance and our HR review, your formal Job Appointment Order
                will be issued.
              </li>
            ) : (
              <li>
                Upon your signature and HR review, this offer will be converted into your official Job Appointment Order and you will be onboarded
                into the {site.name} team.
              </li>
            )}
            <li>
              All proprietary information, client details, and work produced for {site.name} must be kept strictly confidential.
            </li>
          </ol>
          {offer.terms ? (
            <div className="mt-3 rounded-md border border-[#e5e5e5] bg-[#fafafa] p-4 whitespace-pre-wrap text-[#333]">{offer.terms}</div>
          ) : null}
        </div>
      </section>

      <footer className="mt-12 grid gap-8 border-t border-[#e5e5e5] pt-8 text-sm sm:grid-cols-2">
        <CeoSignatureBlock issuedDate={offer.createdAt || offer.joiningDate} />
        <div>
          <p className="font-semibold">Candidate Acceptance</p>
          {offer.signedAt ? (
            <div className="mt-2 space-y-1">
              {offer.signatureData ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={offer.signatureData} alt={`Signature of ${offer.signedName}`} className="h-16 max-w-full object-contain object-left" />
              ) : null}
              <p className="font-medium">{offer.signedName}</p>
              {offer.signedCnicOrId ? <p className="text-xs text-[#666]">ID / CNIC: {offer.signedCnicOrId}</p> : null}
              <p className="text-xs text-[#666]">Signed electronically on {formatLongDate(offer.signedAt)}</p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-[#666]">Awaiting candidate signature</p>
          )}
        </div>
      </footer>
    </article>
  );
}
