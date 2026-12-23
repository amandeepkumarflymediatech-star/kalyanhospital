"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AdminPagination } from "@/components/admin/AdminPagination";

interface StatsData {
  storage: "mysql" | "json";
  totalPages: number;
  totalBlogs: number;
  customBlogs: number;
  customPages: number;
  sitemapPages: number;
  seoIssues: number;
  inquiriesCount: number;
  chatbotCount: number;
  hasHeadScripts: boolean;
  hasFooterScripts: boolean;
}

export function AdminOverviewClient({ initialStats }: { initialStats: StatsData }) {
  const [tableTab, setTableTab] = useState<"pages" | "leads">("pages");
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      if (tableTab === "pages") {
        const res = await fetch(`/api/admin/pages?page=${page}&limit=${pageSize}`);
        const data = (await res.json()) as {
          items?: Array<Record<string, unknown>>;
          total?: number;
          totalPages?: number;
        };
        setRows(data.items || []);
        setTotalItems(data.total || 0);
        setTotalPages(data.totalPages || 1);
      } else {
        const res = await fetch(`/api/admin/inquiries?page=${page}&limit=${pageSize}`);
        const data = (await res.json()) as {
          inquiries?: Array<Record<string, unknown>>;
          inquiriesTotal?: number;
          inquiriesTotalPages?: number;
        };
        setRows(data.inquiries || []);
        setTotalItems(data.inquiriesTotal || 0);
        setTotalPages(data.inquiriesTotalPages || 1);
      }
    } finally {
      setLoading(false);
    }
  }, [tableTab, page]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  return (
    <div className="adm-page-fill">
      {/* Compact Stats Row */}
      <div className="adm-stats-grid">
        <div className="adm-stat-card">
          <div className="adm-stat-label">Active Pages</div>
          <div className="adm-stat-value">{initialStats.totalPages}</div>
          <div className="adm-stat-sub">{initialStats.sitemapPages} in sitemap.xml</div>
        </div>
        <div className="adm-stat-card">
          <div className="adm-stat-label">Blogs</div>
          <div className="adm-stat-value">{initialStats.totalBlogs}</div>
          <div className="adm-stat-sub">{initialStats.customBlogs} custom published</div>
        </div>
        <div className="adm-stat-card">
          <div className="adm-stat-label">Bookings &amp; Leads</div>
          <div className="adm-stat-value">{initialStats.inquiriesCount}</div>
          <div className="adm-stat-sub">{initialStats.chatbotCount} chatbot leads</div>
        </div>
        <div className="adm-stat-card">
          <div className="adm-stat-label">SEO Warnings</div>
          <div className="adm-stat-value">{initialStats.seoIssues}</div>
          <div className="adm-stat-sub">
            {initialStats.hasHeadScripts || initialStats.hasFooterScripts
              ? "Scripts active"
              : "No global scripts"}
          </div>
        </div>
      </div>

      {/* Quick Actions Strip */}
      <div className="adm-card" style={{ padding: "12px 16px", flexShrink: 0 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/admin/blogs/" className="adm-btn adm-btn-primary adm-btn-sm">
              + Add Blog
            </Link>
            <Link href="/admin/pages/" className="adm-btn adm-btn-dark adm-btn-sm">
              + Dynamic Page
            </Link>
            <Link href="/admin/videos/" className="adm-btn adm-btn-sm">
              Video Gallery Sync
            </Link>
            <Link href="/admin/seo/" className="adm-btn adm-btn-sm">
              SEO Center
            </Link>
            <Link href="/admin/scripts/" className="adm-btn adm-btn-sm">
              Header/Footer Scripts
            </Link>
            <Link href="/admin/crawler/" className="adm-btn adm-btn-sm">
              Sitemap / Robots / llms.txt
            </Link>
          </div>
          <span className={`adm-badge ${initialStats.storage === "mysql" ? "adm-badge-green" : "adm-badge-amber"}`}>
            {initialStats.storage === "mysql" ? "MySQL Connected" : "JSON Local Mode"}
          </span>
        </div>
      </div>

      {/* Paginated Overview Table */}
      <div className="adm-card adm-card-fill">
        <div className="adm-toolbar" style={{ marginBottom: 10 }}>
          <div className="adm-tabs">
            <button
              type="button"
              className={`adm-btn adm-btn-sm ${tableTab === "pages" ? "adm-btn-dark" : ""}`}
              onClick={() => {
                setTableTab("pages");
                setPage(1);
              }}
            >
              Pages &amp; Blogs ({initialStats.totalPages})
            </button>
            <button
              type="button"
              className={`adm-btn adm-btn-sm ${tableTab === "leads" ? "adm-btn-dark" : ""}`}
              onClick={() => {
                setTableTab("leads");
                setPage(1);
              }}
            >
              Recent Leads ({initialStats.inquiriesCount})
            </button>
          </div>
          <Link
            href={tableTab === "pages" ? "/admin/pages/" : "/admin/leads/"}
            className="adm-btn adm-btn-sm"
          >
            Open Full View →
          </Link>
        </div>

        <div className="adm-table-wrap">
          {loading ? (
            <p style={{ color: "#64748b", fontSize: 13 }}>Loading...</p>
          ) : tableTab === "pages" ? (
            <table className="adm-table">
              <thead>
                <tr>
                  <th style={{ width: "36%" }}>Route</th>
                  <th style={{ width: "44%" }}>Title</th>
                  <th className="adm-hide-mobile" style={{ width: "20%" }}>
                    Type
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={String(r.slug || i)}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                      <a
                        href={String(r.route || "/")}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "#2563eb", textDecoration: "none" }}
                      >
                        {String(r.route || "")}
                      </a>
                    </td>
                    <td style={{ fontWeight: 600 }}>{String(r.title || "")}</td>
                    <td className="adm-hide-mobile">
                      <span className={`adm-badge ${r.isCustom ? "adm-badge-blue" : r.isBlog ? "adm-badge-slate" : "adm-badge-amber"}`}>
                        {r.isCustom ? "Custom" : r.isBlog ? "Blog" : "Page"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="adm-table">
              <thead>
                <tr>
                  <th style={{ width: "28%" }}>Type</th>
                  <th style={{ width: "26%" }}>Name</th>
                  <th style={{ width: "24%" }}>Phone</th>
                  <th className="adm-hide-mobile" style={{ width: "22%" }}>
                    Email
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ color: "#64748b", padding: 14 }}>
                      {initialStats.storage === "mysql"
                        ? "No inquiries submitted yet."
                        : "Connect MySQL in .env.local to store and view bookings & contact leads."}
                    </td>
                  </tr>
                ) : (
                  rows.map((r, i) => (
                    <tr key={String(r.id || i)}>
                      <td>
                        <span className="adm-badge adm-badge-blue">
                          {String(r.inquiry_type || "")}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600 }}>{String(r.name || "-")}</td>
                      <td>{String(r.phone || "-")}</td>
                      <td className="adm-hide-mobile">{String(r.email || "-")}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        <AdminPagination
          page={page}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
