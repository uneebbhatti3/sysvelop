import { requireAdmin } from "@/lib/auth";
import { listClients } from "@/lib/content";
import { ContentList } from "@/components/admin/content-list";
import { ContentPage, SetupNotice } from "@/components/admin/content-page";

export default function ClientsAdminPage() {
  return (
    <ContentPage title="Clients">
      <Clients />
    </ContentPage>
  );
}

async function Clients() {
  await requireAdmin();
  const rows = await listClients();
  if (!rows) return <SetupNotice />;

  return (
    <ContentList
      kind="clients"
      noun="client"
      description="Published clients appear in the Clients section on the homepage and on the /clients page, in this order."
      sections={[
        {
          items: rows.map(({ id, published, data }) => ({
            id,
            published,
            name: data.name,
            detail: [data.industry, data.services, data.summary].filter(Boolean).join(" · "),
            liveHref: "/clients",
          })),
        },
      ]}
    />
  );
}
