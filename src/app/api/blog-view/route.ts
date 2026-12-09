import { NextRequest, NextResponse } from "next/server";
import { incrementBlogViewCount } from "@/lib/site-data";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { slug?: string };
    const slug = String(body.slug || "").trim();
    if (!slug) {
      return NextResponse.json({ success: false, message: "Missing slug" }, { status: 400 });
    }
    const viewCount = await incrementBlogViewCount(slug);
    if (viewCount === null) {
      return NextResponse.json({ success: false, message: "Blog not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, slug, viewCount });
  } catch {
    return NextResponse.json({ success: false }, { status: 400 });
  }
}
