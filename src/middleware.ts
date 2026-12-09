import { NextRequest, NextResponse } from "next/server";

export function middleware(req: NextRequest) {
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-kalyan-pathname", req.nextUrl.pathname);
  requestHeaders.set("x-kalyan-search", req.nextUrl.search);
  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|admin|assets|uploads|favicon.ico|sitemap.xml|robots.txt|llms.txt|llms.text).*)",
  ],
};
