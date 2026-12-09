import React from "react";

interface JsonLdScriptsProps {
  items: Array<Record<string, unknown>>;
}

export function JsonLdScripts({ items }: JsonLdScriptsProps) {
  if (!items || items.length === 0) return null;

  return (
    <>
      {items.map((item, idx) => {
        if ("_parseError" in item) return null;
        return (
          <script
            key={idx}
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(item) }}
          />
        );
      })}
    </>
  );
}
