import { after } from "next/server";
import { adminGuard, fail, ok, readJson, serverError } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { campaignMessageSchema, createSchema, firstError } from "@/lib/campaign/schema";
import { reviewCsv, runTick, sendingProblems, testMode } from "@/lib/campaign/server";
import { TEST_KEY, createCampaign } from "@/lib/campaign/store";
import { templateProblems } from "@/lib/campaign/template";
import { db } from "@/lib/db";

export const maxDuration = 60;

/** Queues a campaign and starts sending immediately in the background. */
export async function POST(req: Request) {
  const denied = await adminGuard(req);
  if (denied) return denied;
  const raw = await readJson(req);
  const parsed = createSchema.safeParse(raw);
  if (!parsed.success) return fail(422, "invalid", firstError(parsed.error));
  const preliminary = campaignMessageSchema({ subjectOptional: true, bodyOptional: true }).safeParse(raw);
  if (!preliminary.success) return fail(422, "invalid", firstError(preliminary.error));
  const problems = await sendingProblems();
  if (problems.length) return fail(409, "sending_off", problems.join(" "));

  const { csv, mapping, name } = parsed.data;
  const isTest = testMode();
  const requestKey = (isTest ? TEST_KEY : "") + parsed.data.requestKey;
  const session = isTest ? await getSession() : null;
  if (isTest && !session) return fail(401, "unauthorized", "Sign in again.");

  try {
    const sql = db();
    // A repeated request (double click, retry) gets the campaign it already made.
    const [existing] = await sql<{ id: string }[]>`select id from campaigns where request_key = ${requestKey}`;
    if (existing) return ok({ id: existing.id });
    const review = await reviewCsv(csv, mapping);
    if ("error" in review) return fail(422, "invalid", review.error!);
    if (!review.valid.length) return fail(422, "invalid", "No rows can be sent to.");

    const allHaveSubject = review.valid.every((lead) => Boolean(lead.emailSubject));
    const allHaveContent = review.valid.every((lead) => Boolean(lead.emailContent));
    const message = campaignMessageSchema({ subjectOptional: allHaveSubject, bodyOptional: allHaveContent }).safeParse(raw);
    if (!message.success) return fail(422, "invalid", firstError(message.error));
    for (const lead of review.valid) {
      if (!lead.emailSubject && !lead.emailContent) continue;
      const contentFaults = templateProblems(lead.emailSubject || message.data.subject, lead.emailContent || message.data.body);
      if (contentFaults.length) return fail(422, "invalid", `Row ${lead.row}: ${contentFaults[0]}`);
    }

    const id = await createCampaign(sql, {
      requestKey,
      name,
      subject: message.data.subject,
      body: message.data.body,
      senderEmail: parsed.data.senderEmail,
      leads: review.valid,
    });
    const redirectTo = isTest ? session?.user.email : undefined;
    after(async () => {
      try {
        await runTick(50_000, redirectTo);
      } catch {
        console.error("campaigns: background_run_failed");
      }
    });
    return ok({ id }, 201);
  } catch {
    console.error("admin: create_campaign_failed");
    return serverError();
  }
}
