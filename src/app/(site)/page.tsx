import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buildNextMetadata, getPageByRoute, rewriteLocalUrls } from "@/lib/site-data";
import { getActiveFaqs, injectDynamicHomeFaqs } from "@/lib/faqs-store";
import { PageHtmlContent } from "@/components/PageHtmlContent";
import { HomeScripts } from "@/components/HomeScripts";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return buildNextMetadata("/");
}

const HOME_STYLESHEETS = [
  "/assets/hospil-v2/assets/css/bootstrap.min.css",
  "/assets/hospil-v2/assets/css/style.css?v=2.5",
  "/assets/hospil-v2/assets/css/kalyan-brand.css?v=2.5",
  "/assets/hospil-v2/assets/css/choices.min.css",
  "/assets/hospil-v2/assets/css/flatpickr.min.css",
  "/assets/hospil-v2/assets/css/odometer.min.css",
  "/assets/hospil-v2/assets/css/swiper.min.css",
];

export default async function HomePage() {
  const page = await getPageByRoute("/");
  if (!page) notFound();

  const faqs = await getActiveFaqs("home");
  const mainHtml = injectDynamicHomeFaqs(rewriteLocalUrls(page.content.mainHtml), faqs);

  return (
    <>
      {HOME_STYLESHEETS.map((href) => (
        <link key={href} rel="stylesheet" href={href} precedence="hospil" />
      ))}
      <PageHtmlContent html={mainHtml} />
      <HomeScripts />
    </>
  );
}
