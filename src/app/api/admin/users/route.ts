import { adminGuard, fail, ok, readJson, serverError } from "@/lib/api";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { newId } from "@/lib/id";
import { listUsers } from "@/lib/rbac";
import { createUserSchema } from "@/lib/rbac-schema";

export async function GET(req: Request) {
  const denied = await adminGuard(req, "users");
  if (denied) return denied;
  try {
    const users = await listUsers();
    return ok({ users: users ?? [] });
  } catch {
    console.error("admin: list_users_failed");
    return serverError();
  }
}

export async function POST(req: Request) {
  const denied = await adminGuard(req, "users");
  if (denied) return denied;
  const parsed = createUserSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Check the user details.");

  const { name, email, password, roleId } = parsed.data;
  try {
    const sql = db();
    const [role] = await sql<{ id: string }[]>`select id from admin_roles where id = ${roleId}`;
    if (!role) return fail(422, "invalid_role", "Choose a valid role.");

    const [existing] = await sql<{ id: string }[]>`select id from "user" where lower(email) = lower(${email})`;
    if (existing) return fail(409, "duplicate", "A user with that email already exists.");

    const ctx = await auth().$context;
    const hash = await ctx.password.hash(password.normalize("NFKC"));
    const userId = newId();
    const accountId = newId();

    await sql.begin(async (tx) => {
      const t = tx as unknown as typeof sql;
      await t`
        insert into "user" (id, name, email, "emailVerified", role_id, "createdAt", "updatedAt")
        values (${userId}, ${name}, ${email}, true, ${roleId}, now(), now())
      `;
      await t`
        insert into "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
        values (${accountId}, ${userId}, 'credential', ${userId}, ${hash}, now(), now())
      `;
    });

    return ok({ id: userId }, 201);
  } catch {
    console.error("admin: create_user_failed");
    return serverError();
  }
}
