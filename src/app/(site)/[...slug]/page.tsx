import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  buildNextMetadata,
  getPageByRoute,
  normalizeRoute,
} from "@/lib/site-data";
import {
  getActiveFaqs,
  getActiveFaqsForPage,
  injectDynamicFaqsPage,
  injectDynamicPageFaqs,
} from "@/lib/faqs-store";
import { MigratedPageView } from "@/components/MigratedPageView";

export const dynamic = "force-dynamic";

type SlugParams = Promise<{ slug: string[] }>;

export async function generateMetadata({
  params,
}: {
  params: SlugParams;
}): Promise<Metadata> {
  const { slug } = await params;
  const route = normalizeRoute(`/${slug.join("/")}/`);
  return buildNextMetadata(route);
}

export default async function DynamicSitePage({
  params,
}: {
  params: SlugParams;
}) {
  const { slug } = await params;
  const route = normalizeRoute(`/${slug.join("/")}/`);
  const page = await getPageByRoute(route);
  if (!page) notFound();

  if (route === "/faqs/") {
    const faqs = await getActiveFaqs("faqs_page");
    const updatedPage = {
      ...page,
      content: {
        ...page.content,
        mainHtml: injectDynamicFaqsPage(page.content.mainHtml, faqs),
      },
    };
    return <MigratedPageView page={updatedPage} />;
  }

  const pageFaqs = await getActiveFaqsForPage(page.slug);
  if (pageFaqs.length > 0) {
    const updatedPage = {
      ...page,
      content: {
        ...page.content,
        mainHtml: injectDynamicPageFaqs(page.content.mainHtml, pageFaqs),
      },
    };
    return <MigratedPageView page={updatedPage} />;
  }

  return <MigratedPageView page={page} />;
}
