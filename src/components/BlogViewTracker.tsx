"use client";

import { useEffect, useRef } from "react";

export function BlogViewTracker({ slug }: { slug: string }) {
  const firedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!slug || firedRef.current === slug) return;
    firedRef.current = slug;

    fetch("/api/blog-view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { viewCount?: number } | null) => {
        if (data && typeof data.viewCount === "number") {
          document
            .querySelectorAll('[data-kalyan-blog-views="1"]')
            .forEach((el) => {
              el.textContent = `${data.viewCount} views`;
            });
        }
      })
      .catch(() => {
        // ignore view tracking errors
      });
  }, [slug]);

  return null;
}
