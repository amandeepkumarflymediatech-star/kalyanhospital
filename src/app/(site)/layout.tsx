import type { Metadata, Viewport } from "next";
import React from "react";
import { Montserrat, Open_Sans } from "next/font/google";
import { headers } from "next/headers";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { GlobalScripts } from "@/components/GlobalScripts";
import { CustomHeadScripts } from "@/components/CustomHeadScripts";
import { CustomFooterScripts } from "@/components/CustomScripts";
import { JsonLdScripts } from "@/components/JsonLdScripts";
import { getSiteGlobals } from "@/lib/site-data";
import { getHeadJsonLdForRoute } from "@/lib/head-schema";
import { getTurnstileConfig } from "@/lib/turnstile";
import "./globals.css";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-montserrat",
});

const openSans = Open_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-open-sans",
});

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://kalyanhospital.com"),
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/assets/images/logo/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/assets/images/logo/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/assets/images/logo/favicon-48x48.png", sizes: "48x48", type: "image/png" },
    ],
    apple: [
      { url: "/assets/images/logo/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

const CRITICAL_ABOVE_FOLD_CSS = `
:root{--primary-red:#b31b1b;--primary-red-dark:#8e1414;--accent-color:#db261d;--primary-color:#1F2937;--secondary-dark:#1e293b;--secondary-slate:#334155;--border-color:#e2e8f0;--bg-light:#f8fafc;--primary-font:var(--font-montserrat),'Montserrat',sans-serif;--secondary-font:var(--font-open-sans),'Open Sans',sans-serif;--font-sans:var(--font-open-sans),'Open Sans',system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
*,*::before,*::after{box-sizing:border-box}
html{font-size:16px;-webkit-text-size-adjust:100%}
body{margin:0;font-family:var(--font-sans);background:#f8fafc;color:#1f2937;line-height:1.6;overflow-x:clip}
h1,h2,h3,h4,h5,h6{font-family:var(--primary-font);margin-top:0}
img{max-width:100%;height:auto}
a{text-decoration:none}
.fa-solid,.fa-regular,.fa-brands,.fas,.far,.fab{display:inline-block;width:1.25em;text-align:center}
.container{width:100%;max-width:1240px;margin-left:auto;margin-right:auto;padding-left:20px;padding-right:20px}
.position-relative{position:relative}.position-absolute{position:absolute}.z-1{z-index:1}.d-flex{display:flex}.d-block{display:block}.flex-wrap{flex-wrap:wrap}.gap-3{gap:1rem}.align-items-center{align-items:center}.text-center{text-align:center}.img-fluid{max-width:100%;height:auto}.me-2{margin-right:.5rem}.text-warning{color:#f59e0b}
.cs_mb_8{margin-bottom:8px}.cs_mb_12{margin-bottom:12px}.cs_mb_16{margin-bottom:16px}.cs_mb_24{margin-bottom:24px}.cs_mb_32{margin-bottom:32px}
.site-header{width:100%;position:relative;z-index:1000;background:#fff}
.site-header ul,.site-header ol{list-style:none;margin:0;padding:0}
.site-header a{text-decoration:none}
.site-header svg{display:inline-block;vertical-align:middle;flex-shrink:0}
.site-header .contact-icon,.site-header .social-icon-link svg{width:16px;height:16px}
.site-header .pill-icon{width:24px;height:24px;color:#fff}
.site-header .dropdown-chevron,.site-header .mobile-submenu-toggle svg{width:14px;height:14px}
.site-header .nested-chevron{width:12px;height:12px}
.site-header .header-layer-1{background:#fff;border-bottom:1px solid #e2e8f0;padding:7px 0;min-height:38px;display:flex;align-items:center;font-size:.8125rem}
.site-header .layer-1-inner,.site-header .layer-1-left,.site-header .layer-1-right{display:flex;align-items:center}
.site-header .layer-1-inner{justify-content:space-between;gap:12px;flex-wrap:wrap}
.site-header .layer-1-left{gap:20px;flex-wrap:wrap}
.site-header .layer-1-right{gap:10px}
.site-header .contact-item{display:inline-flex;align-items:center;gap:6px;color:#334155;font-weight:500}
.site-header .contact-icon{color:#b31b1b}
.site-header .social-icon-link{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:#f1f5f9;color:#475569}
.site-header .header-layer-2{background:#b31b1b;color:#fff;padding:14px 0;min-height:86px;display:flex;align-items:center}
.site-header .layer-2-inner{display:flex;justify-content:space-between;align-items:center;gap:20px}
.site-header .branding-logos{display:flex;align-items:center;gap:18px}
.site-header .brand-logo-img,.site-header .nabh-logo-img{height:58px;width:58px;object-fit:contain;border-radius:50%;display:block}
.site-header .branding-info{display:flex;align-items:center;gap:32px}
.site-header .info-pill{display:flex;align-items:center;gap:12px}
.site-header .pill-text{display:flex;flex-direction:column}
.site-header .pill-title{font-size:.72rem;font-weight:700;letter-spacing:.05em;color:rgba(255,255,255,.85);text-transform:uppercase}
.site-header .pill-desc{font-size:.875rem;font-weight:600;color:#fff}
.site-header .nav-floating-wrapper{width:100%;background:#fff;box-shadow:0 4px 15px rgba(0,0,0,.07);border-bottom:1px solid rgba(0,0,0,.08);position:relative;z-index:1001;min-height:52px}
.site-header .nav-full-container{width:100%;max-width:1820px;margin:0 auto;padding:0 clamp(16px,1.8vw,36px);display:flex;align-items:center;justify-content:center}
.site-header .main-navbar{width:100%;display:flex;align-items:center;justify-content:center}
.site-header .nav-menu-container{display:flex;align-items:center;justify-content:center;width:100%}
.site-header .nav-menu{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:clamp(4px,.8vw,16px)}
.site-header .nav-item{position:relative;flex-shrink:0}
.site-header .nav-link-row{display:flex;align-items:center}
.site-header .nav-link{display:inline-flex;align-items:center;gap:6px;padding:14px clamp(8px,.85vw,16px);font-size:clamp(.83rem,.88vw,.9rem);font-weight:600;color:#1e293b;white-space:nowrap}
.site-header .nav-item.active>.nav-link{color:#b31b1b;background:#fff1f2;border-radius:6px}
.site-header .dropdown-menu,.site-header .nested-dropdown-menu{position:absolute;opacity:0;visibility:hidden;pointer-events:none}
.site-header .mobile-menu-toggle .hamburger-icon-close{display:none}
.cs_preloader{display:none!important;opacity:0!important;visibility:hidden!important;pointer-events:none!important}
.kalyan-homepage .cs_hero_style_2,.kalyan-homepage .cs_hero_award_edition{background:radial-gradient(circle at 82% 25%,rgba(254,240,138,.32) 0%,rgba(255,255,255,0) 55%),radial-gradient(circle at 12% 80%,rgba(254,205,211,.28) 0%,rgba(255,255,255,0) 50%),linear-gradient(135deg,#f8fafc 0%,#fff 50%,#f1f5f9 100%)!important;position:relative!important;overflow:hidden!important;width:100%!important;height:auto!important;min-height:0!important;padding:20px 0 36px!important}
.cs_hero_award_edition .container{width:100%!important;max-width:1280px!important;margin-left:auto!important;margin-right:auto!important;padding-left:24px!important;padding-right:24px!important}
.cs_hero_award_edition .cs_hero_content{display:grid!important;grid-template-columns:1.15fr .85fr!important;gap:40px!important;align-items:center!important;width:100%!important}
.cs_hero_award_edition .cs_hero_text{width:100%!important;max-width:640px!important;padding-block:10px 14px!important;margin:0!important;z-index:2!important}
.cs_hero_award_pill{display:inline-flex!important;align-items:center!important;gap:8px!important;background:rgba(179,27,27,.08)!important;border:1px solid rgba(179,27,27,.22)!important;color:#b31b1b!important;font-size:.84rem!important;font-weight:700!important;text-transform:uppercase!important;letter-spacing:.06em!important;padding:6px 16px!important;border-radius:30px!important}
.cs_hero_award_edition .cs_hero_title{color:#0f172a!important;font-size:clamp(2.1rem,3.4vw,3.1rem)!important;font-weight:700!important;line-height:1.15!important;letter-spacing:-.025em!important;margin-bottom:8px!important}
.cs_hero_award_edition .cs_hero_dr_name{color:#b31b1b!important;font-size:clamp(1.9rem,3.1vw,2.7rem)!important;font-weight:800!important;letter-spacing:-.02em!important;margin-top:6px!important;display:block!important}
.cs_hero_award_headline{color:#1e293b!important;font-size:clamp(1.05rem,1.25vw,1.2rem)!important;font-weight:600!important;line-height:1.48!important;margin-bottom:14px!important}
.cs_hero_award_headline .cs_highlight_accent{color:#b31b1b!important;font-weight:700!important}
.cs_hero_award_edition .cs_hero_desc{color:#475569!important;font-size:16px!important;line-height:1.65!important;max-width:580px!important;margin-bottom:24px!important}
.cs_hero_trust_row{display:flex!important;flex-wrap:wrap!important;gap:10px 16px!important;margin-bottom:28px!important}
.cs_hero_trust_item{display:inline-flex!important;align-items:center!important;gap:8px!important;background:#fff!important;border:1px solid #e2e8f0!important;padding:6px 14px!important;border-radius:20px!important;font-size:.85rem!important;font-weight:600!important;color:#334155!important}
.cs_hero_trust_item i{color:#10b981!important}
.cs_btn_style_1{display:inline-flex;align-items:center;justify-content:center;gap:10px;padding:13px 25px;position:relative;overflow:hidden;border-radius:5px;font-weight:600}
.cs_accent_bg{background-color:#db261d}.cs_white_bg{background-color:#fff}.cs_white_color{color:#fff}.cs_primary_color{color:#1F2937}.cs_radius_5{border-radius:5px}
.cs_hero_btn_outline{background:#fff!important;border:1.5px solid #cbd5e1!important;color:#1e293b!important}
.cs_hero_opd_strip{display:inline-flex!important;align-items:center!important;gap:10px!important;background:rgba(255,255,255,.92)!important;border:1px solid #e2e8f0!important;padding:7px 18px!important;border-radius:20px!important;font-size:.82rem!important;color:#475569!important}
.cs_hero_opd_strip .cs_dot{width:8px!important;height:8px!important;border-radius:50%!important;background:#10b981!important;display:inline-block!important}
.cs_hero_award_img_wrapper{position:relative!important;display:flex!important;justify-content:center!important;align-items:center!important;padding:10px 15px!important;z-index:2!important}
.cs_award_graphic_container{position:relative!important;max-width:500px!important;width:100%!important;display:flex!important;justify-content:center!important}
.cs_hero_award_img{width:100%!important;max-width:474px!important;max-height:540px!important;height:auto!important;aspect-ratio:474/560;object-fit:contain!important;display:block!important}
.cs_hero_shape_1,.cs_hero_shape_2,.cs_hero_shape_3{position:absolute;pointer-events:none;opacity:.4}
.site-footer{background:#0f172a;color:#cbd5e1}
.site-footer ul,.site-footer ol{list-style:none;margin:0;padding:0}
.site-footer a{text-decoration:none;color:inherit}
.sticky-left-actions{position:fixed;left:20px;bottom:24px;z-index:9999;display:flex;flex-direction:column;gap:12px}
.sticky-whatsapp-btn{display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:50%;background:#25d366}
.sticky-whatsapp-btn svg{width:28px;height:28px}
@media(min-width:1025px){.mobile-menu-backdrop,.mobile-nav-header,.mobile-submenu-toggle,.nav-item-appointment-cta{display:none!important}}
@media(min-width:769px){.mobile-sticky-footer{display:none!important}}
@media(max-width:768px){.sticky-left-actions{display:none!important}}
@media(max-width:991px){
.kalyan-homepage .cs_hero_style_2,.kalyan-homepage .cs_hero_award_edition{padding:14px 0 28px!important}
.cs_hero_award_edition .container{padding-left:20px!important;padding-right:20px!important}
.cs_hero_award_edition .cs_hero_content{grid-template-columns:1fr!important;gap:36px!important}
.cs_hero_award_edition .cs_hero_text{max-width:100%!important;padding-block:4px 10px!important}
.cs_award_graphic_container{max-width:440px!important;margin:0 auto!important}
.cs_hero_award_img{max-height:400px!important}
}
@media(max-width:767px){
.cs_hero_title,.kalyan-homepage .cs_hero_title{font-size:25px!important;line-height:1.25!important}
.cs_hero_award_headline,.kalyan-homepage .cs_hero_award_headline{font-size:15px!important;line-height:1.45!important}
.cs_hero_desc,.kalyan-homepage .cs_hero_desc{font-size:14px!important;line-height:1.55!important;margin-bottom:20px!important}
.cs_btn_style_1{padding:10px 20px}
}
@media(max-width:575px){
.cs_hero_award_edition .cs_hero_dr_name{font-size:1.6rem!important}
.cs_hero_award_img{max-height:320px!important}
}
@media(max-width:1024px){
.site-header{position:sticky;top:0;z-index:1050;box-shadow:0 2px 10px rgba(0,0,0,.08)}
.site-header .header-layer-2,.site-header .contact-email{display:none!important}
.site-header .nav-full-container{padding:0!important;display:block!important}
.site-header .main-navbar{display:block!important}
.site-header .mobile-nav-header{display:flex!important;align-items:center;justify-content:space-between;padding:10px 16px;width:100%}
.site-header .mobile-brand-logos{display:flex;align-items:center;gap:12px}
.site-header .mobile-brand-logo{width:50px;height:50px;object-fit:contain;border-radius:50%}
.site-header .mobile-nabh-logo{width:44px;height:44px;object-fit:contain}
.site-header .mobile-menu-toggle{display:inline-flex!important;align-items:center;justify-content:center;width:44px;height:44px;background:#fff;border:1.5px solid #cbd5e1;border-radius:10px}
.site-header .nav-menu-container{display:none!important}
.site-header .nav-menu-container.is-open{display:block!important}
.mobile-menu-backdrop{opacity:0;visibility:hidden;pointer-events:none}
}
`;

export default async function SiteRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const globals = await getSiteGlobals();
  const turnstile = await getTurnstileConfig();
  const reqHeaders = await headers();
  const pathname = reqHeaders.get("x-kalyan-pathname") || "/";
  const normPath =
    pathname === "/" ? "/" : pathname.endsWith("/") ? pathname : `${pathname}/`;
  const search = reqHeaders.get("x-kalyan-search") || "";
  const headJsonLd = await getHeadJsonLdForRoute(pathname, search);

  const asyncCssHrefs =
    normPath === "/"
      ? [
          "/assets/hospil-v2/assets/css/bootstrap.min.css",
          "/assets/hospil-v2/assets/css/style.css?v=2.5",
          "/assets/hospil-v2/assets/css/kalyan-brand.css?v=2.6",
          "/assets/css/style.css?v=1795000810",
          "/assets/hospil-v2/assets/css/fontawesome.min.css",
          "/assets/hospil-v2/assets/css/choices.min.css",
          "/assets/hospil-v2/assets/css/flatpickr.min.css",
          "/assets/hospil-v2/assets/css/odometer.min.css",
          "/assets/hospil-v2/assets/css/swiper.min.css",
        ]
      : ["/assets/hospil-v2/assets/css/fontawesome.min.css"];

  const asyncCssBootstrapScript = `(function(){var urls=${JSON.stringify(
    asyncCssHrefs
  )};for(var i=0;i<urls.length;i++){var l=document.createElement('link');l.rel='stylesheet';l.href=urls[i];l.media='print';l.onload=(function(el){return function(){el.media='all';};})(l);document.head.appendChild(l);setTimeout((function(el){return function(){if(el.media!=='all')el.media='all';};})(l),3000);}})();`;

  return (
    <html
      lang="en"
      className={`${montserrat.variable} ${openSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var h=window.location.hash||'',p=window.location.pathname||'/';if(p==='/404/'||p==='/404')return;if(/^##+/.test(h)||(h&&h!=='#'&&!/^#[a-zA-Z0-9_-]+$/.test(h))||/\\/\\/+/.test(p)){window.location.replace('/404/');}}catch(e){}})();",
          }}
        />
        <style
          id="kalyan-critical-css"
          dangerouslySetInnerHTML={{ __html: CRITICAL_ABOVE_FOLD_CSS }}
        />
        {normPath === "/" && (
          <link
            rel="preload"
            as="image"
            href="/assets/images/hero-award-proud-moment.webp"
            type="image/webp"
            fetchPriority="high"
          />
        )}
        {normPath !== "/" && (
          <>
            <link
              rel="stylesheet"
              href="/assets/css/tailwind-pages.css"
              precedence="tailwind"
            />
            <link
              rel="stylesheet"
              href="/assets/css/style.css?v=1795000810"
              precedence="main"
            />
          </>
        )}
        {normPath === "/about-hospital/" && (
          <link
            rel="stylesheet"
            href="/assets/css/about-hospital.css"
            precedence="brand"
          />
        )}
        {normPath === "/knee-health-assessment/" && (
          <link
            rel="stylesheet"
            href="/assets/css/knee-health-assessment.css"
            precedence="brand"
          />
        )}
        <script dangerouslySetInnerHTML={{ __html: asyncCssBootstrapScript }} />
        <CustomHeadScripts html={globals.customHeadScripts} />
        <JsonLdScripts items={headJsonLd} />
      </head>
      <body
        className={normPath === "/" ? "kalyan-homepage" : undefined}
        suppressHydrationWarning
      >
        <SiteHeader />
        {children}
        <SiteFooter />
        <GlobalScripts turnstileSiteKey={turnstile.enabled ? turnstile.siteKey : ""} />
        <CustomFooterScripts html={globals.customFooterScripts} />
      </body>
    </html>
  );
}
