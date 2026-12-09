import React from "react";
import { getSiteGlobals, rewriteLocalUrls } from "@/lib/site-data";

function stripOuterTag(html: string, tagName: string): string {
  const openRe = new RegExp(`^\\s*<${tagName}\\b[^>]*>`, "i");
  const closeRe = new RegExp(`</${tagName}>\\s*$`, "i");
  return html.replace(openRe, "").replace(closeRe, "");
}

export async function SiteFooter() {
  const globals = await getSiteGlobals();
  const footerInner = stripOuterTag(rewriteLocalUrls(globals.footerHtml), "footer");
  const mobileStickyInner = stripOuterTag(
    rewriteLocalUrls(globals.mobileStickyFooterHtml),
    "nav"
  );

  return (
    <>
      <footer
        className="site-footer"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: footerInner }}
      />
      <nav
        className="mobile-sticky-footer"
        id="mobileStickyFooter"
        aria-label="Quick Actions Navigation"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: mobileStickyInner }}
      />
    </>
  );
}
