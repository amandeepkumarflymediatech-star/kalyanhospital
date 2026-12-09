import { getPageByRoute, normalizeRoute } from "@/lib/site-data";
import {
  getActiveFaqs,
  getEffectivePageFaqsForSchema,
  mergePageFaqJsonLd,
} from "@/lib/faqs-store";

export async function getHeadJsonLdForRoute(
  pathname: string,
  search: string
): Promise<Array<Record<string, unknown>>> {
  const sp: Record<string, string | string[] | undefined> = {};
  if (search) {
    const qs = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    qs.forEach((value, key) => {
      if (sp[key] === undefined) sp[key] = value;
    });
  }

  const route = normalizeRoute(pathname || "/", sp);
  const page = await getPageByRoute(route);
  if (!page) return [];

  if (route === "/") {
    const faqs = await getActiveFaqs("home");
    return mergePageFaqJsonLd(page.seo.jsonLd, faqs);
  }
  if (route === "/faqs/") {
    const faqs = await getActiveFaqs("faqs_page");
    return mergePageFaqJsonLd(page.seo.jsonLd, faqs);
  }

  const pageFaqs = await getEffectivePageFaqsForSchema(
    page.slug,
    page.content?.mainHtml || ""
  );
  return mergePageFaqJsonLd(page.seo.jsonLd, pageFaqs);
}
