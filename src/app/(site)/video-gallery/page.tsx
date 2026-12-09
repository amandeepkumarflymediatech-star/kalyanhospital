import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  buildNextMetadata,
  getPageByRoute,
  normalizeRoute,
} from "@/lib/site-data";
import { MigratedPageView } from "@/components/MigratedPageView";

export const dynamic = "force-dynamic";

type SearchParamsInput = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParamsInput;
}): Promise<Metadata> {
  const sp = await searchParams;
  const route = normalizeRoute("/video-gallery/", sp);
  return buildNextMetadata(route);
}

export default async function VideoGalleryPage({
  searchParams,
}: {
  searchParams: SearchParamsInput;
}) {
  const sp = await searchParams;
  const route = normalizeRoute("/video-gallery/", sp);
  const page = await getPageByRoute(route);
  if (!page) notFound();

  return <MigratedPageView page={page} />;
}
