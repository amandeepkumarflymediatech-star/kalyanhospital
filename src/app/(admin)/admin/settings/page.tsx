"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

interface SystemStatus {
  mysqlConfigured: boolean;
  mysqlConnected: boolean;
  mysqlError: string | null;
  smtpConfigured: boolean;
  smtpHost: string | null;
  mailTo: string;
  adminUsername: string;
  nodeEnv: string;
  turnstileEnabled: boolean;
  turnstileSiteKey: string;
  hasTurnstileSecret: boolean;
  turnstileEnvManaged: boolean;
}

export default function AdminSettingsPage() {
  const [activeTab, setActiveTab] = useState<"health" | "turnstile">("health");
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [revalidating, setRevalidating] = useState(false);

  const [siteKey, setSiteKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [savingTs, setSavingTs] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  function loadStatus() {
    fetch("/api/admin/status")
      .then((r) => r.json())
      .then((d: SystemStatus) => {
        setStatus(d);
        setSiteKey(d.turnstileSiteKey || "");
        setSecretKey(d.hasTurnstileSecret ? "__KEEP__" : "");
      });
  }

  useEffect(() => {
    loadStatus();
  }, []);

  async function handleRevalidate() {
    setRevalidating(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/status", { method: "POST" });
      const data = (await res.json()) as { message?: string };
      setNotice({ type: "ok", text: data.message || "Cache revalidated." });
    } finally {
      setRevalidating(false);
    }
  }

  async function handleSaveTurnstile(e: React.FormEvent) {
    e.preventDefault();
    setSavingTs(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/status", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          turnstileSiteKey: siteKey,
          turnstileSecretKey: secretKey,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        turnstileEnabled?: boolean;
        message?: string;
      };
      if (!res.ok || !data.success) {
        setNotice({ type: "err", text: data.message || "Failed to save Turnstile settings." });
        return;
      }
      setNotice({
        type: "ok",
        text: data.turnstileEnabled
          ? "Cloudflare Turnstile enabled across all contact & booking forms!"
          : "Cloudflare Turnstile disabled.",
      });
      loadStatus();
    } catch {
      setNotice({ type: "err", text: "Network error saving Turnstile settings." });
    } finally {
      setSavingTs(false);
    }
  }

  return (
    <div className="adm-card adm-card-fill">
      <div className="adm-toolbar">
        <div className="adm-tabs">
          <button
            type="button"
            className={`adm-btn ${activeTab === "health" ? "adm-btn-dark" : ""}`}
            onClick={() => setActiveTab("health")}
          >
            System &amp; Cache
          </button>
          <button
            type="button"
            className={`adm-btn ${activeTab === "turnstile" ? "adm-btn-dark" : ""}`}
            onClick={() => setActiveTab("turnstile")}
          >
            Cloudflare Turnstile (CAPTCHA)
          </button>
        </div>

        {status && (
          <span className={`adm-badge ${status.turnstileEnabled ? "adm-badge-green" : "adm-badge-slate"}`}>
            Turnstile: {status.turnstileEnabled ? "Active" : "Inactive"}
          </span>
        )}
      </div>

      {notice && (
        <div className={`adm-notice ${notice.type === "ok" ? "adm-notice-ok" : "adm-notice-err"}`}>
          {notice.text}
        </div>
      )}

      {activeTab === "health" ? (
        <div className="adm-two-col">
          <div className="adm-card" style={{ background: "#f8fafc" }}>
            <h2 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 800 }}>
              Environment Health
            </h2>
            {!status ? (
              <p style={{ color: "#64748b" }}>Checking status...</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>MySQL Configured</span>
                  <span className={`adm-badge ${status.mysqlConfigured ? "adm-badge-green" : "adm-badge-amber"}`}>
                    {status.mysqlConfigured ? "Yes" : "No (.env.local)"}
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>MySQL Connection</span>
                  <span className={`adm-badge ${status.mysqlConnected ? "adm-badge-green" : "adm-badge-slate"}`}>
                    {status.mysqlConnected ? "Connected" : "JSON Fallback"}
                  </span>
                </div>
                {status.mysqlError && (
                  <div className="adm-notice adm-notice-err" style={{ marginBottom: 0 }}>
                    {status.mysqlError}
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>Nodemailer SMTP</span>
                  <span className={`adm-badge ${status.smtpConfigured ? "adm-badge-green" : "adm-badge-amber"}`}>
                    {status.smtpConfigured ? `Configured (${status.smtpHost})` : "Not Configured"}
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>Cloudflare Turnstile</span>
                  <span className={`adm-badge ${status.turnstileEnabled ? "adm-badge-green" : "adm-badge-slate"}`}>
                    {status.turnstileEnabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>Notification Email</span>
                  <strong>{status.mailTo}</strong>
                </div>
              </div>
            )}
          </div>

          <div className="adm-card" style={{ background: "#f8fafc" }}>
            <h2 style={{ margin: "0 0 8px", fontSize: 16, fontWeight: 800 }}>
              Cache &amp; Crawler Endpoints
            </h2>
            <p style={{ margin: "0 0 14px", fontSize: 13, color: "#475569", lineHeight: 1.5 }}>
              Revalidate Next.js layout/pages after direct DB updates or open dynamic SEO endpoints.
            </p>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
              <button
                type="button"
                className="adm-btn adm-btn-primary adm-btn-sm"
                onClick={handleRevalidate}
                disabled={revalidating}
              >
                {revalidating ? "Revalidating..." : "Revalidate Cache"}
              </button>
              <Link href="/admin/crawler/" className="adm-btn adm-btn-dark adm-btn-sm">
                Edit Robots &amp; llms.txt
              </Link>
              <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="adm-btn adm-btn-sm">
                sitemap.xml ↗
              </a>
              <a href="/robots.txt" target="_blank" rel="noreferrer" className="adm-btn adm-btn-sm">
                robots.txt ↗
              </a>
              <a href="/llms.txt" target="_blank" rel="noreferrer" className="adm-btn adm-btn-sm">
                llms.txt ↗
              </a>
            </div>

            <div style={{ fontSize: 12, color: "#64748b", background: "#ffffff", padding: 10, borderRadius: 8, border: "1px solid #e2e8f0" }}>
              <strong>MySQL Seed:</strong> Run <code>npm run db:seed</code> after setting <code>.env.local</code>.
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSaveTurnstile} style={{ maxWidth: 680 }}>
          <h2 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800 }}>
            Cloudflare Turnstile (Contact &amp; Booking CAPTCHA)
          </h2>
          <p style={{ margin: "0 0 14px", fontSize: 13, color: "#475569", lineHeight: 1.5 }}>
            Protects every booking, contact, quote, and camp form client-side and verifies tokens server-side against Cloudflare <code>/siteverify</code>.
          </p>

          {status?.turnstileEnvManaged && (
            <div className="adm-notice adm-notice-ok" style={{ marginBottom: 14 }}>
              Note: <code>NEXT_PUBLIC_TURNSTILE_SITE_KEY</code> and <code>TURNSTILE_SECRET_KEY</code> are set in environment variables and take precedence over saved UI values.
            </div>
          )}

          <div style={{ marginBottom: 12 }}>
            <label className="adm-label" htmlFor="ts-site-key">
              Turnstile Site Key
            </label>
            <input
              id="ts-site-key"
              className="adm-input"
              value={siteKey}
              onChange={(e) => setSiteKey(e.target.value)}
              placeholder="e.g. 0x4AAAAAAGhDFeKEsUoPWhNj"
            />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label className="adm-label" htmlFor="ts-secret-key">
              Turnstile Secret Key
            </label>
            <input
              id="ts-secret-key"
              type="password"
              className="adm-input"
              value={secretKey}
              onChange={(e) => setSecretKey(e.target.value)}
              placeholder="Paste Cloudflare Turnstile secret key"
            />
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="submit" disabled={savingTs} className="adm-btn adm-btn-primary">
              {savingTs ? "Saving..." : "Save Turnstile Settings"}
            </button>
            <button
              type="button"
              className="adm-btn"
              onClick={() => {
                setSiteKey("1x00000000000000000000AA");
                setSecretKey("1x0000000000000000000000000000000AA");
              }}
            >
              Use Cloudflare Test Keys (localhost)
            </button>
            <button
              type="button"
              className="adm-btn adm-btn-danger"
              onClick={() => {
                setSiteKey("");
                setSecretKey("");
              }}
            >
              Disable Turnstile
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
