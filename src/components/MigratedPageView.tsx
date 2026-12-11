import React from "react";
import { PageRecord, rewriteLocalUrls, sanitizeMigratedMainHtml } from "@/lib/site-data";
import { injectLiveBlogViews } from "@/lib/blog-template";
import { PageHtmlContent } from "@/components/PageHtmlContent";
import { InnerPageScripts } from "@/components/InnerPageScripts";
import { BlogViewTracker } from "@/components/BlogViewTracker";

interface MigratedPageViewProps {
  page: PageRecord;
}

export function MigratedPageView({ page }: MigratedPageViewProps) {
  const cssList = (page.pageAssets?.stylesheets || [])
    .map((s) => s.replace(/^https?:\/\/(?:www\.)?kalyanhospital\.com\//i, "/"))
    .filter(
      (s) =>
        !s.includes("fonts.googleapis.com") &&
        !s.includes("font-awesome") &&
        !s.includes("fontawesome") &&
        !s.includes("/assets/css/style.css") &&
        !s.includes("/assets/css/about-hospital.css") &&
        !s.includes("/assets/css/knee-health-assessment.css") &&
        !s.includes("hospil-v2")
    );

  const scriptList = (page.pageAssets?.scripts || [])
    .map((s) => s.replace(/^https?:\/\/(?:www\.)?kalyanhospital\.com\//i, "/"))
    .filter(
      (s) =>
        !s.includes("/assets/js/script.js") &&
        !s.includes("/chatbot/chatbot.js") &&
        !s.includes("/assets/js/tailwind.min.js") &&
        !s.includes("hospil-v2") &&
        !s.includes("challenges.cloudflare.com")
    );

  const usesTailwind = (page.pageAssets?.scripts || []).some((s) =>
    s.includes("tailwind.min.js")
  );

  const rawMain = sanitizeMigratedMainHtml(rewriteLocalUrls(page.content.mainHtml));
  const isBlogArticle =
    Boolean(page.isBlog) &&
    page.slug !== "blog" &&
    !page.slug.startsWith("blog__");
  const mainHtml = isBlogArticle
    ? injectLiveBlogViews(rawMain, page.viewCount || 0)
    : rawMain;

  return (
    <>
      {cssList.map((href) => (
        <link key={href} rel="stylesheet" href={href} precedence="page" />
      ))}
      <PageHtmlContent html={mainHtml} />
      <InnerPageScripts
        useTailwind={Boolean(page.isCustom && usesTailwind)}
        extraScripts={scriptList}
      />
      {isBlogArticle && <BlogViewTracker slug={page.slug} />}
    </>
  );
}
