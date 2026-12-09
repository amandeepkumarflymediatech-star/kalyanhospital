import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/admin-auth";
import {
  deleteAdminPage,
  getAdminPageBySlug,
  listAdminPages,
  upsertAdminPage,
  type UpsertPageInput,
} from "@/lib/admin-store";

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const slug = req.nextUrl.searchParams.get("slug");
  if (slug) {
    const page = await getAdminPageBySlug(slug);
    if (!page) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }
    return NextResponse.json({ page });
  }

  const search = req.nextUrl.searchParams.get("search") || "";
  const filter = (req.nextUrl.searchParams.get("filter") || "all") as
    | "all"
    | "blogs"
    | "custom-blogs"
    | "core"
    | "seo-issues"
    | "custom-all";
  const page = Number(req.nextUrl.searchParams.get("page") || 1);
  const limit = Number(req.nextUrl.searchParams.get("limit") || 8);

  const list = await listAdminPages({ search, filter, page, limit });
  return NextResponse.json(list);
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as UpsertPageInput;
    const result = await upsertAdminPage(body);

    revalidatePath(result.route);
    revalidatePath("/blog/");
    revalidatePath("/sitemap.xml");
    revalidatePath("/llms.txt");
    revalidatePath("/llms.text");

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { success: false, message: (err as Error).message },
      { status: 400 }
    );
  }
}

export async function PUT(req: NextRequest) {
  return POST(req);
}

export async function DELETE(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const slug = req.nextUrl.searchParams.get("slug");
  if (!slug) {
    return NextResponse.json(
      { success: false, message: "Missing slug" },
      { status: 400 }
    );
  }

  try {
    const result = await deleteAdminPage(slug);
    revalidatePath(result.route);
    revalidatePath("/blog/");
    revalidatePath("/sitemap.xml");
    revalidatePath("/llms.txt");
    revalidatePath("/llms.text");
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { success: false, message: (err as Error).message },
      { status: 400 }
    );
  }
}
