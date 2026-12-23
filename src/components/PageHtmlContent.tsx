"use client";

import React, { useEffect, useRef } from "react";

interface PageHtmlContentProps {
  html: string;
}

/**
 * Renders migrated <main> HTML and executes any embedded <script> tags
 * (such as calculators, interactive maps, or sliders) once mounted.
 */
export function PageHtmlContent({ html }: PageHtmlContentProps) {
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const container = mainRef.current;
    if (!container) return;

    const iframes = Array.from(container.querySelectorAll("iframe"));
    for (const iframe of iframes) {
      const src = iframe.getAttribute("src") || "";
      if (
        iframe.id === "publicVideoIframe" ||
        /youtube(?:-nocookie)?\.com\/embed/i.test(src)
      ) {
        iframe.referrerPolicy = "strict-origin-when-cross-origin";
        iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      }
    }

    const scripts = Array.from(container.querySelectorAll("script"));
    for (const oldScript of scripts) {
      if (oldScript.dataset.executed === "1") continue;
      if (oldScript.type === "application/ld+json") continue;
      oldScript.dataset.executed = "1";

      const newScript = document.createElement("script");
      for (const attr of Array.from(oldScript.attributes)) {
        if (attr.name !== "data-executed") {
          newScript.setAttribute(attr.name, attr.value);
        }
      }
      if (!oldScript.src && oldScript.textContent) {
        newScript.textContent = oldScript.textContent;
      }
      oldScript.parentNode?.replaceChild(newScript, oldScript);
    }
  }, [html]);

  return (
    <main
      ref={mainRef}
      className="site-main"
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
