import { requirePermission } from "@/lib/auth";
import { listEmployees } from "@/lib/hr";
import { ContentPage, SetupNotice } from "@/components/admin/content-page";
import { HrEmployeesManager } from "@/components/admin/hr-employees-manager";

export default function HrEmployeesPage() {
  return (
    <ContentPage title="HR — Employees">
      <Employees />
    </ContentPage>
  );
}

async function Employees() {
  await requirePermission("hr");
  const employees = await listEmployees();
  if (!employees) return <SetupNotice />;
  return <HrEmployeesManager employees={employees} />;
}
