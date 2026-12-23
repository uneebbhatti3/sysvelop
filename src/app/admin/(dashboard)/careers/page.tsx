import { careers } from "@/content/careers";
import { requireAdmin } from "@/lib/auth";
import { formatDay, isOpen, listListings } from "@/lib/careers";
import { ContentList } from "@/components/admin/content-list";
import { ContentPage, SetupNotice } from "@/components/admin/content-page";

export default function CareersAdminPage() {
  return (
    <ContentPage title="Careers">
      <CareersAdmin />
    </ContentPage>
  );
}

async function CareersAdmin() {
  await requireAdmin();
  const rows = await listListings();
  if (!rows) return <SetupNotice />;

  return (
    <ContentList
      kind="careers"
      noun="role"
      api="/api/admin/careers"
      description="Published roles appear on the careers page, in this order, until their last day to apply."
      deleteWarning="Every application to it is deleted too."
      sections={[
        {
          items: rows.map((r) => {
            const closes = r.closesAt ? r.closesAt.toISOString().slice(0, 10) : null;
            const status = closes ? (isOpen(closes) ? `Closes ${formatDay(closes)}` : `Closed ${formatDay(closes)}`) : "";
            return {
              id: r.id,
              published: r.published,
              name: r.title,
              detail: [
                `${careers.kinds[r.kind]} · ${careers.employmentTypes[r.employmentType]}`,
                `${r._count.applications} application${r._count.applications === 1 ? "" : "s"}`,
                status,
              ]
                .filter(Boolean)
                .join(" · "),
              liveHref: `https://careers.sysvelop.com/roles/${r.slug}`,
            };
          }),
        },
      ]}
    />
  );
}
