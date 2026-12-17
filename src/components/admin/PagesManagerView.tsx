"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AdminPagination } from "@/components/admin/AdminPagination";
import {
  PageReadModal,
  type ReadPageDetail,
} from "@/components/admin/PageReadModal";
import {
  createEmptyEditorState,
  PageSeoEditorModal,
  type EditorFormState,
} from "@/components/admin/PageSeoEditorModal";

interface PageListItem {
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
  viewCount?: number;
}

interface PagesManagerViewProps {
  variant: "blogs" | "pages" | "seo";
}

const PROTECTED_SLUGS = new Set(["home", "blog", "video-gallery"]);

export function PagesManagerView({ variant }: PagesManagerViewProps) {
  const defaultFilter = variant === "blogs" ? "blogs" : "all";

  const [items, setItems] = useState<PageListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "all" | "blogs" | "custom-blogs" | "core" | "seo-issues" | "custom-all"
  >(defaultFilter);
  const [loading, setLoading] = useState(true);
  const [syncingVideos, setSyncingVideos] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [readPage, setReadPage] = useState<ReadPageDetail | null>(null);
  const [editorState, setEditorState] = useState<EditorFormState | null>(null);
  const [editorTab, setEditorTab] = useState<"content" | "seo">(
    variant === "seo" ? "seo" : "content"
  );

  const showNotice = (type: "ok" | "err", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        search,
        filter,
        page: String(page),
        limit: String(pageSize),
      });
      const res = await fetch(`/api/admin/pages?${qs.toString()}`);
      const data = (await res.json()) as {
        items?: PageListItem[];
        total?: number;
        page?: number;
        totalPages?: number;
      };
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
      if (data.page) setPage(data.page);
    } catch {
      showNotice("err", "Failed to load pages.");
    } finally {
      setLoading(false);
    }
  }, [search, filter, page, pageSize]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  async function fetchFullPage(slug: string) {
    const res = await fetch(`/api/admin/pages?slug=${encodeURIComponent(slug)}`);
    if (!res.ok) {
      throw new Error("Failed to load page details.");
    }
    const data = (await res.json()) as {
      page: ReadPageDetail & {
        viewCount?: number;
        content: ReadPageDetail["content"] & { bodyHtml?: string; mainHtml: string };
      };
    };
    return data.page;
  }

  async function handleRead(slug: string) {
    try {
      const rec = await fetchFullPage(slug);
      setReadPage(rec);
    } catch {
      showNotice("err", "Could not load page preview.");
    }
  }

  async function handleEdit(slug: string) {
    try {
      const rec = await fetchFullPage(slug);
      const firstStr = (v: string | string[] | undefined) =>
        typeof v === "string" ? v : Array.isArray(v) ? v[0] || "" : "";

      const isBlog = variant === "blogs" || Boolean(rec.isBlog);
      const fallbackFeatured = rec.featuredImage || firstStr(rec.seo.openGraph?.image) || "";
      setEditorTab(variant === "seo" ? "seo" : "content");
      setEditorState({
        mode: isBlog ? "edit-blog" : "edit-page",
        useRawHtml: false,
        slug: rec.slug,
        title: rec.content.h1[0] || rec.seo.title || rec.slug,
        h1: rec.content.h1[0] || "",
        category: rec.category || (isBlog ? "Orthopedics" : "Page"),
        authorName: rec.authorName || "Dr. Rajinder Singh",
        publishedAt: rec.publishedAt || rec.sitemap.lastmod || "",
        featuredImage: fallbackFeatured,
        excerpt: rec.excerpt || rec.seo.description || "",
        bodyHtml: rec.content.bodyHtml || "",
        mainHtml: rec.content.mainHtml || "",
        viewCount: Number(rec.viewCount || 0),
        inSitemap: rec.sitemap.inSitemap,
        seoTitle: rec.seo.title || "",
        seoDescription: rec.seo.description || "",
        seoKeywords: rec.seo.keywords || "",
        seoRobots: rec.seo.robots || "index, follow",
        seoCanonical: rec.seo.canonical || `https://kalyanhospital.com${rec.route}`,
        ogTitle: firstStr(rec.seo.openGraph?.title),
        ogDescription: firstStr(rec.seo.openGraph?.description),
        ogType: firstStr(rec.seo.openGraph?.type) || (isBlog ? "article" : "website"),
        ogImage: firstStr(rec.seo.openGraph?.image),
        twitterCard: rec.seo.twitter?.card || "summary_large_image",
        twitterTitle: rec.seo.twitter?.title || "",
        twitterDescription: rec.seo.twitter?.description || "",
        twitterImage: rec.seo.twitter?.image || "",
        jsonLdText: JSON.stringify(rec.seo.jsonLd || [], null, 2),
      });
    } catch {
      showNotice("err", "Could not open editor.");
    }
  }

  async function handleDelete(slug: string) {
    if (!confirm(`Delete "/${slug}/"? This will remove the page and update sitemap/llms.txt.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/pages?slug=${encodeURIComponent(slug)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        showNotice("err", data.message || "Delete failed.");
        return;
      }
      setReadPage(null);
      showNotice("ok", `Deleted /${slug}/`);
      loadList();
    } catch {
      showNotice("err", "Delete failed.");
    }
  }

  async function handleSyncVideos() {
    setSyncingVideos(true);
    try {
      const res = await fetch("/api/admin/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" }),
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        showNotice("err", data.message || "Failed to fetch latest videos.");
        return;
      }
      showNotice("ok", data.message || "Latest videos fetched and saved to DB.");
      loadList();
    } catch {
      showNotice("err", "Failed to fetch latest videos.");
    } finally {
      setSyncingVideos(false);
    }
  }

  return (
    <div className="adm-card adm-card-fill">
      {notice && (
        <div className={`adm-notice ${notice.type === "ok" ? "adm-notice-ok" : "adm-notice-err"}`}>
          {notice.text}
        </div>
      )}

      <div className="adm-toolbar">
        <div className="adm-toolbar-group">
          <input
            type="text"
            className="adm-input"
            style={{ maxWidth: 280 }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search route, slug, or title..."
          />
          <select
            className="adm-select"
            style={{ maxWidth: 210 }}
            value={filter}
            onChange={(e) => {
              setFilter(
                e.target.value as
                  | "all"
                  | "blogs"
                  | "custom-blogs"
                  | "core"
                  | "seo-issues"
                  | "custom-all"
              );
              setPage(1);
            }}
          >
            {variant === "blogs" && (
              <>
                <option value="blogs">All Blogs ({total})</option>
                <option value="custom-blogs">Admin-Created Blogs</option>
              </>
            )}
            {variant === "pages" && (
              <>
                <option value="all">All Pages ({total})</option>
                <option value="custom-all">Admin-Created Pages &amp; Blogs</option>
                <option value="core">Core &amp; Treatment Pages</option>
                <option value="blogs">Blog Posts</option>
              </>
            )}
            {variant === "seo" && (
              <>
                <option value="all">All Pages ({total})</option>
                <option value="seo-issues">Pages with SEO Warnings</option>
                <option value="blogs">Blog Posts</option>
                <option value="core">Core &amp; Treatment Pages</option>
              </>
            )}
          </select>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {variant === "pages" && (
            <button
              type="button"
              className="adm-btn"
              disabled={syncingVideos}
              onClick={handleSyncVideos}
            >
              {syncingVideos ? "Syncing Videos..." : "Fetch Latest Videos"}
            </button>
          )}
          {(variant === "pages" || variant === "seo") && (
            <button
              type="button"
              className="adm-btn adm-btn-dark"
              onClick={() => {
                setEditorTab(variant === "seo" ? "seo" : "content");
                setEditorState(createEmptyEditorState("create-page"));
              }}
            >
              + New SEO Page
            </button>
          )}
          <button
            type="button"
            className="adm-btn adm-btn-primary"
            onClick={() => {
              setEditorTab("content");
              setEditorState(createEmptyEditorState("create-blog"));
            }}
          >
            + New Blog
          </button>
        </div>
      </div>

      <div className="adm-table-wrap">
        {loading ? (
          <p style={{ color: "#64748b", fontSize: 13.5 }}>Loading records...</p>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th style={{ width: "28%" }}>Route</th>
                <th style={{ width: "32%" }}>
                  {variant === "seo" ? "SEO Title" : "Title"}
                </th>
                <th className="adm-hide-mobile" style={{ width: "15%" }}>
                  {variant === "seo" ? "SEO Health" : variant === "blogs" ? "Views" : "Type"}
                </th>
                <th className="adm-hide-tablet" style={{ width: "8%" }}>
                  Sitemap
                </th>
                <th style={{ width: "17%" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ color: "#64748b", padding: 16 }}>
                    No matching items found.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const titleLen = item.seoTitle.length;
                  const hasDesc = item.seoDescription.length > 0;
                  const isProtected = PROTECTED_SLUGS.has(item.slug);
                  return (
                    <tr key={item.slug}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                        <a
                          href={item.route}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: "#2563eb", textDecoration: "none", fontWeight: 600 }}
                          title={item.route}
                        >
                          {item.route}
                        </a>
                      </td>
                      <td style={{ fontWeight: 600 }} title={item.title}>
                        {item.title}
                      </td>
                      <td className="adm-hide-mobile">
                        {variant === "seo" ? (
                          <div style={{ display: "flex", gap: 4 }}>
                            <span
                              className={`adm-badge ${
                                titleLen > 0 && titleLen <= 65
                                  ? "adm-badge-green"
                                  : "adm-badge-amber"
                              }`}
                            >
                              {titleLen}c
                            </span>
                            <span
                              className={`adm-badge ${hasDesc ? "adm-badge-green" : "adm-badge-red"}`}
                            >
                              {hasDesc ? "Desc" : "NoDesc"}
                            </span>
                          </div>
                        ) : variant === "blogs" ? (
                          <span className="adm-badge adm-badge-blue">
                            {Number(item.viewCount || 0)} views
                          </span>
                        ) : (
                          <span
                            className={`adm-badge ${
                              item.isCustom
                                ? "adm-badge-blue"
                                : item.isBlog
                                  ? "adm-badge-slate"
                                  : "adm-badge-amber"
                            }`}
                          >
                            {item.isCustom ? "Custom" : item.isBlog ? "Blog" : "Page"}
                          </span>
                        )}
                      </td>
                      <td className="adm-hide-tablet">
                        <span
                          className={`adm-badge ${
                            item.inSitemap ? "adm-badge-green" : "adm-badge-slate"
                          }`}
                        >
                          {item.inSitemap ? "Yes" : "No"}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 4 }}>
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm"
                            onClick={() => handleRead(item.slug)}
                          >
                            View
                          </button>
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm adm-btn-dark"
                            onClick={() => handleEdit(item.slug)}
                          >
                            Edit
                          </button>
                          {!isProtected && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm adm-btn-danger"
                              onClick={() => handleDelete(item.slug)}
                            >
                              Del
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      <AdminPagination
        page={page}
        totalPages={totalPages}
        totalItems={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(sz) => {
          setPageSize(sz);
          setPage(1);
        }}
      />

      {readPage && (
        <PageReadModal
          page={readPage}
          onClose={() => setReadPage(null)}
          onEdit={() => {
            const slug = readPage.slug;
            setReadPage(null);
            handleEdit(slug);
          }}
          onDelete={
            !PROTECTED_SLUGS.has(readPage.slug)
              ? () => handleDelete(readPage.slug)
              : undefined
          }
        />
      )}

      {editorState && (
        <PageSeoEditorModal
          initialState={editorState}
          defaultTab={editorTab}
          onClose={() => setEditorState(null)}
          onSaved={(route) => {
            setEditorState(null);
            showNotice("ok", `Saved and published ${route}`);
            loadList();
          }}
        />
      )}
    </div>
  );
}
