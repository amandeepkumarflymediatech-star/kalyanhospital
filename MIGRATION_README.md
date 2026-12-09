# Kalyan Hospital Website Migration Export

Full site snapshot of `https://kalyanhospital.com/` prepared for Next.js migration.

## Directory Structure

- `public/` — All **1,091** downloaded media and static asset files (**78.65 MB**), preserving original URL paths (e.g., `public/assets/images/logo/kalyan-logo.png`, `public/favicon.ico`, plus CSS, JS, and font files). Next.js serves `public/` directly at `/`, so existing relative asset paths resolve locally.
- `migration-data/index.json` — Master index of all **571** crawled page records (**570** HTTP `200`, **1** HTTP `404`).
- `migration-data/seo-inventory.json` — Compact route-keyed map of `title`, `description`, `keywords`, `robots`, `canonical`, `openGraph`, `twitter`, `otherMeta`, `jsonLd`, and `h1` for all 571 routes, ready for Next.js `generateMetadata()`.
- `migration-data/routes-summary.json` — Routes grouped by category (`coreAndUtility`: 21, `doctors`: 2, `blogListings`: 87, `videoGallery`: 5, `articlesAndServices`: 455, `brokenOrRedirectLoop`: 2).
- `migration-data/site-globals.json` — Extracted global `<header class="site-header">`, `<footer class="site-footer">`, mobile sticky footer, navigation links, footer links, global stylesheets/scripts, and Hospital JSON-LD schema from `/`.
- `migration-data/sitemap.json` — All 479 URLs from `sitemap.xml` plus 93 additional live URLs discovered via internal links (`/backpain/`, `/get-a-free-quote/`, `/video-gallery/?category=...`, `/blog/?...`).
- `migration-data/pages/<slug>.json` — Full per-page JSON containing SEO tags, JSON-LD, headings, breadcrumbs, `cleanText`, `mainHtml`, structured `sections`, `forms`, `tables`, `internalLinks`, `externalLinks`, and `media` (`images`, `videos`, `iframes`, `documents`).
- `migration-data/raw-html/<slug>.html` — Exact unmodified HTML response for every page.
- `migration-data/media-manifest.json` — Complete mapping of all 1,114 discovered asset URLs to local `public/` paths, HTTP statuses, MIME types, sizes, and referencing pages.
- `migration-data/page-errors.json` & `migration-data/media-errors.json` — Broken URLs encountered on the live server.

## Known Live Site Issues Found During Crawl

1. `https://kalyanhospital.com/robotic-knee-replacement-in-jalandhar/` (in `sitemap.xml`) currently returns an infinite `301 Moved Permanently` self-redirect loop on the origin server.
2. `https://kalyanhospital.com/Back-Pain-Causes-Diagnosis/` (linked internally) returns HTTP `404`.
3. 23 referenced media URLs (19 fallback `.jpg`/`.png` doctor/building images and 4 legacy `kalyan.codetest.store` staging images) return HTTP `404` on the origin server (recorded in `migration-data/media-errors.json`).
