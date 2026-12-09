export type ParsedHeadElement =
  | { kind: "script"; attrs: Record<string, string | boolean>; inlineCode: string }
  | { kind: "style"; attrs: Record<string, string | boolean>; inlineCss: string }
  | { kind: "meta"; attrs: Record<string, string | boolean> }
  | { kind: "link"; attrs: Record<string, string | boolean> };

function parseAttributes(attrStr: string): Record<string, string | boolean> {
  const attrs: Record<string, string | boolean> = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrStr)) !== null) {
    const rawKey = m[1];
    const key = mapAttrName(rawKey);
    const val = m[2] ?? m[3] ?? m[4];
    attrs[key] = val !== undefined ? val : true;
  }
  return attrs;
}

function mapAttrName(name: string): string {
  const lower = name.toLowerCase();
  if (lower === "crossorigin") return "crossOrigin";
  if (lower === "referrerpolicy") return "referrerPolicy";
  if (lower === "http-equiv") return "httpEquiv";
  if (lower === "charset") return "charSet";
  if (lower === "fetchpriority") return "fetchPriority";
  return lower;
}

/**
 * Parses raw HTML snippet pasted by an admin for <head> into structured
 * React-renderable script, style, meta, and link elements.
 */
export function parseHeadHtmlSnippet(rawHtml: string): ParsedHeadElement[] {
  if (!rawHtml || !rawHtml.trim()) return [];
  const cleaned = rawHtml.replace(/<!--[\s\S]*?-->/g, "");
  const elements: ParsedHeadElement[] = [];

  const tagRe =
    /<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>|<(meta|link)\b([^>]*?)\s*\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(cleaned)) !== null) {
    if (match[1]) {
      const tag = match[1].toLowerCase();
      const attrs = parseAttributes(match[2] || "");
      const body = match[3] || "";
      if (tag === "script") {
        elements.push({ kind: "script", attrs, inlineCode: body });
      } else {
        elements.push({ kind: "style", attrs, inlineCss: body });
      }
    } else if (match[4]) {
      const tag = match[4].toLowerCase();
      const attrs = parseAttributes(match[5] || "");
      if (tag === "meta") elements.push({ kind: "meta", attrs });
      else elements.push({ kind: "link", attrs });
    }
  }

  return elements;
}
