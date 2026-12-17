"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AdminPagination } from "@/components/admin/AdminPagination";

interface VideoRecord {
  id: number;
  youtubeId: string;
  title: string;
  description: string;
  category: string;
  thumbnailUrl: string;
  publishedAt: string;
  isFeatured: boolean;
  isActive: boolean;
}

const DEFAULT_CHANNEL_ID = "UCJc7TIqstFWlLXPZnYr5eoA";

export default function AdminVideosPage() {
  const [items, setItems] = useState<VideoRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [categories, setCategories] = useState<string[]>([
    "Joint Care",
    "Orthopedics",
    "Robotic Knee Surgery",
    "Spine Surgery",
  ]);
  const [storageMode, setStorageMode] = useState<"mysql" | "json">("json");

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [showSyncSettings, setShowSyncSettings] = useState(false);
  const [channelId, setChannelId] = useState(DEFAULT_CHANNEL_ID);
  const [apiKey, setApiKey] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const showNotice = (type: "ok" | "err", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 6000);
  };

  const loadVideos = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
        search,
        category: categoryFilter,
      });
      const res = await fetch(`/api/admin/videos?${qs.toString()}`);
      const data = (await res.json()) as {
        items?: VideoRecord[];
        total?: number;
        activeCount?: number;
        page?: number;
        totalPages?: number;
        categories?: string[];
        channelId?: string;
        storage?: "mysql" | "json";
      };
      setItems(data.items || []);
      setTotal(data.total || 0);
      setActiveCount(data.activeCount || 0);
      setTotalPages(data.totalPages || 1);
      if (data.page) setPage(data.page);
      if (data.categories?.length) setCategories(data.categories);
      if (data.channelId) setChannelId((prev) => prev || data.channelId!);
      if (data.storage) setStorageMode(data.storage);
    } catch {
      showNotice("err", "Failed to load video records.");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, categoryFilter]);

  useEffect(() => {
    loadVideos();
  }, [loadVideos]);

  async function handleFetchLatest() {
    setSyncing(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync",
          channelId: channelId.trim() || DEFAULT_CHANNEL_ID,
          apiKey: apiKey.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        message?: string;
      };
      if (!res.ok || !data.success) {
        showNotice("err", data.message || "Failed to fetch latest videos.");
        return;
      }
      showNotice("ok", data.message || "Latest videos fetched and saved to database.");
      setPage(1);
      await loadVideos();
    } catch {
      showNotice("err", "Network error while fetching latest videos.");
    } finally {
      setSyncing(false);
    }
  }

  async function handleUpdateVideo(
    id: number,
    patch: Partial<Pick<VideoRecord, "category" | "isFeatured" | "isActive">>
  ) {
    setBusyId(id);
    try {
      const res = await fetch("/api/admin/videos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        showNotice("err", data.message || "Update failed.");
        return;
      }
      showNotice("ok", "Video updated and /video-gallery/ rebuilt.");
      await loadVideos();
    } catch {
      showNotice("err", "Failed to update video.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteVideo(video: VideoRecord) {
    if (!confirm(`Delete "${video.title}" from the video gallery?`)) return;
    setBusyId(video.id);
    try {
      const res = await fetch(`/api/admin/videos?id=${video.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        showNotice("err", data.message || "Delete failed.");
        return;
      }
      showNotice("ok", "Video removed from database.");
      await loadVideos();
    } catch {
      showNotice("err", "Failed to delete video.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="adm-page-fill">
      {/* Compact Stats Header */}
      <div className="adm-stats-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <div className="adm-stat-card">
          <div className="adm-stat-label">Saved Videos</div>
          <div className="adm-stat-value">{total}</div>
          <div className="adm-stat-sub">{activeCount} active on /video-gallery/</div>
        </div>
        <div className="adm-stat-card">
          <div className="adm-stat-label">YouTube Channel</div>
          <div className="adm-stat-value" style={{ fontSize: 15, fontFamily: "monospace" }}>
            {channelId}
          </div>
          <div className="adm-stat-sub">Auto-sync via RSS or YouTube Data API</div>
        </div>
        <div className="adm-stat-card">
          <div className="adm-stat-label">Storage Target</div>
          <div className="adm-stat-value" style={{ fontSize: 18 }}>
            {storageMode === "mysql" ? "MySQL (videos + pages)" : "JSON Local Fallback"}
          </div>
          <div className="adm-stat-sub">
            <a href="/video-gallery/" target="_blank" rel="noreferrer" style={{ color: "#2563eb" }}>
              Open Live Video Gallery ↗
            </a>
          </div>
        </div>
      </div>

      {/* Main Card */}
      <div className="adm-card adm-card-fill">
        {notice && (
          <div
            className={`adm-notice ${
              notice.type === "ok" ? "adm-notice-ok" : "adm-notice-err"
            }`}
          >
            {notice.text}
          </div>
        )}

        <div className="adm-toolbar">
          <div className="adm-toolbar-group">
            <input
              type="text"
              className="adm-input"
              style={{ maxWidth: 260 }}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title or YouTube ID..."
            />
            <select
              className="adm-select"
              style={{ maxWidth: 210 }}
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="adm-btn"
              onClick={() => setShowSyncSettings((s) => !s)}
            >
              {showSyncSettings ? "Hide Source Settings" : "Source Settings"}
            </button>
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              disabled={syncing}
              onClick={handleFetchLatest}
            >
              {syncing ? "Fetching & Saving..." : "Fetch Latest Videos & Save to DB"}
            </button>
          </div>
        </div>

        {showSyncSettings && (
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: 10,
              padding: 12,
              marginBottom: 12,
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: 12,
            }}
          >
            <div>
              <label className="adm-label" htmlFor="yt-channel-id">
                YouTube Channel ID
              </label>
              <input
                id="yt-channel-id"
                className="adm-input"
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                placeholder="UCJc7TIqstFWlLXPZnYr5eoA"
              />
            </div>
            <div>
              <label className="adm-label" htmlFor="yt-api-key">
                YouTube Data API v3 Key (Optional — leave blank to use free RSS feed)
              </label>
              <input
                id="yt-api-key"
                type="password"
                className="adm-input"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Optional (RSS fetches latest 15; API key fetches up to 50)"
              />
            </div>
          </div>
        )}

        <div className="adm-table-wrap">
          {loading ? (
            <p style={{ color: "#64748b", fontSize: 13.5 }}>Loading video records...</p>
          ) : (
            <table className="adm-table">
              <thead>
                <tr>
                  <th style={{ width: "12%" }}>Preview</th>
                  <th style={{ width: "35%" }}>Title &amp; YouTube ID</th>
                  <th style={{ width: "19%" }}>Category</th>
                  <th className="adm-hide-mobile" style={{ width: "12%" }}>
                    Published
                  </th>
                  <th className="adm-hide-tablet" style={{ width: "10%" }}>
                    Status
                  </th>
                  <th style={{ width: "12%" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ color: "#64748b", padding: 16 }}>
                      No videos found. Click &ldquo;Fetch Latest Videos &amp; Save to DB&rdquo; to sync.
                    </td>
                  </tr>
                ) : (
                  items.map((video) => {
                    const isBusy = busyId === video.id;
                    return (
                      <tr key={video.id}>
                        <td>
                          <a
                            href={`https://www.youtube.com/watch?v=${video.youtubeId}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <img
                              src={`https://i.ytimg.com/vi/${video.youtubeId}/mqdefault.jpg`}
                              alt={video.title}
                              style={{
                                width: 86,
                                height: 48,
                                objectFit: "cover",
                                borderRadius: 6,
                                border: "1px solid #e2e8f0",
                                display: "block",
                              }}
                            />
                          </a>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 3 }}>
                            {video.title}
                          </div>
                          <div style={{ fontSize: 11.5, color: "#64748b", fontFamily: "monospace" }}>
                            <a
                              href={`https://www.youtube.com/watch?v=${video.youtubeId}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: "#2563eb", textDecoration: "none" }}
                            >
                              {video.youtubeId} ↗
                            </a>
                            {video.isFeatured && (
                              <span
                                className="adm-badge adm-badge-amber"
                                style={{ marginLeft: 8 }}
                              >
                                ★ Featured
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <select
                            className="adm-select"
                            value={video.category}
                            disabled={isBusy}
                            onChange={(e) =>
                              handleUpdateVideo(video.id, { category: e.target.value })
                            }
                            style={{ fontSize: 12, padding: "5px 8px" }}
                          >
                            {categories.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="adm-hide-mobile" style={{ fontSize: 12, color: "#475569" }}>
                          {video.publishedAt.slice(0, 10)}
                        </td>
                        <td className="adm-hide-tablet">
                          <button
                            type="button"
                            disabled={isBusy}
                            className={`adm-badge ${
                              video.isActive ? "adm-badge-green" : "adm-badge-slate"
                            }`}
                            style={{ border: "none", cursor: "pointer" }}
                            onClick={() =>
                              handleUpdateVideo(video.id, { isActive: !video.isActive })
                            }
                            title="Toggle visibility on /video-gallery/"
                          >
                            {video.isActive ? "Active" : "Hidden"}
                          </button>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 4 }}>
                            {!video.isFeatured && (
                              <button
                                type="button"
                                disabled={isBusy}
                                className="adm-btn adm-btn-sm"
                                onClick={() =>
                                  handleUpdateVideo(video.id, { isFeatured: true })
                                }
                                title="Set as Featured Spotlight"
                              >
                                ★
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              className="adm-btn adm-btn-sm adm-btn-danger"
                              onClick={() => handleDeleteVideo(video)}
                            >
                              Del
                            </button>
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
      </div>
    </div>
  );
}
