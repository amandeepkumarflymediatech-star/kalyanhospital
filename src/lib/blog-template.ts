export interface BlogInput {
  title: string;
  slug: string;
  category: string;
  authorName: string;
  publishedAt: string;
  featuredImage: string;
  excerpt: string;
  bodyHtml: string;
  viewCount?: number;
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
}

export function formatReadableDate(isoDate: string): string {
  try {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString("en-US", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  } catch {
    return isoDate;
  }
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildBlogPostMainHtml(input: BlogInput): string {
  const safeTitle = escapeHtml(input.title);
  const safeCategory = escapeHtml(input.category || "Orthopedics");
  const safeAuthor = escapeHtml(input.authorName || "Dr. Rajinder Singh");
  const safeDate = escapeHtml(formatReadableDate(input.publishedAt));
  const safeExcerpt = escapeHtml(input.excerpt || "");
  const safeImg = escapeHtml(input.featuredImage || "");
  const viewCount = Number(input.viewCount || 0);

  // If user entered plain text without HTML block tags, convert double-newlines into <p>
  const rawBody = input.bodyHtml.trim();
  const formattedBody = /<(p|h1|h2|h3|h4|ul|ol|div|section|blockquote|table)\b/i.test(
    rawBody
  )
    ? rawBody
    : rawBody
        .split(/\n{2,}/)
        .map((para) => `<p>${escapeHtml(para).replace(/\n/g, "<br>")}</p>`)
        .join("\n");

  return `
<!-- Page Hero -->
<section class="page-hero" style="padding: 40px 0 30px;">
  <div class="container" style="max-width: 900px;">
    <div style="display:flex; align-items:center; gap:12px; margin-bottom:16px;">
      <span style="background:rgba(255,255,255,0.2); color:#fff; font-size:0.75rem; font-weight:700; padding:4px 12px; border-radius:20px; text-transform:uppercase; letter-spacing:0.5px;">
        ${safeCategory}
      </span>
      <span style="color:rgba(255,255,255,0.85); font-size:0.85rem;">
        Published on ${safeDate}
      </span>
    </div>
    <h1 class="page-hero-title" style="font-size: clamp(1.8rem, 4vw, 2.5rem); line-height: 1.3; margin-bottom: 16px;">
      ${safeTitle}
    </h1>
    <div style="display:flex; align-items:center; gap:12px; color:rgba(255,255,255,0.9); font-size:0.9rem;">
      <span>By <strong>${safeAuthor}</strong></span>
      <span>•</span>
      <span data-kalyan-blog-views="1">${viewCount} views</span>
    </div>
  </div>
</section>

<!-- Breadcrumbs -->
<nav class="breadcrumbs-nav" aria-label="Breadcrumb">
  <div class="container">
    <ol class="breadcrumbs-list">
      <li class="breadcrumb-item"><a href="/">Home</a></li>
      <li class="breadcrumb-item"><a href="/blog/">Health Blog</a></li>
      <li class="breadcrumb-item active" aria-current="page">${safeTitle}</li>
    </ol>
  </div>
</nav>

<!-- Main Article Content Section -->
<div class="container section" style="padding-top:20px;">
  <div style="display:grid; grid-template-columns: minmax(0, 1fr) 320px; gap:40px; align-items:start;">
    <article class="blog-article-body" style="background:#fff; border-radius:12px; padding:32px; border:1px solid #e2e8f0; box-shadow:0 1px 3px rgba(0,0,0,0.04);">
      ${
        safeImg
          ? `<div style="margin-bottom:28px; border-radius:10px; overflow:hidden; background:#f8fafc; border:1px solid #f1f5f9;">
               <img src="${safeImg}" alt="${safeTitle}" style="width:100%; height:auto; max-height:520px; object-fit:contain; display:block; margin:0 auto;">
             </div>`
          : ""
      }
      ${
        safeExcerpt
          ? `<div style="font-size:1.1rem; line-height:1.7; color:#334155; font-weight:500; margin-bottom:28px; border-left:4px solid var(--primary-red); background:#fef2f2; padding:16px 20px; border-radius:0 8px 8px 0;">
               ${safeExcerpt}
             </div>`
          : ""
      }
      <div class="blog-rich-content" style="color:#334155; font-size:1rem; line-height:1.8;">
        ${formattedBody}
      </div>
    </article>

    <aside style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:24px; position:sticky; top:96px;">
      <h3 style="font-size:1.15rem; font-weight:700; color:#0f172a; margin-bottom:10px;">Book a Consultation</h3>
      <p style="font-size:0.9rem; color:#475569; margin-bottom:16px; line-height:1.6;">
        Have questions about joint replacement or spine care? Speak with Kalyan Hospital specialists in Ludhiana.
      </p>
      <a href="/appointment/" class="btn btn-primary" style="display:block; text-align:center; width:100%; padding:12px; border-radius:8px; margin-bottom:10px;">
        Book Appointment
      </a>
      <a href="tel:+919915048877" class="btn btn-outline" style="display:block; text-align:center; width:100%; padding:10px; border-radius:8px;">
        Call +91-99150-48877
      </a>
    </aside>
  </div>
</div>
<style>
  @media (max-width: 991px) {
    .container.section > div[style*="grid-template-columns: minmax(0, 1fr) 320px"] {
      grid-template-columns: 1fr !important;
    }
  }
  .blog-rich-content h2 { font-size:1.5rem; font-weight:700; color:#0f172a; margin:24px 0 12px; }
  .blog-rich-content h3 { font-size:1.2rem; font-weight:700; color:#0f172a; margin:20px 0 10px; }
  .blog-rich-content p { margin-bottom:16px; }
  .blog-rich-content ul, .blog-rich-content ol { margin:0 0 16px 20px; }
  .blog-rich-content li { margin-bottom:6px; }
</style>
`;
}

export function buildBlogCardHtml(card: {
  route: string;
  title: string;
  category: string;
  excerpt: string;
  featuredImage: string;
  authorName: string;
  publishedAt: string;
  viewCount?: number;
}): string {
  const safeRoute = escapeHtml(card.route);
  const safeTitle = escapeHtml(card.title);
  const safeCat = escapeHtml(card.category || "Orthopedics");
  const safeExcerpt = escapeHtml(
    (card.excerpt || "").slice(0, 175) +
      ((card.excerpt || "").length > 175 ? "..." : "")
  );
  const safeAuthor = escapeHtml(card.authorName || "Dr. Rajinder Singh");
  const safeDate = escapeHtml(formatReadableDate(card.publishedAt));
  const viewCount = Number(card.viewCount || 0);
  const imgSrc = escapeHtml(
    card.featuredImage || "/assets/images/logo/kalyan-logo.png"
  );

  return `<article class="card" style="padding:0; overflow:hidden; display:flex; flex-direction:column; border-radius:12px; border:1px solid #e2e8f0; transition:transform 0.2s, box-shadow 0.2s;">
  <div style="width:100%; aspect-ratio:16/9; max-height:240px; background:#f8fafc; overflow:hidden; position:relative; display:flex; align-items:center; justify-content:center;">
    <img src="${imgSrc}" alt="${safeTitle}" style="width:100%; height:100%; object-fit:contain;" loading="lazy">
    <span style="position:absolute; top:12px; left:12px; background:rgba(15,23,42,0.85); color:#fff; font-size:0.75rem; padding:4px 10px; border-radius:20px; font-weight:600; backdrop-filter:blur(4px);">
      ${safeCat}
    </span>
  </div>
  <div style="padding:22px 24px; display:flex; flex-direction:column; flex:1;">
    <div style="font-size:0.8rem; color:#94a3b8; margin-bottom:8px; display:flex; justify-content:space-between;">
      <span>${safeDate}</span>
      <span>${viewCount} views</span>
    </div>
    <h3 class="card-title" style="font-size:1.15rem; line-height:1.4; margin-bottom:12px;">
      <a href="${safeRoute}" style="color:#0f172a; text-decoration:none;">${safeTitle}</a>
    </h3>
    <p class="card-text" style="color:#475569; font-size:0.9rem; line-height:1.6; margin-bottom:18px; flex:1;">
      ${safeExcerpt}
    </p>
    <div style="display:flex; justify-content:space-between; align-items:center; padding-top:14px; border-top:1px solid #f1f5f9;">
      <span style="font-size:0.8rem; color:#64748b; font-weight:500;">By ${safeAuthor}</span>
      <a href="${safeRoute}" style="color:var(--primary-red); font-weight:700; font-size:0.88rem; text-decoration:none;">Read Article →</a>
    </div>
  </div>
</article>`;
}

export function injectLiveBlogViews(mainHtml: string, viewCount: number): string {
  const safeCount = Math.max(0, Number(viewCount || 0));
  if (/<span[^>]*data-kalyan-blog-views="1"[^>]*>.*?<\/span>/i.test(mainHtml)) {
    return mainHtml.replace(
      /<span[^>]*data-kalyan-blog-views="1"[^>]*>.*?<\/span>/i,
      `<span data-kalyan-blog-views="1">${safeCount} views</span>`
    );
  }
  if (/<span>\s*\d+\s*views\s*<\/span>/i.test(mainHtml)) {
    return mainHtml.replace(
      /<span>\s*\d+\s*views\s*<\/span>/i,
      `<span data-kalyan-blog-views="1">${safeCount} views</span>`
    );
  }
  return mainHtml;
}
