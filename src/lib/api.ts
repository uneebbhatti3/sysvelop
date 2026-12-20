import "server-only";
import { NextResponse } from "next/server";
import { getSession } from "./auth";
import { hasPermission } from "./rbac";
import type { Permission } from "./rbac-schema";
import type { FieldErrors } from "./careers-schema";

// Route Handler conventions (task.md, Task 0 §0.3). Errors are { error: { code, message, fields? } }.
// Logs carry event codes only, never submitted values.

const noStore = { "Cache-Control": "no-store" };

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status, headers: noStore });
}

export function fail(status: number, code: string, message: string, fields?: FieldErrors) {
  return NextResponse.json({ error: { code, message, ...(fields ? { fields } : {}) } }, { status, headers: noStore });
}

export const invalid = (fields: FieldErrors, message = "Fix the highlighted fields.") => fail(422, "invalid", message, fields);
export const notFound = () => fail(404, "not_found", "Not found.");
export const serverError = () => fail(500, "server_error", "That didn't work. Try again.");

/**
 * Server actions check the Origin header for us; Route Handlers don't. A request that changes data
 * must come from a page on this site, or a signed-in admin could be tricked into making it.
 */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD"]);

/** For /api/admin/*: null when the request may go ahead, otherwise the error response to send. */
export async function adminGuard(req: Request, permission?: Permission) {
  if (!SAFE_METHODS.has(req.method) && !sameOrigin(req)) return fail(403, "forbidden", "Cross-site request refused.");
  const session = await getSession();
  if (!session) return fail(401, "unauthorized", "Sign in again.");
  if (permission && !(await hasPermission(session.user.id, permission))) {
    return fail(403, "forbidden", "Your role does not have permission for this action.");
  }
  return null;
}

/** Reads a JSON body without throwing. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}
