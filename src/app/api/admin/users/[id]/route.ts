import { adminGuard, fail, notFound, ok, readJson, serverError } from "@/lib/api";
import { auth, getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { updateUserSchema } from "@/lib/rbac-schema";

export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/users/[id]">) {
  const denied = await adminGuard(req, "users");
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!id || id.length > 64) return notFound();

  const parsed = updateUserSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Check the user details.");

  const session = await getSession();
  const { name, roleId, password } = parsed.data;

  try {
    const sql = db();
    const [target] = await sql<{ id: string }[]>`select id from "user" where id = ${id}`;
    if (!target) return notFound();

    const [role] = await sql<{ id: string; isSystem: boolean; permissions: string[] }[]>`
      select id, is_system as "isSystem", permissions from admin_roles where id = ${roleId}
    `;
    if (!role) return fail(422, "invalid_role", "Choose a valid role.");

    // Prevent the currently signed-in admin from stripping their own Users & Roles access.
    if (session?.user.id === id && !role.isSystem && !role.permissions.includes("users")) {
      return fail(409, "self_lockout", "You cannot remove Users & Roles access from your own account.");
    }

    await sql`update "user" set name = ${name}, role_id = ${roleId}, "updatedAt" = now() where id = ${id}`;

    if (password && password.length > 0) {
      const authCtx = await auth().$context;
      const hash = await authCtx.password.hash(password.normalize("NFKC"));
      await authCtx.internalAdapter.updatePassword(id, hash);
      // Sign out the user's other sessions when their password changes.
      if (session?.user.id !== id) {
        await sql`delete from "session" where "userId" = ${id}`;
      }
    }

    return ok({ ok: true });
  } catch {
    console.error("admin: update_user_failed");
    return serverError();
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/users/[id]">) {
  const denied = await adminGuard(req, "users");
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!id || id.length > 64) return notFound();

  const session = await getSession();
  if (session?.user.id === id) {
    return fail(409, "self_delete", "You cannot delete your own account while signed in.");
  }

  try {
    const sql = db();
    const { count } = await sql`delete from "user" where id = ${id}`;
    if (!count) return notFound();
    return ok({ ok: true });
  } catch {
    console.error("admin: delete_user_failed");
    return serverError();
  }
}
