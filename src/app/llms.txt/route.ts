import { NextResponse } from "next/server";
import { engagements, hero, industries, services, site, technologies } from "@/content/site";
import { serviceHref, servicesInGroup } from "@/content/services";
import { readServices } from "@/lib/content";
import { siteUrl } from "@/lib/seo";

const CAREERS_PORTAL = "https://careers.sysvelop.com";

export async function GET() {
  const base = siteUrl();
  const list = await readServices();
  const groups = services.groups
    .map((g) => ({ ...g, items: servicesInGroup(list, g.id) }))
    .filter((g) => g.items.length > 0);

  const lines: string[] = [
    `# ${site.name}`,
    "",
    `> ${site.tagline} ${site.descriptor}`,
    "",
    hero.regions,
    "",
    `- Website: ${base}`,
    `- Careers: ${CAREERS_PORTAL}`,
    `- Google Business Profile: ${site.googleBusinessProfile}`,
    `- Email: ${site.contactEmail}`,
    `- Phone: ${site.phone.display}`,
    "",
    "## Core Pages",
    "",
    `- [Home](${base}/): Overview of ${site.name}, capabilities, industries, and engagements.`,
    `- [Services](${base}/services): Websites, web apps, mobile apps, UI/UX design, AI automation, and SEO.`,
    `- [Clients](${base}/clients): Businesses that work with ${site.name}.`,
    `- [Contact](${base}/contact): Start a project enquiry.`,
    `- [Workplace Policy](${base}/workplace-policy): Workplace standards and policy.`,
    `- [Careers Portal](${CAREERS_PORTAL}): Live remote job and internship openings.`,
    "",
    "## Services",
    "",
  ];

  for (const group of groups) {
    lines.push(`### ${group.title}`);
    lines.push(group.line);
    lines.push("");
    for (const item of group.items) {
      const summary = item.summary ? `: ${item.summary}` : "";
      lines.push(`- [${item.name}](${base}${serviceHref(item.slug)})${summary}`);
    }
    lines.push("");
  }

  lines.push("## Industries", "");
  for (const item of industries.items) {
    lines.push(`- ${item.name}: ${item.text}`);
  }
  lines.push("");

  lines.push("## Engagements", "");
  for (const item of engagements.items) {
    lines.push(`- ${item.name}: ${item.text} (Best for: ${item.bestFor})`);
  }
  lines.push("");

  lines.push("## Technologies", "");
  for (const group of technologies.groups) {
    lines.push(`- ${group.name}: ${group.items.join(", ")}`);
  }
  lines.push("");

  lines.push("## Careers", "");
  lines.push(`- [Open roles](${CAREERS_PORTAL}): Remote job and internship openings.`);
  lines.push(`- [Careers llms.txt](${CAREERS_PORTAL}/llms.txt): Machine-readable summary of live open roles.`);
  lines.push("");

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
