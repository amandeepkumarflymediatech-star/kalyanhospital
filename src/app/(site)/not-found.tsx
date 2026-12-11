import React from "react";
import type { Metadata } from "next";
import { NotFoundContent } from "@/components/NotFoundContent";

export const metadata: Metadata = {
  title: "404 - Page Not Found | Kalyan Hospital",
  description:
    "The page you requested could not be found on Kalyan Hospital. Return to our homepage or book an orthopaedic appointment in Ludhiana.",
  robots: { index: false, follow: true },
};

export default function SiteNotFoundPage() {
  return <NotFoundContent />;
}
