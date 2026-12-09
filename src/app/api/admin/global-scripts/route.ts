import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/admin-auth";
import {
  getGlobalScriptsConfig,
  saveGlobalScriptsConfig,
} from "@/lib/admin-store";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const config = await getGlobalScriptsConfig();
  return NextResponse.json(config);
}

export async function PUT(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      customHeadScripts?: string;
      customFooterScripts?: string;
    };

    await saveGlobalScriptsConfig({
      customHeadScripts: body.customHeadScripts || "",
      customFooterScripts: body.customFooterScripts || "",
    });

    // Revalidate entire site layout so updated <head> & footer scripts apply everywhere
    revalidatePath("/", "layout");

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { success: false, message: (err as Error).message },
      { status: 500 }
    );
  }
}
