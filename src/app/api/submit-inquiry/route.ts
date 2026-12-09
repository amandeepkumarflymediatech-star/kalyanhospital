import { NextRequest, NextResponse } from "next/server";
import { dbExecute, isMysqlConfigured } from "@/lib/db";
import { classifyInquiry, sendInquiryEmail } from "@/lib/mailer";
import { verifyTurnstileToken } from "@/lib/turnstile";

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let payload: Record<string, unknown> = {};

    if (contentType.includes("application/json")) {
      payload = (await req.json()) as Record<string, unknown>;
    } else {
      const form = await req.formData();
      payload = Object.fromEntries(form.entries());
    }

    // Honeypot check matching original anti-spam trap
    if (
      typeof payload.website_url === "string" &&
      payload.website_url.trim() !== ""
    ) {
      return NextResponse.json({ success: true, message: "Request received." });
    }

    // Server-side Cloudflare Turnstile CAPTCHA verification (when configured)
    const token = String(payload["cf-turnstile-response"] || "").trim();
    const remoteIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      null;

    const tsCheck = await verifyTurnstileToken({ token, remoteIp });
    if (!tsCheck.ok) {
      return NextResponse.json(
        {
          success: false,
          message:
            tsCheck.message ||
            "Security verification failed. Please complete the CAPTCHA.",
          errorCodes: tsCheck.errorCodes || [],
        },
        { status: 400 }
      );
    }

    const name = String(
      payload.patient_name || payload.full_name || payload.name || ""
    ).trim();
    const phone = String(
      payload.phone || payload.mobile || payload.phone_number || ""
    ).trim();
    const email = String(payload.email || "").trim();

    if (!name && !phone && !email) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide your name and phone number or email.",
        },
        { status: 400 }
      );
    }

    const inquiryType = classifyInquiry(payload);
    const mailResult = await sendInquiryEmail(payload, { inquiryType });

    let inquiryId: number | null = null;
    if (isMysqlConfigured()) {
      const res = await dbExecute(
        `INSERT INTO inquiries (
          inquiry_type, name, phone, email, city, doctor, specialty,
          appointment_date, appointment_slot, subject, message, source_page,
          payload_json, mail_sent, mail_message_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          inquiryType,
          name || null,
          phone || null,
          email || null,
          String(payload.city || "").trim() || null,
          String(payload.doctor || "").trim() || null,
          String(payload.specialty || payload.treatment || "").trim() || null,
          String(payload.appointment_date || payload.date || "").trim() || null,
          String(payload.slot || payload.time || "").trim() || null,
          String(payload.subject || "").trim() || null,
          String(payload.message || "").trim() || null,
          String(payload.source_page || "").trim() || null,
          JSON.stringify(payload),
          mailResult.sent ? 1 : 0,
          mailResult.messageId || null,
        ]
      );
      inquiryId = res.insertId;
    }

    return NextResponse.json({
      success: true,
      status: "success",
      inquiryId,
      mailSent: mailResult.sent,
      messageId: mailResult.messageId || null,
      message:
        "Thank you! Our care coordinator will call you within 15 minutes to confirm your appointment.",
    });
  } catch (err) {
    console.error("[submit-inquiry error]", err);
    return NextResponse.json(
      {
        success: false,
        message:
          "Could not submit your request right now. Please call +91-99150-48877.",
      },
      { status: 500 }
    );
  }
}
