import type { Metadata, Viewport } from "next";
import React from "react";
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

  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&family=Open+Sans:wght@400;500;600;700&display=swap"
        />
        <link
          rel="stylesheet"
          href="/assets/hospil-v2/assets/css/fontawesome.min.css"
        />
        {normPath !== "/" && (
          <link rel="stylesheet" href="/assets/css/tailwind-pages.css" />
        )}
        <link rel="stylesheet" href="/assets/css/style.css?v=1795000806" />
        {normPath === "/" && (
          <>
            <link
              rel="preload"
              as="image"
              href="/assets/images/hero-award-proud-moment.webp"
            />
            <link rel="stylesheet" href="/assets/hospil-v2/assets/css/bootstrap.min.css" />
            <link rel="stylesheet" href="/assets/hospil-v2/assets/css/style.css?v=2.5" />
            <link rel="stylesheet" href="/assets/hospil-v2/assets/css/kalyan-brand.css?v=2.5" />
            <link rel="stylesheet" href="/assets/hospil-v2/assets/css/choices.min.css" />
            <link rel="stylesheet" href="/assets/hospil-v2/assets/css/flatpickr.min.css" />
            <link rel="stylesheet" href="/assets/hospil-v2/assets/css/odometer.min.css" />
            <link rel="stylesheet" href="/assets/hospil-v2/assets/css/swiper.min.css" />
          </>
        )}
        {normPath === "/about-hospital/" && (
          <link rel="stylesheet" href="/assets/css/about-hospital.css" />
        )}
        {normPath === "/knee-health-assessment/" && (
          <link rel="stylesheet" href="/assets/css/knee-health-assessment.css" />
        )}
        <CustomHeadScripts html={globals.customHeadScripts} />
        <JsonLdScripts items={headJsonLd} />
      </head>
      <body className={normPath === "/" ? "kalyan-homepage" : undefined}>
        <SiteHeader />
        {children}
        <SiteFooter />
        <GlobalScripts turnstileSiteKey={turnstile.enabled ? turnstile.siteKey : ""} />
        <CustomFooterScripts html={globals.customFooterScripts} />
      </body>
    </html>
  );
}
