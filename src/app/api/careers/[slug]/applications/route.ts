import { NextResponse, after } from "next/server";
import { applyForm } from "@/content/careers";
import { allowedCareerOrigin, careerCorsHeaders, fail, hasValidCareerPortalKey, invalid, ok, sameOrigin, serverError, withCareerCors } from "@/lib/api";
import { findOpenRole } from "@/lib/careers";
import { CV_MAX_BYTES, applicationSchema, cvProblem, zodFieldErrors, type FieldErrors } from "@/lib/careers-schema";
import { purgeExpiredThrottled } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

// Room for the text fields and multipart framing on top of the CV.
const MAX_BODY = CV_MAX_BYTES + 64 * 1024;
const TEXT_FIELDS = ["fullName", "email", "whatsapp", "location", "portfolioUrl", "linkedinUrl", "githubUrl", "coverLetter", "availability", "consent", "website"] as const;

/** Keeps a readable, harmless file name: no path, no control characters, always ".pdf". */
function cvName(file: Blob) {
  const raw = file instanceof File ? file.name : "";
  const base = raw.split(/[\\/]/).pop()?.replace(/[^\w .()-]+/g, "_").trim().slice(0, 180) || "cv";
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
}

export function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: careerCorsHeaders(req) });
}

/** A job application from the form on a role page or the standalone Career Portal. Multipart: text fields plus a "cv" PDF. */
export async function POST(req: Request, ctx: RouteContext<"/api/careers/[slug]/applications">) {
  const portalKeyConfigured = Boolean(process.env.CAREER_PORTAL_API_KEY?.trim());
  const viaPortalKey = hasValidCareerPortalKey(req);
  // Once CAREER_PORTAL_API_KEY is configured, cross-origin requests must present it.
  const allowedCrossOrigin = !portalKeyConfigured && Boolean(allowedCareerOrigin(req));
  if (!sameOrigin(req) && !viaPortalKey && !allowedCrossOrigin) {
    return withCareerCors(req, fail(403, "forbidden", "Cross-site request refused."));
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) {
    return withCareerCors(req, fail(413, "too_large", applyForm.validation.cvSize, { cv: applyForm.validation.cvSize }));
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return withCareerCors(req, fail(400, "bad_request", "That request wasn't valid."));
  }
  const values = Object.fromEntries(TEXT_FIELDS.map((k) => [k, typeof form.get(k) === "string" ? (form.get(k) as string) : ""]));

  // Honeypot: report success and store nothing.
  if (values.website) return withCareerCors(req, ok({ ok: true }, 201));

  const parsed = applicationSchema.safeParse(values);
  const cv = form.get("cv");
  const errors: FieldErrors = parsed.success ? {} : zodFieldErrors(parsed.error);
  const problem = await cvProblem(cv);
  if (problem) errors.cv = problem;
  if (!parsed.success || problem) return withCareerCors(req, invalid(errors));

  try {
    const forwardedIp = viaPortalKey ? req.headers.get("x-career-portal-client-ip")?.trim() || undefined : undefined;
    if (!(await rateLimit("apply", 3, 600, forwardedIp))) return withCareerCors(req, fail(429, "rate_limited", applyForm.limited));

    const { slug } = await ctx.params;
    const role = await findOpenRole(slug);
    if (!role) return withCareerCors(req, fail(404, "closed", applyForm.closed));

    const file = cv as Blob;
    const d = parsed.data;
    await prisma().jobApplication.create({
      data: {
        fullName: d.fullName,
        email: d.email,
        whatsapp: d.whatsapp,
        location: d.location,
        portfolioUrl: d.portfolioUrl,
        linkedinUrl: d.linkedinUrl,
        githubUrl: d.githubUrl,
        coverLetter: d.coverLetter,
        availability: d.availability,
        jobId: role.id, cv: new Uint8Array(await file.arrayBuffer()), cvName: cvName(file), cvSize: file.size },
      select: { id: true },
    });
    // The 12-month retention runs after the response is sent (at most hourly).
    after(purgeExpiredThrottled);
    return withCareerCors(req, ok({ ok: true }, 201));
  } catch {
    console.error("careers: apply_failed");
    return withCareerCors(req, serverError());
  }
}
