import React from "react";
import { getSiteGlobals, optimizeHtmlImages, rewriteLocalUrls } from "@/lib/site-data";

function stripOuterTag(html: string, tagName: string): string {
  const openRe = new RegExp(`^\\s*<${tagName}\\b[^>]*>`, "i");
  const closeRe = new RegExp(`</${tagName}>\\s*$`, "i");
  return html.replace(openRe, "").replace(closeRe, "");
}

const DEVELOPER_CREDIT_HTML =
  '<p class="footer-developer-credit">Designed &amp; Developed by <a href="https://flymediatech.com/" target="_blank" rel="noopener noreferrer">Flymedia Technology</a></p>';

function cleanFooterBottomInlineStyles(html: string): string {
  return html
    .replace(
      /<p\b([^>]*class="[^"]*footer-developer-credit[^"]*"[^>]*)\s+style="[^"]*"([^>]*)>/gi,
      "<p$1$2>"
    )
    .replace(
      /<p>\s*(©\s*20\d{2}\s*Kalyan Hospital\.[^<]*)<\/p>/i,
      '<p class="footer-copyright">$1</p>'
    );
}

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

function sanitizeFooterCopyright(html: string): string {
  return html.replace(
    /(©\s*20\d{2}\s*Kalyan Hospital\.\s*All rights reserved\.)\s*Div\.\s*No\.\s*3\s*Chowk,\s*Samrala\s*Road,\s*Ludhiana,\s*Punjab\.?/gi,
    "$1"
  );
}

function ensureFooterBlogLink(html: string): string {
  if (/href=["']\/blog\/?["']/i.test(html)) {
    return html;
  }
  if (/<li[^>]*>\s*<a\b[^>]*href=["']\/contact-us\/?["']/i.test(html)) {
    return html.replace(
      /(<li[^>]*>\s*<a\b[^>]*href=["']\/contact-us\/?["'])/i,
      '<li><a href="/blog/">Latest Health Blogs</a></li>\n                        $1'
    );
  }
  if (/<ul\b[^>]*class="[^"]*footer-links[^"]*"[^>]*>/i.test(html)) {
    return html.replace(
      /(<ul\b[^>]*class="[^"]*footer-links[^"]*"[^>]*>[\s\S]*?)(<\/ul>)/i,
      `$1\n                        <li><a href="/blog/">Latest Health Blogs</a></li>\n                    $2`
    );
  }
  return html;
}

export async function SiteFooter() {
  const globals = await getSiteGlobals();
  const footerInner = optimizeHtmlImages(
    cleanFooterBottomInlineStyles(
      sanitizeFooterCopyright(
        ensureFooterBlogLink(
          ensureFooterDeveloperCredit(
            stripOuterTag(rewriteLocalUrls(globals.footerHtml), "footer")
          )
        )
      )
    ),
    { lazyBelowFold: true }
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
      <aside
        className="sticky-left-actions"
        id="stickyLeftActions"
        aria-label="Quick Actions"
      >
        <a
          href="https://wa.me/919915048877"
          className="sticky-whatsapp-btn"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with Kalyan Hospital on WhatsApp"
          title="WhatsApp Us"
        >
          <svg
            viewBox="0 0 24 24"
            className="whatsapp-svg"
            width="28"
            height="28"
            fill="#ffffff"
            aria-hidden="true"
          >
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.03 14.69 2 12.04 2M12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.15 12.04 20.15C10.56 20.15 9.11 19.76 7.85 19L7.55 18.83L4.43 19.65L5.26 16.61L5.06 16.29C4.24 15 3.8 13.47 3.8 11.91C3.81 7.37 7.5 3.67 12.05 3.67M9.53 7.35C9.33 7.35 9 7.42 8.72 7.73C8.44 8.04 7.65 8.78 7.65 10.27C7.65 11.76 8.74 13.19 8.89 13.39C9.05 13.6 11.02 16.64 14.04 17.94C14.76 18.25 15.32 18.44 15.76 18.58C16.48 18.81 17.14 18.78 17.66 18.7C18.24 18.61 19.45 17.96 19.7 17.26C19.95 16.56 19.95 15.96 19.88 15.84C19.8 15.72 19.6 15.65 19.3 15.5C19 15.35 17.53 14.63 17.26 14.53C16.99 14.43 16.79 14.38 16.59 14.68C16.39 14.99 15.82 15.65 15.64 15.85C15.47 16.05 15.29 16.08 14.99 15.93C14.69 15.78 13.72 15.46 12.57 14.44C11.68 13.64 11.08 12.66 10.9 12.36C10.73 12.06 10.88 11.9 11.03 11.75C11.17 11.61 11.33 11.39 11.48 11.22C11.63 11.05 11.68 10.93 11.78 10.73C11.88 10.53 11.83 10.35 11.76 10.2C11.68 10.05 11.08 8.58 10.83 7.98C10.59 7.4 10.34 7.48 10.15 7.47C9.98 7.46 9.78 7.46 9.58 7.46L9.53 7.35Z" />
          </svg>
        </a>
        <a
          href="/knee-health-assessment/"
          className="sticky-knee-assessment-btn"
          title="Knee Health Assessment"
          aria-label="Take Free Knee Health Assessment"
        >
          <span>Knee Health Assessment.</span>
        </a>
      </aside>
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
