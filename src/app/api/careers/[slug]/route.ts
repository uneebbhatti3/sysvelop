import { NextResponse } from "next/server";
import { careerCorsHeaders, notFound, ok, withCareerCors } from "@/lib/api";
import { readOpenRoles } from "@/lib/careers";

/** One open role by its address. */
export async function GET(req: Request, ctx: RouteContext<"/api/careers/[slug]">) {
  const { slug } = await ctx.params;
  const role = (await readOpenRoles()).find((r) => r.slug === slug);
  return withCareerCors(req, role ? ok({ role }) : notFound());
}

export function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: careerCorsHeaders(req) });
}
