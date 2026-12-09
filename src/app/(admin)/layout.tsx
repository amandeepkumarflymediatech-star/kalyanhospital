import type { Metadata } from "next";
import React from "react";
import "ckeditor5/ckeditor5.css";
import "./admin.css";

export const metadata: Metadata = {
  title: "Admin Panel | Kalyan Hospital",
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
