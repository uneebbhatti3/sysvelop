import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { clientsPage, clientsSection, type Client } from "@/content/clients";
import { readClients } from "@/lib/content";
import { SectionHeader } from "@/components/shared/section-header";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";

export function ClientCards({ items }: { items: Client[] }) {
  return (
    <Stagger
      as="ul"
      className={cn(
        "grid gap-5 md:grid-cols-2",
        items.length >= 3 && "lg:grid-cols-3",
      )}
    >
      {items.map((c) => (
        <StaggerItem
          as="li"
          lift
          key={c.id}
          className="flex min-w-0 flex-col justify-between gap-6 rounded-[3px] border border-border bg-surface p-7"
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
              {c.logo ? (
                <div className="flex h-12 max-w-[160px] items-center">
                  <Image
                    src={c.logo.src}
                    alt={c.logo.alt}
                    width={160}
                    height={48}
                    unoptimized
                    className="max-h-12 w-auto object-contain object-left"
                  />
                </div>
              ) : (
                <div className="flex size-11 shrink-0 items-center justify-center rounded-[3px] border border-border bg-background text-sm font-medium text-foreground">
                  {c.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              {c.industry ? (
                <span className="rounded-full border border-border px-2.5 py-1 text-[12px] text-muted-foreground">
                  {c.industry}
                </span>
              ) : null}
            </div>

            <div>
              <h3 className="display text-2xl break-words">{c.name}</h3>
              {c.services ? <p className="mt-1.5 text-sm text-signal-text break-words">{c.services}</p> : null}
            </div>

            {c.summary ? <p className="text-base leading-relaxed text-muted-foreground break-words">{c.summary}</p> : null}
          </div>

          {c.website ? (
            <div className="border-t border-border pt-4">
              <Link
                href={c.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm font-medium text-foreground transition-colors hover:text-signal-text"
              >
                {clientsPage.visitSite}
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          ) : null}
        </StaggerItem>
      ))}
    </Stagger>
  );
}

// Data-driven. Hidden on the homepage while no clients are published.
export async function Clients({ limit = 6 }: { limit?: number }) {
  const all = await readClients();
  if (all.length === 0) return null;
  const items = all.slice(0, limit);

  return (
    <section id="clients" aria-labelledby="clients-heading" className="border-t border-border py-24 md:py-32">
      <div className="container-x">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <SectionHeader id="clients-heading" eyebrow={clientsSection.eyebrow} heading={clientsSection.heading} />
          <Link
            href="/clients"
            className="label inline-flex min-h-11 shrink-0 items-center gap-1.5 text-foreground transition-colors hover:text-signal-text"
          >
            {clientsSection.viewAll}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-12 md:mt-16">
          <ClientCards items={items} />
        </div>
      </div>
    </section>
  );
}
