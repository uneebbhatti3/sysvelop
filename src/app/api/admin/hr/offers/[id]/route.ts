import { adminGuard, fail, notFound, ok, readJson, serverError } from "@/lib/api";
import { db } from "@/lib/db";
import { createEmployeeRecord, getOffer, sendAppointmentEmail, sendOfferEmail } from "@/lib/hr";
import { offerSchema } from "@/lib/hr-schema";

export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/hr/offers/[id]">) {
  const denied = await adminGuard(req, "hr");
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!id || id.length > 64) return notFound();

  const raw = (await readJson(req)) as { action?: string } | undefined;
  try {
    const offer = await getOffer(id);
    if (!offer) return notFound();

    if (raw?.action === "resend") {
      if (offer.status === "CONVERTED") return fail(409, "converted", "This offer has already been converted to an employee.");
      const result = await sendOfferEmail(offer);
      if (!result.sent) return fail(502, "email_failed", result.error ?? "Offer email could not be sent.");
      return ok({ ok: true });
    }

    if (raw?.action === "convert") {
      if (offer.status === "CONVERTED" && offer.employeeId) {
        return ok({ employeeId: offer.employeeId, emailSent: false, alreadyConverted: true });
      }
      if (offer.status !== "SIGNED") {
        return fail(409, "not_signed", "The candidate must sign the offer letter before it can be converted.");
      }
      const employee = await createEmployeeRecord({
        fullName: offer.signedName || offer.candidateName,
        email: offer.candidateEmail,
        phone: offer.candidatePhone,
        cnicOrId: offer.signedCnicOrId,
        address: offer.candidateAddress,
        designation: offer.designation,
        department: offer.department,
        category: offer.category,
        workMode: offer.workMode,
        compensationType: offer.compensationType,
        salaryAmount: offer.salaryAmount,
        commissionRate: offer.commissionRate,
        joiningDate: offer.joiningDate,
        probationPeriod: offer.probationPeriod,
        reportingTo: offer.reportingTo,
        terms: offer.terms,
        status: "ACTIVE",
        sourceOfferId: offer.id,
      });

      await db()`
        update job_offers
        set status = 'CONVERTED', reviewed_at = now(), employee_id = ${employee.id}, updated_at = now()
        where id = ${offer.id}
      `;

      const emailResult = await sendAppointmentEmail(employee);
      return ok({ employee, emailSent: emailResult.sent, emailError: emailResult.error });
    }

    if (offer.status === "CONVERTED") {
      return fail(409, "converted", "A converted offer cannot be edited.");
    }

    const parsed = offerSchema.safeParse(raw);
    if (!parsed.success) return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Check the offer details.");
    const d = parsed.data;

    await db()`
      update job_offers set
        candidate_name = ${d.candidateName},
        candidate_email = ${d.candidateEmail},
        candidate_phone = ${d.candidatePhone},
        candidate_address = ${d.candidateAddress},
        designation = ${d.designation},
        department = ${d.department},
        category = ${d.category},
        work_mode = ${d.workMode},
        compensation_type = ${d.compensationType},
        salary_amount = ${d.salaryAmount},
        commission_rate = ${d.commissionRate},
        joining_date = ${d.joiningDate},
        expires_at = ${d.expiresAt || null},
        probation_period = ${d.probationPeriod},
        reporting_to = ${d.reportingTo},
        terms = ${d.terms},
        updated_at = now()
      where id = ${id}
    `;
    return ok({ ok: true });
  } catch {
    console.error("admin: update_offer_failed");
    return serverError();
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/hr/offers/[id]">) {
  const denied = await adminGuard(req, "hr");
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!id || id.length > 64) return notFound();

  try {
    const { count } = await db()`delete from job_offers where id = ${id}`;
    if (!count) return notFound();
    return ok({ ok: true });
  } catch {
    console.error("admin: delete_offer_failed");
    return serverError();
  }
}
