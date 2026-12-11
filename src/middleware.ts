import { NextRequest, NextResponse } from "next/server";

function getRawRequestPath(req: NextRequest): string {
  const forwarded =
    req.headers.get("x-original-url") ||
    req.headers.get("x-rewrite-url") ||
    req.headers.get("x-forwarded-uri");
  if (forwarded) {
    return forwarded.split(/[?#]/)[0] || "/";
  }

  const rawUrl = req.url || "";
  const match = rawUrl.match(/^https?:\/\/[^/?#]+([^?#]*)/i);
  if (match && match[1]) {
    return match[1];
  }
  return req.nextUrl.pathname;
}

function hasDisallowedSpecialUrl(rawPath: string): boolean {
  if (!rawPath) return false;
  if (/\/\/+|\\/.test(rawPath)) return true;
  if (
    /^\/(?:_next|assets|uploads|chatbot|api|\.well-known|admin)(?:\/|$)/i.test(rawPath) ||
    /^\/(?:favicon\.ico|sw\.js|sitemap\.xml|robots\.txt|llms\.txt|llms\.text|submit-inquiry\.php)$/i.test(
      rawPath
    )
  ) {
    return false;
  }

  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return true;
  }

  if (/\/\/+|\\/.test(decoded)) return true;
  if (decoded === "/") return false;
  return !/^\/[a-zA-Z0-9/_-]+$/.test(decoded);
}

export function middleware(req: NextRequest) {
  const rawPath = getRawRequestPath(req);

  // Case-sensitive redirect from legacy capitalized slug to canonical lowercase page
  if (
    rawPath === "/Back-Pain-Causes-Diagnosis" ||
    rawPath === "/Back-Pain-Causes-Diagnosis/"
  ) {
    const canonicalUrl = new URL("/back-pain-causes-diagnosis/", req.url);
    return NextResponse.redirect(canonicalUrl, 301);
  }

  // Redirect URLs containing consecutive slashes or special characters (e.g. ////##, /@test)
  // cleanly to /404/ instead of aliasing to the homepage.
  if (hasDisallowedSpecialUrl(rawPath)) {
    const notFoundUrl = new URL("/404/", req.url);
    return NextResponse.redirect(notFoundUrl, 302);
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-kalyan-pathname", req.nextUrl.pathname);
  requestHeaders.set("x-kalyan-search", req.nextUrl.search);
  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|\\.well-known|sw\\.js|admin|assets|uploads|favicon.ico|sitemap.xml|robots.txt|llms.txt|llms.text).*)",
  ],
};
