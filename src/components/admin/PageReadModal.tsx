"use client";

import React from "react";

export interface ReadPageDetail {
  slug: string;
  route: string;
  url: string;
  isBlog?: boolean;
  isCustom?: boolean;
  category?: string | null;
  authorName?: string | null;
  publishedAt?: string | null;
  featuredImage?: string | null;
  excerpt?: string | null;
  sitemap: {
    inSitemap: boolean;
    lastmod: string | null;
  };
  seo: {
    title: string | null;
    description: string | null;
    keywords: string | null;
    robots: string | null;
    canonical: string | null;
    openGraph: Record<string, string | string[]>;
    twitter: Record<string, string>;
    jsonLd: Array<Record<string, unknown>>;
  };
  content: {
    h1: string[];
    cleanText: string;
    wordCount: number;
  };
}

interface PageReadModalProps {
  page: ReadPageDetail;
  onClose: () => void;
  onEdit: () => void;
  onDelete?: () => void;
}

export function PageReadModal({
  page,
  onClose,
  onEdit,
  onDelete,
}: PageReadModalProps) {
  return (
    <div className="adm-modal-overlay" onClick={onClose}>
      <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            marginBottom: 16,
            paddingBottom: 12,
            borderBottom: "1px solid #e2e8f0",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 4 }}>
              <span className={`adm-badge ${page.isBlog ? "adm-badge-blue" : "adm-badge-amber"}`}>
                {page.isBlog ? "Blog / Article" : "Page"}
              </span>
              <span className={`adm-badge ${page.sitemap.inSitemap ? "adm-badge-green" : "adm-badge-slate"}`}>
                {page.sitemap.inSitemap ? "In Sitemap" : "Excluded from Sitemap"}
              </span>
              <span style={{ fontSize: 12, color: "#64748b" }}>
                {page.content.wordCount} words
              </span>
            </div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
              {page.content.h1[0] || page.seo.title || page.slug}
            </h2>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a
              href={page.route}
              target="_blank"
              rel="noreferrer"
              className="adm-btn adm-btn-sm"
            >
              Open Live ↗
            </a>
            <button type="button" className="adm-btn adm-btn-sm adm-btn-dark" onClick={onEdit}>
              Edit
            </button>
            {onDelete && (
              <button type="button" className="adm-btn adm-btn-sm adm-btn-danger" onClick={onDelete}>
                Delete
              </button>
            )}
            <button type="button" className="adm-btn adm-btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="adm-two-col" style={{ marginBottom: 14 }}>
          <div style={{ background: "#f8fafc", padding: 14, borderRadius: 10, border: "1px solid #e2e8f0" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 8 }}>
              SEO METADATA
            </div>
            <div style={{ fontSize: 13, display: "flex", flexDirection: "column", gap: 6 }}>
              <div><strong>Route:</strong> <code>{page.route}</code></div>
              <div><strong>SEO Title:</strong> {page.seo.title || "-"}</div>
              <div><strong>Meta Description:</strong> {page.seo.description || "-"}</div>
              <div><strong>Keywords:</strong> {page.seo.keywords || "-"}</div>
              <div><strong>Canonical:</strong> <code>{page.seo.canonical || "-"}</code></div>
              <div><strong>Robots:</strong> {page.seo.robots || "index, follow"}</div>
            </div>
          </div>

          <div style={{ background: "#f8fafc", padding: 14, borderRadius: 10, border: "1px solid #e2e8f0" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 8 }}>
              ARTICLE / PAGE DETAILS
            </div>
            <div style={{ fontSize: 13, display: "flex", flexDirection: "column", gap: 6 }}>
              <div><strong>Category:</strong> {page.category || "-"}</div>
              <div><strong>Author:</strong> {page.authorName || "-"}</div>
              <div><strong>Published:</strong> {page.publishedAt || page.sitemap.lastmod || "-"}</div>
              <div><strong>Open Graph Title:</strong> {String(page.seo.openGraph?.title || "-")}</div>
              <div><strong>Twitter Card:</strong> {String(page.seo.twitter?.card || "-")}</div>
              <div><strong>JSON-LD Schemas:</strong> {page.seo.jsonLd?.length || 0}</div>
            </div>
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 6 }}>
            EXTRACTED CONTENT PREVIEW
          </div>
          <div
            style={{
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: 10,
              padding: 14,
              fontSize: 13,
              lineHeight: 1.6,
              color: "#334155",
              maxHeight: 190,
              overflowY: "auto",
            }}
          >
            {page.content.cleanText
              ? page.content.cleanText.slice(0, 1200) +
                (page.content.cleanText.length > 1200 ? "..." : "")
              : "No text content."}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 6 }}>
            STRUCTURED DATA (JSON-LD)
          </div>
          <pre
            style={{
              margin: 0,
              background: "#0f172a",
              color: "#e2e8f0",
              borderRadius: 10,
              padding: 12,
              fontSize: 11.5,
              maxHeight: 160,
              overflow: "auto",
            }}
          >
            {JSON.stringify(page.seo.jsonLd || [], null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
}
