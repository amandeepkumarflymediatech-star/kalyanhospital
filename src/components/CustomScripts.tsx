"use client";

import { useEffect } from "react";

interface CustomFooterScriptsProps {
  html: string;
}

/**
 * Injects admin-configured Global Footer Scripts before </body> and executes
 * any <script> tags cleanly.
 */
export function CustomFooterScripts({ html }: CustomFooterScriptsProps) {
  useEffect(() => {
    const existing = document.getElementById("kalyan-custom-footer-scripts");
    if (existing) existing.remove();

    if (!html || !html.trim()) return;

    const container = document.createElement("div");
    container.id = "kalyan-custom-footer-scripts";
    container.style.display = "contents";

    const frag = document.createRange().createContextualFragment(html);
    container.appendChild(frag);
    document.body.appendChild(container);

    return () => {
      container.remove();
    };
  }, [html]);

  return null;
}
