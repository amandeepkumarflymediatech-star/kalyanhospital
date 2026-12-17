import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/admin-auth";
import {
  deleteVideoRecord,
  listAdminVideos,
  syncLatestVideosToDb,
  updateVideoRecord,
} from "@/lib/videos-store";

function revalidateVideoGalleryRoutes() {
  revalidatePath("/video-gallery/");
  revalidatePath("/sitemap.xml");
  revalidatePath("/llms.txt");
}

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const page = Number(req.nextUrl.searchParams.get("page") || 1);
  const limit = Number(req.nextUrl.searchParams.get("limit") || 10);
  const search = req.nextUrl.searchParams.get("search") || "";
  const category = req.nextUrl.searchParams.get("category") || "all";

  const data = await listAdminVideos({ page, limit, search, category });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      channelId?: string;
      apiKey?: string;
    };

    if (!body.action || body.action === "sync") {
      const result = await syncLatestVideosToDb({
        channelId: body.channelId,
        apiKey: body.apiKey,
      });
      revalidateVideoGalleryRoutes();
      return NextResponse.json({
        success: true,
        ...result,
        message: `Fetched ${result.fetchedCount} videos (${result.source}): ${result.insertedCount} added, ${result.updatedCount} updated. Total in DB: ${result.totalCount}.`,
      });
    }

    return NextResponse.json(
      { success: false, message: "Unsupported action." },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { success: false, message: (err as Error).message },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      id?: number;
      title?: string;
      category?: string;
      isFeatured?: boolean;
      isActive?: boolean;
    };
    const id = Number(body.id);
    if (!id) {
      return NextResponse.json(
        { success: false, message: "Video id is required." },
        { status: 400 }
      );
    }

    await updateVideoRecord(id, {
      title: body.title,
      category: body.category,
      isFeatured: body.isFeatured,
      isActive: body.isActive,
    });
    revalidateVideoGalleryRoutes();

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { success: false, message: (err as Error).message },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = Number(req.nextUrl.searchParams.get("id") || 0);
  if (!id) {
    return NextResponse.json(
      { success: false, message: "Missing video id." },
      { status: 400 }
    );
  }

  try {
    await deleteVideoRecord(id);
    revalidateVideoGalleryRoutes();
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { success: false, message: (err as Error).message },
      { status: 400 }
    );
  }
}
