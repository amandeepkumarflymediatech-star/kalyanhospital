import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { listRecentInquiries } from "@/lib/admin-store";

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const page = Number(req.nextUrl.searchParams.get("page") || 1);
  const limit = Number(req.nextUrl.searchParams.get("limit") || 8);
  const type = req.nextUrl.searchParams.get("type") || "all";
  const search = req.nextUrl.searchParams.get("search") || "";

  const data = await listRecentInquiries({ page, limit, type, search });
  return NextResponse.json(data);
}
