import { z } from "zod";
import { adminGuard, fail, ok, readJson, serverError } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { oneLine } from "@/lib/campaign/csv";
import { createMailer } from "@/lib/campaign/mailer";
import { campaignMessageSchema, firstError } from "@/lib/campaign/schema";
import { activeSmtpConfig, mailSettings, testProof } from "@/lib/campaign/server";
import { buildMessage, templateProblems } from "@/lib/campaign/template";

const sample = z.object({
  name: z.string().trim().min(1).max(100),
  companyName: z.string().trim().min(1).max(120),
  emailSubject: z.string().transform(oneLine).pipe(z.string().max(200)).optional(),
  emailContent: z.string().trim().max(10_000).optional(),
});

/** Sends one copy to the signed-in admin's own address, never to a lead. */
export async function POST(req: Request) {
  const denied = await adminGuard(req);
  if (denied) return denied;
  const raw = (await readJson(req)) as { subject?: unknown; body?: unknown; lead?: unknown; senderEmail?: unknown } | undefined;
  const lead = sample.safeParse(raw?.lead);
  if (!lead.success) return fail(422, "invalid", "Upload a file first, so the test has a real name and company.");
  const message = campaignMessageSchema({
    subjectOptional: Boolean(lead.data.emailSubject),
    bodyOptional: Boolean(lead.data.emailContent),
  }).safeParse(raw);
  if (!message.success) return fail(422, "invalid", firstError(message.error));
  const effectiveSubject = lead.data.emailSubject || message.data.subject;
  const effectiveBody = lead.data.emailContent || message.data.body;
  const contentFaults = templateProblems(effectiveSubject, effectiveBody);
  if (contentFaults.length) return fail(422, "invalid", contentFaults[0]);

  const session = await getSession();
  if (!session) return fail(401, "unauthorized", "Sign in again.");
  const to = session.user.email;
  const { sender } = mailSettings();
  const preferred = typeof raw?.senderEmail === "string" ? raw.senderEmail : undefined;
  const smtp = await activeSmtpConfig(preferred);
  if (!smtp.password && smtp.host !== "localhost") return fail(503, "not_configured", "Add a sender account (or set SMTP_PASSWORD).");

  try {
    const built = buildMessage(message.data, { ...lead.data, email: to }, "test", {
      ...sender,
      from: smtp.user,
      postalAddress: sender.postalAddress || "[Postal address not set yet]",
    });
    const mailer = createMailer(smtp);
    await mailer.verify();
    await mailer.send(built);
    return ok({ to, proof: testProof(message.data.subject, message.data.body) });
  } catch (e) {
    const { code, command, message: reason } = e as { code?: string; command?: string; message?: string };
    // Codes only in the log; the full reason goes to the signed-in admin.
    console.error("admin: test_email_failed", code ?? "", command ?? "");
    if (code === "EAUTH") return fail(502, "smtp", "SMTP sign-in failed. Check SMTP_USER and SMTP_PASSWORD.");
    return code ? fail(502, "smtp", `The test could not be sent (${code}): ${String(reason).slice(0, 200)}`) : serverError();
  }
}
