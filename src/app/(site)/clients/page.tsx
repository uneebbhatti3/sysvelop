import Link from "next/link";
import { clientsPage } from "@/content/clients";
import { readClients } from "@/lib/content";
import { pageMetadata } from "@/lib/seo";
import { PageHero } from "@/components/shared/page-hero";
import { ClientCards } from "@/components/sections/clients";
import { Cta } from "@/components/sections/cta";

export const metadata = pageMetadata({
  title: clientsPage.metaTitle,
  description: clientsPage.metaDescription,
  path: "/clients",
});

export default async function ClientsPage() {
  const items = await readClients();

  return (
    <>
      <PageHero
        crumbs={[{ label: clientsPage.breadcrumbHome, href: "/" }, { label: clientsPage.breadcrumbClients }]}
        eyebrow={clientsPage.eyebrow}
        title={clientsPage.heading}
        tail={2}
        intro={clientsPage.intro}
      />

      <section className="border-t border-border py-20 md:py-28">
        <div className="container-x">
          {items.length > 0 ? (
            <ClientCards items={items} />
          ) : (
            <div className="rounded-[3px] border border-border bg-surface p-10 text-center md:p-14">
              <h2 className="display text-2xl md:text-3xl">{clientsPage.emptyHeading}</h2>
              <p className="mx-auto mt-3 max-w-[52ch] text-base leading-relaxed text-muted-foreground">{clientsPage.emptyText}</p>
              <Link
                href="/contact"
                className="label mt-6 inline-flex h-11 items-center border border-foreground px-5 text-foreground transition-colors hover:bg-foreground hover:text-background"
              >
                {clientsPage.emptyCta}
              </Link>
            </div>
          )}
        </div>
      </section>

      <Cta />
    </>
  );
}
