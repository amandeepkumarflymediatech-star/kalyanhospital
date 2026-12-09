import { NextResponse } from "next/server";
import { getRobotsTxtContent } from "@/lib/site-data";

export const dynamic = "force-dynamic";

export async function GET() {
  const content = await getRobotsTxtContent();
  return new NextResponse(content, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store, must-revalidate",
    },
  });
}
