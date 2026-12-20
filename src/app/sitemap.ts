import type { MetadataRoute } from "next";
import { serviceHref } from "@/content/services";
import { readServices } from "@/lib/content";
import { readOpenRoles } from "@/lib/careers";
import { siteUrl } from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const paths = [
    "/",
    "/services",
    "/clients",
    "/contact",
    "/careers",
    "/workplace-policy",
    ...(await readServices()).map((s) => serviceHref(s.slug)),
    ...(await readOpenRoles()).map((r) => `/careers/${r.slug}`),
  ];
  return paths.map((path) => ({ url: `${base}${path}` }));
}
