import { adminGuard, fail, ok, readJson, serverError } from "@/lib/api";
import { db } from "@/lib/db";
import { newId } from "@/lib/id";
import { listRoles } from "@/lib/rbac";
import { roleSchema } from "@/lib/rbac-schema";

export async function GET(req: Request) {
  const denied = await adminGuard(req, "users");
  if (denied) return denied;
  try {
    const roles = await listRoles();
    return ok({ roles: roles ?? [] });
  } catch {
    console.error("admin: list_roles_failed");
    return serverError();
  }
}

export async function POST(req: Request) {
  const denied = await adminGuard(req, "users");
  if (denied) return denied;
  const parsed = roleSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Check the role details.");

  const { name, description, permissions } = parsed.data;
  try {
    const sql = db();
    const [existing] = await sql<{ id: string }[]>`select id from admin_roles where lower(name) = lower(${name})`;
    if (existing) return fail(409, "duplicate", "A role with that name already exists.");

    const id = newId();
    await sql`
      insert into admin_roles (id, name, description, permissions, is_system)
      values (${id}, ${name}, ${description}, ${permissions}, false)
    `;
    return ok({ id }, 201);
  } catch {
    console.error("admin: create_role_failed");
    return serverError();
  }
}
