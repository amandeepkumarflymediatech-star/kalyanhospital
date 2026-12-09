import type { MetadataRoute } from "next";
import { getSitemapEntries } from "@/lib/site-data";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = await getSitemapEntries();

  return entries.map((entry) => ({
    url: entry.loc,
    lastModified: entry.lastmod || undefined,
    changeFrequency:
      (entry.changefreq as MetadataRoute.Sitemap[number]["changeFrequency"]) ||
      "weekly",
    priority: entry.priority ? Number(entry.priority) : 0.8,
  }));
}
