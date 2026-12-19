"use client";

import React, { useEffect } from "react";

const HOME_SCRIPT_BATCHES = [
  [
    "/assets/hospil-v2/assets/js/jquery.min.js",
    "/assets/hospil-v2/assets/js/gsap.min.js",
    "/assets/hospil-v2/assets/js/lenis.min.js",
    "/assets/hospil-v2/assets/js/swiper.min.js",
    "/assets/hospil-v2/assets/js/choices.min.js",
    "/assets/hospil-v2/assets/js/flatpickr.js",
    "/assets/hospil-v2/assets/js/odometer.min.js",
  ],
  [
    "/assets/hospil-v2/assets/js/SplitText.min.js?v=1794994883",
    "/assets/hospil-v2/assets/js/ScrollTrigger.min.js",
  ],
  ["/assets/hospil-v2/assets/js/main.js?v=1794994883"],
];

function loadScriptOnce(src: string): Promise<void> {
  const existing = document.querySelector(`script[data-home-src="${src}"]`);
  if (existing) return Promise.resolve();

  return new Promise<void>((resolve) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.dataset.homeSrc = src;
    s.onload = () => resolve();
    s.onerror = () => resolve();
    document.body.appendChild(s);
  });
}

/**
 * Loads the homepage hospil-v2 vendor scripts in minimal parallel dependency waves
 * so jQuery, GSAP, Swiper, Choices, Flatpickr, and main.js initialize fast and reliably.
 */
export function HomeScripts() {
  useEffect(() => {
    let cancelled = false;
    let started = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const interactionEvents: Array<keyof WindowEventMap> = [
      "scroll",
      "pointerdown",
      "touchstart",
      "keydown",
    ];

    async function loadParallelWaves() {
      if (started || cancelled) return;
      started = true;
      for (const evt of interactionEvents) {
        window.removeEventListener(evt, startLoad);
      }
      if (timerId !== null) clearTimeout(timerId);

      for (const batch of HOME_SCRIPT_BATCHES) {
        if (cancelled) return;
        await Promise.all(batch.map(loadScriptOnce));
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

    function startLoad() {
      void loadParallelWaves();
    }

    for (const evt of interactionEvents) {
      window.addEventListener(evt, startLoad, { passive: true, once: true });
    }
    timerId = setTimeout(startLoad, 1800);

    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
      for (const evt of interactionEvents) {
        window.removeEventListener(evt, startLoad);
      }
    };
  }, []);

  return null;
}
