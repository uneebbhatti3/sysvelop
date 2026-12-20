import { requirePermission } from "@/lib/auth";
import { listRoles } from "@/lib/rbac";
import { ContentPage, SetupNotice } from "@/components/admin/content-page";
import { RolesManager } from "@/components/admin/roles-manager";

export default function RolesPage() {
  return (
    <ContentPage title="Roles">
      <Roles />
    </ContentPage>
  );
}

async function Roles() {
  await requirePermission("users");
  const roles = await listRoles();
  if (!roles) return <SetupNotice />;
  return <RolesManager roles={roles} />;
}
