import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { getAdminSession } from "@/lib/admin-auth";
import { saveTurnstileConfig } from "@/lib/admin-store";
import { dbQuery, isMysqlConfigured } from "@/lib/db";
import { isSmtpConfigured } from "@/lib/mailer";
import { invalidateLocalDataCache } from "@/lib/site-data";
import { getTurnstileConfig } from "@/lib/turnstile";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const mysqlConfigured = isMysqlConfigured();
  let mysqlConnected = false;
  let mysqlError: string | null = null;

  if (mysqlConfigured) {
    try {
      await dbQuery<RowDataPacket[]>("SELECT 1 AS ok");
      mysqlConnected = true;
    } catch (err) {
      mysqlError = (err as Error).message;
    }
  }

  const turnstile = await getTurnstileConfig();
  const turnstileEnvManaged = Boolean(
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY
  );

  return NextResponse.json({
    mysqlConfigured,
    mysqlConnected,
    mysqlError,
    smtpConfigured: isSmtpConfigured(),
    smtpHost: process.env.SMTP_HOST || null,
    mailTo: process.env.MAIL_TO || "kalyanhospitalhelpline@gmail.com",
    adminUsername: session.username,
    nodeEnv: process.env.NODE_ENV || "development",
    turnstileEnabled: turnstile.enabled,
    turnstileSiteKey: turnstile.siteKey,
    hasTurnstileSecret: Boolean(turnstile.secretKey),
    turnstileEnvManaged,
  });
}

export async function PUT(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      turnstileSiteKey?: string;
      turnstileSecretKey?: string;
    };

    const current = await getTurnstileConfig();
    const nextSiteKey =
      body.turnstileSiteKey !== undefined ? body.turnstileSiteKey : current.siteKey;
    const nextSecretKey =
      body.turnstileSecretKey !== undefined && body.turnstileSecretKey !== "__KEEP__"
        ? body.turnstileSecretKey
        : current.secretKey;

    await saveTurnstileConfig({
      turnstileSiteKey: nextSiteKey,
      turnstileSecretKey: nextSecretKey,
    });

    revalidatePath("/", "layout");

    return NextResponse.json({
      success: true,
      turnstileEnabled: Boolean(nextSiteKey.trim() && nextSecretKey.trim()),
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, message: (err as Error).message },
      { status: 500 }
    );
  }
}

export async function POST() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  invalidateLocalDataCache();
  revalidatePath("/", "layout");
  revalidatePath("/blog/");
  revalidatePath("/sitemap.xml");

  return NextResponse.json({
    success: true,
    message: "Site cache and Next.js layout revalidated.",
  });
}
