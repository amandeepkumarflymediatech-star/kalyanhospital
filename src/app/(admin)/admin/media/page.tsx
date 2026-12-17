"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AdminPagination } from "@/components/admin/AdminPagination";

interface MediaItem {
  url: string;
  name: string;
  folder: string;
  sizeBytes: number;
  updatedAt: string;
}

export default function AdminMediaPage() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<"all" | "uploads" | "assets">("all");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState("");
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const showNotice = (type: "ok" | "err", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const loadMedia = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        search,
        source,
        page: String(page),
        limit: String(pageSize),
      });
      const res = await fetch(`/api/admin/media?${qs.toString()}`);
      const data = (await res.json()) as {
        items?: MediaItem[];
        total?: number;
        page?: number;
        totalPages?: number;
      };
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
      if (data.page) setPage(data.page);
    } finally {
      setLoading(false);
    }
  }, [search, source, page, pageSize]);

  useEffect(() => {
    loadMedia();
  }, [loadMedia]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "general");
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        url?: string;
        message?: string;
      };
      if (!res.ok || !data.url) {
        showNotice("err", data.message || `Upload failed (HTTP ${res.status}).`);
        return;
      }
      showNotice("ok", `Uploaded ${data.url}`);
      setPage(1);
      await loadMedia();
    } catch {
      showNotice("err", "Network error while uploading image.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function copyUrl(url: string) {
    navigator.clipboard?.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(""), 2000);
  }

  return (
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
            placeholder="Search filename or path..."
          />
          <select
            className="adm-select"
            style={{ maxWidth: 185 }}
            value={source}
            onChange={(e) => {
              setSource(e.target.value as "all" | "uploads" | "assets");
              setPage(1);
            }}
          >
            <option value="all">All Media ({total})</option>
            <option value="uploads">Admin Uploads</option>
            <option value="assets">Site Assets</option>
          </select>
        </div>

        <label className="adm-btn adm-btn-primary">
          {uploading ? "Uploading..." : "+ Upload Image"}
          <input type="file" accept="image/*" onChange={handleUpload} style={{ display: "none" }} />
        </label>
      </div>

      {loading ? (
        <div style={{ flex: 1, color: "#64748b", fontSize: 13.5 }}>Loading media library...</div>
      ) : items.length === 0 ? (
        <div style={{ flex: 1, color: "#64748b", fontSize: 13.5 }}>
          No images found matching your filter.
        </div>
      ) : (
        <div className="adm-media-grid">
          {items.map((item) => (
            <div
              key={item.url}
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: 10,
                overflow: "hidden",
                background: "#ffffff",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div
                style={{
                  height: 112,
                  background: "#f8fafc",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                  padding: 6,
                }}
              >
                <img
                  src={item.url}
                  alt={item.name}
                  loading="lazy"
                  style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                />
              </div>
              <div style={{ padding: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: "#0f172a",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                  title={item.url}
                >
                  {item.name}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                  <span style={{ fontSize: 11, color: "#64748b" }}>
                    {(item.sizeBytes / 1024).toFixed(1)} KB
                  </span>
                  <button
                    type="button"
                    onClick={() => copyUrl(item.url)}
                    className="adm-btn adm-btn-sm"
                  >
                    {copiedUrl === item.url ? "Copied!" : "Copy URL"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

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
  );
}
