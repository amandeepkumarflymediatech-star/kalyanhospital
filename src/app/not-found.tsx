import React from "react";
import { NotFoundContent } from "@/components/NotFoundContent";

export default function RootNotFoundPage() {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>404 - Page Not Found | Kalyan Hospital</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex, follow" />
        <link
          rel="stylesheet"
          href="/assets/css/style.css?v=1795000810"
          precedence="main"
        />
      </head>
      <body style={{ margin: 0, backgroundColor: "#f8fafc" }} suppressHydrationWarning>
        <NotFoundContent />
      </body>
    </html>
  );
}
