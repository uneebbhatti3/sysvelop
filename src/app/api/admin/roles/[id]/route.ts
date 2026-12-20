import { adminGuard, fail, notFound, ok, readJson, serverError } from "@/lib/api";
import { db } from "@/lib/db";
import { roleSchema } from "@/lib/rbac-schema";

export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/roles/[id]">) {
  const denied = await adminGuard(req, "users");
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!id || id.length > 64) return notFound();

  const parsed = roleSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Check the role details.");

  const { name, description, permissions } = parsed.data;
  try {
    const sql = db();
    const [role] = await sql<{ id: string; isSystem: boolean }[]>`
      select id, is_system as "isSystem" from admin_roles where id = ${id}
    `;
    if (!role) return notFound();
    if (role.isSystem) return fail(409, "system_role", "The Super Admin role cannot be modified.");

    const [dup] = await sql<{ id: string }[]>`
      select id from admin_roles where lower(name) = lower(${name}) and id <> ${id}
    `;
    if (dup) return fail(409, "duplicate", "Another role already has that name.");

    await sql`
      update admin_roles
      set name = ${name}, description = ${description}, permissions = ${permissions}, updated_at = now()
      where id = ${id}
    `;
    return ok({ ok: true });
  } catch {
    console.error("admin: update_role_failed");
    return serverError();
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/roles/[id]">) {
  const denied = await adminGuard(req, "users");
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!id || id.length > 64) return notFound();

  try {
    const sql = db();
    const [role] = await sql<{ id: string; isSystem: boolean }[]>`
      select id, is_system as "isSystem" from admin_roles where id = ${id}
    `;
    if (!role) return notFound();
    if (role.isSystem) return fail(409, "system_role", "The Super Admin role cannot be deleted.");

    const [{ count }] = await sql<{ count: number }[]>`select count(*)::int as count from "user" where role_id = ${id}`;
    if (count > 0) {
      return fail(409, "in_use", `Reassign the ${count} ${count === 1 ? "user" : "users"} in this role before deleting it.`);
    }

    await sql`delete from admin_roles where id = ${id}`;
    return ok({ ok: true });
  } catch {
    console.error("admin: delete_role_failed");
    return serverError();
  }
}
