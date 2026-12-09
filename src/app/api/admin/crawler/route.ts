import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/admin-auth";
import {
  getCrawlerFilesConfig,
  saveCrawlerFilesConfig,
} from "@/lib/admin-store";

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sitemapPage = Number(req.nextUrl.searchParams.get("sitemapPage") || 1);
  const sitemapLimit = Number(req.nextUrl.searchParams.get("sitemapLimit") || 8);
  const sitemapSearch = req.nextUrl.searchParams.get("sitemapSearch") || "";

  const config = await getCrawlerFilesConfig({
    sitemapPage,
    sitemapLimit,
    sitemapSearch,
  });
  return NextResponse.json(config);
}

export async function PUT(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      robotsTxt?: string;
      llmsTxt?: string;
    };
    await saveCrawlerFilesConfig({
      robotsTxt: body.robotsTxt || "",
      llmsTxt: body.llmsTxt || "",
    });

    revalidatePath("/robots.txt");
    revalidatePath("/llms.txt");
    revalidatePath("/llms.text");
    revalidatePath("/sitemap.xml");

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { success: false, message: (err as Error).message },
      { status: 500 }
    );
  }
}
