import { requirePermission } from "@/lib/auth";
import { listRoles, listUsers } from "@/lib/rbac";
import { ContentPage, SetupNotice } from "@/components/admin/content-page";
import { UsersManager } from "@/components/admin/users-manager";

export default function UsersPage() {
  return (
    <ContentPage title="Users">
      <Users />
    </ContentPage>
  );
}

async function Users() {
  const session = await requirePermission("users");
  const [users, roles] = await Promise.all([listUsers(), listRoles()]);
  if (!users || !roles) return <SetupNotice />;
  return <UsersManager users={users} roles={roles} currentUserId={session.user.id} />;
}
