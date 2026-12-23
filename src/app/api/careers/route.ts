import { NextResponse } from "next/server";
import { careerCorsHeaders, ok, withCareerCors } from "@/lib/api";
import { readOpenRoles } from "@/lib/careers";

/** Published roles that are still open. */
export async function GET(req: Request) {
  return withCareerCors(req, ok({ roles: await readOpenRoles() }));
}

export function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: careerCorsHeaders(req) });
}
