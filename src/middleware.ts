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

  // Reject URLs containing consecutive slashes (e.g. https://kalyanhospital.com///////// or /foo//bar)
  // by serving the branded 404 page instead of aliasing to the homepage.
  if (/\/\/+/.test(rawPath)) {
    const notFoundUrl = new URL("/__not-found-404__/", req.url);
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-kalyan-pathname", "/__not-found-404__/");
    requestHeaders.set("x-kalyan-search", "");
    return NextResponse.rewrite(notFoundUrl, {
      request: { headers: requestHeaders },
    });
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
