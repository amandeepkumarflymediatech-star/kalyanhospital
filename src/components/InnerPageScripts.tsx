"use client";

import React from "react";
import Script from "next/script";

interface InnerPageScriptsProps {
  useTailwind?: boolean;
  extraScripts?: string[];
}

export function InnerPageScripts({
  useTailwind = false,
  extraScripts = [],
}: InnerPageScriptsProps) {
  return (
    <>
      {useTailwind && (
        <Script
          src="/assets/js/tailwind.min.js"
          strategy="afterInteractive"
          onLoad={() => {
            const w = window as unknown as {
              tailwind?: { config?: Record<string, unknown> };
            };
            if (w.tailwind) {
              w.tailwind.config = {
                theme: {
                  extend: { colors: { brand: "#db261d", "brand-dark": "#b31b1b" } },
                },
              };
            }
          }}
        />
      )}
      {extraScripts.map((src) => (
        <Script key={src} src={src} strategy="afterInteractive" />
      ))}
    </>
  );
}
