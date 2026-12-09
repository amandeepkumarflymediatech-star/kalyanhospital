"use client";

import React from "react";
import Script from "next/script";

interface InnerPageScriptsProps {
  useTailwind?: boolean;
  extraScripts?: string[];
}

export function InnerPageScripts({
  useTailwind = true,
  extraScripts = [],
}: InnerPageScriptsProps) {
  return (
    <>
      {useTailwind && (
        <Script src="/assets/js/tailwind.min.js" strategy="afterInteractive" />
      )}
      {extraScripts.map((src) => (
        <Script key={src} src={src} strategy="afterInteractive" />
      ))}
    </>
  );
}
