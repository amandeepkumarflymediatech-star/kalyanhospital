import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import type { Metadata } from "next";
import type { RowDataPacket } from "mysql2/promise";
import { dbExecute, dbQuery, ensureSchemaUpgrades, isMysqlConfigured } from "@/lib/db";

const DATA_DIR = path.join(process.cwd(), "migration-data");

export interface PageIndexEntry {
  slug: string;
  route: string;
  url: string;
  finalUrl: string;
  status: number;
  inSitemap: boolean;
  isBlog?: boolean;
  isCustom?: boolean;
  category?: string | null;
  excerpt?: string | null;
  featuredImage?: string | null;
  authorName?: string | null;
  publishedAt?: string | null;
  lastmod: string | null;
  priority: string | null;
  title: string | null;
  description: string | null;
  canonical: string | null;
  h1: string | null;
  jsonLdTypes: string[];
  wordCount: number;
  viewCount?: number;
  imageCount: number;
  videoCount: number;
  iframeCount: number;
  documentCount: number;
  dataFile: string;
  rawHtmlFile: string;
}

export interface PageRecord {
  url: string;
  finalUrl: string;
  slug: string;
  route: string;
  status: number;
  redirected: boolean;
  isBlog?: boolean;
  isCustom?: boolean;
  category?: string | null;
  excerpt?: string | null;
  featuredImage?: string | null;
  authorName?: string | null;
  publishedAt?: string | null;
  viewCount?: number;
  sitemap: {
    inSitemap: boolean;
    lastmod: string | null;
    changefreq: string | null;
    priority: string | null;
  };
  seo: {
    title: string | null;
    description: string | null;
    keywords: string | null;
    robots: string | null;
    canonical: string | null;
    openGraph: Record<string, string | string[]>;
    twitter: Record<string, string>;
    otherMeta: Array<{
      name: string | null;
      property: string | null;
      httpEquiv: string | null;
      content: string;
    }>;
    jsonLd: Array<Record<string, unknown>>;
  };
  content: {
    h1: string[];
    headings: Array<{ tag: string; text: string }>;
    breadcrumbs: Array<{ text: string; href: string | null }>;
    cleanText: string;
    wordCount: number;
    bodyHtml?: string;
    mainHtml: string;
    internalLinks: string[];
    externalLinks: Array<{ href: string; text: string }>;
  };
  pageAssets: {
    stylesheets: string[];
    scripts: string[];
  };
}

export interface SiteGlobals {
  extractedFrom?: string;
  headerHtml: string;
  footerHtml: string;
  mobileStickyFooterHtml: string;
  customHeadScripts: string;
  customFooterScripts: string;
  robotsTxt: string;
  llmsTxt: string;
  turnstileSiteKey: string;
  turnstileSecretKey: string;
  navLinks: Array<{ text: string; href: string }>;
  footerLinks: Array<{ text: string; href: string }>;
  hospitalJsonLd: Array<Record<string, unknown>>;
}

export const DEFAULT_ROBOTS_TXT = [
  "User-agent: *",
  "Allow: /",
  "Disallow: /admin/",
  "Disallow: /api/",
  "Disallow: /database/",
  "Disallow: /includes/",
  "",
  "Sitemap: https://kalyanhospital.com/sitemap.xml",
].join("\n");

export interface SitemapEntryItem {
  loc: string;
  lastmod: string | null;
  changefreq: string | null;
  priority: string | null;
}

export interface CustomBlogSummary {
  slug: string;
  route: string;
  title: string;
  category: string;
  excerpt: string;
  featuredImage: string;
  authorName: string;
  publishedAt: string;
  viewCount: number;
}

export type SeoInventoryEntry = {
  slug: string;
  status: number;
  inSitemap: boolean;
  lastmod: string | null;
  priority: string | null;
  title: string | null;
  description: string | null;
  keywords: string | null;
  robots: string | null;
  canonical: string | null;
  openGraph: Record<string, string | string[]>;
  twitter: Record<string, string>;
  jsonLd: Array<Record<string, unknown>>;
  h1: string[];
};

export type SeoInventory = Record<string, SeoInventoryEntry>;

function parseJsonCol<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

let cachedFallbackIndex: { pages: PageIndexEntry[] } | null = null;
let cachedFallbackRouteMap: Map<string, PageIndexEntry> | null = null;
let cachedFallbackSeo: SeoInventory | null = null;
let cachedFallbackGlobals: SiteGlobals | null = null;
const fallbackPageCache = new Map<string, PageRecord>();

const TTL_MS = 60_000;
interface TimedEntry<T> {
  value: T;
  expiresAt: number;
}
let cachedGlobalsLive: TimedEntry<SiteGlobals> | null = null;
const cachedPagesLive = new Map<string, TimedEntry<PageRecord | null>>();
let cachedCustomBlogsLive: TimedEntry<CustomBlogSummary[]> | null = null;
const webpExistsCache = new Map<string, boolean>();
const imageDimsCache = new Map<string, { width: number; height: number } | null>();

function readLocalImageDimensions(src: string): { width: number; height: number } | null {
  if (!src.startsWith("/")) return null;
  const cleanSrc = src.split("?")[0];
  if (imageDimsCache.has(cleanSrc)) {
    return imageDimsCache.get(cleanSrc)!;
  }

  const filePath = path.join(process.cwd(), "public", cleanSrc.replace(/^\/+/, ""));
  let dims: { width: number; height: number } | null = null;
  try {
    if (fs.existsSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase();
      if (ext === ".svg") {
        const txt = fs.readFileSync(filePath, "utf8").slice(0, 600);
        const w = txt.match(/\bwidth=["']([\d.]+)/i);
        const h = txt.match(/\bheight=["']([\d.]+)/i);
        if (w && h) {
          dims = { width: Math.round(Number(w[1])), height: Math.round(Number(h[1])) };
        } else {
          const vb = txt.match(
            /viewBox=["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)/i
          );
          if (vb) {
            dims = { width: Math.round(Number(vb[1])), height: Math.round(Number(vb[2])) };
          }
        }
      } else {
        const buf = fs.readFileSync(filePath);
        if (ext === ".webp" && buf.length >= 30) {
          const chunk = buf.toString("ascii", 12, 16);
          if (chunk === "VP8X") {
            dims = {
              width: 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)),
              height: 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16)),
            };
          } else if (chunk === "VP8 ") {
            dims = {
              width: buf.readUInt16LE(26) & 0x3fff,
              height: buf.readUInt16LE(28) & 0x3fff,
            };
          } else if (chunk === "VP8L") {
            const b = buf.readUInt32LE(21);
            dims = {
              width: (b & 0x3fff) + 1,
              height: ((b >> 14) & 0x3fff) + 1,
            };
          }
        } else if (ext === ".png" && buf.length >= 24) {
          dims = { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
        } else if ((ext === ".jpg" || ext === ".jpeg") && buf.length >= 4) {
          let i = 2;
          while (i + 9 < buf.length) {
            if (buf[i] !== 0xff) {
              i++;
              continue;
            }
            const marker = buf[i + 1];
            const segLen = buf.readUInt16BE(i + 2);
            if (
              marker === 0xc0 ||
              marker === 0xc1 ||
              marker === 0xc2
            ) {
              dims = {
                height: buf.readUInt16BE(i + 5),
                width: buf.readUInt16BE(i + 7),
              };
              break;
            }
            i += 2 + segLen;
          }
        }
      }
    }
  } catch {
    dims = null;
  }

  imageDimsCache.set(cleanSrc, dims);
  return dims;
}

declare global {
  var __kalyanCacheEpoch: number | undefined;
}

export function getCacheEpoch(): number {
  return globalThis.__kalyanCacheEpoch || 0;
}

export function invalidateLocalDataCache(): void {
  cachedFallbackIndex = null;
  cachedFallbackRouteMap = null;
  cachedFallbackSeo = null;
  cachedFallbackGlobals = null;
  fallbackPageCache.clear();
  cachedGlobalsLive = null;
  cachedPagesLive.clear();
  cachedCustomBlogsLive = null;
  globalThis.__kalyanCacheEpoch = (globalThis.__kalyanCacheEpoch || 0) + 1;
}

export function getFallbackIndex(): PageIndexEntry[] {
  if (!cachedFallbackIndex) {
    cachedFallbackIndex = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, "index.json"), "utf8")
    ) as { pages: PageIndexEntry[] };
  }
  return cachedFallbackIndex.pages;
}

function getFallbackRouteMap(): Map<string, PageIndexEntry> {
  if (!cachedFallbackRouteMap) {
    cachedFallbackRouteMap = new Map();
    for (const entry of getFallbackIndex()) {
      cachedFallbackRouteMap.set(entry.route, entry);
    }
  }
  return cachedFallbackRouteMap;
}

function getFallbackSeoInventory(): SeoInventory {
  if (!cachedFallbackSeo) {
    cachedFallbackSeo = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, "seo-inventory.json"), "utf8")
    ) as SeoInventory;
  }
  return cachedFallbackSeo;
}

export function normalizeRoute(
  pathname: string,
  searchParams?: Record<string, string | string[] | undefined>
): string {
  let cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (cleanPath !== "/" && !cleanPath.endsWith("/")) {
    cleanPath += "/";
  }

  if (searchParams) {
    const sp = new URLSearchParams();
    const keys = Object.keys(searchParams).sort((a, b) => {
      if (a === "p") return -1;
      if (b === "p") return 1;
      return a.localeCompare(b);
    });
    for (const k of keys) {
      if (k === "s") continue; // Search query handled dynamically on /blog/
      const val = searchParams[k];
      if (typeof val === "string" && val.length > 0) {
        sp.set(k, val);
      } else if (Array.isArray(val) && val[0]) {
        sp.set(k, val[0]);
      }
    }
    const qs = sp.toString();
    if (qs) {
      return `${cleanPath}?${qs}`;
    }
  }
  return cleanPath;
}

async function loadSiteGlobalsUncached(): Promise<SiteGlobals> {
  if (cachedGlobalsLive && cachedGlobalsLive.expiresAt > Date.now()) {
    return cachedGlobalsLive.value;
  }

  if (isMysqlConfigured()) {
    try {
      await ensureSchemaUpgrades();
      interface GlobalsRow extends RowDataPacket {
        header_html: string;
        footer_html: string;
        mobile_sticky_footer_html: string;
        custom_head_scripts: string | null;
        custom_footer_scripts: string | null;
        robots_txt: string | null;
        llms_txt: string | null;
        turnstile_site_key: string | null;
        turnstile_secret_key: string | null;
        hospital_json_ld: unknown;
        nav_links_json: unknown;
        footer_links_json: unknown;
      }
      const rows = await dbQuery<GlobalsRow[]>(
        "SELECT header_html, footer_html, mobile_sticky_footer_html, custom_head_scripts, custom_footer_scripts, robots_txt, llms_txt, turnstile_site_key, turnstile_secret_key, hospital_json_ld, nav_links_json, footer_links_json FROM site_globals WHERE id = 1 LIMIT 1"
      );
      if (rows.length > 0) {
        const r = rows[0];
        const value: SiteGlobals = {
          headerHtml: r.header_html,
          footerHtml: r.footer_html,
          mobileStickyFooterHtml: r.mobile_sticky_footer_html,
          customHeadScripts: r.custom_head_scripts || "",
          customFooterScripts: r.custom_footer_scripts || "",
          robotsTxt: r.robots_txt || "",
          llmsTxt: r.llms_txt || "",
          turnstileSiteKey: r.turnstile_site_key || "",
          turnstileSecretKey: r.turnstile_secret_key || "",
          hospitalJsonLd: parseJsonCol(r.hospital_json_ld, []),
          navLinks: parseJsonCol(r.nav_links_json, []),
          footerLinks: parseJsonCol(r.footer_links_json, []),
        };
        cachedGlobalsLive = { value, expiresAt: Date.now() + TTL_MS };
        return value;
      }
    } catch (err) {
      console.warn(
        "[site-data] MySQL getSiteGlobals failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  if (!cachedFallbackGlobals) {
    const raw = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, "site-globals.json"), "utf8")
    ) as Partial<SiteGlobals>;
    cachedFallbackGlobals = {
      extractedFrom: raw.extractedFrom,
      headerHtml: raw.headerHtml || "",
      footerHtml: raw.footerHtml || "",
      mobileStickyFooterHtml: raw.mobileStickyFooterHtml || "",
      customHeadScripts: raw.customHeadScripts || "",
      customFooterScripts: raw.customFooterScripts || "",
      robotsTxt: raw.robotsTxt || "",
      llmsTxt: raw.llmsTxt || "",
      turnstileSiteKey: raw.turnstileSiteKey || "",
      turnstileSecretKey: raw.turnstileSecretKey || "",
      navLinks: raw.navLinks || [],
      footerLinks: raw.footerLinks || [],
      hospitalJsonLd: raw.hospitalJsonLd || [],
    };
  }
  cachedGlobalsLive = { value: cachedFallbackGlobals, expiresAt: Date.now() + TTL_MS };
  return cachedFallbackGlobals;
}

export const getSiteGlobals = cache(loadSiteGlobalsUncached);

async function loadPageByRouteUncached(route: string): Promise<PageRecord | null> {
  const cached = cachedPagesLive.get(route);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  if (isMysqlConfigured()) {
    try {
      await ensureSchemaUpgrades();
      interface PageRow extends RowDataPacket {
        slug: string;
        route: string;
        url: string;
        status: number;
        in_sitemap: number;
        is_blog: number;
        is_custom: number;
        category: string | null;
        excerpt: string | null;
        featured_image: string | null;
        author_name: string | null;
        published_at: string | null;
        lastmod: string | null;
        changefreq: string | null;
        priority: string | null;
        title: string | null;
        description: string | null;
        keywords: string | null;
        robots: string | null;
        canonical: string | null;
        open_graph_json: unknown;
        twitter_json: unknown;
        other_meta_json: unknown;
        json_ld_json: unknown;
        h1_json: unknown;
        headings_json: unknown;
        breadcrumbs_json: unknown;
        clean_text: string | null;
        word_count: number;
        view_count: number;
        body_html: string | null;
        main_html: string | null;
        stylesheets_json: unknown;
        scripts_json: unknown;
      }

      let rows = await dbQuery<PageRow[]>(
        "SELECT * FROM pages WHERE route = ? AND status < 400 LIMIT 1",
        [route]
      );
      if (rows.length === 0 && route.includes("?")) {
        rows = await dbQuery<PageRow[]>(
          "SELECT * FROM pages WHERE route = ? AND status < 400 LIMIT 1",
          [route.split("?")[0]]
        );
      }
      if (rows.length > 0) {
        const r = rows[0];
        const isBlogIndex = r.slug === "blog" || r.slug.startsWith("blog__");
        const rec: PageRecord = {
          url: r.url,
          finalUrl: r.url,
          slug: r.slug,
          route: r.route,
          status: r.status,
          redirected: false,
          isBlog: !isBlogIndex && Boolean(r.is_blog),
          isCustom: Boolean(r.is_custom),
          category: r.category,
          excerpt: r.excerpt,
          featuredImage: r.featured_image,
          authorName: r.author_name,
          publishedAt: r.published_at,
          viewCount: Number(r.view_count || 0),
          sitemap: {
            inSitemap: Boolean(r.in_sitemap),
            lastmod: r.lastmod,
            changefreq: r.changefreq,
            priority: r.priority,
          },
          seo: {
            title: r.title,
            description: r.description,
            keywords: r.keywords,
            robots: r.robots,
            canonical: r.canonical,
            openGraph: parseJsonCol(r.open_graph_json, {}),
            twitter: parseJsonCol(r.twitter_json, {}),
            otherMeta: parseJsonCol(r.other_meta_json, []),
            jsonLd: parseJsonCol(r.json_ld_json, []),
          },
          content: {
            h1: parseJsonCol(r.h1_json, []),
            headings: parseJsonCol(r.headings_json, []),
            breadcrumbs: parseJsonCol(r.breadcrumbs_json, []),
            cleanText: r.clean_text || "",
            wordCount: r.word_count || 0,
            bodyHtml: r.body_html || undefined,
            mainHtml: r.main_html || "",
            internalLinks: [],
            externalLinks: [],
          },
          pageAssets: {
            stylesheets: parseJsonCol(r.stylesheets_json, []),
            scripts: parseJsonCol(r.scripts_json, []),
          },
        };
        cachedPagesLive.set(route, { value: rec, expiresAt: Date.now() + TTL_MS });
        return rec;
      }
      cachedPagesLive.set(route, { value: null, expiresAt: Date.now() + TTL_MS });
      return null;
    } catch (err) {
      console.warn(
        "[site-data] MySQL getPageByRoute failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  const map = getFallbackRouteMap();
  let entry = map.get(route);
  if (!entry && route.includes("?")) {
    entry = map.get(route.split("?")[0]);
  }
  if (!entry || entry.status >= 400) {
    cachedPagesLive.set(route, { value: null, expiresAt: Date.now() + TTL_MS });
    return null;
  }

  if (fallbackPageCache.has(entry.slug)) {
    const cachedPage = fallbackPageCache.get(entry.slug)!;
    cachedPagesLive.set(route, { value: cachedPage, expiresAt: Date.now() + TTL_MS });
    return cachedPage;
  }

  const filePath = path.join(DATA_DIR, entry.dataFile);
  if (!fs.existsSync(filePath)) return null;
  const page = JSON.parse(fs.readFileSync(filePath, "utf8")) as PageRecord;
  const isBlogIndex = entry.slug === "blog" || entry.slug.startsWith("blog__");
  const inferredIsBlog =
    !isBlogIndex &&
    (Boolean(page.isBlog) ||
      Boolean(entry.isBlog) ||
      Boolean(entry.jsonLdTypes?.includes("MedicalWebPage")) ||
      (page.content?.breadcrumbs || []).some((b) => b.href === "/blog/"));
  const mViews = (page.content?.mainHtml || "").match(/<span>\s*(\d+)\s*views\s*<\/span>/i);
  const viewCount = page.viewCount ?? entry.viewCount ?? (mViews ? Number(mViews[1]) : 0);
  const enriched: PageRecord = {
    ...page,
    isBlog: inferredIsBlog,
    viewCount,
  };
  fallbackPageCache.set(entry.slug, enriched);
  cachedPagesLive.set(route, { value: enriched, expiresAt: Date.now() + TTL_MS });
  return enriched;
}

export const getPageByRoute = cache(loadPageByRouteUncached);

export async function getCustomBlogs(): Promise<CustomBlogSummary[]> {
  if (isMysqlConfigured()) {
    try {
      await ensureSchemaUpgrades();
      interface BlogRow extends RowDataPacket {
        slug: string;
        route: string;
        title: string | null;
        h1_json: unknown;
        category: string | null;
        excerpt: string | null;
        description: string | null;
        featured_image: string | null;
        author_name: string | null;
        published_at: string | null;
        view_count: number;
      }
      const rows = await dbQuery<BlogRow[]>(
        "SELECT slug, route, title, h1_json, category, excerpt, description, featured_image, author_name, published_at, view_count FROM pages WHERE status = 200 AND is_blog = 1 AND is_custom = 1 ORDER BY id DESC"
      );
      return rows.map((r) => {
        const h1Arr = parseJsonCol<string[]>(r.h1_json, []);
        return {
          slug: r.slug,
          route: r.route,
          title: h1Arr[0] || r.title || r.slug,
          category: r.category || "Orthopedics",
          excerpt: r.excerpt || r.description || "",
          featuredImage: r.featured_image || "/assets/images/logo/kalyan-logo.png",
          authorName: r.author_name || "Dr. Rajinder Singh",
          publishedAt: r.published_at || new Date().toISOString().slice(0, 10),
          viewCount: Number(r.view_count || 0),
        };
      });
    } catch (err) {
      console.warn(
        "[site-data] MySQL getCustomBlogs failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  return getFallbackIndex()
    .filter((p) => p.status === 200 && p.isBlog && p.isCustom)
    .reverse()
    .map((p) => ({
      slug: p.slug,
      route: p.route,
      title: p.h1 || p.title || p.slug,
      category: p.category || "Orthopedics",
      excerpt: p.excerpt || p.description || "",
      featuredImage: p.featuredImage || "/assets/images/logo/kalyan-logo.png",
      authorName: p.authorName || "Dr. Rajinder Singh",
      publishedAt: p.publishedAt || p.lastmod || new Date().toISOString().slice(0, 10),
      viewCount: Number(p.viewCount || 0),
    }));
}

export async function incrementBlogViewCount(slug: string): Promise<number | null> {
  const cleanSlug = slug.replace(/[^a-zA-Z0-9._-]/g, "");
  if (!cleanSlug) return null;

  if (isMysqlConfigured()) {
    try {
      await ensureSchemaUpgrades();
      await dbExecute(
        "UPDATE pages SET view_count = view_count + 1 WHERE slug = ? AND is_blog = 1",
        [cleanSlug]
      );
      interface ViewRow extends RowDataPacket {
        view_count: number;
      }
      const rows = await dbQuery<ViewRow[]>(
        "SELECT view_count FROM pages WHERE slug = ? LIMIT 1",
        [cleanSlug]
      );
      return rows.length ? Number(rows[0].view_count) : null;
    } catch (err) {
      console.warn(
        "[site-data] MySQL incrementBlogViewCount failed:",
        (err as Error).message
      );
    }
  }

  const idxPath = path.join(DATA_DIR, "index.json");
  const idx = JSON.parse(fs.readFileSync(idxPath, "utf8")) as {
    pages: PageIndexEntry[];
    totalPages: number;
  };
  const pos = idx.pages.findIndex((p) => p.slug === cleanSlug);
  if (pos === -1) return null;

  const entry = idx.pages[pos];
  const pagePath = path.join(DATA_DIR, entry.dataFile);
  if (!fs.existsSync(pagePath)) return null;

  const page = JSON.parse(fs.readFileSync(pagePath, "utf8")) as PageRecord;
  const mViews = (page.content?.mainHtml || "").match(/<span>\s*(\d+)\s*views\s*<\/span>/i);
  const baseViews =
    page.viewCount ?? entry.viewCount ?? (mViews ? Number(mViews[1]) : 0);
  const nextViews = Number(baseViews) + 1;

  page.viewCount = nextViews;
  idx.pages[pos].viewCount = nextViews;

  fs.writeFileSync(pagePath, JSON.stringify(page, null, 2), "utf8");
  fs.writeFileSync(idxPath, JSON.stringify(idx, null, 2), "utf8");
  invalidateLocalDataCache();
  return nextViews;
}

export async function getStaticSlugParams(): Promise<Array<{ slug: string[] }>> {
  let routes: string[] = [];

  if (isMysqlConfigured()) {
    try {
      await ensureSchemaUpgrades();
      interface RouteRow extends RowDataPacket {
        route: string;
      }
      const rows = await dbQuery<RouteRow[]>(
        "SELECT route FROM pages WHERE status = 200 AND route NOT LIKE '%?%' AND route NOT IN ('/', '/blog/', '/video-gallery/')"
      );
      if (rows.length > 0) {
        routes = rows.map((r) => r.route);
      }
    } catch (err) {
      console.warn(
        "[site-data] MySQL getStaticSlugParams failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  if (routes.length === 0) {
    routes = getFallbackIndex()
      .filter(
        (p) =>
          p.status === 200 &&
          !p.route.includes("?") &&
          p.route !== "/" &&
          p.route !== "/blog/" &&
          p.route !== "/video-gallery/"
      )
      .map((p) => p.route);
  }

  const seen = new Set<string>();
  const params: Array<{ slug: string[] }> = [];
  for (const r of routes) {
    const segments = r.split("/").filter(Boolean);
    if (!segments.length) continue;
    const key = segments.join("/");
    if (seen.has(key)) continue;
    seen.add(key);
    params.push({ slug: segments });
  }
  return params;
}

export async function getSitemapEntries(): Promise<SitemapEntryItem[]> {
  if (isMysqlConfigured()) {
    try {
      await ensureSchemaUpgrades();
      interface SmRow extends RowDataPacket {
        url: string;
        lastmod: string | null;
        changefreq: string | null;
        priority: string | null;
      }
      const rows = await dbQuery<SmRow[]>(
        "SELECT url, lastmod, changefreq, priority FROM pages WHERE status = 200 AND in_sitemap = 1 ORDER BY id ASC"
      );
      if (rows.length > 0) {
        return rows.map((r) => ({
          loc: r.url,
          lastmod: r.lastmod,
          changefreq: r.changefreq,
          priority: r.priority,
        }));
      }
    } catch (err) {
      console.warn(
        "[site-data] MySQL getSitemapEntries failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  const fallback = getFallbackIndex().filter((p) => p.status === 200 && p.inSitemap);
  return fallback.map((p) => ({
    loc: p.url,
    lastmod: p.lastmod,
    changefreq: "weekly",
    priority: p.priority,
  }));
}

export function rewriteLocalUrls(html: string): string {
  if (!html) return "";
  return html
    .replace(
      /https?:\/\/(?:www\.)?(?:kalyanhospital\.com|kalyan\.codetest\.store)\//gi,
      "/"
    )
    .replace(
      /https?:\/\/(?:www\.)?(?:kalyanhospital\.com|kalyan\.codetest\.store)(?=["'\s>])/gi,
      "/"
    );
}

function resolveWebpAssetPath(src: string): string {
  if (!src.startsWith("/assets/images/")) return src;
  const cleanSrc = src.split("?")[0];
  const webpRel = cleanSrc.replace(/\.(png|jpe?g)$/i, ".webp");
  if (webpRel === cleanSrc) return src;

  let exists = webpExistsCache.get(webpRel);
  if (exists === undefined) {
    exists = fs.existsSync(path.join(process.cwd(), "public", webpRel.replace(/^\/+/, "")));
    webpExistsCache.set(webpRel, exists);
  }
  return exists ? webpRel : src;
}

export function optimizeHtmlImages(
  html: string,
  options?: { lazyBelowFold?: boolean }
): string {
  if (!html) return "";
  const lazyBelowFold = Boolean(options?.lazyBelowFold);

  return html.replace(/<img\b([^>]*)>/gi, (_full, attrs: string) => {
    let resolvedSrc = "";
    let nextAttrs = attrs.replace(
      /\bsrc=(["'])(\/[^"']+)\1/i,
      (_m, quote: string, srcVal: string) => {
        resolvedSrc = srcVal.startsWith("/assets/images/")
          ? resolveWebpAssetPath(srcVal)
          : srcVal;
        return `src=${quote}${resolvedSrc}${quote}`;
      }
    );

    if (
      resolvedSrc &&
      (!/\bwidth=/i.test(nextAttrs) || !/\bheight=/i.test(nextAttrs))
    ) {
      const dims = readLocalImageDimensions(resolvedSrc);
      if (dims && dims.width > 0 && dims.height > 0) {
        if (!/\bwidth=/i.test(nextAttrs)) nextAttrs += ` width="${dims.width}"`;
        if (!/\bheight=/i.test(nextAttrs)) nextAttrs += ` height="${dims.height}"`;
      }
    }

    if (!/\bdecoding=/i.test(nextAttrs)) {
      nextAttrs += /\bfetchpriority=["']high["']/i.test(nextAttrs)
        ? ' decoding="sync"'
        : ' decoding="async"';
    }

    if (
      lazyBelowFold &&
      !/\bloading=/i.test(nextAttrs) &&
      !/\bfetchpriority=["']high["']/i.test(nextAttrs) &&
      !/id=["']homeModalImg["']/i.test(nextAttrs)
    ) {
      nextAttrs += ' loading="lazy"';
    }

    return `<img${nextAttrs}>`;
  });
}

/**
 * Normalizes known structural glitches in migrated/DB page HTML:
 * 1. Strips accidental embedded footer / sticky-action blocks (prevents double footer).
 * 2. Fixes premature </section></div> before Section 3 on Hi-Tech Lab page.
 * 3. Fills empty clock metric card & Zee TV image box on Robotic Knee pages.
 */
export function sanitizeMigratedMainHtml(html: string): string {
  if (!html) return "";
  let out = html.replace(/\/Back-Pain-Causes-Diagnosis\b/g, "/back-pain-causes-diagnosis");

  // 1. Strip any accidental duplicate footer / sticky-left / mobile-sticky block embedded inside mainHtml
  const dupFooterIdx = out.search(
    /(?:<\/main>\s*<!--\s*\/\.site-main\s*-->\s*)?(?:<!--\s*FOOTER\s*-->\s*)?<footer\b[^>]*class="[^"]*site-footer[^"]*"/i
  );
  if (dupFooterIdx !== -1) {
    out = out.slice(0, dupFooterIdx).trimEnd();
  }
  const strayStickyIdx = out.search(
    /<!--[^>]*Sticky Left Actions[^>]*-->|<aside\b[^>]*class="[^"]*sticky-left-actions[^"]*"/i
  );
  if (strayStickyIdx !== -1) {
    out = out.slice(0, strayStickyIdx).trimEnd();
  }
  out = out.replace(/<\/main>\s*<!--\s*\/\.site-main\s*-->\s*$/i, "");

  // 2. Fix premature container </div> closure before Section 3 on Hi-Tech Laboratory page
  if (
    out.includes("Why is Having a Hi-Tech Lab and Diagnostic Centre Important?") &&
    /<\/section>\s*<\/div>\s*(?:\r?\n\s*)*<!--\s*SECTION 3:/i.test(out)
  ) {
    out = out.replace(
      /(<\/section>)\s*<\/div>(\s*(?:\r?\n\s*)*<!--\s*SECTION 3:)/i,
      "$1$2"
    );
    out = out.replace(/(<\/section>\s*)\r?\n(\s*<\/main>)/i, "$1\n    </div>\n$2");
  }

  // 3. Fix empty clock metric card on Knee Replacement / Robotic Knee Surgery pages
  out = out.replace(
    /(<path[^>]*d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"[^>]*><\/path>\s*<\/svg>\s*<\/div>)\s*(<\/div>)/i,
    '$1\n                        <div class="font-title font-normal text-sm sm:text-base leading-snug">\n                            Quick recovery &amp; early walking within 24 hours\n                        </div>\n                    $2'
  );

  // 4. Fix empty Zee TV dark showcase card on Knee Replacement / Robotic Knee Surgery pages
  out = out.replace(
    /(<div class="card-3d-tilt relative rounded-3xl overflow-hidden shadow-xl border border-slate-200 bg-slate-950 group">)\s*(<div class="absolute bottom-3 left-6 text-white)/i,
    '$1\n    <img src="/assets/images/hero-award-proud-moment.png" alt="Dr. Rajinder Singh Honoured at Zee TV Health Conclave" class="w-full max-h-[420px] object-contain mx-auto py-4" />\n    <div class="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent pointer-events-none"></div>\n    $2'
  );

  // 5. Avoid invalid <main> nested inside <main class="site-main"> and balance extra <main> opens
  const mainOpens = (out.match(/<main\b/gi) || []).length;
  const mainCloses = (out.match(/<\/main>/gi) || []).length;
  out = out.replace(/<(\/?)main\b/gi, "<$1div");
  if (mainOpens > mainCloses) {
    out += "</div>".repeat(mainOpens - mainCloses);
  }

  // 6. Fix YouTube Error 153 ("Video player configuration error"):
  // Ensure YouTube embed iframes and #publicVideoIframe send a valid Referer header
  // via referrerpolicy="strict-origin-when-cross-origin" and avoid empty src="" reloads.
  out = out.replace(/<iframe\b([^>]*)>/gi, (full, attrs: string) => {
    const isYtOrModal =
      /youtube(?:-nocookie)?\.com\/embed/i.test(attrs) ||
      /id=["']publicVideoIframe["']/i.test(attrs);
    if (!isYtOrModal) return full;

    let nextAttrs = attrs.replace(/\sreferrerpolicy=["'][^"']*["']/gi, "");
    if (/id=["']publicVideoIframe["']/i.test(nextAttrs)) {
      nextAttrs = nextAttrs.replace(/\ssrc=["']\s*["']/gi, ' src="about:blank"');
    }
    if (!/\sallow=/i.test(nextAttrs)) {
      nextAttrs +=
        ' allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"';
    }
    return `<iframe${nextAttrs} referrerpolicy="strict-origin-when-cross-origin">`;
  });

  if (out.includes("publicVideoIframe")) {
    out = out.replace(
      /document\.getElementById\('publicVideoIframe'\)\.src\s*=\s*'';/g,
      "document.getElementById('publicVideoIframe').src = 'about:blank';"
    );
    out = out.replace(
      /document\.getElementById\('publicVideoIframe'\)\.src\s*=\s*'https:\/\/www\.youtube\.com\/embed\/'\s*\+\s*ytId\s*\+\s*'\?autoplay=1&rel=0';/g,
      "var f=document.getElementById('publicVideoIframe');f.referrerPolicy='strict-origin-when-cross-origin';f.src='https://www.youtube.com/embed/'+ytId+'?autoplay=1&rel=0';"
    );
  }

  return optimizeHtmlImages(out, { lazyBelowFold: true });
}

function firstString(val: string | string[] | undefined): string | undefined {
  if (typeof val === "string") return val;
  if (Array.isArray(val) && val.length > 0) return val[0];
  return undefined;
}

function toLocalOrUrl(src: string | undefined): string | undefined {
  if (!src) return undefined;
  return src.replace(
    /^https?:\/\/(?:www\.)?(?:kalyanhospital\.com|kalyan\.codetest\.store)\//i,
    "/"
  );
}

export async function buildNextMetadata(route: string): Promise<Metadata> {
  let seo: SeoInventoryEntry | undefined;

  if (isMysqlConfigured()) {
    try {
      await ensureSchemaUpgrades();
      interface SeoRow extends RowDataPacket {
        slug: string;
        status: number;
        in_sitemap: number;
        lastmod: string | null;
        priority: string | null;
        title: string | null;
        description: string | null;
        keywords: string | null;
        robots: string | null;
        canonical: string | null;
        open_graph_json: unknown;
        twitter_json: unknown;
        json_ld_json: unknown;
        h1_json: unknown;
      }
      let rows = await dbQuery<SeoRow[]>(
        "SELECT slug, status, in_sitemap, lastmod, priority, title, description, keywords, robots, canonical, open_graph_json, twitter_json, json_ld_json, h1_json FROM pages WHERE route = ? LIMIT 1",
        [route]
      );
      if (rows.length === 0 && route.includes("?")) {
        rows = await dbQuery<SeoRow[]>(
          "SELECT slug, status, in_sitemap, lastmod, priority, title, description, keywords, robots, canonical, open_graph_json, twitter_json, json_ld_json, h1_json FROM pages WHERE route = ? LIMIT 1",
          [route.split("?")[0]]
        );
      }
      if (rows.length > 0) {
        const r = rows[0];
        seo = {
          slug: r.slug,
          status: r.status,
          inSitemap: Boolean(r.in_sitemap),
          lastmod: r.lastmod,
          priority: r.priority,
          title: r.title,
          description: r.description,
          keywords: r.keywords,
          robots: r.robots,
          canonical: r.canonical,
          openGraph: parseJsonCol(r.open_graph_json, {}),
          twitter: parseJsonCol(r.twitter_json, {}),
          jsonLd: parseJsonCol(r.json_ld_json, []),
          h1: parseJsonCol(r.h1_json, []),
        };
      }
    } catch (err) {
      console.warn(
        "[site-data] MySQL buildNextMetadata failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  if (!seo) {
    const seoMap = getFallbackSeoInventory();
    seo = seoMap[route] || seoMap[route.split("?")[0]];
  }

  if (!seo) {
    return {
      title: "Page Not Found | Kalyan Hospital Ludhiana",
      robots: { index: false, follow: true },
    };
  }

  const title = seo.title || "Kalyan Hospital Ludhiana";
  const description = seo.description || undefined;
  const ogTitle = firstString(seo.openGraph?.title) || title;
  const ogDescription = firstString(seo.openGraph?.description) || description;
  const ogImage = toLocalOrUrl(firstString(seo.openGraph?.image));
  const ogTypeRaw = firstString(seo.openGraph?.type);
  const ogType = ogTypeRaw === "article" ? "article" : "website";

  const twTitle = seo.twitter?.title || title;
  const twDesc = seo.twitter?.description || description;
  const twImage = toLocalOrUrl(seo.twitter?.image) || ogImage;

  const robotsStr = (seo.robots || "index, follow").toLowerCase();
  const noindex = robotsStr.includes("noindex");
  const nofollow = robotsStr.includes("nofollow");

  return {
    title,
    description,
    keywords: seo.keywords || undefined,
    robots: {
      index: !noindex,
      follow: !nofollow,
    },
    alternates: seo.canonical
      ? {
          canonical: seo.canonical,
        }
      : undefined,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: firstString(seo.openGraph?.url) || seo.canonical || undefined,
      siteName: firstString(seo.openGraph?.site_name) || "Kalyan Hospital",
      locale: firstString(seo.openGraph?.locale) || "en_US",
      type: ogType,
      images: ogImage
        ? [
            {
              url: ogImage,
              alt: firstString(seo.openGraph?.["image:alt"]) || "Kalyan Hospital",
            },
          ]
        : undefined,
    },
    twitter: {
      card:
        seo.twitter?.card === "summary_large_image"
          ? "summary_large_image"
          : "summary",
      title: twTitle,
      description: twDesc,
      images: twImage ? [twImage] : undefined,
    },
  };
}

export async function getRobotsTxtContent(): Promise<string> {
  const globals = await getSiteGlobals();
  if (globals.robotsTxt && globals.robotsTxt.trim()) {
    return globals.robotsTxt;
  }
  return DEFAULT_ROBOTS_TXT;
}

export async function buildDynamicLlmsTxt(): Promise<string> {
  const origin = "https://kalyanhospital.com";

  interface LlmsPageItem {
    route: string;
    url: string;
    title: string;
    description: string;
    isBlog: boolean;
    isCustom: boolean;
  }

  let items: LlmsPageItem[] = [];

  if (isMysqlConfigured()) {
    try {
      await ensureSchemaUpgrades();
      interface LlmsRow extends RowDataPacket {
        route: string;
        url: string;
        title: string | null;
        description: string | null;
        is_blog: number;
        is_custom: number;
      }
      const rows = await dbQuery<LlmsRow[]>(
        `SELECT route, url, title, description, is_blog, is_custom
         FROM pages
         WHERE status = 200 AND in_sitemap = 1 AND route NOT LIKE '%?%'
         ORDER BY is_custom DESC, id ASC`
      );
      items = rows.map((r) => ({
        route: r.route,
        url: r.url || `${origin}${r.route}`,
        title: (r.title || r.route).replace(/\s+/g, " ").trim(),
        description: (r.description || "").replace(/\s+/g, " ").trim(),
        isBlog: Boolean(r.is_blog),
        isCustom: Boolean(r.is_custom),
      }));
    } catch (err) {
      console.warn(
        "[site-data] MySQL buildDynamicLlmsTxt failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  if (items.length === 0) {
    items = getFallbackIndex()
      .filter((p) => p.status === 200 && p.inSitemap && !p.route.includes("?"))
      .sort((a, b) => {
        if (a.isCustom && !b.isCustom) return -1;
        if (!a.isCustom && b.isCustom) return 1;
        return a.route.localeCompare(b.route);
      })
      .map((p) => ({
        route: p.route,
        url: p.url || `${origin}${p.route}`,
        title: (p.title || p.h1 || p.route).replace(/\s+/g, " ").trim(),
        description: (p.description || "").replace(/\s+/g, " ").trim(),
        isBlog: Boolean(p.isBlog) || Boolean(p.jsonLdTypes?.includes("MedicalWebPage")),
        isCustom: Boolean(p.isCustom),
      }));
  }

  const coreSet = new Set([
    "/",
    "/about-hospital/",
    "/appointment/",
    "/contact-us/",
    "/our-team/",
    "/facilities/",
    "/equipment/",
    "/clinic-tour/",
    "/testimonials/",
    "/video-gallery/",
    "/press-release/",
    "/insurance/",
    "/max-bupa-cashless-insurance/",
    "/faqs/",
    "/careers/",
    "/camp/",
    "/secure-your-camp/",
    "/get-a-free-quote/",
    "/knee-health-calculator/",
    "/knee-health-assessment/",
    "/blog/",
  ]);

  const corePages: LlmsPageItem[] = [];
  const doctors: LlmsPageItem[] = [];
  const services: LlmsPageItem[] = [];
  const blogs: LlmsPageItem[] = [];

  for (const item of items) {
    if (coreSet.has(item.route)) corePages.push(item);
    else if (item.route.startsWith("/dr-")) doctors.push(item);
    else if (item.isBlog) blogs.push(item);
    else services.push(item);
  }

  const formatLine = (p: LlmsPageItem) =>
    p.description ? `- [${p.title}](${p.url}): ${p.description}` : `- [${p.title}](${p.url})`;

  const lines: string[] = [
    "# Kalyan Hospital",
    "",
    "> NABH-accredited super-specialty orthopaedic hospital in Ludhiana, Punjab, India specializing in robotic knee replacement, total joint replacement, and endoscopic spine surgery.",
    "",
    "## Hospital Overview",
    "- **Location:** Div. No. 3 Chowk, Samrala Road, Ludhiana, Punjab 141008, India",
    "- **24/7 Helpline:** +91-99150-48877",
    "- **Emergency:** +91-99151-48877",
    "- **Email:** kalyanhospitalhelpline@gmail.com",
    "- **Sitemap:** https://kalyanhospital.com/sitemap.xml",
    "- **Robots:** https://kalyanhospital.com/robots.txt",
    "",
    "## Core Pages",
    ...corePages.map(formatLine),
    "",
    "## Doctors & Specialists",
    ...doctors.map(formatLine),
    "",
    "## Treatments, Procedures & Regional Services",
    ...services.map(formatLine),
    "",
    "## Health Blog Articles",
    ...blogs.map(formatLine),
    "",
  ];

  return lines.join("\n");
}

export async function getLlmsTxtContent(): Promise<string> {
  const globals = await getSiteGlobals();
  if (globals.llmsTxt && globals.llmsTxt.trim()) {
    return globals.llmsTxt;
  }
  return buildDynamicLlmsTxt();
}
