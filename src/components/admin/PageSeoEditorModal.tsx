"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CkEditorField } from "@/components/admin/CkEditorField";

interface PageFaqItem {
  id: number;
  question: string;
  answerHtml: string;
  category: string;
  placement: string;
  targetSlug?: string;
  sortOrder: number;
  isActive: boolean;
}

export interface EditorFormState {
  mode: "create-blog" | "edit-blog" | "create-page" | "edit-page";
  useRawHtml?: boolean;
  slug: string;
  title: string;
  h1: string;
  category: string;
  authorName: string;
  publishedAt: string;
  featuredImage: string;
  excerpt: string;
  bodyHtml: string;
  mainHtml: string;
  viewCount: number;
  inSitemap: boolean;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  seoRobots: string;
  seoCanonical: string;
  ogTitle: string;
  ogDescription: string;
  ogType: string;
  ogImage: string;
  twitterCard: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string;
  jsonLdText: string;
}

export function createEmptyEditorState(mode: "create-blog" | "create-page"): EditorFormState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    mode,
    useRawHtml: false,
    slug: "",
    title: "",
    h1: "",
    category: mode === "create-blog" ? "Orthopedics" : "Page",
    authorName: "Dr. Rajinder Singh",
    publishedAt: today,
    featuredImage: "",
    excerpt: "",
    bodyHtml: "",
    mainHtml: "",
    viewCount: 0,
    inSitemap: true,
    seoTitle: "",
    seoDescription: "",
    seoKeywords: "",
    seoRobots: "index, follow",
    seoCanonical: "",
    ogTitle: "",
    ogDescription: "",
    ogType: mode === "create-blog" ? "article" : "website",
    ogImage: "",
    twitterCard: "summary_large_image",
    twitterTitle: "",
    twitterDescription: "",
    twitterImage: "",
    jsonLdText: "[]",
  };
}

function slugify(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

interface PageSeoEditorModalProps {
  initialState: EditorFormState;
  defaultTab?: "content" | "seo" | "faqs";
  onClose: () => void;
  onSaved: (route: string) => void;
}

export function PageSeoEditorModal({
  initialState,
  defaultTab = "content",
  onClose,
  onSaved,
}: PageSeoEditorModalProps) {
  const [form, setForm] = useState<EditorFormState>(initialState);
  const [tab, setTab] = useState<"content" | "seo" | "faqs">(defaultTab);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<
    null | "featuredImage" | "ogImage" | "twitterImage"
  >(null);
  const [error, setError] = useState("");

  // Page-specific FAQs state
  const [pageFaqs, setPageFaqs] = useState<PageFaqItem[]>([]);
  const [loadingFaqs, setLoadingFaqs] = useState(false);
  const [faqDraft, setFaqDraft] = useState<{
    id?: number;
    question: string;
    answerHtml: string;
    category: string;
    sortOrder: number;
    isActive: boolean;
  } | null>(null);
  const [savingFaq, setSavingFaq] = useState(false);
  const [importingFaqs, setImportingFaqs] = useState(false);
  const [faqMsg, setFaqMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Local media picker modal state
  const [mediaPickerTarget, setMediaPickerTarget] = useState<
    null | "featuredImage" | "ogImage" | "twitterImage"
  >(null);
  const [mediaChoices, setMediaChoices] = useState<Array<{ url: string; name: string }>>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);

  const isCreate = form.mode === "create-blog" || form.mode === "create-page";
  const isBlogMode = form.mode === "create-blog" || form.mode === "edit-blog";
  const hasStaticDetailsFaqs = /<details\b/i.test(form.mainHtml || "");

  const loadPageFaqs = useCallback(async () => {
    if (isCreate || !form.slug.trim()) return;
    setLoadingFaqs(true);
    try {
      const qs = new URLSearchParams({
        placement: "page",
        targetSlug: form.slug.trim(),
        limit: "100",
      });
      const res = await fetch(`/api/admin/faqs?${qs.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { items?: PageFaqItem[] };
      setPageFaqs(data.items || []);
    } finally {
      setLoadingFaqs(false);
    }
  }, [isCreate, form.slug]);

  useEffect(() => {
    loadPageFaqs();
  }, [loadPageFaqs]);

  async function handleSavePageFaq() {
    if (!faqDraft) return;
    const question = faqDraft.question.trim();
    const answerHtml = faqDraft.answerHtml.trim();
    if (!question || !answerHtml) {
      setFaqMsg({ type: "err", text: "Question and Answer are required." });
      return;
    }

    // If creating a brand-new page/blog, queue in state and persist right after page save
    if (isCreate) {
      if (faqDraft.id) {
        setPageFaqs((prev) =>
          prev.map((f) =>
            f.id === faqDraft.id
              ? {
                  ...f,
                  question,
                  answerHtml,
                  category: faqDraft.category,
                  sortOrder: faqDraft.sortOrder,
                  isActive: faqDraft.isActive,
                }
              : f
          )
        );
      } else {
        setPageFaqs((prev) => [
          ...prev,
          {
            id: -Date.now(),
            question,
            answerHtml,
            category: faqDraft.category || form.category || "Orthopedics",
            placement: "page",
            targetSlug: slugify(form.slug),
            sortOrder: faqDraft.sortOrder,
            isActive: faqDraft.isActive,
          },
        ]);
      }
      setFaqDraft(null);
      setFaqMsg({
        type: "ok",
        text: "FAQ queued — click 'Save & Publish' below to publish page and FAQs together.",
      });
      return;
    }

    setSavingFaq(true);
    setFaqMsg(null);
    try {
      const res = await fetch("/api/admin/faqs", {
        method: faqDraft.id && faqDraft.id > 0 ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: faqDraft.id && faqDraft.id > 0 ? faqDraft.id : undefined,
          question,
          answerHtml,
          category: faqDraft.category || form.category || "Orthopedics",
          placement: "page",
          targetSlug: form.slug.trim(),
          sortOrder: faqDraft.sortOrder,
          isActive: faqDraft.isActive,
        }),
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        setFaqMsg({ type: "err", text: data.message || "Could not save FAQ." });
        return;
      }
      setFaqDraft(null);
      setFaqMsg({ type: "ok", text: "Page FAQ saved and live!" });
      await loadPageFaqs();
    } catch {
      setFaqMsg({ type: "err", text: "Network error saving FAQ." });
    } finally {
      setSavingFaq(false);
    }
  }

  async function handleDeletePageFaq(id: number) {
    if (!confirm("Delete this FAQ from this page?")) return;
    if (id < 0) {
      setPageFaqs((prev) => prev.filter((f) => f.id !== id));
      return;
    }
    setFaqMsg(null);
    try {
      const res = await fetch(`/api/admin/faqs?id=${id}`, { method: "DELETE" });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        setFaqMsg({ type: "err", text: data.message || "Delete failed." });
        return;
      }
      setFaqMsg({ type: "ok", text: "Page FAQ deleted." });
      await loadPageFaqs();
    } catch {
      setFaqMsg({ type: "err", text: "Network error deleting FAQ." });
    }
  }

  async function handleImportStaticFaqs() {
    if (isCreate || !form.slug.trim()) return;
    setImportingFaqs(true);
    setFaqMsg(null);
    try {
      const res = await fetch("/api/admin/faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import-page",
          slug: form.slug.trim(),
          category: form.category || "Orthopedics",
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        importedCount?: number;
        message?: string;
      };
      if (!res.ok || !data.success) {
        setFaqMsg({ type: "err", text: data.message || "Could not import page FAQs." });
        return;
      }
      setFaqMsg({
        type: "ok",
        text: `Imported ${data.importedCount ?? 0} existing FAQ(s) from this page into dynamic FAQ manager.`,
      });
      await loadPageFaqs();
    } catch {
      setFaqMsg({ type: "err", text: "Network error importing page FAQs." });
    } finally {
      setImportingFaqs(false);
    }
  }

  function applySelectedImage(
    target: "featuredImage" | "ogImage" | "twitterImage",
    url: string
  ) {
    setForm((prev) => {
      if (target === "featuredImage") {
        return {
          ...prev,
          featuredImage: url,
          ogImage: prev.ogImage || url,
          twitterImage: prev.twitterImage || url,
        };
      }
      if (target === "ogImage") {
        return {
          ...prev,
          ogImage: url,
          twitterImage: prev.twitterImage || url,
        };
      }
      return { ...prev, twitterImage: url };
    });
  }

  async function handleFieldImageUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    target: "featuredImage" | "ogImage" | "twitterImage"
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(target);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append(
        "folder",
        target === "featuredImage" ? (isBlogMode ? "blogs" : "pages") : "seo"
      );
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = (await res.json()) as { url?: string; message?: string };
      if (!res.ok || !data.url) {
        setError(data.message || "Image upload failed.");
        return;
      }
      applySelectedImage(target, data.url);
    } catch {
      setError("Network error uploading image.");
    } finally {
      setUploadingField(null);
      e.target.value = "";
    }
  }

  async function openMediaPicker(
    target: "featuredImage" | "ogImage" | "twitterImage"
  ) {
    setMediaPickerTarget(target);
    setLoadingMedia(true);
    try {
      const res = await fetch("/api/admin/media?page=1&limit=24");
      const data = (await res.json()) as { items?: Array<{ url: string; name: string }> };
      setMediaChoices(data.items || []);
    } finally {
      setLoadingMedia(false);
    }
  }

  function renderImagePickerField(opts: {
    label: string;
    target: "featuredImage" | "ogImage" | "twitterImage";
    value: string;
    placeholder: string;
    hint?: string;
    allowSyncFromFeatured?: boolean;
  }) {
    const isBusy = uploadingField === opts.target;
    const previewSrc = (opts.value || "").replace(
      /^https?:\/\/(?:www\.)?(?:kalyanhospital\.com|kalyan\.codetest\.store)\//i,
      "/"
    );
    return (
      <div
        style={{
          marginBottom: 14,
          padding: 12,
          borderRadius: 10,
          background: "#f8fafc",
          border: "1px solid #cbd5e1",
        }}
      >
        <label className="adm-label">{opts.label}</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <input
            className="adm-input"
            style={{ flex: 1, minWidth: 220 }}
            value={opts.value}
            onChange={(e) => {
              const v = e.target.value;
              setForm((prev) => ({
                ...prev,
                [opts.target]: v,
                ...(opts.target === "featuredImage"
                  ? { ogImage: prev.ogImage || v }
                  : {}),
              }));
            }}
            placeholder={opts.placeholder}
          />
          <label className="adm-btn adm-btn-sm adm-btn-dark" style={{ cursor: "pointer" }}>
            {isBusy ? "Uploading..." : "Upload Local Image"}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleFieldImageUpload(e, opts.target)}
              style={{ display: "none" }}
            />
          </label>
          <button
            type="button"
            className="adm-btn adm-btn-sm"
            onClick={() => openMediaPicker(opts.target)}
          >
            Media Library
          </button>
          {opts.allowSyncFromFeatured && form.featuredImage && (
            <button
              type="button"
              className="adm-btn adm-btn-sm"
              onClick={() => applySelectedImage(opts.target, form.featuredImage)}
            >
              Use Featured
            </button>
          )}
          {opts.value && (
            <button
              type="button"
              className="adm-btn adm-btn-sm adm-btn-danger"
              onClick={() =>
                setForm((prev) => ({ ...prev, [opts.target]: "" }))
              }
            >
              Clear
            </button>
          )}
        </div>
        {opts.hint && (
          <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 4 }}>{opts.hint}</div>
        )}
        {opts.value && (
          <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 10 }}>
            <img
              src={previewSrc}
              alt={`${opts.label} preview`}
              style={{
                width: 96,
                height: 56,
                objectFit: "cover",
                borderRadius: 6,
                border: "1px solid #cbd5e1",
                background: "#ffffff",
              }}
            />
            <span style={{ fontSize: 12, color: "#475569", wordBreak: "break-all" }}>
              {opts.value}
            </span>
          </div>
        )}
      </div>
    );
  }

  function syncSocialFromSeo() {
    setForm((prev) => ({
      ...prev,
      ogTitle: prev.seoTitle || prev.title,
      ogDescription: prev.seoDescription || prev.excerpt,
      twitterTitle: prev.seoTitle || prev.title,
      twitterDescription: prev.seoDescription || prev.excerpt,
      ogImage: prev.ogImage || prev.featuredImage || "/assets/images/logo/kalyan-logo.png",
      twitterImage:
        prev.twitterImage || prev.ogImage || prev.featuredImage || "/assets/images/logo/kalyan-logo.png",
    }));
  }

  function generateSchema() {
    const cleanSlug = slugify(form.slug || form.title || "page");
    const canonical = form.seoCanonical || `https://kalyanhospital.com/${cleanSlug}/`;
    const schema = [
      {
        "@context": "https://schema.org",
        "@type": isBlogMode ? "MedicalWebPage" : "WebPage",
        "@id": `${canonical}#webpage`,
        headline: form.h1 || form.title || form.seoTitle,
        description: form.seoDescription || form.excerpt,
        image:
          form.ogImage ||
          form.featuredImage ||
          "https://kalyanhospital.com/assets/images/logo/kalyan-logo.png",
        datePublished: form.publishedAt || new Date().toISOString().slice(0, 10),
        author: {
          "@type": "Person",
          name: form.authorName || "Dr. Rajinder Singh",
        },
        publisher: {
          "@type": "Hospital",
          name: "Kalyan Hospital",
          url: "https://kalyanhospital.com",
        },
      },
    ];
    setForm((prev) => ({ ...prev, jsonLdText: JSON.stringify(schema, null, 2) }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!form.title.trim() || !form.slug.trim()) {
      setError("Title and URL Slug are required.");
      return;
    }

    let parsedJsonLd: Array<Record<string, unknown>> = [];
    if (form.jsonLdText.trim()) {
      try {
        const parsed = JSON.parse(form.jsonLdText);
        parsedJsonLd = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        setError("Invalid JSON-LD syntax. Please fix the JSON before saving.");
        setTab("seo");
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: form.mode,
          useRawHtml: Boolean(form.useRawHtml),
          slug: form.slug,
          title: form.title,
          h1: form.h1 || form.title,
          category: form.category,
          authorName: form.authorName,
          publishedAt: form.publishedAt,
          featuredImage: form.featuredImage,
          excerpt: form.excerpt,
          bodyHtml: form.bodyHtml,
          mainHtml:
            form.mode === "edit-page" || form.useRawHtml ? form.mainHtml : undefined,
          viewCount: form.viewCount,
          inSitemap: form.inSitemap,
          seoTitle: form.seoTitle,
          seoDescription: form.seoDescription,
          seoKeywords: form.seoKeywords,
          seoRobots: form.seoRobots,
          seoCanonical: form.seoCanonical,
          ogTitle: form.ogTitle,
          ogDescription: form.ogDescription,
          ogType: form.ogType,
          ogImage: form.ogImage,
          twitterCard: form.twitterCard,
          twitterTitle: form.twitterTitle,
          twitterDescription: form.twitterDescription,
          twitterImage: form.twitterImage,
          jsonLd: parsedJsonLd,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        route?: string;
        slug?: string;
        message?: string;
      };
      if (!res.ok || !data.success) {
        setError(data.message || "Could not save.");
        return;
      }

      // Persist any queued FAQs created before the new page/blog existed
      if (isCreate && pageFaqs.length > 0) {
        const finalSlug = (data.slug || slugify(form.slug)).trim();
        for (const f of pageFaqs) {
          await fetch("/api/admin/faqs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              question: f.question,
              answerHtml: f.answerHtml,
              category: f.category || form.category || "Orthopedics",
              placement: "page",
              targetSlug: finalSlug,
              sortOrder: f.sortOrder,
              isActive: f.isActive,
            }),
          });
        }
      }

      onSaved(data.route || `/${form.slug}/`);
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  const serpTitle = form.seoTitle || form.title || "Page Title | Kalyan Hospital";
  const serpDesc =
    form.seoDescription || form.excerpt || "Add a meta description to preview search appearance.";
  const serpUrl =
    form.seoCanonical || `https://kalyanhospital.com/${slugify(form.slug || "slug")}/`;

  return (
    <div className="adm-modal-overlay">
      <div className="adm-modal">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            marginBottom: 14,
            paddingBottom: 12,
            borderBottom: "1px solid #e2e8f0",
            flexWrap: "wrap",
          }}
        >
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
            {form.mode === "create-blog"
              ? "Publish New Blog"
              : form.mode === "edit-blog"
                ? `Edit Blog: /${form.slug}/`
                : form.mode === "create-page"
                  ? "Create Dynamic SEO Page"
                  : `Edit Page & SEO: /${form.slug}/`}
          </h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setTab("content")}
              className={`adm-btn ${tab === "content" ? "adm-btn-dark" : ""}`}
            >
              Article Body (CKEditor)
            </button>
            <button
              type="button"
              onClick={() => setTab("faqs")}
              className={`adm-btn ${tab === "faqs" ? "adm-btn-dark" : ""}`}
            >
              Page FAQs ({pageFaqs.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("seo")}
              className={`adm-btn ${tab === "seo" ? "adm-btn-dark" : ""}`}
            >
              SEO &amp; Schema
            </button>
            <button type="button" onClick={onClose} className="adm-btn">
              Close
            </button>
          </div>
        </div>

        {error && <div className="adm-notice adm-notice-err">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="adm-two-col" style={{ marginBottom: 14 }}>
            <div>
              <label className="adm-label">
                {isBlogMode ? "Blog Title (H1)" : "Page Title / H1"}
              </label>
              <input
                className="adm-input"
                required
                value={form.title}
                onChange={(e) => {
                  const v = e.target.value;
                  setForm((prev) => {
                    const nextSlug =
                      isCreate && (!prev.slug || prev.slug === slugify(prev.title))
                        ? slugify(v)
                        : prev.slug;
                    return {
                      ...prev,
                      title: v,
                      h1: v,
                      slug: nextSlug,
                      seoTitle:
                        !prev.seoTitle || prev.seoTitle === prev.title ? v : prev.seoTitle,
                      seoCanonical:
                        isCreate && nextSlug
                          ? `https://kalyanhospital.com/${nextSlug}/`
                          : prev.seoCanonical,
                    };
                  });
                }}
                placeholder="Enter title..."
              />
            </div>
            <div>
              <label className="adm-label">URL Slug</label>
              <input
                className="adm-input"
                required
                disabled={!isCreate}
                value={form.slug}
                onChange={(e) => {
                  const s = slugify(e.target.value);
                  setForm((prev) => ({
                    ...prev,
                    slug: s,
                    seoCanonical: isCreate && s ? `https://kalyanhospital.com/${s}/` : prev.seoCanonical,
                  }));
                }}
                style={{
                  background: !isCreate ? "#f1f5f9" : "#ffffff",
                }}
                placeholder="url-slug"
              />
            </div>
          </div>

          {tab === "content" && (
            <>
              {isBlogMode && (
                <div className="adm-stats-grid" style={{ marginBottom: 14 }}>
                  <div>
                    <label className="adm-label">Category</label>
                    <input
                      className="adm-input"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      placeholder="spine surgery / Arthritis"
                    />
                  </div>
                  <div>
                    <label className="adm-label">Author</label>
                    <input
                      className="adm-input"
                      value={form.authorName}
                      onChange={(e) => setForm({ ...form, authorName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="adm-label">Publish Date</label>
                    <input
                      type="date"
                      className="adm-input"
                      value={form.publishedAt}
                      onChange={(e) => setForm({ ...form, publishedAt: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="adm-label">Blog Views Count</label>
                    <input
                      type="number"
                      min={0}
                      className="adm-input"
                      value={form.viewCount}
                      onChange={(e) =>
                        setForm({ ...form, viewCount: Math.max(0, Number(e.target.value || 0)) })
                      }
                    />
                  </div>
                </div>
              )}

              {/* Featured Image URL + Local Upload + Media Library Picker */}
              {renderImagePickerField({
                label: "Featured Image URL (Local Upload or Media Library)",
                target: "featuredImage",
                value: form.featuredImage,
                placeholder: "/uploads/blogs/image.jpg or https://...",
                hint: "Upload PNG, JPG, WEBP, or SVG from your computer, or pick an existing image from Media Library.",
              })}

              {isBlogMode && (
                <div style={{ marginBottom: 14 }}>
                  <label className="adm-label">Excerpt / Summary</label>
                  <textarea
                    rows={2}
                    className="adm-textarea"
                    value={form.excerpt}
                    onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                  />
                </div>
              )}

              {form.mode === "create-page" && (
                <div style={{ marginBottom: 14 }}>
                  <label className="adm-label">Page Subtitle / Intro</label>
                  <input
                    className="adm-input"
                    value={form.excerpt}
                    onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                    placeholder="Optional subtitle shown in the page hero"
                  />
                </div>
              )}

              {form.mode === "edit-blog" && (
                <div style={{ marginBottom: 8 }}>
                  <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, fontWeight: 700, color: "#475569" }}>
                    <input
                      type="checkbox"
                      checked={Boolean(form.useRawHtml)}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, useRawHtml: e.target.checked }))
                      }
                    />
                    Edit Full Raw Page HTML instead of Blog Template
                  </label>
                </div>
              )}

              {form.mode === "create-blog" ||
              form.mode === "create-page" ||
              (form.mode === "edit-blog" && !form.useRawHtml) ? (
                <div style={{ marginBottom: 16 }}>
                  <label className="adm-label">Article Body (HTML) — CKEditor</label>
                  <CkEditorField
                    key={`${form.slug || "new"}-${form.mode}-body`}
                    value={form.bodyHtml}
                    onChange={(html) => setForm((prev) => ({ ...prev, bodyHtml: html }))}
                    placeholder="Write formatted article or page content..."
                    minHeight={260}
                    uploadFolder={isBlogMode ? "blogs" : "pages"}
                  />
                </div>
              ) : (
                <div style={{ marginBottom: 16 }}>
                  <label className="adm-label">Article Body (HTML) — CKEditor</label>
                  <CkEditorField
                    key={`${form.slug || "new"}-${form.mode}-raw`}
                    value={form.mainHtml}
                    onChange={(html) => setForm((prev) => ({ ...prev, mainHtml: html }))}
                    placeholder="Edit full page HTML..."
                    minHeight={280}
                    uploadFolder="pages"
                  />
                </div>
              )}
            </>
          )}

          {tab === "faqs" && (
            <div style={{ marginBottom: 18 }}>
              {faqMsg && (
                <div className={`adm-notice ${faqMsg.type === "ok" ? "adm-notice-ok" : "adm-notice-err"}`}>
                  {faqMsg.text}
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  marginBottom: 12,
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                }}
              >
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: "#0f172a" }}>
                    FAQs for /{slugify(form.slug || "this-page")}/
                  </div>
                  <div style={{ fontSize: 12, color: "#64748b" }}>
                    Add, edit, or hide FAQs specific to this page. Also manageable from /admin/faqs/.
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {!isCreate && hasStaticDetailsFaqs && pageFaqs.length === 0 && (
                    <button
                      type="button"
                      disabled={importingFaqs}
                      onClick={handleImportStaticFaqs}
                      className="adm-btn adm-btn-sm adm-btn-dark"
                    >
                      {importingFaqs ? "Importing..." : "Import Existing Page FAQs"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="adm-btn adm-btn-sm adm-btn-primary"
                    onClick={() => {
                      setFaqMsg(null);
                      setFaqDraft({
                        question: "",
                        answerHtml: "",
                        category: form.category || "Orthopedics",
                        sortOrder: pageFaqs.length + 1,
                        isActive: true,
                      });
                    }}
                  >
                    + Add FAQ to This Page
                  </button>
                </div>
              </div>

              {faqDraft && (
                <div
                  style={{
                    marginBottom: 14,
                    padding: 14,
                    borderRadius: 12,
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <strong style={{ fontSize: 14, color: "#0f172a" }}>
                      {faqDraft.id ? "Edit Page FAQ" : "New FAQ for This Page"}
                    </strong>
                    <button
                      type="button"
                      className="adm-btn adm-btn-sm"
                      onClick={() => setFaqDraft(null)}
                    >
                      Cancel
                    </button>
                  </div>

                  <div style={{ marginBottom: 10 }}>
                    <label className="adm-label">Question</label>
                    <input
                      className="adm-input"
                      value={faqDraft.question}
                      onChange={(e) =>
                        setFaqDraft((prev) => (prev ? { ...prev, question: e.target.value } : prev))
                      }
                      placeholder="Enter question for this page..."
                    />
                  </div>

                  <div className="adm-three-col" style={{ marginBottom: 10 }}>
                    <div>
                      <label className="adm-label">Category</label>
                      <input
                        className="adm-input"
                        value={faqDraft.category}
                        onChange={(e) =>
                          setFaqDraft((prev) => (prev ? { ...prev, category: e.target.value } : prev))
                        }
                      />
                    </div>
                    <div>
                      <label className="adm-label">Sort Order</label>
                      <input
                        type="number"
                        className="adm-input"
                        value={faqDraft.sortOrder}
                        onChange={(e) =>
                          setFaqDraft((prev) =>
                            prev ? { ...prev, sortOrder: Number(e.target.value || 1) } : prev
                          )
                        }
                      />
                    </div>
                    <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 8 }}>
                      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, fontWeight: 700 }}>
                        <input
                          type="checkbox"
                          checked={faqDraft.isActive}
                          onChange={(e) =>
                            setFaqDraft((prev) =>
                              prev ? { ...prev, isActive: e.target.checked } : prev
                            )
                          }
                        />
                        Active on page
                      </label>
                    </div>
                  </div>

                  <div style={{ marginBottom: 12 }}>
                    <label className="adm-label">Answer (CKEditor / HTML)</label>
                    <CkEditorField
                      value={faqDraft.answerHtml}
                      onChange={(html) =>
                        setFaqDraft((prev) => (prev ? { ...prev, answerHtml: html } : prev))
                      }
                      placeholder="Write clinical answer..."
                      minHeight={160}
                      uploadFolder={isBlogMode ? "blogs" : "pages"}
                    />
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                    <button
                      type="button"
                      className="adm-btn adm-btn-sm"
                      onClick={() => setFaqDraft(null)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingFaq}
                      className="adm-btn adm-btn-sm adm-btn-primary"
                      onClick={handleSavePageFaq}
                    >
                      {savingFaq ? "Saving..." : isCreate ? "Queue FAQ" : "Save Page FAQ"}
                    </button>
                  </div>
                </div>
              )}

              {loadingFaqs ? (
                <p style={{ color: "#64748b", fontSize: 13.5 }}>Loading page FAQs...</p>
              ) : pageFaqs.length === 0 ? (
                <div
                  style={{
                    padding: 18,
                    borderRadius: 10,
                    border: "1px dashed #cbd5e1",
                    color: "#64748b",
                    fontSize: 13,
                    textAlign: "center",
                  }}
                >
                  {hasStaticDetailsFaqs && !isCreate
                    ? "This page currently uses its migrated static FAQs. Click 'Import Existing Page FAQs' above to edit them dynamically, or click '+ Add FAQ to This Page'."
                    : "No dynamic FAQs assigned specifically to this page yet."}
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {pageFaqs.map((item, idx) => (
                    <div
                      key={item.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: "1px solid #e2e8f0",
                        background: "#ffffff",
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2, flexWrap: "wrap" }}>
                          <span className="adm-badge adm-badge-slate">#{item.sortOrder || idx + 1}</span>
                          <span className={`adm-badge ${item.isActive ? "adm-badge-green" : "adm-badge-red"}`}>
                            {item.isActive ? "Active" : "Hidden"}
                          </span>
                          <span style={{ fontSize: 13.5, fontWeight: 700, color: "#0f172a" }}>
                            {item.question}
                          </span>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm adm-btn-dark"
                          onClick={() =>
                            setFaqDraft({
                              id: item.id,
                              question: item.question,
                              answerHtml: item.answerHtml,
                              category: item.category || form.category || "Orthopedics",
                              sortOrder: item.sortOrder,
                              isActive: item.isActive,
                            })
                          }
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm adm-btn-danger"
                          onClick={() => handleDeletePageFaq(item.id)}
                        >
                          Del
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "seo" && (
            <>
              <div className="adm-serp-preview">
                <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 4 }}>
                  GOOGLE SEARCH PREVIEW
                </div>
                <div style={{ fontSize: 12, color: "#15803d", wordBreak: "break-all" }}>
                  {serpUrl}
                </div>
                <div style={{ fontSize: 17, color: "#1d4ed8", fontWeight: 600, margin: "2px 0" }}>
                  {serpTitle}
                </div>
                <div style={{ fontSize: 13, color: "#475569", lineHeight: 1.45 }}>
                  {serpDesc.slice(0, 165)}
                </div>
              </div>

              <div className="adm-two-col" style={{ marginBottom: 12 }}>
                <div>
                  <label className="adm-label">
                    SEO Meta Title ({form.seoTitle.length} chars)
                  </label>
                  <input
                    className="adm-input"
                    value={form.seoTitle}
                    onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                  />
                </div>
                <div>
                  <label className="adm-label">Canonical URL</label>
                  <input
                    className="adm-input"
                    value={form.seoCanonical}
                    onChange={(e) => setForm({ ...form, seoCanonical: e.target.value })}
                    placeholder="https://kalyanhospital.com/your-slug/"
                  />
                </div>
              </div>

              <div style={{ marginBottom: 12 }}>
                <label className="adm-label">
                  Meta Description ({form.seoDescription.length} chars)
                </label>
                <textarea
                  rows={2}
                  className="adm-textarea"
                  value={form.seoDescription}
                  onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                />
              </div>

              <div className="adm-three-col" style={{ marginBottom: 12 }}>
                <div>
                  <label className="adm-label">Meta Keywords</label>
                  <input
                    className="adm-input"
                    value={form.seoKeywords}
                    onChange={(e) => setForm({ ...form, seoKeywords: e.target.value })}
                  />
                </div>
                <div>
                  <label className="adm-label">Robots Directive</label>
                  <select
                    className="adm-select"
                    value={form.seoRobots}
                    onChange={(e) => setForm({ ...form, seoRobots: e.target.value })}
                  >
                    <option value="index, follow">index, follow</option>
                    <option value="noindex, follow">noindex, follow</option>
                    <option value="noindex, nofollow">noindex, nofollow</option>
                  </select>
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 8 }}>
                  <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, fontWeight: 700 }}>
                    <input
                      type="checkbox"
                      checked={form.inSitemap}
                      onChange={(e) => setForm({ ...form, inSitemap: e.target.checked })}
                    />
                    Include in sitemap.xml
                  </label>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
                <button
                  type="button"
                  onClick={syncSocialFromSeo}
                  className="adm-btn adm-btn-sm"
                >
                  Sync OG &amp; Twitter from SEO
                </button>
              </div>

              <div className="adm-two-col" style={{ marginBottom: 12 }}>
                <div>
                  <label className="adm-label">Open Graph Title</label>
                  <input
                    className="adm-input"
                    value={form.ogTitle}
                    onChange={(e) => setForm({ ...form, ogTitle: e.target.value })}
                  />
                </div>
                <div>
                  <label className="adm-label">Open Graph Description</label>
                  <input
                    className="adm-input"
                    value={form.ogDescription}
                    onChange={(e) => setForm({ ...form, ogDescription: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ padding: 12, borderRadius: 10, background: "#f8fafc", border: "1px solid #e2e8f0", marginBottom: 14 }}>
                {renderImagePickerField({
                  label: "Open Graph Image (URL or Local Upload)",
                  target: "ogImage",
                  value: form.ogImage,
                  placeholder: "/uploads/seo/og-image.jpg or https://...",
                  hint: "Recommended size: 1200×630 px (used for Facebook, LinkedIn, WhatsApp link previews).",
                  allowSyncFromFeatured: true,
                })}

                <div className="adm-two-col" style={{ marginBottom: 12 }}>
                  <div>
                    <label className="adm-label">Twitter Card Type</label>
                    <select
                      className="adm-select"
                      value={form.twitterCard}
                      onChange={(e) => setForm({ ...form, twitterCard: e.target.value })}
                    >
                      <option value="summary_large_image">summary_large_image</option>
                      <option value="summary">summary</option>
                    </select>
                  </div>
                  <div>
                    <label className="adm-label">Twitter Title</label>
                    <input
                      className="adm-input"
                      value={form.twitterTitle}
                      onChange={(e) => setForm({ ...form, twitterTitle: e.target.value })}
                    />
                  </div>
                </div>

                {renderImagePickerField({
                  label: "Twitter Image (URL or Local Upload)",
                  target: "twitterImage",
                  value: form.twitterImage,
                  placeholder: "/uploads/seo/twitter-image.jpg or https://...",
                  allowSyncFromFeatured: true,
                })}
              </div>

              <div style={{ marginBottom: 16 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 6,
                  }}
                >
                  <label className="adm-label" style={{ marginBottom: 0 }}>
                    JSON-LD Structured Data (array)
                  </label>
                  <button
                    type="button"
                    onClick={generateSchema}
                    className="adm-btn adm-btn-sm"
                  >
                    Auto-Generate Schema
                  </button>
                </div>
                <textarea
                  rows={5}
                  className="adm-textarea adm-textarea-mono"
                  value={form.jsonLdText}
                  onChange={(e) => setForm({ ...form, jsonLdText: e.target.value })}
                />
              </div>
            </>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button type="button" onClick={onClose} className="adm-btn">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="adm-btn adm-btn-primary">
              {saving ? "Saving..." : "Save & Publish"}
            </button>
          </div>
        </form>

        {/* Inline Media Library Picker */}
        {mediaPickerTarget && (
          <div className="adm-modal-overlay" onClick={() => setMediaPickerTarget(null)}>
            <div className="adm-modal" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
                  {mediaPickerTarget === "ogImage"
                    ? "Select Open Graph Image"
                    : mediaPickerTarget === "twitterImage"
                      ? "Select Twitter Card Image"
                      : "Select Featured Image"}
                </h3>
                <button type="button" className="adm-btn adm-btn-sm" onClick={() => setMediaPickerTarget(null)}>
                  Close
                </button>
              </div>
              {loadingMedia ? (
                <p style={{ color: "#64748b" }}>Loading images...</p>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: 10, maxHeight: 380, overflowY: "auto" }}>
                  {mediaChoices.map((m) => (
                    <button
                      key={m.url}
                      type="button"
                      onClick={() => {
                        applySelectedImage(mediaPickerTarget, m.url);
                        setMediaPickerTarget(null);
                      }}
                      style={{
                        border: "1px solid #cbd5e1",
                        borderRadius: 8,
                        padding: 6,
                        background: "#ffffff",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <img
                        src={m.url}
                        alt={m.name}
                        style={{ width: "100%", height: 74, objectFit: "cover", borderRadius: 4, marginBottom: 4 }}
                      />
                      <div style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {m.name}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
