import { getSiteGlobals } from "@/lib/site-data";

export interface TurnstileConfig {
  enabled: boolean;
  siteKey: string;
  secretKey: string;
}

export async function getTurnstileConfig(): Promise<TurnstileConfig> {
  const envSiteKey = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "").trim();
  const envSecretKey = (process.env.TURNSTILE_SECRET_KEY || "").trim();

  if (envSiteKey && envSecretKey) {
    return { enabled: true, siteKey: envSiteKey, secretKey: envSecretKey };
  }

  const globals = await getSiteGlobals();
  const siteKey = envSiteKey || (globals.turnstileSiteKey || "").trim();
  const secretKey = envSecretKey || (globals.turnstileSecretKey || "").trim();

  return {
    enabled: Boolean(siteKey && secretKey),
    siteKey,
    secretKey,
  };
}

export async function verifyTurnstileToken(opts: {
  token: string;
  remoteIp?: string | null;
}): Promise<{ ok: boolean; skipped?: boolean; errorCodes?: string[]; message?: string }> {
  const cfg = await getTurnstileConfig();
  if (!cfg.enabled) {
    return { ok: true, skipped: true };
  }

  const token = (opts.token || "").trim();
  if (!token) {
    return {
      ok: false,
      errorCodes: ["missing-input-response"],
      message: "Please complete the Cloudflare security check before submitting.",
    };
  }

  const verifyUrl =
    process.env.TURNSTILE_VERIFY_URL ||
    "https://challenges.cloudflare.com/turnstile/v0/siteverify";

  const body = new URLSearchParams({
    secret: cfg.secretKey,
    response: token,
  });
  if (opts.remoteIp) {
    body.set("remoteip", opts.remoteIp);
  }

  const res = await fetch(verifyUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    return {
      ok: false,
      errorCodes: [`http-${res.status}`],
      message: "Security verification service unavailable. Please try again.",
    };
  }

  const data = (await res.json()) as {
    success?: boolean;
    "error-codes"?: string[];
  };

  if (!data.success) {
    return {
      ok: false,
      errorCodes: data["error-codes"] || [],
      message: "Security verification failed. Please complete the CAPTCHA again.",
    };
  }

  return { ok: true };
}
