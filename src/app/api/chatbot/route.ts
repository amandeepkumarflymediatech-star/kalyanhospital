import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import { dbExecute, dbQuery, isMysqlConfigured } from "@/lib/db";
import { sendInquiryEmail } from "@/lib/mailer";

const CHATBOT_JSON_PATH = path.join(
  process.cwd(),
  "migration-data",
  "chatbot-questions.json"
);

function parseJsonCol<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

export async function GET(req: NextRequest) {
  const action = req.nextUrl.searchParams.get("action");
  if (action === "get_questions") {
    if (isMysqlConfigured()) {
      try {
        interface ChatbotRow extends RowDataPacket {
          settings_json: unknown;
          questions_json: unknown;
        }
        const rows = await dbQuery<ChatbotRow[]>(
          "SELECT settings_json, questions_json FROM chatbot_config WHERE id = 1 LIMIT 1"
        );
        if (rows.length > 0) {
          const settings = parseJsonCol<Record<string, unknown>>(
            rows[0].settings_json,
            {}
          );
          const questions = parseJsonCol<unknown[]>(rows[0].questions_json, []);
          return NextResponse.json({ ...settings, questions });
        }
      } catch (err) {
        console.warn("[chatbot GET] MySQL read failed, falling back to JSON:", (err as Error).message);
      }
    }

    const data = JSON.parse(fs.readFileSync(CHATBOT_JSON_PATH, "utf8"));
    return NextResponse.json(data);
  }

  return NextResponse.json(
    { error: "Missing or unsupported action parameter" },
    { status: 400 }
  );
}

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

    const answers =
      payload.answers && typeof payload.answers === "object"
        ? (payload.answers as Record<string, unknown>)
        : {};

    let inferredName = "";
    let inferredPhone = "";
    let inferredEmail = "";
    for (const [k, v] of Object.entries(answers)) {
      const kl = k.toLowerCase();
      const val = String(v ?? "").trim();
      if (!val) continue;
      if (!inferredName && kl.includes("name")) inferredName = val;
      if (!inferredPhone && (kl.includes("mobile") || kl.includes("phone"))) {
        inferredPhone = val;
      }
      if (!inferredEmail && kl.includes("email")) inferredEmail = val;
    }

    const flattened: Record<string, unknown> = {
      ...(inferredName ? { name: inferredName } : {}),
      ...(inferredPhone ? { phone: inferredPhone } : {}),
      ...(inferredEmail ? { email: inferredEmail } : {}),
      session_id: payload.session_id || "",
      category: payload.category || "",
      condition: payload.condition || "",
      partial: payload.partial ? "Yes (inactivity)" : "No (completed)",
      ...answers,
    };

    const mailResult = await sendInquiryEmail(flattened, {
      inquiryType: "Chatbot Assessment",
    });

    let submissionId: number | null = null;
    if (isMysqlConfigured()) {
      const res = await dbExecute(
        `INSERT INTO chatbot_submissions (
          session_id, category, condition_tag, is_partial,
          visitor_name, visitor_phone, visitor_email, answers_json, mail_sent
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(payload.session_id || `sess_${Date.now()}`),
          String(payload.category || "") || null,
          String(payload.condition || "") || null,
          payload.partial ? 1 : 0,
          inferredName || null,
          inferredPhone || null,
          inferredEmail || null,
          JSON.stringify(answers),
          mailResult.sent ? 1 : 0,
        ]
      );
      submissionId = res.insertId;
    }

    return NextResponse.json({
      success: true,
      submissionId,
      mailSent: mailResult.sent,
      message:
        "Thank you! Your responses have been submitted successfully. Our orthopedic team will contact you shortly.",
    });
  } catch (err) {
    console.error("[chatbot submit error]", err);
    return NextResponse.json(
      { success: false, message: "Could not submit chatbot responses." },
      { status: 500 }
    );
  }
}
