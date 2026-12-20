import { z } from "zod";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";

// Client logos, stored in Postgres. Draft logos are visible to the signed-in admin only.
export async function GET(_request: Request, { params }: RouteContext<"/client-logo/[id]">) {
  const id = z.uuid().safeParse((await params).id);
  const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!id.success) return notFound();

  const [row] = await db()<{ logo: Buffer; logoType: string | null; published: boolean }[]>`
    select logo, logo_type as "logoType", published from clients where logo_id = ${id.data}
  `;
  if (!row || !row.logo || (!row.published && !(await getSession()))) return notFound();

  return new Response(new Uint8Array(row.logo), {
    headers: {
      "Content-Type": row.logoType || "image/png",
      "Cache-Control": row.published ? "public, max-age=3600" : "private, no-store",
    },
  });
}
