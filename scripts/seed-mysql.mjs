import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

// Load .env.local or .env if present
for (const envFile of [".env.local", ".env"]) {
  const full = path.join(process.cwd(), envFile);
  if (fs.existsSync(full) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(full);
  }
}

const host = process.env.MYSQL_HOST || "127.0.0.1";
const port = Number(process.env.MYSQL_PORT || 3306);
const user = process.env.MYSQL_USER || "root";
const password = process.env.MYSQL_PASSWORD || "";
const database = process.env.MYSQL_DATABASE || "kalyanhospital";

const DATA_DIR = path.join(process.cwd(), "migration-data");
const SCHEMA_PATH = path.join(process.cwd(), "database", "schema.sql");

async function main() {
  console.log(`Connecting to MySQL at ${user}@${host}:${port}...`);

  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    allowPublicKeyRetrieval: process.env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL !== "false",
    multipleStatements: true,
  });

  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${database.replace(/`/g, "")}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await conn.query(`USE \`${database.replace(/`/g, "")}\`;`);

    const schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");
    await conn.query(schemaSql);
    console.log(`Schema applied on database "${database}".`);

    // 1. Seed site_globals
    const globals = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, "site-globals.json"), "utf8")
    );
    await conn.execute(
      `INSERT INTO site_globals
        (id, header_html, footer_html, mobile_sticky_footer_html, custom_head_scripts, custom_footer_scripts, robots_txt, llms_txt, hospital_json_ld, nav_links_json, footer_links_json)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        header_html = VALUES(header_html),
        footer_html = VALUES(footer_html),
        mobile_sticky_footer_html = VALUES(mobile_sticky_footer_html),
        hospital_json_ld = VALUES(hospital_json_ld),
        nav_links_json = VALUES(nav_links_json),
        footer_links_json = VALUES(footer_links_json)`,
      [
        globals.headerHtml || "",
        globals.footerHtml || "",
        globals.mobileStickyFooterHtml || "",
        globals.customHeadScripts || "",
        globals.customFooterScripts || "",
        globals.robotsTxt || "",
        globals.llmsTxt || "",
        JSON.stringify(globals.hospitalJsonLd || []),
        JSON.stringify(globals.navLinks || []),
        JSON.stringify(globals.footerLinks || []),
      ]
    );
    console.log("Seeded site_globals.");

    // 2. Seed chatbot_config
    const chatbotData = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, "chatbot-questions.json"), "utf8")
    );
    const { questions = [], ...settings } = chatbotData;
    await conn.execute(
      `INSERT INTO chatbot_config (id, settings_json, questions_json)
       VALUES (1, ?, ?)
       ON DUPLICATE KEY UPDATE
        settings_json = VALUES(settings_json),
        questions_json = VALUES(questions_json)`,
      [JSON.stringify(settings), JSON.stringify(questions)]
    );
    console.log(`Seeded chatbot_config (${questions.length} questions).`);

    // 3. Seed pages
    const indexData = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, "index.json"), "utf8")
    );

    const upsertSql = `
      INSERT INTO pages (
        slug, route, url, status, in_sitemap, is_blog, is_custom,
        category, excerpt, featured_image, author_name, published_at,
        lastmod, changefreq, priority,
        title, description, keywords, robots, canonical,
        open_graph_json, twitter_json, other_meta_json, json_ld_json,
        h1_json, headings_json, breadcrumbs_json, clean_text, word_count, view_count,
        main_html, stylesheets_json, scripts_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        route = VALUES(route),
        url = VALUES(url),
        status = VALUES(status),
        in_sitemap = VALUES(in_sitemap),
        is_blog = VALUES(is_blog),
        lastmod = VALUES(lastmod),
        changefreq = VALUES(changefreq),
        priority = VALUES(priority),
        title = VALUES(title),
        description = VALUES(description),
        keywords = VALUES(keywords),
        robots = VALUES(robots),
        canonical = VALUES(canonical),
        open_graph_json = VALUES(open_graph_json),
        twitter_json = VALUES(twitter_json),
        other_meta_json = VALUES(other_meta_json),
        json_ld_json = VALUES(json_ld_json),
        h1_json = VALUES(h1_json),
        headings_json = VALUES(headings_json),
        breadcrumbs_json = VALUES(breadcrumbs_json),
        clean_text = VALUES(clean_text),
        word_count = VALUES(word_count),
        view_count = GREATEST(view_count, VALUES(view_count)),
        main_html = VALUES(main_html),
        stylesheets_json = VALUES(stylesheets_json),
        scripts_json = VALUES(scripts_json)
    `;

    let seeded = 0;
    for (const entry of indexData.pages) {
      const pagePath = path.join(DATA_DIR, entry.dataFile);
      if (!fs.existsSync(pagePath)) continue;
      const page = JSON.parse(fs.readFileSync(pagePath, "utf8"));
      const isBlog =
        Boolean(page.isBlog) ||
        (page.content?.breadcrumbs || []).some((b) => b.href === "/blog/")
          ? 1
          : 0;
      const viewMatch = (page.content?.mainHtml || "").match(/<span>\s*(\d+)\s*views\s*<\/span>/i);
      const initialViews = Number(page.viewCount ?? (viewMatch ? viewMatch[1] : 0)) || 0;

      await conn.execute(upsertSql, [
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
        page.content?.mainHtml || "",
        JSON.stringify(page.pageAssets?.stylesheets || []),
        JSON.stringify(page.pageAssets?.scripts || []),
      ]);

      seeded++;
      if (seeded % 100 === 0) {
        console.log(`Seeded ${seeded}/${indexData.pages.length} pages...`);
      }
    }

    console.log(`Done! Seeded ${seeded} pages into MySQL database "${database}".`);

    // 4. Seed faqs
    const faqsFile = path.join(DATA_DIR, "faqs.json");
    if (fs.existsSync(faqsFile)) {
      const faqsJson = JSON.parse(fs.readFileSync(faqsFile, "utf8"));
      const faqItems = faqsJson.items || [];
      const [existingFaqRows] = await conn.query("SELECT COUNT(*) AS cnt FROM faqs");
      if (existingFaqRows[0]?.cnt === 0 && faqItems.length > 0) {
        for (const f of faqItems) {
          await conn.execute(
            "INSERT INTO faqs (question, answer_html, category, placement, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?)",
            [
              f.question,
              f.answerHtml || "",
              f.category || "Orthopedics",
              f.placement || "both",
              f.sortOrder || 1,
              f.isActive === false ? 0 : 1,
            ]
          );
        }
        console.log(`Seeded ${faqItems.length} FAQs.`);
      }
    }

    // 5. Seed videos from migration-data/pages/video-gallery*.json
    const [existingVideoRows] = await conn.query("SELECT COUNT(*) AS cnt FROM videos");
    if (existingVideoRows[0]?.cnt === 0) {
      const vgFile = path.join(DATA_DIR, "pages", "video-gallery.json");
      if (fs.existsSync(vgFile)) {
        const vg = JSON.parse(fs.readFileSync(vgFile, "utf8"));
        const itemList = (vg.seo?.jsonLd || []).find((j) => j["@type"] === "ItemList");
        const list = itemList?.itemListElement || [];

        const catMap = new Map();
        const catFiles = [
          ["Joint Care", "video-gallery__q_category-Joint-Care.json"],
          ["Orthopedics", "video-gallery__q_category-Orthopedics.json"],
          ["Robotic Knee Surgery", "video-gallery__q_category-Robotic-Knee-Surgery.json"],
          ["Spine Surgery", "video-gallery__q_category-Spine-Surgery.json"],
        ];
        for (const [catName, fileName] of catFiles) {
          const cf = path.join(DATA_DIR, "pages", fileName);
          if (!fs.existsSync(cf)) continue;
          const cd = JSON.parse(fs.readFileSync(cf, "utf8"));
          const cList = (cd.seo?.jsonLd || []).find((j) => j["@type"] === "ItemList")?.itemListElement || [];
          for (const item of cList) {
            const match = String(item.embedUrl || item.contentUrl || "").match(/(?:embed\/|v=)([a-zA-Z0-9_-]{6,})/);
            if (match) catMap.set(match[1], catName);
          }
        }

        let videoSeedCount = 0;
        for (let i = 0; i < list.length; i++) {
          const v = list[i];
          const match = String(v.embedUrl || v.contentUrl || "").match(/(?:embed\/|v=)([a-zA-Z0-9_-]{6,})/);
          if (!match) continue;
          const ytId = match[1];
          const thumb = Array.isArray(v.thumbnailUrl) && v.thumbnailUrl[0]
            ? v.thumbnailUrl[0]
            : `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`;
          await conn.execute(
            `INSERT IGNORE INTO videos
              (youtube_id, title, description, category, thumbnail_url, published_at, is_featured, is_active, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
            [
              ytId,
              v.name || "Hospital Video",
              v.description || "",
              catMap.get(ytId) || "Orthopedics",
              thumb,
              v.uploadDate || new Date().toISOString(),
              i === 0 ? 1 : 0,
              i + 1,
            ]
          );
          videoSeedCount++;
        }
        console.log(`Seeded ${videoSeedCount} videos.`);
      }
    }
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("MySQL seed failed:", err.message);
  process.exit(1);
});
