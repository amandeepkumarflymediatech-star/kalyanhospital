import React from "react";
import { parseHeadHtmlSnippet } from "@/lib/head-snippet-parser";

interface CustomHeadScriptsProps {
  html: string;
}

export function CustomHeadScripts({ html }: CustomHeadScriptsProps) {
  const items = parseHeadHtmlSnippet(html);
  if (items.length === 0) return null;

  return (
    <>
      {items.map((item, idx) => {
        if (item.kind === "meta") {
          return <meta key={`ch-meta-${idx}`} {...(item.attrs as Record<string, string>)} />;
        }
        if (item.kind === "link") {
          return <link key={`ch-link-${idx}`} {...(item.attrs as Record<string, string>)} />;
        }
        if (item.kind === "style") {
          return (
            <style
              key={`ch-style-${idx}`}
              {...(item.attrs as Record<string, string>)}
              dangerouslySetInnerHTML={{ __html: item.inlineCss }}
            />
          );
        }
        const hasSrc = typeof item.attrs.src === "string" && item.attrs.src.length > 0;
        if (hasSrc) {
          return <script key={`ch-script-${idx}`} {...(item.attrs as Record<string, string>)} />;
        }
        return (
          <script
            key={`ch-script-${idx}`}
            {...(item.attrs as Record<string, string>)}
            dangerouslySetInnerHTML={{ __html: item.inlineCode }}
          />
        );
      })}
    </>
  );
}
