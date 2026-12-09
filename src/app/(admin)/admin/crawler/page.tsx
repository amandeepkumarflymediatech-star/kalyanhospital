"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AdminPagination } from "@/components/admin/AdminPagination";

interface SitemapEntry {
  loc: string;
  lastmod: string | null;
  changefreq: string | null;
  priority: string | null;
}

export default function AdminCrawlerFilesPage() {
  const [activeTab, setActiveTab] = useState<"robots" | "llms" | "sitemap">("robots");
  const [robotsTxt, setRobotsTxt] = useState("");
  const [defaultRobotsTxt, setDefaultRobotsTxt] = useState("");
  const [llmsTxt, setLlmsTxt] = useState("");
  const [generatedLlmsTxt, setGeneratedLlmsTxt] = useState("");

  // Paginated sitemap state
  const [sitemapEntries, setSitemapEntries] = useState<SitemapEntry[]>([]);
  const [sitemapCount, setSitemapCount] = useState(0);
  const [sitemapFilteredCount, setSitemapFilteredCount] = useState(0);
  const [sitemapPage, setSitemapPage] = useState(1);
  const [sitemapLimit, setSitemapLimit] = useState(8);
  const [sitemapTotalPages, setSitemapTotalPages] = useState(1);
  const [sitemapSearch, setSitemapSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadConfig = useCallback(async (initial = false) => {
    try {
      const qs = new URLSearchParams({
        sitemapPage: String(sitemapPage),
        sitemapLimit: String(sitemapLimit),
        sitemapSearch,
      });
      const res = await fetch(`/api/admin/crawler?${qs.toString()}`);
      const data = (await res.json()) as {
        robotsTxt?: string;
        defaultRobotsTxt?: string;
        llmsTxt?: string;
        generatedLlmsTxt?: string;
        sitemapCount?: number;
        sitemapFilteredCount?: number;
        sitemapPage?: number;
        sitemapTotalPages?: number;
        sitemapEntries?: SitemapEntry[];
      };

      if (initial) {
        setRobotsTxt(data.robotsTxt || data.defaultRobotsTxt || "");
        setDefaultRobotsTxt(data.defaultRobotsTxt || "");
        setLlmsTxt(data.llmsTxt || "");
        setGeneratedLlmsTxt(data.generatedLlmsTxt || "");
      }
      setSitemapCount(data.sitemapCount || 0);
      setSitemapFilteredCount(data.sitemapFilteredCount || 0);
      setSitemapTotalPages(data.sitemapTotalPages || 1);
      setSitemapEntries(data.sitemapEntries || []);
    } finally {
      setLoading(false);
    }
  }, [sitemapPage, sitemapLimit, sitemapSearch]);

  useEffect(() => {
    loadConfig(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loading) {
      loadConfig(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sitemapPage, sitemapLimit, sitemapSearch]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/crawler", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ robotsTxt, llmsTxt }),
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        setNotice({ type: "err", text: data.message || "Failed to save." });
        return;
      }
      setNotice({
        type: "ok",
        text: "Saved robots.txt and llms.txt configuration! Live immediately.",
      });
    } catch {
      setNotice({ type: "err", text: "Network error while saving." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="adm-card adm-card-fill">
      <div className="adm-toolbar">
        <div className="adm-tabs">
          <button
            type="button"
            className={`adm-btn ${activeTab === "robots" ? "adm-btn-dark" : ""}`}
            onClick={() => setActiveTab("robots")}
          >
            robots.txt
          </button>
          <button
            type="button"
            className={`adm-btn ${activeTab === "llms" ? "adm-btn-dark" : ""}`}
            onClick={() => setActiveTab("llms")}
          >
            llms.txt / llms.text
          </button>
          <button
            type="button"
            className={`adm-btn ${activeTab === "sitemap" ? "adm-btn-dark" : ""}`}
            onClick={() => setActiveTab("sitemap")}
          >
            sitemap.xml ({sitemapCount})
          </button>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <a href="/robots.txt" target="_blank" rel="noreferrer" className="adm-btn adm-btn-sm">
            /robots.txt ↗
          </a>
          <a href="/llms.txt" target="_blank" rel="noreferrer" className="adm-btn adm-btn-sm">
            /llms.txt ↗
          </a>
          <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="adm-btn adm-btn-sm">
            /sitemap.xml ↗
          </a>
          {activeTab !== "sitemap" && (
            <button type="submit" disabled={saving || loading} className="adm-btn adm-btn-primary adm-btn-sm">
              {saving ? "Saving..." : "Save Changes"}
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className={`adm-notice ${notice.type === "ok" ? "adm-notice-ok" : "adm-notice-err"}`}>
          {notice.text}
        </div>
      )}

      {loading ? (
        <p style={{ color: "#64748b" }}>Loading configuration...</p>
      ) : activeTab === "robots" ? (
        <div className="adm-page-fill" style={{ gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, flexShrink: 0 }}>
            <span style={{ fontSize: 12.5, color: "#475569" }}>
              Dynamic <code>/robots.txt</code> served directly from MySQL / local JSON.
            </span>
            <button
              type="button"
              className="adm-btn adm-btn-sm"
              onClick={() => setRobotsTxt(defaultRobotsTxt)}
            >
              Reset to Default
            </button>
          </div>
          <textarea
            aria-label="robots.txt content"
            className="adm-textarea adm-textarea-mono"
            style={{ flex: 1, minHeight: 0, resize: "none" }}
            value={robotsTxt}
            onChange={(e) => setRobotsTxt(e.target.value)}
          />
        </div>
      ) : activeTab === "llms" ? (
        <div className="adm-page-fill" style={{ gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, flexShrink: 0 }}>
            <span style={{ fontSize: 12.5, color: "#475569" }}>
              Leave empty for 100% Auto-Dynamic mode, or customize Markdown for <code>/llms.txt</code> &amp; <code>/llms.text</code>.
            </span>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                className="adm-btn adm-btn-sm"
                onClick={() => setLlmsTxt(generatedLlmsTxt)}
              >
                Load Auto-Generated Preview
              </button>
              <button
                type="button"
                className="adm-btn adm-btn-sm"
                onClick={() => setLlmsTxt("")}
              >
                Use Auto-Dynamic Mode
              </button>
            </div>
          </div>
          <textarea
            aria-label="llms.txt content"
            className="adm-textarea adm-textarea-mono"
            style={{ flex: 1, minHeight: 0, resize: "none" }}
            value={llmsTxt}
            onChange={(e) => setLlmsTxt(e.target.value)}
            placeholder="Auto-dynamic mode active. Leave blank to auto-generate from all live pages & blogs..."
          />
        </div>
      ) : (
        <div className="adm-page-fill" style={{ gap: 10 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
            <input
              type="text"
              className="adm-input"
              style={{ maxWidth: 320 }}
              value={sitemapSearch}
              onChange={(e) => {
                setSitemapSearch(e.target.value);
                setSitemapPage(1);
              }}
              placeholder="Filter sitemap URLs..."
            />
          </div>

          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th style={{ width: "62%" }}>URL</th>
                  <th className="adm-hide-mobile" style={{ width: "16%" }}>
                    Lastmod
                  </th>
                  <th className="adm-hide-tablet" style={{ width: "12%" }}>
                    Changefreq
                  </th>
                  <th style={{ width: "10%" }}>Priority</th>
                </tr>
              </thead>
              <tbody>
                {sitemapEntries.map((e) => (
                  <tr key={e.loc}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                      <a
                        href={e.loc}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "#2563eb", textDecoration: "none" }}
                      >
                        {e.loc}
                      </a>
                    </td>
                    <td className="adm-hide-mobile">{e.lastmod || "-"}</td>
                    <td className="adm-hide-tablet">{e.changefreq || "weekly"}</td>
                    <td>{e.priority || "0.8"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <AdminPagination
            page={sitemapPage}
            totalPages={sitemapTotalPages}
            totalItems={sitemapFilteredCount}
            pageSize={sitemapLimit}
            onPageChange={setSitemapPage}
            onPageSizeChange={(sz) => {
              setSitemapLimit(sz);
              setSitemapPage(1);
            }}
          />
        </div>
      )}
    </form>
  );
}
