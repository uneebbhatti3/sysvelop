import Link from "next/link";
import { contactForm, cta, hero, site } from "@/content/site";
import { pageMetadata } from "@/lib/seo";
import { PageHero } from "@/components/shared/page-hero";
import { ContactForm } from "@/components/shared/contact-form";
import { SocialIcon } from "@/components/shared/social-icon";
import { Reveal } from "@/components/motion/reveal";

export const metadata = pageMetadata({
  title: "Contact",
  description: "Tell Sysvelop what you need. Websites, apps, and AI automation for growing businesses.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <>
      <PageHero
        crumbs={[{ label: "Home", href: "/" }, { label: "Contact" }]}
        eyebrow="Contact"
        title={cta.heading}
        tail={3}
        intro={cta.text}
      />

      <section id="contact" aria-labelledby="contact-form-heading" className="theme-ink py-20 md:py-28">
        <div className="container-x">
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-8">
            <Reveal className="flex flex-col gap-6 lg:col-span-4">
              <div>
                <p className="label text-signal-text">Direct</p>
                <div className="mt-4 flex flex-col gap-3">
                  {site.contactEmail ? (
                    <Link href={`mailto:${site.contactEmail}`} className="text-lg font-medium text-foreground underline underline-offset-4">
                      {site.contactEmail}
                    </Link>
                  ) : null}
                  <Link href={site.phone.href} className="text-lg font-medium text-foreground underline underline-offset-4">
                    {site.phone.display}
                  </Link>
                </div>
              </div>

              <p className="max-w-[34ch] text-base leading-relaxed text-muted-foreground">{hero.regions}</p>

              {site.socials.length > 0 ? (
                <div>
                  <p className="label text-signal-text">Follow</p>
                  <ul className="mt-2 flex gap-2">
                    {site.socials.map((s) => (
                      <li key={s.href}>
                        <Link
                          href={s.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${site.name} on ${s.name}`}
                          className="-ml-2.5 inline-flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
                        >
                          <SocialIcon name={s.name} className="size-5" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Reveal>

            <Reveal delay={0.12} className="lg:col-span-7 lg:col-start-6">
              <h2 id="contact-form-heading" className="sr-only">
                {contactForm.heading}
              </h2>
              <ContactForm />
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
