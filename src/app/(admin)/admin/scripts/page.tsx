"use client";

import React, { useEffect, useState } from "react";

const HEAD_PRESETS: Array<{ label: string; code: string }> = [
  {
    label: "+ GTM (<head>)",
    code: `<!-- Google Tag Manager -->\n<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','GTM-XXXXXXX');</script>`,
  },
  {
    label: "+ GA4 gtag.js",
    code: `<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX"></script>\n<script>\n  window.dataLayer = window.dataLayer || [];\n  function gtag(){dataLayer.push(arguments);}\n  gtag('js', new Date());\n  gtag('config', 'G-XXXXXXXXXX');\n</script>`,
  },
  {
    label: "+ Search Console Meta",
    code: `<meta name="google-site-verification" content="YOUR_VERIFICATION_CODE" />`,
  },
];

const FOOTER_PRESETS: Array<{ label: string; code: string }> = [
  {
    label: "+ GTM <noscript>",
    code: `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-XXXXXXX" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>`,
  },
  {
    label: "+ Custom Script",
    code: `<script>\n  // Runs before </body> on every public page\n</script>`,
  },
];

export default function AdminGlobalScriptsPage() {
  const [activeTab, setActiveTab] = useState<"head" | "footer">("head");
  const [headScripts, setHeadScripts] = useState("");
  const [footerScripts, setFooterScripts] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/global-scripts")
      .then((r) => r.json())
      .then((data: { customHeadScripts?: string; customFooterScripts?: string }) => {
        setHeadScripts(data.customHeadScripts || "");
        setFooterScripts(data.customFooterScripts || "");
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/global-scripts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customHeadScripts: headScripts,
          customFooterScripts: footerScripts,
        }),
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        setNotice({ type: "err", text: data.message || "Failed to save scripts." });
        return;
      }
      setNotice({
        type: "ok",
        text: "Global Header & Footer Scripts saved and applied across all pages.",
      });
    } catch {
      setNotice({ type: "err", text: "Network error while saving scripts." });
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
            className={`adm-btn ${activeTab === "head" ? "adm-btn-dark" : ""}`}
            onClick={() => setActiveTab("head")}
          >
            1. Global Header (&lt;head&gt;)
          </button>
          <button
            type="button"
            className={`adm-btn ${activeTab === "footer" ? "adm-btn-dark" : ""}`}
            onClick={() => setActiveTab("footer")}
          >
            2. Global Footer (&lt;/body&gt;)
          </button>
        </div>

        <button type="submit" disabled={saving || loading} className="adm-btn adm-btn-primary">
          {saving ? "Saving..." : "Save Global Scripts"}
        </button>
      </div>

      {notice && (
        <div className={`adm-notice ${notice.type === "ok" ? "adm-notice-ok" : "adm-notice-err"}`}>
          {notice.text}
        </div>
      )}

      {loading ? (
        <p style={{ color: "#64748b" }}>Loading scripts...</p>
      ) : activeTab === "head" ? (
        <div className="adm-page-fill" style={{ gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, alignItems: "center", flexShrink: 0 }}>
            <span style={{ fontSize: 12.5, color: "#475569" }}>
              Injected inside <code>&lt;head&gt;</code> on every public page (<code>&lt;script&gt;</code>, <code>&lt;meta&gt;</code>, <code>&lt;link&gt;</code>, <code>&lt;style&gt;</code>).
            </span>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {HEAD_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className="adm-btn adm-btn-sm"
                  onClick={() =>
                    setHeadScripts((prev) => (prev ? `${prev}\n\n${p.code}` : p.code))
                  }
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            aria-label="Global Header Scripts"
            className="adm-textarea adm-textarea-mono"
            style={{ flex: 1, minHeight: 0, resize: "none" }}
            value={headScripts}
            onChange={(e) => setHeadScripts(e.target.value)}
            placeholder="Paste <script>, <meta>, <link>, or <style> tags..."
          />
        </div>
      ) : (
        <div className="adm-page-fill" style={{ gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, alignItems: "center", flexShrink: 0 }}>
            <span style={{ fontSize: 12.5, color: "#475569" }}>
              Injected before <code>&lt;/body&gt;</code> on every public page (<code>&lt;script&gt;</code>, <code>&lt;noscript&gt;</code>, widgets).
            </span>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {FOOTER_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className="adm-btn adm-btn-sm"
                  onClick={() =>
                    setFooterScripts((prev) => (prev ? `${prev}\n\n${p.code}` : p.code))
                  }
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            aria-label="Global Footer Scripts"
            className="adm-textarea adm-textarea-mono"
            style={{ flex: 1, minHeight: 0, resize: "none" }}
            value={footerScripts}
            onChange={(e) => setFooterScripts(e.target.value)}
            placeholder="Paste <script> or <noscript> snippets..."
          />
        </div>
      )}
    </form>
  );
}
