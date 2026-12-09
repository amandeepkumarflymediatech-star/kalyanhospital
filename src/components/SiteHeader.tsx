import React from "react";
import { getSiteGlobals, rewriteLocalUrls } from "@/lib/site-data";

function stripOuterTag(html: string, tagName: string): string {
  const openRe = new RegExp(`^\\s*<${tagName}\\b[^>]*>`, "i");
  const closeRe = new RegExp(`</${tagName}>\\s*$`, "i");
  return html.replace(openRe, "").replace(closeRe, "");
}

export async function SiteHeader() {
  const globals = await getSiteGlobals();
  const innerHtml = stripOuterTag(rewriteLocalUrls(globals.headerHtml), "header");

  return (
    <header
      className="site-header"
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: innerHtml }}
    />
  );
}
