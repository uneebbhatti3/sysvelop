import { z } from "zod";
import { adminGuard, fail, ok, readJson, serverError } from "@/lib/api";
import { encryptSecret } from "@/lib/campaign/crypto";
import { listSendersForAdmin } from "@/lib/campaign/server";
import { db } from "@/lib/db";
import { newId } from "@/lib/id";

const createSenderSchema = z.object({
  label: z.string().trim().max(80).default(""),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(254)),
  host: z.string().trim().min(1, "Enter an SMTP host.").max(120).default("smtp.hostinger.com"),
  port: z.coerce.number().int().min(1).max(65535).default(465),
  password: z.string().min(1, "Enter the SMTP password.").max(500),
  dailyLimit: z.coerce.number().int().min(0, "Daily limit must be 0 or higher.").max(100_000).default(0),
  enabled: z.boolean().default(true),
});

export async function GET(req: Request) {
  const denied = await adminGuard(req);
  if (denied) return denied;
  const senders = await listSendersForAdmin();
  return senders ? ok({ senders }) : fail(503, "not_migrated", "Run npm run db:migrate first.");
}

export async function POST(req: Request) {
  const denied = await adminGuard(req);
  if (denied) return denied;
  const parsed = createSenderSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Check the highlighted fields.");
  }

  const d = parsed.data;
  try {
    const id = newId();
    const passwordEnc = encryptSecret(d.password);
    await db()`
      insert into mail_senders (id, label, email, host, port, password_enc, daily_limit, enabled)
      values (${id}, ${d.label}, ${d.email}, ${d.host}, ${d.port}, ${passwordEnc}, ${d.dailyLimit}, ${d.enabled})
    `;
    return ok({ id }, 201);
  } catch (e) {
    if ((e as { code?: string }).code === "23505") {
      return fail(422, "duplicate", "A sender account with this email already exists.");
    }
    console.error("admin: create_sender_failed");
    return serverError();
  }
}
