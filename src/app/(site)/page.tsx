import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  buildNextMetadata,
  getPageByRoute,
  rewriteLocalUrls,
  sanitizeMigratedMainHtml,
} from "@/lib/site-data";
import { getActiveFaqs, injectDynamicHomeFaqs } from "@/lib/faqs-store";
import { PageHtmlContent } from "@/components/PageHtmlContent";
import { HomeScripts } from "@/components/HomeScripts";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return buildNextMetadata("/");
}

export default async function HomePage() {
  const page = await getPageByRoute("/");
  if (!page) notFound();

  const faqs = await getActiveFaqs("home");
  const mainHtml = injectDynamicHomeFaqs(
    sanitizeMigratedMainHtml(rewriteLocalUrls(page.content.mainHtml)),
    faqs
  );

  return (
    <>
      <PageHtmlContent html={mainHtml} />
      <HomeScripts />
    </>
  );
}
