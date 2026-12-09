import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  buildNextMetadata,
  getCustomBlogs,
  getPageByRoute,
  normalizeRoute,
} from "@/lib/site-data";
import { buildBlogCardHtml } from "@/lib/blog-template";
import {
  getActiveFaqsForPage,
  injectDynamicPageFaqs,
} from "@/lib/faqs-store";
import { MigratedPageView } from "@/components/MigratedPageView";

export const dynamic = "force-dynamic";

type SearchParamsInput = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParamsInput;
}): Promise<Metadata> {
  const sp = await searchParams;
  const route = normalizeRoute("/blog/", sp);
  return buildNextMetadata(route);
}

export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: SearchParamsInput;
}) {
  const sp = await searchParams;
  const route = normalizeRoute("/blog/", sp);
  const page = await getPageByRoute(route);
  if (!page) notFound();

  const customBlogs = await getCustomBlogs();
  const activeCat =
    typeof sp.category === "string" ? sp.category.toLowerCase().trim() : "";
  const activePage = typeof sp.p === "string" ? Number(sp.p) : 1;
  const searchQuery = typeof sp.s === "string" ? sp.s.toLowerCase().trim() : "";

  let updatedPage = page;
  if (customBlogs.length > 0 && (activePage <= 1 || Number.isNaN(activePage))) {
    const filtered = customBlogs.filter((b) => {
      if (activeCat && b.category.toLowerCase() !== activeCat) return false;
      if (
        searchQuery &&
        !b.title.toLowerCase().includes(searchQuery) &&
        !b.excerpt.toLowerCase().includes(searchQuery) &&
        !b.category.toLowerCase().includes(searchQuery)
      ) {
        return false;
      }
      return true;
    });

    if (filtered.length > 0) {
      const cardsHtml = filtered.map((b) => buildBlogCardHtml(b)).join("\n");
      const injected = page.content.mainHtml.replace(
        /(<div\s+class="grid-3"[^>]*>)/i,
        `$1\n${cardsHtml}`
      );
      updatedPage = {
        ...page,
        content: {
          ...page.content,
          mainHtml: injected,
        },
      };
    }
  }

  const blogFaqs = await getActiveFaqsForPage("blog");
  if (blogFaqs.length > 0) {
    updatedPage = {
      ...updatedPage,
      content: {
        ...updatedPage.content,
        mainHtml: injectDynamicPageFaqs(updatedPage.content.mainHtml, blogFaqs),
      },
    };
  }

  return <MigratedPageView page={updatedPage} />;
}
