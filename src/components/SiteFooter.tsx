import React from "react";
import { getSiteGlobals, rewriteLocalUrls } from "@/lib/site-data";

function stripOuterTag(html: string, tagName: string): string {
  const openRe = new RegExp(`^\\s*<${tagName}\\b[^>]*>`, "i");
  const closeRe = new RegExp(`</${tagName}>\\s*$`, "i");
  return html.replace(openRe, "").replace(closeRe, "");
}

const DEVELOPER_CREDIT_HTML =
  '<p class="footer-developer-credit" style="width:100%;text-align:center;margin-top:6px;">Designed &amp; Developed by <a href="https://flymediatech.com/" target="_blank" rel="noopener noreferrer" style="color:#ffffff;font-weight:600;text-decoration:underline;">Flymedia Technology</a></p>';

function ensureFooterDeveloperCredit(html: string): string {
  if (/flymediatech\.com/i.test(html)) return html;
  if (/(<p\s+class="footer-meta-note"[^>]*>[\s\S]*?<\/p>)/i.test(html)) {
    return html.replace(
      /(<p\s+class="footer-meta-note"[^>]*>[\s\S]*?<\/p>)/i,
      `$1\n                ${DEVELOPER_CREDIT_HTML}`
    );
  }
  if (/<div\s+class="footer-bottom-inner"[^>]*>/i.test(html)) {
    return html.replace(
      /(<div\s+class="footer-bottom-inner"[^>]*>[\s\S]*?)(<\/div>)/i,
      `$1\n                ${DEVELOPER_CREDIT_HTML}\n            $2`
    );
  }
  return `${html}\n${DEVELOPER_CREDIT_HTML}`;
}

export async function SiteFooter() {
  const globals = await getSiteGlobals();
  const footerInner = ensureFooterDeveloperCredit(
    stripOuterTag(rewriteLocalUrls(globals.footerHtml), "footer")
  );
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
