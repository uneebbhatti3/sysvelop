import "server-only";
import { db } from "./db";
import { ALL_PERMISSIONS, type Permission, type RoleRecord, type UserRecord } from "./rbac-schema";

function tableMissing(e: unknown) {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "42P01" || code === "42703";
}

/**
 * Returns the permissions granted to a user.
 * Users with no role assigned (legacy single-admin) or a system role receive full access.
 */
export async function getUserPermissions(userId: string): Promise<Permission[]> {
  if (!process.env.DATABASE_URL) return ALL_PERMISSIONS;
  try {
    const [row] = await db()<{ roleId: string | null; isSystem: boolean | null; permissions: string[] | null }[]>`
      select u.role_id as "roleId", r.is_system as "isSystem", r.permissions
      from "user" u
      left join admin_roles r on r.id = u.role_id
      where u.id = ${userId}
    `;
    if (!row || !row.roleId || row.isSystem) return ALL_PERMISSIONS;
    const valid = new Set<string>(ALL_PERMISSIONS);
    return (row.permissions ?? []).filter((p): p is Permission => valid.has(p));
  } catch (e) {
    if (tableMissing(e)) return ALL_PERMISSIONS;
    throw e;
  }
}

export async function hasPermission(userId: string, permission: Permission): Promise<boolean> {
  const perms = await getUserPermissions(userId);
  return perms.includes(permission);
}

/** Lists all roles with user counts. Returns null if the migration hasn't run yet. */
export async function listRoles(): Promise<RoleRecord[] | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const rows = await db()<{ id: string; name: string; description: string; permissions: string[]; isSystem: boolean; userCount: number }[]>`
      select r.id, r.name, r.description, r.permissions, r.is_system as "isSystem",
             count(u.id)::int as "userCount"
      from admin_roles r
      left join "user" u on u.role_id = r.id
      group by r.id
      order by r.is_system desc, r.name asc
    `;
    const valid = new Set<string>(ALL_PERMISSIONS);
    return rows.map((r) => ({
      ...r,
      permissions: (r.permissions ?? []).filter((p): p is Permission => valid.has(p)),
    }));
  } catch (e) {
    if (tableMissing(e)) return null;
    throw e;
  }
}

/** Lists all admin users with their assigned role. Returns null if the migration hasn't run yet. */
export async function listUsers(): Promise<UserRecord[] | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const rows = await db()<{ id: string; name: string; email: string; roleId: string | null; roleName: string | null; createdAt: Date }[]>`
      select u.id, u.name, u.email, u.role_id as "roleId", r.name as "roleName", u."createdAt"
      from "user" u
      left join admin_roles r on r.id = u.role_id
      order by u."createdAt" asc
    `;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      roleId: r.roleId,
      roleName: r.roleName ?? "Super Admin",
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (e) {
    if (tableMissing(e)) return null;
    throw e;
  }
}
