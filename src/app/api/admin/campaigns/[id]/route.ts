import { after } from "next/server";
import { z } from "zod";
import { adminGuard, fail, notFound, ok, readJson, serverError } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { runTick, sendingProblems, testMode } from "@/lib/campaign/server";
import { changeCampaign } from "@/lib/campaign/store";
import { db } from "@/lib/db";
import { ID_PATTERN } from "@/lib/id";

export const maxDuration = 60;

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["pause", "resume", "cancel", "retry"]) }),
  z.object({ action: z.literal("set_sender"), senderEmail: z.string().trim().toLowerCase().max(254) }),
]);

export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/campaigns/[id]">) {
  const denied = await adminGuard(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!ID_PATTERN.test(id)) return notFound();
  const body = patchSchema.safeParse(await readJson(req));
  if (!body.success) return fail(400, "bad_request", "That request wasn't valid.");
  try {
    if (body.data.action === "set_sender") {
      const sql = db();
      const email = body.data.senderEmail;
      if (email) {
        const [exists] = await sql<{ id: string }[]>`select id from mail_senders where lower(email) = ${email} and enabled = true limit 1`;
        if (!exists) return fail(422, "invalid", "Choose an active sender account.");
      }
      const { count } = await sql`update campaigns set sender_email = ${email} where id = ${id} and status in ('SENDING', 'PAUSED')`;
      if (!count) return fail(409, "conflict", "The campaign has changed. Reload the page.");
      return ok({ ok: true });
    }
    const changed = await changeCampaign(db(), id, body.data.action);
    if (!changed) return fail(409, "conflict", "The campaign has changed. Reload the page.");
    if ((body.data.action === "resume" || body.data.action === "retry") && !(await sendingProblems()).length) {
      const isTest = testMode();
      const session = isTest ? await getSession() : null;
      const redirectTo = isTest ? session?.user.email : undefined;
      after(async () => {
        try {
          await runTick(50_000, redirectTo);
        } catch {
          console.error("campaigns: background_run_failed");
        }
      });
    }
    return ok({ ok: true });
  } catch {
    console.error("admin: change_campaign_failed");
    return serverError();
  }
}
