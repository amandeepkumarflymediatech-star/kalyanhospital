import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { listMediaFiles } from "@/lib/admin-store";

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const search = req.nextUrl.searchParams.get("search") || "";
  const source = (req.nextUrl.searchParams.get("source") || "all") as
    | "all"
    | "uploads"
    | "assets";
  const page = Number(req.nextUrl.searchParams.get("page") || 1);
  const limit = Number(req.nextUrl.searchParams.get("limit") || 10);

  const data = await listMediaFiles({ search, source, page, limit });
  return NextResponse.json(data);
}
