"use client";

import React, { useEffect } from "react";

const HOME_SCRIPTS = [
  "/assets/hospil-v2/assets/js/jquery.min.js",
  "/assets/hospil-v2/assets/js/gsap.min.js",
  "/assets/hospil-v2/assets/js/lenis.min.js",
  "/assets/hospil-v2/assets/js/swiper.min.js",
  "/assets/hospil-v2/assets/js/choices.min.js",
  "/assets/hospil-v2/assets/js/flatpickr.js",
  "/assets/hospil-v2/assets/js/odometer.min.js",
  "/assets/hospil-v2/assets/js/SplitText.min.js?v=1794994883",
  "/assets/hospil-v2/assets/js/ScrollTrigger.min.js",
  "/assets/hospil-v2/assets/js/main.js?v=1794994883",
];

/**
 * Loads the homepage hospil-v2 vendor scripts sequentially in exact order
 * so jQuery, GSAP, Swiper, Choices, Flatpickr, and main.js initialize reliably.
 */
export function HomeScripts() {
  useEffect(() => {
    let cancelled = false;

    async function loadSequential() {
      for (const src of HOME_SCRIPTS) {
        if (cancelled) return;
        const existing = document.querySelector(`script[data-home-src="${src}"]`);
        if (existing) continue;

        await new Promise<void>((resolve) => {
          const s = document.createElement("script");
          s.src = src;
          s.async = false;
          s.dataset.homeSrc = src;
          s.onload = () => resolve();
          s.onerror = () => resolve();
          document.body.appendChild(s);
        });
      }

      // If window load already fired before main.js loaded, trigger jQuery load handler
      const w = window as unknown as {
        jQuery?: (el: Window) => { trigger: (e: string) => void };
        ScrollTrigger?: { refresh: () => void };
      };
      if (w.jQuery && document.readyState === "complete") {
        try {
          w.jQuery(window).trigger("load");
        } catch {
          // ignore
        }
      }
      if (w.ScrollTrigger && typeof w.ScrollTrigger.refresh === "function") {
        try {
          w.ScrollTrigger.refresh();
        } catch {
          // ignore
        }
      }
    }

    loadSequential();

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
