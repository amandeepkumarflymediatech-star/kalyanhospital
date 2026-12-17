"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

interface AdminShellProps {
  username: string;
  storageMode: "mysql" | "json";
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  exact?: boolean;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Overview",
    items: [
      {
        href: "/admin/",
        label: "Dashboard",
        exact: true,
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="7" height="9" rx="1" />
            <rect x="14" y="3" width="7" height="5" rx="1" />
            <rect x="14" y="12" width="7" height="9" rx="1" />
            <rect x="3" y="16" width="7" height="5" rx="1" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "Content & Publishing",
    items: [
      {
        href: "/admin/blogs/",
        label: "Blogs",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
        ),
      },
      {
        href: "/admin/pages/",
        label: "All Pages",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
        ),
      },
      {
        href: "/admin/faqs/",
        label: "FAQs Manager",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        ),
      },
      {
        href: "/admin/videos/",
        label: "Video Gallery",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="23 7 16 12 23 17 23 7" />
            <rect x="1" y="5" width="15" height="14" rx="2" />
          </svg>
        ),
      },
      {
        href: "/admin/media/",
        label: "Media Library",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="m21 15-5-5L5 21" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "SEO & Tracking",
    items: [
      {
        href: "/admin/seo/",
        label: "SEO & Schema",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        ),
      },
      {
        href: "/admin/scripts/",
        label: "Header & Footer Scripts",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="16 18 22 12 16 6" />
            <polyline points="8 6 2 12 8 18" />
          </svg>
        ),
      },
      {
        href: "/admin/crawler/",
        label: "Sitemap, Robots & llms.txt",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 2a10 10 0 1 0 10 10" />
            <path d="M12 12 19 5" />
            <path d="M16 5h3v3" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "CRM & System",
    items: [
      {
        href: "/admin/leads/",
        label: "Bookings & Leads",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        ),
      },
      {
        href: "/admin/settings/",
        label: "System & Settings",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.82 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        ),
      },
    ],
  },
];

const TITLES: Record<string, string> = {
  "/admin": "Dashboard Overview",
  "/admin/": "Dashboard Overview",
  "/admin/blogs": "Blogs Manager",
  "/admin/blogs/": "Blogs Manager",
  "/admin/pages": "All Pages & Dynamic Builder",
  "/admin/pages/": "All Pages & Dynamic Builder",
  "/admin/faqs": "Dynamic FAQs Manager",
  "/admin/faqs/": "Dynamic FAQs Manager",
  "/admin/videos": "Video Gallery & YouTube Sync",
  "/admin/videos/": "Video Gallery & YouTube Sync",
  "/admin/media": "Media Library",
  "/admin/media/": "Media Library",
  "/admin/seo": "SEO & Structured Data Center",
  "/admin/seo/": "SEO & Structured Data Center",
  "/admin/scripts": "Global Header & Footer Scripts",
  "/admin/scripts/": "Global Header & Footer Scripts",
  "/admin/crawler": "Sitemap, Robots & llms.txt",
  "/admin/crawler/": "Sitemap, Robots & llms.txt",
  "/admin/leads": "Bookings, Contacts & Chatbot Leads",
  "/admin/leads/": "Bookings, Contacts & Chatbot Leads",
  "/admin/settings": "System & Database Settings",
  "/admin/settings/": "System & Database Settings",
};

export function AdminShell({ username, storageMode, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Close mobile drawer on route change
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.refresh();
  }

  const pageTitle = TITLES[pathname] || "Admin Panel";

  return (
    <div className="adm-shell">
      <div
        className={`adm-backdrop ${sidebarOpen ? "is-open" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`adm-sidebar ${sidebarOpen ? "is-open" : ""}`} aria-label="Admin Navigation">
        <div className="adm-sidebar-brand">
          <Link href="/admin/" className="adm-brand-title">
            <span className="adm-brand-badge">K</span>
            <span className="adm-brand-text">
              <strong>Kalyan Hospital</strong>
              <span>Next.js CMS Admin</span>
            </span>
          </Link>
          <button
            type="button"
            className="adm-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close Sidebar"
          >
            ✕
          </button>
        </div>

        <nav className="adm-nav">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="adm-nav-group-label">{group.title}</div>
              {group.items.map((item) => {
                const normPath = pathname.endsWith("/") ? pathname : `${pathname}/`;
                const active = item.exact
                  ? normPath === item.href
                  : normPath.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`adm-nav-link ${active ? "is-active" : ""}`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="adm-sidebar-footer">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span>Storage</span>
            <span className={`adm-badge ${storageMode === "mysql" ? "adm-badge-green" : "adm-badge-amber"}`}>
              {storageMode === "mysql" ? "MySQL" : "JSON Local"}
            </span>
          </div>
          <div>Signed in: <strong>{username}</strong></div>
        </div>
      </aside>

      <div className="adm-main-wrap">
        <header className="adm-topbar">
          <div className="adm-topbar-left">
            <button
              type="button"
              className="adm-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open Menu"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <h1 className="adm-page-title">{pageTitle}</h1>
          </div>

          <div className="adm-topbar-right">
            <span className={`adm-badge adm-hide-mobile ${storageMode === "mysql" ? "adm-badge-green" : "adm-badge-amber"}`}>
              {storageMode === "mysql" ? "MySQL Live" : "JSON Mode"}
            </span>
            <a href="/" target="_blank" rel="noreferrer" className="adm-btn adm-hide-mobile">
              View Site ↗
            </a>
            <button type="button" onClick={handleLogout} className="adm-btn adm-btn-primary">
              Logout
            </button>
          </div>
        </header>

        <main className="adm-content">{children}</main>
      </div>
    </div>
  );
}
