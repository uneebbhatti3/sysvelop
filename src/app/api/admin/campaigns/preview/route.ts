import { adminGuard, fail, ok, readJson, serverError } from "@/lib/api";
import { firstError, uploadSchema } from "@/lib/campaign/schema";
import { reviewCsv } from "@/lib/campaign/server";

/** Which rows of a CSV would be sent to, and why the others wouldn't. */
export async function POST(req: Request) {
  const denied = await adminGuard(req);
  if (denied) return denied;
  const parsed = uploadSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "invalid", firstError(parsed.error));
  try {
    const review = await reviewCsv(parsed.data.csv, parsed.data.mapping);
    return "error" in review ? fail(422, "invalid", review.error!) : ok(review);
  } catch {
    console.error("admin: preview_campaign_failed");
    return serverError();
  }
}
