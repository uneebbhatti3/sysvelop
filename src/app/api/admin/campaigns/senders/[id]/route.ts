import { z } from "zod";
import { adminGuard, fail, notFound, ok, readJson, serverError } from "@/lib/api";
import { decryptSecret, encryptSecret } from "@/lib/campaign/crypto";
import { createMailer } from "@/lib/campaign/mailer";
import { db } from "@/lib/db";
import { ID_PATTERN } from "@/lib/id";

const saveSchema = z.object({
  action: z.literal("save"),
  label: z.string().trim().max(80).default(""),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(254)),
  host: z.string().trim().min(1, "Enter an SMTP host.").max(120),
  port: z.coerce.number().int().min(1).max(65535),
  password: z.string().max(500).optional(),
  dailyLimit: z.coerce.number().int().min(0).max(100_000),
  enabled: z.boolean(),
});

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("toggle"), enabled: z.boolean() }),
  z.object({ action: z.literal("move"), direction: z.enum(["up", "down"]) }),
  z.object({ action: z.literal("clear_cooldown") }),
  z.object({ action: z.literal("test") }),
  saveSchema,
]);

type SenderRow = {
  id: string;
  email: string;
  host: string;
  port: number;
  password_enc: string;
  position: number;
};

export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/campaigns/senders/[id]">) {
  const denied = await adminGuard(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!ID_PATTERN.test(id)) return notFound();

  const parsed = patchSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Invalid request.");
  }

  const sql = db();
  try {
    const [existing] = await sql<SenderRow[]>`
      select id, email, host, port, password_enc, position from mail_senders where id = ${id}
    `;
    if (!existing) return notFound();

    const body = parsed.data;

    if (body.action === "toggle") {
      await sql`update mail_senders set enabled = ${body.enabled}, updated_at = now() where id = ${id}`;
      return ok({ ok: true });
    }

    if (body.action === "clear_cooldown") {
      await sql`update mail_senders set cooldown_until = null, last_error = '', updated_at = now() where id = ${id}`;
      return ok({ ok: true });
    }

    if (body.action === "move") {
      const neighborRows =
        body.direction === "up"
          ? await sql<{ id: string; position: number }[]>`
              select id, position from mail_senders
              where position < ${existing.position}
              order by position desc limit 1
            `
          : await sql<{ id: string; position: number }[]>`
              select id, position from mail_senders
              where position > ${existing.position}
              order by position asc limit 1
            `;
      if (neighborRows.length) {
        const neighbor = neighborRows[0];
        await sql.begin(async (tx) => {
          await tx`update mail_senders set position = ${neighbor.position}, updated_at = now() where id = ${id}`;
          await tx`update mail_senders set position = ${existing.position}, updated_at = now() where id = ${neighbor.id}`;
        });
      }
      return ok({ ok: true });
    }

    if (body.action === "test") {
      const password = decryptSecret(existing.password_enc);
      const mailer = createMailer({
        host: existing.host,
        port: existing.port,
        user: existing.email,
        password,
      });
      try {
        await mailer.verify();
        await sql`update mail_senders set last_error = '', cooldown_until = null, updated_at = now() where id = ${id}`;
        return ok({ ok: true });
      } catch (e) {
        const msg = String((e as { message?: string })?.message ?? e).slice(0, 220);
        await sql`update mail_senders set last_error = ${msg}, updated_at = now() where id = ${id}`;
        return fail(502, "smtp", `SMTP verification failed: ${msg}`);
      }
    }

    if (body.action === "save") {
      const nextPass = body.password?.trim() ? encryptSecret(body.password.trim()) : existing.password_enc;
      await sql`
        update mail_senders
        set label = ${body.label}, email = ${body.email}, host = ${body.host}, port = ${body.port},
            password_enc = ${nextPass}, daily_limit = ${body.dailyLimit}, enabled = ${body.enabled}, updated_at = now()
        where id = ${id}
      `;
      return ok({ ok: true });
    }

    return ok({ ok: true });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") {
      return fail(422, "duplicate", "Another sender account already uses this email.");
    }
    console.error("admin: update_sender_failed");
    return serverError();
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/campaigns/senders/[id]">) {
  const denied = await adminGuard(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!ID_PATTERN.test(id)) return notFound();
  try {
    const res = await db()`delete from mail_senders where id = ${id}`;
    return res.count ? ok({ ok: true }) : notFound();
  } catch {
    console.error("admin: delete_sender_failed");
    return serverError();
  }
}
