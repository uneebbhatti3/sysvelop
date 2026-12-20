import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { listClients } from "@/lib/content";
import { ClientForm } from "@/components/admin/client-form";
import { ContentPage, SetupNotice } from "@/components/admin/content-page";

// `/admin/clients/new` creates; any other id edits.
export default function ClientAdminPage({ params }: PageProps<"/admin/clients/[id]">) {
  return (
    <ContentPage title="Client">
      <Editor params={params} />
    </ContentPage>
  );
}

async function Editor({ params }: Pick<PageProps<"/admin/clients/[id]">, "params">) {
  await requireAdmin();
  const { id } = await params;
  const rows = await listClients();
  if (!rows) return <SetupNotice />;

  const item = rows.find((r) => r.id === id);
  if (!item && id !== "new") notFound();
  return <ClientForm key={`${id}:${item?.version}`} item={item} />;
}
