import { adminGuard, fail, ok, serverError } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { runTick, sendingProblems, testMode } from "@/lib/campaign/server";

export const maxDuration = 60;

/** Sends whatever is due. An open campaign page calls this; there is no background scheduler. */
export async function POST(req: Request) {
  const denied = await adminGuard(req);
  if (denied) return denied;
  const session = await getSession();
  if (!session) return fail(401, "unauthorized", "Sign in again.");
  const problems = await sendingProblems();
  if (problems.length) return fail(409, "sending_off", problems.join(" "));
  try {
    return ok(await runTick(50_000, testMode() ? session.user.email : undefined));
  } catch {
    console.error("campaigns: test_run_failed");
    return serverError();
  }
}
