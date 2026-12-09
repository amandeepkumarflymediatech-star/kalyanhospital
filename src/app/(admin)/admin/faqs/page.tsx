"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { CkEditorField } from "@/components/admin/CkEditorField";

interface FaqItem {
  id: number;
  question: string;
  answerHtml: string;
  category: string;
  placement: "both" | "home" | "faqs_page" | "page" | "all_pages";
  targetSlug?: string;
  sortOrder: number;
  isActive: boolean;
}

interface PageSlugOption {
  slug: string;
  route: string;
  title: string;
}

export default function AdminFaqsPage() {
  const [items, setItems] = useState<FaqItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [placementFilter, setPlacementFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Read & Edit modals
  const [viewItem, setViewItem] = useState<FaqItem | null>(null);
  const [editItem, setEditItem] = useState<Partial<FaqItem> | null>(null);
  const [pageOptions, setPageOptions] = useState<PageSlugOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const showNotice = (type: "ok" | "err", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const loadFaqs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
        search,
        placement: placementFilter,
      });
      const res = await fetch(`/api/admin/faqs?${qs.toString()}`);
      const data = (await res.json()) as {
        items?: FaqItem[];
        total?: number;
        page?: number;
        totalPages?: number;
      };
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
      if (data.page) setPage(data.page);
    } catch {
      showNotice("err", "Failed to load FAQs.");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, placementFilter]);

  useEffect(() => {
    loadFaqs();
  }, [loadFaqs]);

  useEffect(() => {
    fetch("/api/admin/pages?filter=all&limit=100")
      .then((r) => r.json())
      .then((d: { items?: PageSlugOption[] }) => {
        if (Array.isArray(d.items)) {
          setPageOptions(
            d.items.filter((p) => p.slug && !p.slug.startsWith("blog__"))
          );
        }
      })
      .catch(() => {});
  }, []);

  async function handleImportFromPage() {
    const slug = (editItem?.targetSlug || "").trim().replace(/^\/+|\/+$/g, "");
    if (!slug) {
      showNotice("err", "Enter a target page/blog slug first to import existing FAQs.");
      return;
    }
    setImporting(true);
    try {
      const res = await fetch("/api/admin/faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import-page",
          slug,
          category: editItem?.category || "Orthopedics",
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        importedCount?: number;
        message?: string;
      };
      if (!res.ok || !data.success) {
        showNotice("err", data.message || "Could not import page FAQs.");
        return;
      }
      setEditItem(null);
      setPlacementFilter("page");
      showNotice(
        "ok",
        `Imported ${data.importedCount ?? 0} FAQ(s) from /${slug}/ into dynamic FAQ manager.`
      );
      loadFaqs();
    } catch {
      showNotice("err", "Network error importing page FAQs.");
    } finally {
      setImporting(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editItem) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/faqs", {
        method: editItem.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editItem),
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        showNotice("err", data.message || "Could not save FAQ.");
        return;
      }
      setEditItem(null);
      showNotice("ok", editItem.id ? "FAQ updated and live!" : "New FAQ published!");
      loadFaqs();
    } catch {
      showNotice("err", "Network error saving FAQ.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this FAQ?")) return;
    try {
      const res = await fetch(`/api/admin/faqs?id=${id}`, { method: "DELETE" });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        showNotice("err", data.message || "Delete failed.");
        return;
      }
      setViewItem(null);
      showNotice("ok", "FAQ deleted.");
      loadFaqs();
    } catch {
      showNotice("err", "Delete error.");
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
            placeholder="Search question, answer, category, or page slug..."
          />
          <select
            className="adm-select"
            style={{ maxWidth: 215 }}
            value={placementFilter}
            onChange={(e) => {
              setPlacementFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Placements ({total})</option>
            <option value="all_pages">All Pages (Global FAQ &amp; Schema)</option>
            <option value="both">Both (Home &amp; /faqs/)</option>
            <option value="home">Homepage Only</option>
            <option value="faqs_page">/faqs/ Page Only</option>
            <option value="page">Particular Page / Blog</option>
          </select>
        </div>

        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={() =>
            setEditItem({
              question: "",
              answerHtml: "",
              category: "Orthopedics",
              placement: "both",
              sortOrder: total + 1,
              isActive: true,
            })
          }
        >
          + Add New FAQ
        </button>
      </div>

      <div className="adm-table-wrap">
        {loading ? (
          <p style={{ color: "#64748b", fontSize: 13.5 }}>Loading FAQs...</p>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th style={{ width: "8%" }}>#</th>
                <th style={{ width: "44%" }}>Question</th>
                <th className="adm-hide-mobile" style={{ width: "16%" }}>
                  Category
                </th>
                <th className="adm-hide-tablet" style={{ width: "14%" }}>
                  Placement
                </th>
                <th style={{ width: "18%" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ color: "#64748b", padding: 16 }}>
                    No FAQs found.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.sortOrder}</td>
                    <td style={{ fontWeight: 600 }} title={item.question}>
                      {item.question}
                    </td>
                    <td className="adm-hide-mobile">
                      <span className="adm-badge adm-badge-slate">{item.category}</span>
                    </td>
                    <td className="adm-hide-tablet">
                      <span className={`adm-badge ${item.isActive ? "adm-badge-green" : "adm-badge-red"}`}>
                        {!item.isActive
                          ? "Hidden"
                          : item.placement === "page" && item.targetSlug
                            ? `/${item.targetSlug}/`
                            : item.placement === "all_pages"
                              ? "All Pages (Head Schema)"
                              : item.placement}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm"
                          onClick={() => setViewItem(item)}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm adm-btn-dark"
                          onClick={() => setEditItem({ ...item })}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm adm-btn-danger"
                          onClick={() => handleDelete(item.id)}
                        >
                          Del
                        </button>
                      </div>
                    </td>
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
        totalItems={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(sz) => {
          setPageSize(sz);
          setPage(1);
        }}
      />

      {/* VIEW MODAL */}
      {viewItem && (
        <div className="adm-modal-overlay" onClick={() => setViewItem(null)}>
          <div className="adm-modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, gap: 10, flexWrap: "wrap" }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="adm-badge adm-badge-blue">{viewItem.category}</span>
                <span className="adm-badge adm-badge-green">
                  {viewItem.placement === "page" && viewItem.targetSlug
                    ? `Page: /${viewItem.targetSlug}/`
                    : viewItem.placement === "all_pages"
                      ? "All Pages (Global Head Schema)"
                      : viewItem.placement}
                </span>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="adm-btn adm-btn-sm adm-btn-dark"
                  onClick={() => {
                    const copy = { ...viewItem };
                    setViewItem(null);
                    setEditItem(copy);
                  }}
                >
                  Edit
                </button>
                <button type="button" className="adm-btn adm-btn-sm" onClick={() => setViewItem(null)}>
                  Close
                </button>
              </div>
            </div>
            <h3 style={{ margin: "0 0 12px", fontSize: 18, fontWeight: 800 }}>
              {viewItem.question}
            </h3>
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: 10,
                padding: 16,
                fontSize: 14,
                lineHeight: 1.65,
              }}
              dangerouslySetInnerHTML={{ __html: viewItem.answerHtml }}
            />
          </div>
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {editItem && (
        <div className="adm-modal-overlay">
          <div className="adm-modal" style={{ maxWidth: 820 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, paddingBottom: 10, borderBottom: "1px solid #e2e8f0" }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                {editItem.id ? `Edit FAQ #${editItem.id}` : "Add New FAQ"}
              </h2>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setEditItem(null)}>
                Close
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div style={{ marginBottom: 12 }}>
                <label className="adm-label">Question</label>
                <input
                  className="adm-input"
                  required
                  value={editItem.question || ""}
                  onChange={(e) => setEditItem({ ...editItem, question: e.target.value })}
                  placeholder="Enter patient question..."
                />
              </div>

              <div className="adm-three-col" style={{ marginBottom: 12 }}>
                <div>
                  <label className="adm-label">Category</label>
                  <input
                    className="adm-input"
                    value={editItem.category || "Orthopedics"}
                    onChange={(e) => setEditItem({ ...editItem, category: e.target.value })}
                  />
                </div>
                <div>
                  <label className="adm-label">Display Placement</label>
                  <select
                    className="adm-select"
                    value={editItem.placement || "both"}
                    onChange={(e) =>
                      setEditItem({
                        ...editItem,
                        placement: e.target.value as
                          | "both"
                          | "home"
                          | "faqs_page"
                          | "page"
                          | "all_pages",
                      })
                    }
                  >
                    <option value="both">Both (Homepage &amp; /faqs/)</option>
                    <option value="all_pages">All Pages (Global &lt;head&gt; FAQ Schema)</option>
                    <option value="home">Homepage Only</option>
                    <option value="faqs_page">/faqs/ Page Only</option>
                    <option value="page">Particular Page / Blog</option>
                  </select>
                </div>
                <div>
                  <label className="adm-label">Sort Order</label>
                  <input
                    type="number"
                    className="adm-input"
                    value={editItem.sortOrder ?? 1}
                    onChange={(e) =>
                      setEditItem({ ...editItem, sortOrder: Number(e.target.value) })
                    }
                  />
                </div>
              </div>

              {editItem.placement === "page" && (
                <div style={{ marginBottom: 12, padding: 12, borderRadius: 10, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <label className="adm-label">
                    Target Page or Blog Slug (renders on /{(editItem.targetSlug || "your-slug").replace(/^\/+|\/+$/g, "")}/)
                  </label>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      list="faq-page-slug-options"
                      className="adm-input"
                      style={{ flex: 1, minWidth: 220 }}
                      required
                      value={editItem.targetSlug || ""}
                      onChange={(e) =>
                        setEditItem({ ...editItem, targetSlug: e.target.value })
                      }
                      placeholder="e.g. knee-replacement or about-hospital"
                    />
                    <datalist id="faq-page-slug-options">
                      {pageOptions.map((opt) => (
                        <option key={opt.slug} value={opt.slug}>
                          {opt.route} — {opt.title}
                        </option>
                      ))}
                    </datalist>
                    {!editItem.id && (
                      <button
                        type="button"
                        disabled={importing}
                        onClick={handleImportFromPage}
                        className="adm-btn adm-btn-sm adm-btn-dark"
                        title="Extract existing <details> FAQs from this page into dynamic FAQs"
                      >
                        {importing ? "Importing..." : "Import Existing Page FAQs"}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div style={{ marginBottom: 12 }}>
                <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={editItem.isActive !== false}
                    onChange={(e) => setEditItem({ ...editItem, isActive: e.target.checked })}
                  />
                  Active (visible on website &amp; FAQPage schema)
                </label>
              </div>

              <div style={{ marginBottom: 16 }}>
                <label className="adm-label">Answer (CKEditor / HTML)</label>
                <CkEditorField
                  value={editItem.answerHtml || ""}
                  onChange={(html) => setEditItem((prev) => ({ ...prev, answerHtml: html }))}
                  placeholder="Write detailed clinical answer..."
                  minHeight={180}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button type="button" className="adm-btn" onClick={() => setEditItem(null)}>
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="adm-btn adm-btn-primary">
                  {saving ? "Saving..." : "Save FAQ"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
