import nodemailer from "nodemailer";

export interface SendInquiryEmailResult {
  sent: boolean;
  messageId?: string;
  confirmationMessageId?: string;
  skippedReason?: string;
}

const IGNORED_FIELDS = new Set([
  "website_url",
  "form_time",
  "is_ajax",
  "cf-turnstile-response",
  "action",
]);

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatFieldLabel(key: string): string {
  return key
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function classifyInquiry(payload: Record<string, unknown>, explicitType?: string): string {
  if (explicitType) return explicitType;

  const source = String(payload.source_page || "").toLowerCase();
  if (
    source.includes("/appointment") ||
    source.includes("#appointment") ||
    payload.appointment_date ||
    payload.slot ||
    payload.doctor
  ) {
    return "Appointment Booking";
  }
  if (source.includes("get-a-free-quote") || payload.treatment || payload.room_type) {
    return "Treatment Quote Request";
  }
  if (source.includes("camp")) {
    return "Medical Camp Registration";
  }
  if (source.includes("careers")) {
    return "Careers Application / Inquiry";
  }
  return "Contact Inquiry";
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
  );
}

function createTransporter() {
  const host = process.env.SMTP_HOST!;
  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    process.env.SMTP_SECURE === "true" || port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER!,
      pass: process.env.SMTP_PASS!,
    },
  });
}

export async function sendInquiryEmail(
  payload: Record<string, unknown>,
  options?: { inquiryType?: string }
): Promise<SendInquiryEmailResult> {
  const inquiryType = classifyInquiry(payload, options?.inquiryType);
  const name = String(
    payload.patient_name || payload.full_name || payload.name || "Website Visitor"
  ).trim();
  const phone = String(
    payload.phone || payload.mobile || payload.phone_number || ""
  ).trim();
  const email = String(payload.email || "").trim();
  const sourcePage = String(payload.source_page || "").trim();

  const entries: Array<[string, string]> = [];
  for (const [k, v] of Object.entries(payload)) {
    if (IGNORED_FIELDS.has(k)) continue;
    const strVal =
      typeof v === "string"
        ? v.trim()
        : v === null || v === undefined
          ? ""
          : JSON.stringify(v);
    if (!strVal) continue;
    entries.push([formatFieldLabel(k), strVal]);
  }

  const subject = `[Kalyan Hospital] New ${inquiryType} - ${name}${phone ? ` (${phone})` : ""}`;

  const rowsHtml = entries
    .map(
      ([label, val]) => `
        <tr>
          <td style="padding:10px 14px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:600;color:#0f172a;width:190px;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:10px 14px;border:1px solid #e2e8f0;color:#334155;white-space:pre-wrap;">${escapeHtml(val)}</td>
        </tr>`
    )
    .join("");

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;color:#1e293b;">
      <div style="background:#0f172a;color:#ffffff;padding:20px 24px;border-radius:10px 10px 0 0;">
        <h2 style="margin:0;font-size:18px;">Kalyan Hospital — ${escapeHtml(inquiryType)}</h2>
        ${sourcePage ? `<p style="margin:6px 0 0;font-size:12px;color:#cbd5e1;">Source: ${escapeHtml(sourcePage)}</p>` : ""}
      </div>
      <div style="padding:20px 24px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 10px 10px;background:#ffffff;">
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          ${rowsHtml}
        </table>
        <p style="margin:18px 0 0;font-size:12px;color:#64748b;">
          Submitted at ${new Date().toISOString()} via kalyanhospital.com Next.js web app.
        </p>
      </div>
    </div>
  `;

  const text = [
    `Kalyan Hospital — ${inquiryType}`,
    "",
    ...entries.map(([label, val]) => `${label}: ${val}`),
    "",
    `Submitted at: ${new Date().toISOString()}`,
  ].join("\n");

  if (!isSmtpConfigured()) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "SMTP_HOST, SMTP_USER, and SMTP_PASS must be configured in production."
      );
    }
    console.warn(
      "[mailer] SMTP credentials not configured (SMTP_HOST/SMTP_USER/SMTP_PASS). Skipping actual send in development."
    );
    console.log("[mailer preview]", { subject, entries });
    return {
      sent: false,
      skippedReason: "SMTP credentials not configured",
    };
  }

  const transporter = createTransporter();
  const from =
    process.env.MAIL_FROM || `Kalyan Hospital <${process.env.SMTP_USER}>`;
  const to = process.env.MAIL_TO || "kalyanhospitalhelpline@gmail.com";

  const info = await transporter.sendMail({
    from,
    to,
    replyTo: email || undefined,
    subject,
    text,
    html,
  });

  let confirmationMessageId: string | undefined;
  if (
    process.env.SEND_PATIENT_CONFIRMATION === "true" &&
    email &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    const confirmInfo = await transporter.sendMail({
      from,
      to: email,
      subject: `We Received Your ${inquiryType} | Kalyan Hospital Ludhiana`,
      text: [
        `Dear ${name},`,
        "",
        `Thank you for contacting Kalyan Hospital Ludhiana regarding your ${inquiryType.toLowerCase()}.`,
        "Our care coordinator will reach out to you shortly.",
        "",
        "24/7 Helpline: +91-99150-48877",
        "Emergency: +91-99151-48877",
        "Address: Div. No. 3 Chowk, Samrala Road, Ludhiana, Punjab 141008",
      ].join("\n"),
      html: `
        <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;line-height:1.6;">
          <h2 style="color:#0f172a;margin-bottom:10px;">Thank You, ${escapeHtml(name)}</h2>
          <p>We have received your <strong>${escapeHtml(inquiryType.toLowerCase())}</strong>. Our care coordinator will call you shortly to assist you.</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px 16px;margin:16px 0;">
            <p style="margin:0 0 6px;"><strong>24/7 Helpline:</strong> +91-99150-48877</p>
            <p style="margin:0 0 6px;"><strong>Emergency:</strong> +91-99151-48877</p>
            <p style="margin:0;"><strong>Address:</strong> Div. No. 3 Chowk, Samrala Road, Ludhiana, Punjab 141008</p>
          </div>
          <p style="font-size:12px;color:#64748b;">Kalyan Hospital Ludhiana</p>
        </div>
      `,
    });
    confirmationMessageId = confirmInfo.messageId;
  }

  return {
    sent: true,
    messageId: info.messageId,
    confirmationMessageId,
  };
}
