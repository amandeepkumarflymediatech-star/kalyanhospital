import fs from "node:fs";
import path from "node:path";
import type { RowDataPacket } from "mysql2/promise";
import { dbExecute, dbQuery, ensureSchemaUpgrades, isMysqlConfigured } from "@/lib/db";
import {
  buildBlogPostMainHtml,
  escapeHtml,
  normalizeSlug,
  stripHtmlToText,
} from "@/lib/blog-template";
import {
  buildDynamicLlmsTxt,
  DEFAULT_ROBOTS_TXT,
  getFallbackIndex,
  getPageByRoute,
  getSiteGlobals,
  getSitemapEntries,
  invalidateLocalDataCache,
  rewriteLocalUrls,
  type PageIndexEntry,
  type PageRecord,
} from "@/lib/site-data";

const DATA_DIR = path.join(process.cwd(), "migration-data");
const PUBLIC_DIR = path.join(process.cwd(), "public");
const ORIGIN = "https://kalyanhospital.com";

export interface AdminPageListItem {
  slug: string;
  route: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  canonical: string;
  hasJsonLd: boolean;
  isBlog: boolean;
  isCustom: boolean;
  category: string;
  inSitemap: boolean;
  lastmod: string | null;
  status: number;
  viewCount: number;
}

export interface UpsertPageInput {
  mode: "create-blog" | "edit-blog" | "create-page" | "edit-page";
  useRawHtml?: boolean;
  slug: string;
  title: string;
  h1?: string;
  category?: string;
  authorName?: string;
  publishedAt?: string;
  featuredImage?: string;
  excerpt?: string;
  bodyHtml?: string;
  mainHtml?: string;
  viewCount?: number;
  inSitemap?: boolean;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  seoRobots?: string;
  seoCanonical?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogType?: string;
  ogImage?: string;
  twitterCard?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
  jsonLd?: Array<Record<string, unknown>>;
}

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

function buildGenericPageMainHtml(title: string, subtitle: string, bodyHtml: string): string {
  const safeTitle = escapeHtml(title);
  const safeSub = escapeHtml(subtitle);
  const trimmed = bodyHtml.trim();
  if (/<section\b[^>]*class=["'][^"']*page-hero/i.test(trimmed)) {
    return trimmed;
  }
  const formattedBody = /<(p|h1|h2|h3|h4|ul|ol|div|section|blockquote|table)\b/i.test(trimmed)
    ? trimmed
    : trimmed
        .split(/\n{2,}/)
        .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
        .join("\n");

  return `
<section class="page-hero">
  <div class="container">
    <h1 class="page-hero-title">${safeTitle}</h1>
    ${safeSub ? `<p class="page-hero-subtitle">${safeSub}</p>` : ""}
  </div>
</section>
<nav class="breadcrumbs-nav" aria-label="Breadcrumb">
  <div class="container">
    <ol class="breadcrumbs-list">
      <li class="breadcrumb-item"><a href="/">Home</a></li>
      <li class="breadcrumb-item active" aria-current="page">${safeTitle}</li>
    </ol>
  </div>
</nav>
<div class="container section">
  <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; padding:32px; line-height:1.8; color:#334155;">
    ${formattedBody}
  </div>
</div>`;
}

export async function listAdminPages(opts: {
  search?: string;
  filter?: "all" | "blogs" | "custom-blogs" | "core" | "seo-issues" | "custom-all";
  page?: number;
  limit?: number;
}): Promise<{
  items: AdminPageListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  storage: "mysql" | "json";
}> {
  const search = (opts.search || "").trim().toLowerCase();
  const filter = opts.filter || "all";
  const limit = Math.min(Math.max(opts.limit || 8, 1), 100);
  const requestedPage = Math.max(opts.page || 1, 1);

  if (isMysqlConfigured()) {
    await ensureSchemaUpgrades();
    const where: string[] = ["status = 200", "route NOT LIKE '%?%'"];
    const params: (string | number)[] = [];

    if (filter === "blogs") {
      where.push("is_blog = 1");
    } else if (filter === "custom-blogs") {
      where.push("is_blog = 1 AND is_custom = 1");
    } else if (filter === "custom-all") {
      where.push("is_custom = 1");
    } else if (filter === "core") {
      where.push("is_blog = 0");
    } else if (filter === "seo-issues") {
      where.push("(COALESCE(description, '') = '' OR CHAR_LENGTH(COALESCE(title, '')) > 65 OR COALESCE(canonical, '') = '')");
    }

    if (search) {
      where.push(
        "(LOWER(slug) LIKE ? OR LOWER(route) LIKE ? OR LOWER(COALESCE(title,'')) LIKE ? OR LOWER(COALESCE(description,'')) LIKE ?)"
      );
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    interface CountRow extends RowDataPacket {
      cnt: number;
    }
    const countRows = await dbQuery<CountRow[]>(
      `SELECT COUNT(*) AS cnt FROM pages WHERE ${where.join(" AND ")}`,
      params
    );
    const total = Number(countRows[0]?.cnt || 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(requestedPage, totalPages);
    const offset = (page - 1) * limit;

    interface ListRow extends RowDataPacket {
      slug: string;
      route: string;
      title: string | null;
      description: string | null;
      canonical: string | null;
      json_ld_json: unknown;
      is_blog: number;
      is_custom: number;
      category: string | null;
      in_sitemap: number;
      lastmod: string | null;
      status: number;
      view_count: number;
    }
    const rows = await dbQuery<ListRow[]>(
      `SELECT slug, route, title, description, canonical, json_ld_json, is_blog, is_custom, category, in_sitemap, lastmod, status, view_count
       FROM pages
       WHERE ${where.join(" AND ")}
       ORDER BY is_custom DESC, id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    return {
      total,
      page,
      limit,
      totalPages,
      storage: "mysql",
      items: rows.map((r) => {
        const jld = parseJsonCol<unknown[]>(r.json_ld_json, []);
        return {
          slug: r.slug,
          route: r.route,
          title: r.title || r.slug,
          seoTitle: r.title || "",
          seoDescription: r.description || "",
          canonical: r.canonical || "",
          hasJsonLd: Array.isArray(jld) && jld.length > 0,
          isBlog: Boolean(r.is_blog),
          isCustom: Boolean(r.is_custom),
          category: r.category || "",
          inSitemap: Boolean(r.in_sitemap),
          lastmod: r.lastmod,
          status: r.status,
          viewCount: Number(r.view_count || 0),
        };
      }),
    };
  }

  // JSON fallback
  const all = getFallbackIndex().filter((p) => p.status === 200 && !p.route.includes("?"));
  const filtered = all.filter((p) => {
    const isBlog = Boolean(p.isBlog) || p.jsonLdTypes?.includes("MedicalWebPage");
    if (filter === "blogs" && !isBlog) return false;
    if (filter === "custom-blogs" && !(isBlog && p.isCustom)) return false;
    if (filter === "custom-all" && !p.isCustom) return false;
    if (filter === "core" && isBlog) return false;
    if (filter === "seo-issues") {
      const hasIssue =
        !p.description ||
        (p.title && p.title.length > 65) ||
        !p.canonical ||
        !p.jsonLdTypes?.length;
      if (!hasIssue) return false;
    }
    if (search) {
      const hay = `${p.slug} ${p.route} ${p.title || ""} ${p.description || ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (a.isCustom && !b.isCustom) return -1;
    if (!a.isCustom && b.isCustom) return 1;
    return a.route.localeCompare(b.route);
  });

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * limit;

  return {
    total,
    page,
    limit,
    totalPages,
    storage: "json",
    items: sorted.slice(offset, offset + limit).map((p) => ({
      slug: p.slug,
      route: p.route,
      title: p.title || p.slug,
      seoTitle: p.title || "",
      seoDescription: p.description || "",
      canonical: p.canonical || "",
      hasJsonLd: Boolean(p.jsonLdTypes && p.jsonLdTypes.length > 0),
      isBlog: Boolean(p.isBlog) || Boolean(p.jsonLdTypes?.includes("MedicalWebPage")),
      isCustom: Boolean(p.isCustom),
      category: p.category || "",
      inSitemap: p.inSitemap,
      lastmod: p.lastmod,
      status: p.status,
      viewCount: Number(p.viewCount || 0),
    })),
  };
}

const MONTH_MAP: Record<string, string> = {
  january: "01",
  jan: "01",
  february: "02",
  feb: "02",
  march: "03",
  mar: "03",
  april: "04",
  apr: "04",
  may: "05",
  june: "06",
  jun: "06",
  july: "07",
  jul: "07",
  august: "08",
  aug: "08",
  september: "09",
  sep: "09",
  sept: "09",
  october: "10",
  oct: "10",
  november: "11",
  nov: "11",
  december: "12",
  dec: "12",
};

function parsePublishedDateToIso(rawText: string): string {
  const clean = (rawText || "").trim();
  if (!clean) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const m = clean.match(/^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/);
  if (m) {
    const day = m[1].padStart(2, "0");
    const month = MONTH_MAP[m[2].toLowerCase()];
    const year = m[3];
    if (month) return `${year}-${month}-${day}`;
  }
  const d = new Date(clean);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }
  return "";
}

function enrichPageRecordForAdmin(
  page: PageRecord,
  entry?: PageIndexEntry
): PageRecord {
  const rawMain = page.content?.mainHtml || "";
  const isBlogIndex = page.slug === "blog" || page.slug.startsWith("blog__");
  const inferredIsBlog =
    !isBlogIndex &&
    (Boolean(page.isBlog) ||
      Boolean(entry?.isBlog) ||
      Boolean(entry?.jsonLdTypes?.includes("MedicalWebPage")) ||
      (page.content?.breadcrumbs || []).some((b) => b.href === "/blog/"));

  let category = (page.category || entry?.category || "").trim();
  if (!category && inferredIsBlog && rawMain) {
    const catMatch = rawMain.match(
      /<section[^>]*class="[^"]*page-hero[^"]*"[^>]*>[\s\S]*?<span[^>]*>([^<]+)<\/span>/i
    );
    if (catMatch) category = catMatch[1].trim();
  }
  if (!category) category = inferredIsBlog ? "Orthopedics" : "Page";

  let authorName = (page.authorName || entry?.authorName || "").trim();
  if (!authorName && rawMain) {
    const authorMatch = rawMain.match(/By\s*<strong[^>]*>([^<]+)<\/strong>/i);
    if (authorMatch) authorName = authorMatch[1].trim();
  }
  if (!authorName) authorName = "Dr. Rajinder Singh";

  let publishedAt = parsePublishedDateToIso(page.publishedAt || entry?.publishedAt || "");
  if (!publishedAt && rawMain) {
    const dateMatch = rawMain.match(/Published on\s*([^<\n]+)/i);
    if (dateMatch) publishedAt = parsePublishedDateToIso(dateMatch[1]);
  }
  if (!publishedAt) {
    publishedAt = parsePublishedDateToIso(page.sitemap?.lastmod || "");
  }

  const viewMatch =
    rawMain.match(/<span[^>]*data-kalyan-blog-views="1"[^>]*>\s*(\d+)\s*views?\s*<\/span>/i) ||
    rawMain.match(/<span>\s*(\d+)\s*views?\s*<\/span>/i);
  const viewCount = Number(
    page.viewCount ?? entry?.viewCount ?? (viewMatch ? viewMatch[1] : 0)
  );

  const ogImg =
    typeof page.seo?.openGraph?.image === "string"
      ? page.seo.openGraph.image
      : Array.isArray(page.seo?.openGraph?.image)
        ? page.seo.openGraph.image[0] || ""
        : "";
  let featuredImage = (page.featuredImage || entry?.featuredImage || "").trim();
  if (!featuredImage && rawMain) {
    const artImgMatch = rawMain.match(
      /<article[^>]*class="[^"]*blog-article-body[^"]*"[^>]*>[\s\S]*?<img[^>]+src="([^"]+)"/i
    );
    if (artImgMatch) featuredImage = artImgMatch[1].trim();
  }
  if (!featuredImage && ogImg) featuredImage = ogImg.trim();
  featuredImage = rewriteLocalUrls(featuredImage);

  let excerpt = (page.excerpt || entry?.excerpt || "").trim();
  if (!excerpt && rawMain) {
    const leadMatch = rawMain.match(
      /<!--\s*Lead\s*\/\s*Excerpt\s*-->\s*<div[^>]*>([\s\S]*?)<\/div>/i
    );
    if (leadMatch) excerpt = stripHtmlToText(leadMatch[1]);
  }
  if (!excerpt) excerpt = page.seo?.description || "";

  let bodyHtml = (page.content?.bodyHtml || "").trim();
  if (!bodyHtml && inferredIsBlog && rawMain) {
    const richMatch = rawMain.match(
      /<div\s+class="blog-rich-content"[^>]*>([\s\S]*?)<\/div>\s*<\/article>/i
    );
    const proseBeforeShare = rawMain.match(
      /<div\s+class="article-prose"[^>]*>([\s\S]*?)<\/div>\s*<!--\s*Social Share Bar\s*-->/i
    );
    const proseBeforeArticleEnd = rawMain.match(
      /<div\s+class="article-prose"[^>]*>([\s\S]*?)<\/div>\s*<\/article>/i
    );
    if (richMatch) {
      bodyHtml = richMatch[1].trim();
    } else if (proseBeforeShare) {
      bodyHtml = proseBeforeShare[1].trim();
    } else if (proseBeforeArticleEnd) {
      bodyHtml = proseBeforeArticleEnd[1].trim();
    } else {
      bodyHtml = rawMain;
    }
  }

  return {
    ...page,
    isBlog: inferredIsBlog,
    isCustom: Boolean(page.isCustom ?? entry?.isCustom),
    category,
    excerpt,
    featuredImage,
    authorName,
    publishedAt,
    viewCount,
    content: {
      ...page.content,
      bodyHtml: rewriteLocalUrls(bodyHtml),
    },
  };
}

export async function getAdminPageBySlug(slug: string): Promise<PageRecord | null> {
  if (isMysqlConfigured()) {
    await ensureSchemaUpgrades();
    interface RouteRow extends RowDataPacket {
      route: string;
    }
    const rows = await dbQuery<RouteRow[]>(
      "SELECT route FROM pages WHERE slug = ? LIMIT 1",
      [slug]
    );
    if (rows.length > 0) {
      const page = await getPageByRoute(rows[0].route);
      return page ? enrichPageRecordForAdmin(page) : null;
    }
    return null;
  }

  const entry = getFallbackIndex().find((p) => p.slug === slug);
  if (!entry) return null;
  const page = await getPageByRoute(entry.route);
  if (!page) return null;

  return enrichPageRecordForAdmin(page, entry);
}

const PROTECTED_SLUGS = new Set(["home", "blog", "video-gallery"]);

export async function upsertAdminPage(
  input: UpsertPageInput
): Promise<{ route: string; slug: string }> {
  const cleanSlug = normalizeSlug(input.slug || input.title);
  if (!cleanSlug) {
    throw new Error("A valid slug or title is required.");
  }

  const existing = await getAdminPageBySlug(cleanSlug);
  const isCreateBlog = input.mode === "create-blog";
  const isEditBlog = input.mode === "edit-blog";
  const isCreatePage = input.mode === "create-page";
  const route = cleanSlug === "home" ? "/" : `/${cleanSlug}/`;
  const canonical = (input.seoCanonical || `${ORIGIN}${route}`).trim();
  const todayIso = new Date().toISOString().slice(0, 10);
  const publishedAt = (input.publishedAt || existing?.publishedAt || todayIso).trim();
  const category = (
    input.category ||
    existing?.category ||
    (isCreateBlog || isEditBlog ? "Orthopedics" : "Page")
  ).trim();
  const authorName = (
    input.authorName ||
    existing?.authorName ||
    "Dr. Rajinder Singh"
  ).trim();
  const featuredImage = (
    input.featuredImage !== undefined
      ? input.featuredImage
      : existing?.featuredImage || ""
  ).trim();
  const excerpt = (
    input.excerpt !== undefined ? input.excerpt : existing?.excerpt || ""
  ).trim();

  let bodyHtml = input.bodyHtml !== undefined ? input.bodyHtml : existing?.content.bodyHtml || "";
  const viewCount =
    input.viewCount !== undefined && Number.isFinite(Number(input.viewCount))
      ? Math.max(0, Number(input.viewCount))
      : Number(existing?.viewCount || 0);

  let mainHtml = "";
  if (isCreateBlog || (isEditBlog && !input.useRawHtml)) {
    mainHtml = buildBlogPostMainHtml({
      title: input.h1 || input.title,
      slug: cleanSlug,
      category,
      authorName,
      publishedAt,
      featuredImage,
      excerpt,
      bodyHtml,
      viewCount,
    });
  } else if (isCreatePage) {
    mainHtml = buildGenericPageMainHtml(
      input.h1 || input.title,
      excerpt,
      input.bodyHtml || input.mainHtml || ""
    );
  } else {
    mainHtml =
      input.mainHtml !== undefined
        ? input.mainHtml
        : existing?.content.mainHtml || "";
  }

  const cleanText = stripHtmlToText(mainHtml);
  const wordCount = cleanText ? cleanText.split(/\s+/).filter(Boolean).length : 0;

  const seoTitle = (input.seoTitle || input.title || cleanSlug).trim();
  const seoDesc = (input.seoDescription || excerpt || cleanText.slice(0, 160)).trim();
  const seoKeywords = (input.seoKeywords || `${category}, Kalyan Hospital Ludhiana`).trim();
  const seoRobots = (input.seoRobots || "index, follow").trim();

  const ogImage = (
    input.ogImage ||
    featuredImage ||
    "/assets/images/logo/kalyan-logo.png"
  ).trim();
  const openGraph: Record<string, string> = {
    locale: "en_US",
    type: isCreateBlog || existing?.isBlog ? "article" : "website",
    title: (input.ogTitle || seoTitle).trim(),
    description: (input.ogDescription || seoDesc).trim(),
    url: canonical,
    site_name: "Kalyan Hospital",
    image: ogImage.startsWith("http")
      ? ogImage
      : `${ORIGIN}${ogImage.startsWith("/") ? "" : "/"}${ogImage}`,
  };

  const rawTwImage = (input.twitterImage || openGraph.image).trim();
  const twitter: Record<string, string> = {
    card: input.twitterCard || "summary_large_image",
    title: (input.twitterTitle || seoTitle).trim(),
    description: (input.twitterDescription || seoDesc).trim(),
    image: rawTwImage.startsWith("http")
      ? rawTwImage
      : `${ORIGIN}${rawTwImage.startsWith("/") ? "" : "/"}${rawTwImage}`,
  };

  let jsonLd = input.jsonLd;
  if (!jsonLd || jsonLd.length === 0) {
    if (isCreateBlog || isCreatePage) {
      jsonLd = [
        {
          "@context": "https://schema.org",
          "@type": isCreateBlog ? "MedicalWebPage" : "WebPage",
          "@id": `${canonical}#webpage`,
          headline: input.h1 || input.title,
          description: seoDesc,
          image: openGraph.image,
          datePublished: publishedAt,
          dateModified: todayIso,
          inLanguage: "en-US",
          author: {
            "@type": "Person",
            name: authorName,
            worksFor: {
              "@type": "Hospital",
              name: "Kalyan Hospital",
              url: ORIGIN,
            },
          },
          publisher: {
            "@type": "Hospital",
            name: "Kalyan Hospital",
            url: ORIGIN,
            logo: {
              "@type": "ImageObject",
              url: `${ORIGIN}/assets/images/logo/kalyan-logo.png`,
            },
          },
          mainEntityOfPage: {
            "@type": "WebPage",
            "@id": canonical,
          },
        },
      ];
    } else {
      jsonLd = existing?.seo.jsonLd || [];
    }
  }

  const h1List = [input.h1 || input.title || existing?.content.h1[0] || seoTitle];
  const inSitemap = input.inSitemap !== undefined ? input.inSitemap : true;
  const isBlog = isCreateBlog || isEditBlog ? true : Boolean(existing?.isBlog);
  const isCustom = isCreateBlog || isCreatePage ? true : Boolean(existing?.isCustom);

  const stylesheets =
    existing?.pageAssets.stylesheets && existing.pageAssets.stylesheets.length > 0
      ? existing.pageAssets.stylesheets
      : [
          "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&family=Open+Sans:wght@400;500;600;700&display=swap",
          "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css",
          `${ORIGIN}/assets/css/style.css?v=1795000806`,
        ];

  const scripts =
    existing?.pageAssets.scripts && existing.pageAssets.scripts.length > 0
      ? existing.pageAssets.scripts
      : [`${ORIGIN}/assets/js/tailwind.min.js`];

  if (isMysqlConfigured()) {
    await ensureSchemaUpgrades();
    await dbExecute(
      `INSERT INTO pages (
        slug, route, url, status, in_sitemap, is_blog, is_custom,
        category, excerpt, featured_image, author_name, published_at,
        lastmod, changefreq, priority,
        title, description, keywords, robots, canonical,
        open_graph_json, twitter_json, other_meta_json, json_ld_json,
        h1_json, headings_json, breadcrumbs_json, clean_text, word_count, view_count,
        body_html, main_html, stylesheets_json, scripts_json
      ) VALUES (?, ?, ?, 200, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'weekly', '0.8', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        in_sitemap = VALUES(in_sitemap),
        is_blog = VALUES(is_blog),
        is_custom = VALUES(is_custom),
        category = VALUES(category),
        excerpt = VALUES(excerpt),
        featured_image = VALUES(featured_image),
        author_name = VALUES(author_name),
        published_at = VALUES(published_at),
        lastmod = VALUES(lastmod),
        title = VALUES(title),
        description = VALUES(description),
        keywords = VALUES(keywords),
        robots = VALUES(robots),
        canonical = VALUES(canonical),
        open_graph_json = VALUES(open_graph_json),
        twitter_json = VALUES(twitter_json),
        json_ld_json = VALUES(json_ld_json),
        h1_json = VALUES(h1_json),
        clean_text = VALUES(clean_text),
        word_count = VALUES(word_count),
        view_count = VALUES(view_count),
        body_html = VALUES(body_html),
        main_html = VALUES(main_html)`,
      [
        cleanSlug,
        route,
        `${ORIGIN}${route}`,
        inSitemap ? 1 : 0,
        isBlog ? 1 : 0,
        isCustom ? 1 : 0,
        category || null,
        excerpt || null,
        featuredImage || null,
        authorName || null,
        publishedAt || null,
        todayIso,
        seoTitle,
        seoDesc,
        seoKeywords,
        seoRobots,
        canonical,
        JSON.stringify(openGraph),
        JSON.stringify(twitter),
        JSON.stringify(existing?.seo.otherMeta || []),
        JSON.stringify(jsonLd),
        JSON.stringify(h1List),
        JSON.stringify(
          existing?.content.headings || h1List.map((t) => ({ tag: "h1", text: t }))
        ),
        JSON.stringify(
          existing?.content.breadcrumbs || [
            { text: "Home", href: "/" },
            ...(isBlog ? [{ text: "Health Blog", href: "/blog/" }] : []),
            { text: h1List[0], href: null },
          ]
        ),
        cleanText,
        wordCount,
        viewCount,
        bodyHtml || null,
        mainHtml,
        JSON.stringify(stylesheets),
        JSON.stringify(scripts),
      ]
    );
    invalidateLocalDataCache();
    return { route, slug: cleanSlug };
  }

  // JSON fallback persistence
  const pageFileRel = `pages/${cleanSlug}.json`;
  const fullRecord: PageRecord = {
    url: `${ORIGIN}${route}`,
    finalUrl: `${ORIGIN}${route}`,
    slug: cleanSlug,
    route,
    status: 200,
    redirected: false,
    isBlog,
    isCustom,
    category,
    excerpt,
    featuredImage,
    authorName,
    publishedAt,
    viewCount,
    sitemap: {
      inSitemap,
      lastmod: todayIso,
      changefreq: "weekly",
      priority: existing?.sitemap.priority || "0.8",
    },
    seo: {
      title: seoTitle,
      description: seoDesc,
      keywords: seoKeywords,
      robots: seoRobots,
      canonical,
      openGraph,
      twitter,
      otherMeta: existing?.seo.otherMeta || [],
      jsonLd,
    },
    content: {
      h1: h1List,
      headings: existing?.content.headings || [{ tag: "h1", text: h1List[0] }],
      breadcrumbs: existing?.content.breadcrumbs || [
        { text: "Home", href: "/" },
        ...(isBlog ? [{ text: "Health Blog", href: "/blog/" }] : []),
        { text: h1List[0], href: null },
      ],
      cleanText,
      wordCount,
      bodyHtml,
      mainHtml,
      internalLinks: existing?.content.internalLinks || [],
      externalLinks: existing?.content.externalLinks || [],
    },
    pageAssets: {
      stylesheets,
      scripts,
    },
  };

  fs.writeFileSync(
    path.join(DATA_DIR, pageFileRel),
    JSON.stringify(fullRecord, null, 2),
    "utf8"
  );

  const idxPath = path.join(DATA_DIR, "index.json");
  const idx = JSON.parse(fs.readFileSync(idxPath, "utf8")) as {
    pages: PageIndexEntry[];
    totalPages: number;
  };
  const newEntry: PageIndexEntry = {
    slug: cleanSlug,
    route,
    url: `${ORIGIN}${route}`,
    finalUrl: `${ORIGIN}${route}`,
    status: 200,
    inSitemap,
    isBlog,
    isCustom,
    category,
    excerpt,
    featuredImage,
    authorName,
    publishedAt,
    lastmod: todayIso,
    priority: "0.8",
    title: seoTitle,
    description: seoDesc,
    canonical,
    h1: h1List[0],
    jsonLdTypes: jsonLd.map((j) => String(j["@type"] || "")).filter(Boolean),
    wordCount,
    viewCount,
    imageCount: featuredImage ? 1 : 0,
    videoCount: 0,
    iframeCount: 0,
    documentCount: 0,
    dataFile: pageFileRel,
    rawHtmlFile: "",
  };

  const pos = idx.pages.findIndex((p) => p.slug === cleanSlug);
  if (pos >= 0) {
    idx.pages[pos] = { ...idx.pages[pos], ...newEntry };
  } else {
    idx.pages.push(newEntry);
    idx.totalPages = idx.pages.length;
  }
  fs.writeFileSync(idxPath, JSON.stringify(idx, null, 2), "utf8");

  const seoPath = path.join(DATA_DIR, "seo-inventory.json");
  const seoInv = JSON.parse(fs.readFileSync(seoPath, "utf8")) as Record<string, unknown>;
  seoInv[route] = {
    slug: cleanSlug,
    status: 200,
    inSitemap,
    lastmod: todayIso,
    priority: "0.8",
    title: seoTitle,
    description: seoDesc,
    keywords: seoKeywords,
    robots: seoRobots,
    canonical,
    openGraph,
    twitter,
    jsonLd,
    h1: h1List,
  };
  fs.writeFileSync(seoPath, JSON.stringify(seoInv, null, 2), "utf8");
  invalidateLocalDataCache();

  return { route, slug: cleanSlug };
}

export async function deleteAdminPage(slug: string): Promise<{ route: string }> {
  const cleanSlug = normalizeSlug(slug);
  if (!cleanSlug || PROTECTED_SLUGS.has(cleanSlug)) {
    throw new Error(`Core system page "/${cleanSlug}/" cannot be deleted.`);
  }
  const route = `/${cleanSlug}/`;

  if (isMysqlConfigured()) {
    await ensureSchemaUpgrades();
    const res = await dbExecute("DELETE FROM pages WHERE slug = ?", [cleanSlug]);
    if (res.affectedRows === 0) {
      throw new Error(`Page "/${cleanSlug}/" not found.`);
    }
    invalidateLocalDataCache();
    return { route };
  }

  const idxPath = path.join(DATA_DIR, "index.json");
  const idx = JSON.parse(fs.readFileSync(idxPath, "utf8")) as {
    pages: PageIndexEntry[];
    totalPages: number;
  };
  const target = idx.pages.find((p) => p.slug === cleanSlug);
  if (!target) {
    throw new Error(`Page "/${cleanSlug}/" not found.`);
  }
  idx.pages = idx.pages.filter((p) => p.slug !== cleanSlug);
  idx.totalPages = idx.pages.length;
  fs.writeFileSync(idxPath, JSON.stringify(idx, null, 2), "utf8");

  const seoPath = path.join(DATA_DIR, "seo-inventory.json");
  const seoInv = JSON.parse(fs.readFileSync(seoPath, "utf8")) as Record<string, unknown>;
  delete seoInv[target.route];
  fs.writeFileSync(seoPath, JSON.stringify(seoInv, null, 2), "utf8");

  try {
    if (target.dataFile) fs.unlinkSync(path.join(DATA_DIR, target.dataFile));
  } catch {
    // ignore
  }
  try {
    if (target.rawHtmlFile) fs.unlinkSync(path.join(DATA_DIR, target.rawHtmlFile));
  } catch {
    // ignore
  }
  invalidateLocalDataCache();
  return { route: target.route };
}

export async function getGlobalScriptsConfig(): Promise<{
  customHeadScripts: string;
  customFooterScripts: string;
  storage: "mysql" | "json";
}> {
  const g = await getSiteGlobals();
  return {
    customHeadScripts: g.customHeadScripts || "",
    customFooterScripts: g.customFooterScripts || "",
    storage: isMysqlConfigured() ? "mysql" : "json",
  };
}

export async function saveGlobalScriptsConfig(input: {
  customHeadScripts: string;
  customFooterScripts: string;
}): Promise<void> {
  if (isMysqlConfigured()) {
    await ensureSchemaUpgrades();
    await dbExecute(
      "UPDATE site_globals SET custom_head_scripts = ?, custom_footer_scripts = ? WHERE id = 1",
      [input.customHeadScripts || "", input.customFooterScripts || ""]
    );
    invalidateLocalDataCache();
    return;
  }

  const globalsPath = path.join(DATA_DIR, "site-globals.json");
  const current = JSON.parse(fs.readFileSync(globalsPath, "utf8")) as Record<
    string,
    unknown
  >;
  current.customHeadScripts = input.customHeadScripts || "";
  current.customFooterScripts = input.customFooterScripts || "";
  fs.writeFileSync(globalsPath, JSON.stringify(current, null, 2), "utf8");
  invalidateLocalDataCache();
}

export async function listRecentInquiries(opts?: {
  page?: number;
  limit?: number;
  type?: string;
  search?: string;
}): Promise<{
  inquiries: Array<Record<string, unknown>>;
  inquiriesTotal: number;
  chatbotSubmissions: Array<Record<string, unknown>>;
  chatbotTotal: number;
  page: number;
  limit: number;
  inquiriesTotalPages: number;
  chatbotTotalPages: number;
  storage: "mysql" | "json";
}> {
  const limit = Math.min(Math.max(opts?.limit || 8, 1), 100);
  const requestedPage = Math.max(opts?.page || 1, 1);
  const type = (opts?.type || "all").trim();
  const search = (opts?.search || "").trim().toLowerCase();

  if (!isMysqlConfigured()) {
    return {
      inquiries: [],
      inquiriesTotal: 0,
      chatbotSubmissions: [],
      chatbotTotal: 0,
      page: 1,
      limit,
      inquiriesTotalPages: 1,
      chatbotTotalPages: 1,
      storage: "json",
    };
  }

  await ensureSchemaUpgrades();

  const inqWhere: string[] = ["1=1"];
  const inqParams: (string | number)[] = [];
  if (type && type !== "all") {
    inqWhere.push("inquiry_type = ?");
    inqParams.push(type);
  }
  if (search) {
    inqWhere.push(
      "(LOWER(COALESCE(name,'')) LIKE ? OR LOWER(COALESCE(phone,'')) LIKE ? OR LOWER(COALESCE(email,'')) LIKE ? OR LOWER(COALESCE(subject,'')) LIKE ? OR LOWER(COALESCE(message,'')) LIKE ?)"
    );
    const like = `%${search}%`;
    inqParams.push(like, like, like, like, like);
  }

  interface CountRow extends RowDataPacket {
    cnt: number;
  }
  const inqCountRows = await dbQuery<CountRow[]>(
    `SELECT COUNT(*) AS cnt FROM inquiries WHERE ${inqWhere.join(" AND ")}`,
    inqParams
  );
  const inquiriesTotal = Number(inqCountRows[0]?.cnt || 0);
  const inquiriesTotalPages = Math.max(1, Math.ceil(inquiriesTotal / limit));
  const inqPage = Math.min(requestedPage, inquiriesTotalPages);
  const inqOffset = (inqPage - 1) * limit;

  const inquiries = await dbQuery<RowDataPacket[]>(
    `SELECT id, inquiry_type, name, phone, email, city, doctor, specialty, appointment_date, appointment_slot, subject, message, source_page, payload_json, mail_sent, mail_message_id, created_at
     FROM inquiries
     WHERE ${inqWhere.join(" AND ")}
     ORDER BY id DESC
     LIMIT ${limit} OFFSET ${inqOffset}`,
    inqParams
  );

  const chatWhere: string[] = ["1=1"];
  const chatParams: (string | number)[] = [];
  if (search) {
    chatWhere.push(
      "(LOWER(COALESCE(visitor_name,'')) LIKE ? OR LOWER(COALESCE(visitor_phone,'')) LIKE ? OR LOWER(COALESCE(category,'')) LIKE ?)"
    );
    const like = `%${search}%`;
    chatParams.push(like, like, like);
  }
  const chatCountRows = await dbQuery<CountRow[]>(
    `SELECT COUNT(*) AS cnt FROM chatbot_submissions WHERE ${chatWhere.join(" AND ")}`,
    chatParams
  );
  const chatbotTotal = Number(chatCountRows[0]?.cnt || 0);
  const chatbotTotalPages = Math.max(1, Math.ceil(chatbotTotal / limit));
  const chatPage = Math.min(requestedPage, chatbotTotalPages);
  const chatOffset = (chatPage - 1) * limit;

  const chatbotRows = await dbQuery<RowDataPacket[]>(
    `SELECT id, session_id, category, condition_tag, is_partial, visitor_name, visitor_phone, visitor_email, answers_json, mail_sent, created_at
     FROM chatbot_submissions
     WHERE ${chatWhere.join(" AND ")}
     ORDER BY id DESC
     LIMIT ${limit} OFFSET ${chatOffset}`,
    chatParams
  );

  return {
    storage: "mysql",
    page: requestedPage,
    limit,
    inquiriesTotal,
    inquiriesTotalPages,
    chatbotTotal,
    chatbotTotalPages,
    inquiries: inquiries.map((r) => ({
      ...r,
      payload: parseJsonCol(r.payload_json, {}),
    })),
    chatbotSubmissions: chatbotRows.map((r) => ({
      ...r,
      answers: parseJsonCol(r.answers_json, {}),
    })),
  };
}

export async function getAdminDashboardStats() {
  const globals = await getSiteGlobals();
  const hasHeadScripts = Boolean(globals.customHeadScripts?.trim());
  const hasFooterScripts = Boolean(globals.customFooterScripts?.trim());

  if (isMysqlConfigured()) {
    try {
      await ensureSchemaUpgrades();
      interface StatRow extends RowDataPacket {
        total_pages: number;
        total_blogs: number;
        custom_blogs: number;
        custom_pages: number;
        sitemap_pages: number;
        seo_issues: number;
      }
      const pageStats = await dbQuery<StatRow[]>(
        `SELECT
          COUNT(*) AS total_pages,
          SUM(CASE WHEN is_blog = 1 THEN 1 ELSE 0 END) AS total_blogs,
          SUM(CASE WHEN is_blog = 1 AND is_custom = 1 THEN 1 ELSE 0 END) AS custom_blogs,
          SUM(CASE WHEN is_custom = 1 THEN 1 ELSE 0 END) AS custom_pages,
          SUM(CASE WHEN in_sitemap = 1 THEN 1 ELSE 0 END) AS sitemap_pages,
          SUM(CASE WHEN COALESCE(description,'') = '' OR CHAR_LENGTH(COALESCE(title,'')) > 65 OR COALESCE(canonical,'') = '' THEN 1 ELSE 0 END) AS seo_issues
        FROM pages WHERE status = 200 AND route NOT LIKE '%?%'`
      );

      interface CountRow extends RowDataPacket {
        cnt: number;
      }
      const inqCount = await dbQuery<CountRow[]>("SELECT COUNT(*) AS cnt FROM inquiries");
      const chatCount = await dbQuery<CountRow[]>(
        "SELECT COUNT(*) AS cnt FROM chatbot_submissions"
      );

      const s = pageStats[0];
      return {
        storage: "mysql" as const,
        totalPages: Number(s?.total_pages || 0),
        totalBlogs: Number(s?.total_blogs || 0),
        customBlogs: Number(s?.custom_blogs || 0),
        customPages: Number(s?.custom_pages || 0),
        sitemapPages: Number(s?.sitemap_pages || 0),
        seoIssues: Number(s?.seo_issues || 0),
        inquiriesCount: Number(inqCount[0]?.cnt || 0),
        chatbotCount: Number(chatCount[0]?.cnt || 0),
        hasHeadScripts,
        hasFooterScripts,
      };
    } catch (err) {
      console.warn(
        "[admin-store] MySQL getAdminDashboardStats failed, falling back to JSON:",
        (err as Error).message
      );
    }
  }

  const all = getFallbackIndex().filter((p) => p.status === 200 && !p.route.includes("?"));
  const totalBlogs = all.filter(
    (p) => Boolean(p.isBlog) || p.jsonLdTypes?.includes("MedicalWebPage")
  ).length;
  const customBlogs = all.filter((p) => Boolean(p.isBlog) && Boolean(p.isCustom)).length;
  const customPages = all.filter((p) => Boolean(p.isCustom)).length;
  const sitemapPages = all.filter((p) => p.inSitemap).length;
  const seoIssues = all.filter(
    (p) => !p.description || (p.title && p.title.length > 65) || !p.canonical
  ).length;

  return {
    storage: "json" as const,
    totalPages: all.length,
    totalBlogs,
    customBlogs,
    customPages,
    sitemapPages,
    seoIssues,
    inquiriesCount: 0,
    chatbotCount: 0,
    hasHeadScripts,
    hasFooterScripts,
  };
}

export interface MediaFileEntry {
  url: string;
  name: string;
  folder: string;
  sizeBytes: number;
  updatedAt: string;
}

export async function listMediaFiles(opts: {
  search?: string;
  source?: "all" | "uploads" | "assets";
  page?: number;
  limit?: number;
}): Promise<{
  items: MediaFileEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const search = (opts.search || "").trim().toLowerCase();
  const source = opts.source || "all";
  const limit = Math.min(Math.max(opts.limit || 10, 1), 100);
  const requestedPage = Math.max(opts.page || 1, 1);

  const imgExts = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg", ".avif"]);
  const collected: MediaFileEntry[] = [];

  function walk(dir: string, urlPrefix: string, folderLabel: string) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        walk(full, `${urlPrefix}/${e.name}`, `${folderLabel}/${e.name}`);
      } else if (e.isFile()) {
        const ext = path.extname(e.name).toLowerCase();
        if (!imgExts.has(ext)) continue;
        const url = `${urlPrefix}/${e.name}`;
        if (search && !url.toLowerCase().includes(search) && !e.name.toLowerCase().includes(search)) {
          continue;
        }
        const st = fs.statSync(full);
        collected.push({
          url,
          name: e.name,
          folder: folderLabel,
          sizeBytes: st.size,
          updatedAt: st.mtime.toISOString(),
        });
      }
    }
  }

  if (source === "all" || source === "uploads") {
    walk(path.join(PUBLIC_DIR, "uploads"), "/uploads", "uploads");
  }
  if (source === "all" || source === "assets") {
    walk(path.join(PUBLIC_DIR, "assets", "images"), "/assets/images", "assets/images");
  }

  collected.sort((a, b) => {
    const aUp = a.url.startsWith("/uploads") ? 0 : 1;
    const bUp = b.url.startsWith("/uploads") ? 0 : 1;
    if (aUp !== bUp) return aUp - bUp;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  const total = collected.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * limit;

  return {
    total,
    page,
    limit,
    totalPages,
    items: collected.slice(offset, offset + limit),
  };
}

export async function getCrawlerFilesConfig(opts?: {
  sitemapPage?: number;
  sitemapLimit?: number;
  sitemapSearch?: string;
}) {
  const globals = await getSiteGlobals();
  const generatedLlmsTxt = await buildDynamicLlmsTxt();
  const allSitemapEntries = await getSitemapEntries();

  const search = (opts?.sitemapSearch || "").trim().toLowerCase();
  const filteredSitemap = search
    ? allSitemapEntries.filter((e) => e.loc.toLowerCase().includes(search))
    : allSitemapEntries;

  const limit = Math.min(Math.max(opts?.sitemapLimit || 8, 1), 100);
  const totalPages = Math.max(1, Math.ceil(filteredSitemap.length / limit));
  const page = Math.min(Math.max(opts?.sitemapPage || 1, 1), totalPages);
  const offset = (page - 1) * limit;

  return {
    robotsTxt: globals.robotsTxt || "",
    defaultRobotsTxt: DEFAULT_ROBOTS_TXT,
    llmsTxt: globals.llmsTxt || "",
    generatedLlmsTxt,
    sitemapCount: allSitemapEntries.length,
    sitemapFilteredCount: filteredSitemap.length,
    sitemapPage: page,
    sitemapTotalPages: totalPages,
    sitemapEntries: filteredSitemap.slice(offset, offset + limit),
    storage: isMysqlConfigured() ? ("mysql" as const) : ("json" as const),
  };
}

export async function saveCrawlerFilesConfig(input: {
  robotsTxt: string;
  llmsTxt: string;
}): Promise<void> {
  if (isMysqlConfigured()) {
    await ensureSchemaUpgrades();
    await dbExecute(
      "UPDATE site_globals SET robots_txt = ?, llms_txt = ? WHERE id = 1",
      [input.robotsTxt || "", input.llmsTxt || ""]
    );
    invalidateLocalDataCache();
    return;
  }

  const globalsPath = path.join(DATA_DIR, "site-globals.json");
  const current = JSON.parse(fs.readFileSync(globalsPath, "utf8")) as Record<
    string,
    unknown
  >;
  current.robotsTxt = input.robotsTxt || "";
  current.llmsTxt = input.llmsTxt || "";
  fs.writeFileSync(globalsPath, JSON.stringify(current, null, 2), "utf8");
  invalidateLocalDataCache();
}

export async function saveTurnstileConfig(input: {
  turnstileSiteKey: string;
  turnstileSecretKey: string;
}): Promise<void> {
  if (isMysqlConfigured()) {
    await ensureSchemaUpgrades();
    await dbExecute(
      "UPDATE site_globals SET turnstile_site_key = ?, turnstile_secret_key = ? WHERE id = 1",
      [input.turnstileSiteKey.trim(), input.turnstileSecretKey.trim()]
    );
    invalidateLocalDataCache();
    return;
  }

  const globalsPath = path.join(DATA_DIR, "site-globals.json");
  const current = JSON.parse(fs.readFileSync(globalsPath, "utf8")) as Record<
    string,
    unknown
  >;
  current.turnstileSiteKey = input.turnstileSiteKey.trim();
  current.turnstileSecretKey = input.turnstileSecretKey.trim();
  fs.writeFileSync(globalsPath, JSON.stringify(current, null, 2), "utf8");
  invalidateLocalDataCache();
}
