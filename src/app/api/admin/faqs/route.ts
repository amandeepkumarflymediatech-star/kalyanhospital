import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/admin-auth";
import { getPageByRoute } from "@/lib/site-data";
import {
  deleteFaq,
  extractExistingDetailsFaqs,
  getActiveFaqsForPage,
  getFaqById,
  listAdminFaqs,
  normalizeFaqSlug,
  upsertFaq,
  type FaqPlacement,
} from "@/lib/faqs-store";

function revalidateFaqTargets(placement: FaqPlacement, targetSlug?: string) {
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/faqs/");
  const clean = normalizeFaqSlug(targetSlug);
  if (placement === "page" && clean) {
    if (clean === "home") {
      revalidatePath("/");
    } else {
      revalidatePath(`/${clean}/`);
    }
  }
}

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const idParam = req.nextUrl.searchParams.get("id");
  if (idParam) {
    const item = await getFaqById(Number(idParam));
    if (!item) {
      return NextResponse.json({ error: "FAQ not found" }, { status: 404 });
    }
    return NextResponse.json({ item });
  }

  const page = Number(req.nextUrl.searchParams.get("page") || 1);
  const limit = Number(req.nextUrl.searchParams.get("limit") || 8);
  const search = req.nextUrl.searchParams.get("search") || "";
  const placement = req.nextUrl.searchParams.get("placement") || "all";
  const targetSlug = req.nextUrl.searchParams.get("targetSlug") || "";

  const data = await listAdminFaqs({ page, limit, search, placement, targetSlug });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      action?: string;
      slug?: string;
      category?: string;
      id?: number;
      question?: string;
      answerHtml?: string;
      placement?: FaqPlacement;
      targetSlug?: string;
      sortOrder?: number;
      isActive?: boolean;
    };

    if (body.action === "import-page") {
      const targetSlug = normalizeFaqSlug(body.slug || body.targetSlug);
      if (!targetSlug) {
        return NextResponse.json(
          { success: false, message: "Target page slug is required for import." },
          { status: 400 }
        );
      }
      const route = targetSlug === "home" ? "/" : `/${targetSlug}/`;
      const pageRec = await getPageByRoute(route);
      if (!pageRec) {
        return NextResponse.json(
          { success: false, message: `Page ${route} not found.` },
          { status: 404 }
        );
      }
      const extracted = extractExistingDetailsFaqs(pageRec.content?.mainHtml || "");
      if (extracted.length === 0) {
        return NextResponse.json(
          { success: false, message: "No existing <details> FAQ items found on this page." },
          { status: 400 }
        );
      }

      const existing = await listAdminFaqs({
        placement: "page",
        targetSlug,
        limit: 100,
      });
      const existingQuestions = new Set(
        existing.items.map((f) => f.question.trim().toLowerCase())
      );
      let nextOrder =
        existing.items.reduce((m, f) => Math.max(m, f.sortOrder), 0) + 1;

      const imported = [];
      for (const entry of extracted) {
        if (existingQuestions.has(entry.question.trim().toLowerCase())) continue;
        const created = await upsertFaq({
          question: entry.question,
          answerHtml: entry.answerHtml,
          category: body.category || pageRec.category || "Orthopedics",
          placement: "page",
          targetSlug,
          sortOrder: nextOrder++,
          isActive: true,
        });
        imported.push(created);
      }

      revalidateFaqTargets("page", targetSlug);
      const updated = await getActiveFaqsForPage(targetSlug);
      return NextResponse.json({
        success: true,
        importedCount: imported.length,
        totalCount: updated.length,
      });
    }

    const item = await upsertFaq({
      id: body.id,
      question: body.question || "",
      answerHtml: body.answerHtml || "",
      category: body.category,
      placement: body.placement,
      targetSlug: body.targetSlug,
      sortOrder: body.sortOrder,
      isActive: body.isActive,
    });

    revalidateFaqTargets(item.placement, item.targetSlug);

    return NextResponse.json({ success: true, item });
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

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) {
    return NextResponse.json(
      { success: false, message: "Missing FAQ id" },
      { status: 400 }
    );
  }

  try {
    const existing = await getFaqById(id);
    await deleteFaq(id);
    revalidateFaqTargets(existing?.placement || "both", existing?.targetSlug);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { success: false, message: (err as Error).message },
      { status: 400 }
    );
  }
}
