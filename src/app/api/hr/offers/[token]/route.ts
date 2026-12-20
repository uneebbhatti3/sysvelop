import { fail, notFound, ok, readJson, serverError } from "@/lib/api";
import { db } from "@/lib/db";
import { getOfferByToken } from "@/lib/hr";
import { signOfferSchema } from "@/lib/hr-schema";

/** Public endpoint: candidate signs & accepts (or declines) their job offer letter. */
export async function POST(req: Request, ctx: RouteContext<"/api/hr/offers/[token]">) {
  const { token } = await ctx.params;
  if (!token || token.length > 80) return notFound();

  const parsed = signOfferSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Check the form fields.");

  try {
    const offer = await getOfferByToken(token);
    if (!offer) return notFound();

    if (offer.status === "SIGNED" || offer.status === "CONVERTED") {
      return fail(409, "already_signed", "This offer letter has already been signed.");
    }
    if (offer.status === "DECLINED") {
      return fail(409, "declined", "This offer letter was declined.");
    }
    if (offer.expiresAt && new Date(`${offer.expiresAt}T23:59:59Z`) < new Date()) {
      return fail(410, "expired", "This offer letter has expired. Please contact HR.");
    }

    const d = parsed.data;
    if (d.action === "decline") {
      await db()`
        update job_offers
        set status = 'DECLINED', declined_reason = ${d.declinedReason}, updated_at = now()
        where id = ${offer.id}
      `;
      return ok({ status: "DECLINED" });
    }

    if (!d.signedName) {
      return fail(422, "invalid", "Type your full legal name to sign the offer letter.");
    }

    await db()`
      update job_offers set
        status = 'SIGNED',
        signed_name = ${d.signedName},
        signed_cnic_or_id = ${d.signedCnicOrId},
        candidate_phone = case when ${d.candidatePhone} <> '' then ${d.candidatePhone} else candidate_phone end,
        candidate_address = case when ${d.candidateAddress} <> '' then ${d.candidateAddress} else candidate_address end,
        signature_data = ${d.signatureData},
        signed_at = now(),
        updated_at = now()
      where id = ${offer.id}
    `;
    return ok({ status: "SIGNED" });
  } catch {
    console.error("hr: sign_offer_failed");
    return serverError();
  }
}
