import type { MetadataRoute } from "next";
import { serviceHref } from "@/content/services";
import { readServices } from "@/lib/content";
import { siteUrl } from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const serviceList = await readServices();

  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/services`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/clients`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/contact`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/workplace-policy`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${base}/llms.txt`, changeFrequency: "weekly", priority: 0.5 },
    ...serviceList.map((s) => ({
      url: `${base}${serviceHref(s.slug)}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
