#!/usr/bin/env node
/**
 * Safely inserts any pages from migration-data/index.json that do not yet exist
 * in the MySQL `pages` table (using INSERT IGNORE), without overwriting any
 * existing pages, SEO settings, header/footer globals, FAQs, or admin edits.
 *
 * Usage:
 *   node scripts/seed-missing-pages.mjs
 *   node scripts/seed-missing-pages.mjs robotic-knee-replacement-in-jalandhar
 *   node scripts/seed-missing-pages.mjs --dry-run
 */

import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

function loadEnvFiles() {
  for (const envFile of [".env.local", ".env"]) {
    const full = path.join(process.cwd(), envFile);
    if (!fs.existsSync(full)) continue;
    if (typeof process.loadEnvFile === "function") {
      process.loadEnvFile(full);
      continue;
    }
    const raw = fs.readFileSync(full, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = val;
    }
  }
}

function buildInsertParams(page) {
  const isBlog =
    Boolean(page.isBlog) ||
    (page.content?.breadcrumbs || []).some((b) => b.href === "/blog/")
      ? 1
      : 0;
  const viewMatch = (page.content?.mainHtml || "").match(
    /<span>\s*(\d+)\s*views\s*<\/span>/i
  );
  const initialViews =
    Number(page.viewCount ?? (viewMatch ? viewMatch[1] : 0)) || 0;

  return [
    page.slug,
    page.route,
    page.url,
    page.status ?? 200,
    page.sitemap?.inSitemap ? 1 : 0,
    isBlog,
    page.isCustom ? 1 : 0,
    page.category || null,
    page.excerpt || null,
    page.featuredImage || null,
    page.authorName || null,
    page.publishedAt || page.sitemap?.lastmod || null,
    page.sitemap?.lastmod || null,
    page.sitemap?.changefreq || null,
    page.sitemap?.priority || null,
    page.seo?.title || null,
    page.seo?.description || null,
    page.seo?.keywords || null,
    page.seo?.robots || null,
    page.seo?.canonical || null,
    JSON.stringify(page.seo?.openGraph || {}),
    JSON.stringify(page.seo?.twitter || {}),
    JSON.stringify(page.seo?.otherMeta || []),
    JSON.stringify(page.seo?.jsonLd || []),
    JSON.stringify(page.content?.h1 || []),
    JSON.stringify(page.content?.headings || []),
    JSON.stringify(page.content?.breadcrumbs || []),
    page.content?.cleanText || "",
    page.content?.wordCount || 0,
    initialViews,
    page.content?.bodyHtml ?? null,
    page.content?.mainHtml || "",
    JSON.stringify(page.pageAssets?.stylesheets || []),
    JSON.stringify(page.pageAssets?.scripts || []),
  ];
}

const INSERT_IGNORE_SQL = `
  INSERT IGNORE INTO pages (
    slug, route, url, status, in_sitemap, is_blog, is_custom,
    category, excerpt, featured_image, author_name, published_at,
    lastmod, changefreq, priority,
    title, description, keywords, robots, canonical,
    open_graph_json, twitter_json, other_meta_json, json_ld_json,
    h1_json, headings_json, breadcrumbs_json, clean_text, word_count, view_count,
    body_html, main_html, stylesheets_json, scripts_json
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

async function main() {
  loadEnvFiles();

  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const slugFilters = args
    .filter((a) => !a.startsWith("-"))
    .map((s) => s.replace(/^\/+|\/+$/g, ""));
  const filterSet = new Set(slugFilters);

  const dataDir = path.join(process.cwd(), "migration-data");
  const indexData = JSON.parse(
    fs.readFileSync(path.join(dataDir, "index.json"), "utf8")
  );

  const entries = (indexData.pages || []).filter((entry) => {
    if (filterSet.size === 0) return true;
    const normSlug = String(entry.slug || "").replace(/^\/+|\/+$/g, "");
    const normRoute = String(entry.route || "").replace(/^\/+|\/+$/g, "");
    return filterSet.has(normSlug) || filterSet.has(normRoute);
  });

  if (entries.length === 0) {
    console.error("No matching pages found in migration-data/index.json.");
    process.exit(1);
  }

  if (dryRun) {
    let valid = 0;
    for (const entry of entries) {
      const pagePath = path.join(dataDir, entry.dataFile);
      if (!fs.existsSync(pagePath)) continue;
      const page = JSON.parse(fs.readFileSync(pagePath, "utf8"));
      buildInsertParams(page);
      valid++;
    }
    console.log(
      `[dry-run] Validated ${valid}/${entries.length} page JSON files ready to insert (no DB changes made).`
    );
    return;
  }

  const allowPublicKeyRetrieval =
    process.env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL !== "false";

  const conn = process.env.DATABASE_URL
    ? await mysql.createConnection({
        uri: process.env.DATABASE_URL,
        allowPublicKeyRetrieval,
      })
    : await mysql.createConnection({
        host: process.env.MYSQL_HOST || "127.0.0.1",
        port: Number(process.env.MYSQL_PORT || 3306),
        user: process.env.MYSQL_USER || "root",
        password: process.env.MYSQL_PASSWORD || "",
        database: process.env.MYSQL_DATABASE || "kalyanhospital",
        allowPublicKeyRetrieval,
      });

  try {
    let scanned = 0;
    let inserted = 0;
    const insertedRoutes = [];

    for (const entry of entries) {
      const pagePath = path.join(dataDir, entry.dataFile);
      if (!fs.existsSync(pagePath)) continue;
      const page = JSON.parse(fs.readFileSync(pagePath, "utf8"));
      const params = buildInsertParams(page);
      const [res] = await conn.execute(INSERT_IGNORE_SQL, params);
      scanned++;
      if (res.affectedRows > 0) {
        inserted++;
        insertedRoutes.push(page.route);
        console.log(`Inserted missing page: ${page.route}`);
      }
    }

    console.log(
      `Done. Scanned ${scanned} page(s): ${inserted} inserted, ${scanned - inserted} already present.`
    );
    if (inserted > 0) {
      console.log(
        "Restart your Next.js / PM2 process (or wait 60s for the route cache TTL) so the live site serves the newly inserted route(s)."
      );
    }
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("Failed to seed missing pages:", err.message);
  process.exit(1);
});
