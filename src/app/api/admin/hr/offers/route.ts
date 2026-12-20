import { adminGuard, fail, ok, readJson, serverError } from "@/lib/api";
import { db } from "@/lib/db";
import { getOffer, listOffers, nextOfferCodes, sendOfferEmail } from "@/lib/hr";
import { offerSchema } from "@/lib/hr-schema";
import { newId } from "@/lib/id";

export async function GET(req: Request) {
  const denied = await adminGuard(req, "hr");
  if (denied) return denied;
  try {
    const offers = await listOffers();
    return ok({ offers: offers ?? [] });
  } catch {
    console.error("admin: list_offers_failed");
    return serverError();
  }
}

export async function POST(req: Request) {
  const denied = await adminGuard(req, "hr");
  if (denied) return denied;
  const parsed = offerSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Check the offer details.");

  const { sendEmail, ...d } = parsed.data;
  try {
    const id = newId();
    const codes = await nextOfferCodes();
    await db()`
      insert into job_offers (
        id, offer_number, share_token,
        candidate_name, candidate_email, candidate_phone, candidate_address,
        designation, department, category, work_mode,
        compensation_type, salary_amount, commission_rate,
        joining_date, expires_at, probation_period, reporting_to, terms, status
      ) values (
        ${id}, ${codes.offerNumber}, ${codes.shareToken},
        ${d.candidateName}, ${d.candidateEmail}, ${d.candidatePhone}, ${d.candidateAddress},
        ${d.designation}, ${d.department}, ${d.category}, ${d.workMode},
        ${d.compensationType}, ${d.salaryAmount}, ${d.commissionRate},
        ${d.joiningDate}, ${d.expiresAt || null}, ${d.probationPeriod}, ${d.reportingTo}, ${d.terms},
        ${sendEmail ? "SENT" : "DRAFT"}
      )
    `;
    const offer = await getOffer(id);
    const emailResult = offer && sendEmail ? await sendOfferEmail(offer) : { sent: false };
    return ok({ offer, emailSent: emailResult.sent, emailError: emailResult.error }, 201);
  } catch {
    console.error("admin: create_offer_failed");
    return serverError();
  }
}
