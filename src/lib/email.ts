/**
 * Brevo Transactional Email Service
 * Powered by Brevo HTTP REST API (v3)
 * Server-side only
 */

import fs from "fs";
import path from "path";
import { shouldBlockOutboundEmail } from "@/lib/email-guard";

type EmailResult = {
  success: boolean;
  error?: string;
  messageId?: string;
  suppressed?: boolean;
};

// High quality inline SVG data URI fallback for the circular Ihyaa branding logo
const SVG_LOGO_FALLBACK =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <defs>
        <radialGradient id="bg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#15803d"/>
          <stop offset="70%" stop-color="#166534"/>
          <stop offset="100%" stop-color="#0f391b"/>
        </radialGradient>
        <linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fef08a"/>
          <stop offset="50%" stop-color="#d4af37"/>
          <stop offset="100%" stop-color="#996515"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill="url(#bg)" stroke="url(#gold)" stroke-width="2.5"/>
      <circle cx="50" cy="50" r="42" fill="none" stroke="url(#gold)" stroke-width="0.75" stroke-dasharray="2,2" opacity="0.6"/>
      <!-- Eight-pointed star / Rub el Hizb ornament -->
      <g transform="translate(50, 50) scale(0.38)" fill="none" stroke="url(#gold)" stroke-width="2.5">
        <rect x="-35" y="-35" width="70" height="70" rx="4"/>
        <rect x="-35" y="-35" width="70" height="70" rx="4" transform="rotate(45)"/>
        <circle cx="0" cy="0" r="14" fill="url(#gold)"/>
      </g>
      <text x="50" y="78" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="bold" fill="#ffffff" letter-spacing="1">IHYAA</text>
    </svg>`
  );

function getCircularLogoBase64(): string | null {
  try {
    const logoPath = path.join(
      process.cwd(),
      "public",
      "images",
      "logo-circle.png",
    );
    if (fs.existsSync(logoPath)) {
      return fs.readFileSync(logoPath).toString("base64");
    }
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[Email] Could not load circular logo file:", err);
    }
  }
  return null;
}

// Public Cloudinary hosted logo URL for robust email rendering across all desktop & mobile mail clients (Gmail, Apple Mail, Outlook).
const CLOUDINARY_EMAIL_LOGO_URL =
  process.env.NEXT_PUBLIC_CLOUDINARY_LOGO_URL ||
  "https://res.cloudinary.com/ihyaa/image/upload/v1/branding/logo-circle.png";

function getEmailLogoSrc(appUrl?: string): string {
  const explicit = process.env.NEXT_PUBLIC_CLOUDINARY_LOGO_URL;
  if (explicit && isPublicHttpsUrl(explicit)) return explicit;
  if (appUrl && isPublicHttpsUrl(appUrl)) {
    return `${new URL(appUrl).origin}/images/logo-email-240.png`;
  }
  const base64 = getCircularLogoBase64();
  if (base64) {
    return `data:image/png;base64,${base64}`;
  }
  return CLOUDINARY_EMAIL_LOGO_URL;
}

const SENDER_NAME = "Ihyaa Program";
const SENDER_EMAIL = "no-reply@ihyaa.is-cool.dev";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
  })[char]!);
}

function isPublicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname !== "localhost" &&
      url.hostname !== "127.0.0.1" && !url.hostname.endsWith(".local");
  } catch {
    return false;
  }
}

/**
 * Sends a transactional email through Brevo's v3 SMTP REST API.
 */
async function sendBrevoEmail(payload: {
  to: string;
  subject: string;
  htmlContent: string;
  textContent: string;
}, maxAttempts = 2): Promise<EmailResult> {
  if (shouldBlockOutboundEmail(payload.to)) {
    return {
      success: false,
      suppressed: true,
      error: "Outbound email suppressed in test mode or for @example.test recipient.",
    };
  }

  const apiKey = process.env.BREVO_API_KEY;

  if (!apiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[Brevo] BREVO_API_KEY is not configured.");
    }
    return {
      success: false,
      error: "Email service is not configured. Please contact support.",
    };
  }

  let lastError = "Could not connect to email service.";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        signal: AbortSignal.timeout(25000),
        headers: {
          accept: "application/json",
          "api-key": apiKey,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          sender: {
            name: SENDER_NAME,
            email: SENDER_EMAIL,
          },
          to: [
            {
              email: payload.to,
            },
          ],
          subject: payload.subject,
          htmlContent: payload.htmlContent,
          textContent: payload.textContent,
        }),
      });

      if (res.status === 201 || res.status === 200 || res.status === 202) {
        const data = await res.json().catch(() => ({}));
        return {
          success: true,
          messageId: (data as { messageId?: string }).messageId,
        };
      }

      let errorMessage = `Brevo API returned status ${res.status}`;
      try {
        const errData = await res.json();
        if (errData?.message) {
          errorMessage = errData.message;
        }
      } catch {
        // ignore
      }

      lastError = errorMessage;
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[Brevo] Email sending attempt ${attempt} failed:`, errorMessage);
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Could not connect to email service.";
      if (process.env.NODE_ENV !== "production") {
        console.error(`[Brevo] Network error on attempt ${attempt}:`, err);
      }
    }

    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }

  return {
    success: false,
    error: lastError,
  };
}

/**
 * Send OTP Verification Email
 */
export async function sendOTPEmail(
  to: string,
  otp: string,
  locale: string = "ar",
): Promise<EmailResult> {
  const isArabic = locale === "ar";
  const subject = isArabic
    ? "رمز التحقق الخاص بك — برنامج إحياء"
    : "Your Verification Code — Ihyaa Program";

  const plainText = isArabic
    ? `السلام عليكم ورحمة الله وبركاته،\n\nرمز التحقق الخاص بك لتسجيل حضور فعالية برنامج إحياء هو:\n\n${otp}\n\nهذا الرمز صالح لمدة 10 دقائق ولا تشاركه مع أي شخص.\n\nبرنامج إحياء`
    : `Hello,\n\nYour verification code to complete your registration with Ihyaa Program is:\n\n${otp}\n\nThis code will expire in 10 minutes. Do not share this code with anyone.\n\nIhyaa Program`;

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    process.env.NEXTAUTH_URL || "https://ihyaa.is-cool.dev";

  const logoSrc = getEmailLogoSrc(appUrl);

  const html = isArabic
    ? `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <title>${escapeHtml(subject)}</title>
  <style>
    @media only screen and (max-width: 480px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 16px !important; }
      .header-cell { padding: 24px 16px 18px !important; }
      .content-cell { padding: 8px 16px 20px !important; }
      .otp-box { padding: 18px 8px !important; margin: 20px 0 !important; }
      .otp-text { font-size: 26px !important; letter-spacing: 6px !important; text-indent: 6px !important; }
      .footer-cell { padding: 14px 16px !important; }
    }
    @media only screen and (max-width: 360px) {
      body { padding: 10px 4px !important; }
      .header-cell { padding: 18px 10px 14px !important; }
      .content-cell { padding: 6px 10px 16px !important; font-size: 13.5px !important; }
      .otp-box { padding: 14px 4px !important; margin: 16px 0 !important; }
      .otp-text { font-size: 20px !important; letter-spacing: 4px !important; text-indent: 4px !important; }
      .footer-cell { padding: 10px 8px !important; font-size: 10.5px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 28px 14px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans Arabic', Helvetica, Arial, sans-serif; background-color: #0b1016; color: #f1f5f9;">
  <table role="presentation" class="email-container" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background: #111822; border: 1px solid rgba(16, 117, 39, 0.35); border-radius: 24px; overflow: hidden; box-shadow: 0 16px 40px rgba(0,0,0,0.55);">
    <!-- Header with Brand Green Gradient -->
    <tr>
      <td class="header-cell" style="padding: 36px 28px 24px; text-align: center; background: linear-gradient(180deg, rgba(16, 117, 39, 0.25) 0%, rgba(10, 84, 23, 0.05) 75%, transparent 100%);">
        <!-- Circular Logo -->
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 auto 16px;">
          <tr>
            <td style="width: 72px; height: 72px; text-align: center; vertical-align: middle;">
              <img src="${escapeHtml(logoSrc)}" alt="شعار برنامج إحياء" width="70" height="70" style="display: block; width: 70px; height: 70px; border-radius: 50%; object-fit: cover;" />
            </td>
          </tr>
        </table>
        
        <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #f8fafc; letter-spacing: -0.3px;">
          برنامج إحياء
        </h1>
        <div style="margin-top: 8px;">
          <span style="display: inline-block; padding: 4px 14px; border-radius: 9999px; background: rgba(16, 117, 39, 0.25); border: 1px solid rgba(16, 117, 39, 0.45); color: #34d399; font-size: 12px; font-weight: 600;">
            تأكيد التسجيل في الفعالية
          </span>
        </div>
      </td>
    </tr>

    <!-- Body Content -->
    <tr>
      <td class="content-cell" style="padding: 8px 32px 28px; text-align: right; line-height: 1.75; color: #e2e8f0; font-size: 14.5px;">
        <p style="margin: 0 0 12px; font-weight: 600; color: #f1f5f9;">السلام عليكم ورحمة الله وبركاته،</p>
        <p style="margin: 0 0 22px; color: #cbd5e1;">
          شكراً لاهتمامك بحضور فعاليات برنامج إحياء. لإتمام التحقق من بريدك الإلكتروني ومتابعة طلبك، يُرجى إدخال رمز التحقق التالي:
        </p>
        
        <!-- OTP Box with Brand Green Style -->
        <div class="otp-box" style="background: linear-gradient(135deg, rgba(16, 117, 39, 0.16) 0%, rgba(10, 84, 23, 0.08) 100%); border: 1.5px dashed #107527; border-radius: 16px; padding: 22px 16px; text-align: center; margin: 26px 0; box-shadow: inset 0 2px 10px rgba(0,0,0,0.2);">
          <span class="otp-text" style="font-family: 'SF Mono', Monaco, Consolas, monospace; font-size: 34px; font-weight: 800; letter-spacing: 12px; color: #10b981; display: inline-block; text-indent: 12px;">
            ${escapeHtml(otp)}
          </span>
        </div>

        <div style="background: rgba(255,255,255,0.03); border-radius: 10px; padding: 10px 14px; text-align: center; margin: 0 0 10px;">
          <p style="margin: 0; font-size: 12.5px; color: #94a3b8;">
            ⏳ هذا الرمز صالح لمدة <strong style="color: #fbbf24;">10 دقائق</strong> فقط. يُرجى عدم مشاركته مع أي طرف آخر.
          </p>
        </div>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td class="footer-cell" style="padding: 18px 28px; background: rgba(0,0,0,0.35); border-top: 1px solid rgba(255,255,255,0.06); text-align: center; font-size: 11.5px; color: #64748b; line-height: 1.6;">
        إذا لم تطلب هذا الرمز، يمكنك تجاهل هذه الرسالة بأمان.<br>
        &copy; ${new Date().getFullYear()} برنامج إحياء. جميع الحقوق محفوظة.
      </td>
    </tr>
  </table>
</body>
</html>
`
    : `
<!DOCTYPE html>
<html dir="ltr" lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <title>${escapeHtml(subject)}</title>
  <style>
    @media only screen and (max-width: 480px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 16px !important; }
      .header-cell { padding: 24px 16px 18px !important; }
      .content-cell { padding: 8px 16px 20px !important; }
      .otp-box { padding: 18px 8px !important; margin: 20px 0 !important; }
      .otp-text { font-size: 26px !important; letter-spacing: 6px !important; text-indent: 6px !important; }
      .footer-cell { padding: 14px 16px !important; }
    }
    @media only screen and (max-width: 360px) {
      body { padding: 10px 4px !important; }
      .header-cell { padding: 18px 10px 14px !important; }
      .content-cell { padding: 6px 10px 16px !important; font-size: 13.5px !important; }
      .otp-box { padding: 14px 4px !important; margin: 16px 0 !important; }
      .otp-text { font-size: 20px !important; letter-spacing: 4px !important; text-indent: 4px !important; }
      .footer-cell { padding: 10px 8px !important; font-size: 10.5px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 28px 14px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0b1016; color: #f1f5f9;">
  <table role="presentation" class="email-container" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background: #111822; border: 1px solid rgba(16, 117, 39, 0.35); border-radius: 24px; overflow: hidden; box-shadow: 0 16px 40px rgba(0,0,0,0.55);">
    <!-- Header with Brand Green Gradient -->
    <tr>
      <td class="header-cell" style="padding: 36px 28px 24px; text-align: center; background: linear-gradient(180deg, rgba(16, 117, 39, 0.25) 0%, rgba(10, 84, 23, 0.05) 75%, transparent 100%);">
        <!-- Circular Logo -->
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 auto 16px;">
          <tr>
            <td style="width: 72px; height: 72px; text-align: center; vertical-align: middle;">
              <img src="${escapeHtml(logoSrc)}" alt="Ihyaa Program Logo" width="70" height="70" style="display: block; width: 70px; height: 70px; border-radius: 50%; object-fit: cover;" />
            </td>
          </tr>
        </table>
        
        <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #f8fafc; letter-spacing: -0.3px;">
          Ihyaa Program
        </h1>
        <div style="margin-top: 8px;">
          <span style="display: inline-block; padding: 4px 14px; border-radius: 9999px; background: rgba(16, 117, 39, 0.25); border: 1px solid rgba(16, 117, 39, 0.45); color: #34d399; font-size: 12px; font-weight: 600;">
            Event Registration Verification
          </span>
        </div>
      </td>
    </tr>

    <!-- Body Content -->
    <tr>
      <td class="content-cell" style="padding: 8px 32px 28px; text-align: left; line-height: 1.75; color: #e2e8f0; font-size: 14.5px;">
        <p style="margin: 0 0 12px; font-weight: 600; color: #f1f5f9;">Hello,</p>
        <p style="margin: 0 0 22px; color: #cbd5e1;">
          Thank you for registering for an Ihyaa Program event. To verify your email and complete your request, please enter the following verification code:
        </p>
        
        <!-- OTP Box with Brand Green Style -->
        <div class="otp-box" style="background: linear-gradient(135deg, rgba(16, 117, 39, 0.16) 0%, rgba(10, 84, 23, 0.08) 100%); border: 1.5px dashed #107527; border-radius: 16px; padding: 22px 16px; text-align: center; margin: 26px 0; box-shadow: inset 0 2px 10px rgba(0,0,0,0.2);">
          <span class="otp-text" style="font-family: 'SF Mono', Monaco, Consolas, monospace; font-size: 34px; font-weight: 800; letter-spacing: 12px; color: #10b981; display: inline-block; text-indent: 12px;">
            ${escapeHtml(otp)}
          </span>
        </div>

        <div style="background: rgba(255,255,255,0.03); border-radius: 10px; padding: 10px 14px; text-align: center; margin: 0 0 10px;">
          <p style="margin: 0; font-size: 12.5px; color: #94a3b8;">
            ⏳ This code expires in <strong style="color: #fbbf24;">10 minutes</strong>. Please do not share it with anyone.
          </p>
        </div>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td class="footer-cell" style="padding: 18px 28px; background: rgba(0,0,0,0.35); border-top: 1px solid rgba(255,255,255,0.06); text-align: center; font-size: 11.5px; color: #64748b; line-height: 1.6;">
        If you did not request this verification code, you can safely ignore this email.<br>
        &copy; ${new Date().getFullYear()} Ihyaa Program. All rights reserved.
      </td>
    </tr>
  </table>
</body>
</html>
`;

  return sendBrevoEmail({
    to,
    subject,
    htmlContent: html,
    textContent: plainText,
  });
}

/**
 * Send Congratulations / Promotion Email to Waitlisted attendee
 */
export async function sendWaitlistPromotionEmail(
  to: string,
  eventDetails: {
    titleAr: string;
    titleEn: string;
    date: Date | string;
    time?: string;
    location: string;
    url?: string;
  },
  locale: string = "ar",
  options?: { sendOnce?: boolean },
): Promise<EmailResult> {
  const isArabic = locale === "ar";
  const eventTitle = isArabic ? eventDetails.titleAr : eventDetails.titleEn;
  const formattedDate = new Date(eventDetails.date).toLocaleDateString(
    isArabic ? "ar-MA" : "en-US",
    { weekday: "long", year: "numeric", month: "long", day: "numeric" },
  );
  const configuredBase = process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    process.env.NEXTAUTH_URL || "https://ihyaa.is-cool.dev";
  let baseUrl = "https://ihyaa.is-cool.dev";
  try {
    const parsedBase = new URL(configuredBase);
    if (parsedBase.protocol === "https:") baseUrl = parsedBase.origin;
  } catch { /* use the stable production origin */ }
  const eventPath = eventDetails.url?.startsWith("/") ? eventDetails.url : "/events";
  const eventUrl = `${baseUrl}${eventPath}`;
  const safeEventUrl = eventUrl.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

  const subject = isArabic
    ? `تمت الموافقة على حجزك في فعالية: ${eventTitle} — برنامج إحياء`
    : `Your booking is approved for: ${eventTitle} — Ihyaa Program`;

  const plainText = isArabic
    ? `السلام عليكم ورحمة الله وبركاته،\n\nتمت الموافقة على حجزك وتأكيد حضورك في الفعالية:\n${eventTitle}\n\nالموعد: ${formattedDate} (${eventDetails.time || ""})\nالمكان: ${eventDetails.location}\n\nتفاصيل الفعالية: ${eventUrl}\n\nنتطلع لحضورك ومشاركتك معنا!\n\nبرنامج إحياء`
    : `Hello,\n\nYour booking has been approved and your attendance confirmed for:\n${eventTitle}\n\nDate: ${formattedDate} (${eventDetails.time || ""})\nLocation: ${eventDetails.location}\n\nEvent details: ${eventUrl}\n\nWe look forward to seeing you there!\n\nIhyaa Program`;

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    process.env.NEXTAUTH_URL || "https://ihyaa.is-cool.dev";

  const logoSrc = getEmailLogoSrc(appUrl);

  const html = isArabic
    ? `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <title>${escapeHtml(subject)}</title>
  <style>
    @media only screen and (max-width: 480px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 16px !important; }
      .header-cell { padding: 24px 16px 18px !important; }
      .content-cell { padding: 10px 16px 20px !important; }
      .event-card-box { padding: 14px !important; margin: 16px 0 !important; }
      .footer-cell { padding: 14px 16px !important; }
    }
    @media only screen and (max-width: 360px) {
      body { padding: 10px 4px !important; }
      .header-cell { padding: 18px 10px 14px !important; }
      .content-cell { padding: 6px 10px 16px !important; font-size: 13.5px !important; }
      .event-card-box { padding: 12px 10px !important; margin: 12px 0 !important; }
      .footer-cell { padding: 10px 8px !important; font-size: 10.5px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 28px 14px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans Arabic', Helvetica, Arial, sans-serif; background-color: #0b1016; color: #f1f5f9;">
  <table role="presentation" class="email-container" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background: #111822; border: 1px solid rgba(16, 117, 39, 0.4); border-radius: 24px; overflow: hidden; box-shadow: 0 16px 40px rgba(0,0,0,0.55);">
    <tr>
      <td class="header-cell" style="padding: 36px 28px 24px; text-align: center; background: linear-gradient(180deg, rgba(16, 117, 39, 0.3) 0%, rgba(10, 84, 23, 0.08) 75%, transparent 100%);">
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 auto 16px;">
          <tr>
            <td style="width: 72px; height: 72px; text-align: center; vertical-align: middle;">
              <img src="${escapeHtml(logoSrc)}" alt="شعار برنامج إحياء" width="70" height="70" style="display: block; width: 70px; height: 70px; border-radius: 50%; object-fit: cover;" />
            </td>
          </tr>
        </table>
        
        <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #f8fafc; letter-spacing: -0.3px;">
          برنامج إحياء
        </h1>
        <div style="margin-top: 10px;">
          <span style="display: inline-block; padding: 6px 18px; border-radius: 9999px; background: rgba(16, 117, 39, 0.3); border: 1px solid #10b981; color: #34d399; font-size: 13px; font-weight: 700;">
            🎉 مبارك! تم تأكيد مقعدك
          </span>
        </div>
      </td>
    </tr>

    <tr>
      <td class="content-cell" style="padding: 12px 32px 28px; text-align: right; line-height: 1.75; color: #e2e8f0; font-size: 14.5px;">
        <p style="margin: 0 0 14px; font-weight: 600; color: #f1f5f9;">السلام عليكم ورحمة الله وبركاته،</p>
        <p style="margin: 0 0 20px; color: #cbd5e1;">
          تمت الموافقة على طلب حجزك وأصبح <strong style="color: #34d399;">حجزك مؤكداً</strong>.
        </p>

        <!-- Event Summary Card -->
        <div class="event-card-box" style="background: rgba(16, 117, 39, 0.12); border: 1px solid rgba(16, 117, 39, 0.35); border-radius: 16px; padding: 20px; margin: 20px 0;">
          <h3 style="margin: 0 0 12px; font-size: 17px; color: #f8fafc; font-weight: 700;">
            ${escapeHtml(eventTitle)}
          </h3>
          <p style="margin: 6px 0; font-size: 13.5px; color: #94a3b8;">
            📅 <strong>الموعد:</strong> ${escapeHtml(formattedDate)} ${eventDetails.time ? `(${escapeHtml(eventDetails.time)})` : ""}
          </p>
          <p style="margin: 6px 0; font-size: 13.5px; color: #94a3b8;">
            📍 <strong>المكان:</strong> ${escapeHtml(eventDetails.location)}
          </p>
        </div>

        <p style="margin: 20px 0 0; color: #cbd5e1;">
          <a href="${safeEventUrl}" style="color:#34d399;text-decoration:underline;">تفاصيل الفعالية</a><br><br>نتطلع لحضورك ومشاركتك القيّمة. في حال تعذر حضورك، يُرجى التواصل معنا لإتاحة الفرصة لغيرك.
        </p>
      </td>
    </tr>

    <tr>
      <td class="footer-cell" style="padding: 18px 28px; background: rgba(0,0,0,0.35); border-top: 1px solid rgba(255,255,255,0.06); text-align: center; font-size: 11.5px; color: #64748b; line-height: 1.6;">
        &copy; ${new Date().getFullYear()} برنامج إحياء. جميع الحقوق محفوظة.
      </td>
    </tr>
  </table>
</body>
</html>
`
    : `
<!DOCTYPE html>
<html dir="ltr" lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <title>${escapeHtml(subject)}</title>
  <style>
    @media only screen and (max-width: 480px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 16px !important; }
      .header-cell { padding: 24px 16px 18px !important; }
      .content-cell { padding: 10px 16px 20px !important; }
      .event-card-box { padding: 14px !important; margin: 16px 0 !important; }
      .footer-cell { padding: 14px 16px !important; }
    }
    @media only screen and (max-width: 360px) {
      body { padding: 10px 4px !important; }
      .header-cell { padding: 18px 10px 14px !important; }
      .content-cell { padding: 6px 10px 16px !important; font-size: 13.5px !important; }
      .event-card-box { padding: 12px 10px !important; margin: 12px 0 !important; }
      .footer-cell { padding: 10px 8px !important; font-size: 10.5px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 28px 14px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0b1016; color: #f1f5f9;">
  <table role="presentation" class="email-container" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background: #111822; border: 1px solid rgba(16, 117, 39, 0.4); border-radius: 24px; overflow: hidden; box-shadow: 0 16px 40px rgba(0,0,0,0.55);">
    <tr>
      <td class="header-cell" style="padding: 36px 28px 24px; text-align: center; background: linear-gradient(180deg, rgba(16, 117, 39, 0.3) 0%, rgba(10, 84, 23, 0.08) 75%, transparent 100%);">
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 auto 16px;">
          <tr>
            <td style="width: 72px; height: 72px; text-align: center; vertical-align: middle;">
              <img src="${escapeHtml(logoSrc)}" alt="Ihyaa Program Logo" width="70" height="70" style="display: block; width: 70px; height: 70px; border-radius: 50%; object-fit: cover;" />
            </td>
          </tr>
        </table>
        
        <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #f8fafc; letter-spacing: -0.3px;">
          Ihyaa Program
        </h1>
        <div style="margin-top: 10px;">
          <span style="display: inline-block; padding: 6px 18px; border-radius: 9999px; background: rgba(16, 117, 39, 0.3); border: 1px solid #10b981; color: #34d399; font-size: 13px; font-weight: 700;">
            🎉 Congratulations! Your Seat is Confirmed
          </span>
        </div>
      </td>
    </tr>

    <tr>
      <td class="content-cell" style="padding: 12px 32px 28px; text-align: left; line-height: 1.75; color: #e2e8f0; font-size: 14.5px;">
        <p style="margin: 0 0 14px; font-weight: 600; color: #f1f5f9;">Hello,</p>
        <p style="margin: 0 0 20px; color: #cbd5e1;">
          Your booking request has been approved and your <strong style="color: #34d399;">booking is confirmed</strong>.
        </p>

        <!-- Event Summary Card -->
        <div class="event-card-box" style="background: rgba(16, 117, 39, 0.12); border: 1px solid rgba(16, 117, 39, 0.35); border-radius: 16px; padding: 20px; margin: 20px 0;">
          <h3 style="margin: 0 0 12px; font-size: 17px; color: #f8fafc; font-weight: 700;">
            ${escapeHtml(eventTitle)}
          </h3>
          <p style="margin: 6px 0; font-size: 13.5px; color: #94a3b8;">
            📅 <strong>Date:</strong> ${escapeHtml(formattedDate)} ${eventDetails.time ? `(${escapeHtml(eventDetails.time)})` : ""}
          </p>
          <p style="margin: 6px 0; font-size: 13.5px; color: #94a3b8;">
            📍 <strong>Location:</strong> ${escapeHtml(eventDetails.location)}
          </p>
        </div>

        <p style="margin: 20px 0 0; color: #cbd5e1;">
          <a href="${safeEventUrl}" style="color:#34d399;text-decoration:underline;">View event details</a><br><br>We look forward to welcoming you. If you can no longer attend, please let us know so we can offer your place to someone else.
        </p>
      </td>
    </tr>

    <tr>
      <td class="footer-cell" style="padding: 18px 28px; background: rgba(0,0,0,0.35); border-top: 1px solid rgba(255,255,255,0.06); text-align: center; font-size: 11.5px; color: #64748b; line-height: 1.6;">
        &copy; ${new Date().getFullYear()} Ihyaa Program. All rights reserved.
      </td>
    </tr>
  </table>
</body>
</html>
`;

  return sendBrevoEmail(
    { to, subject, htmlContent: html, textContent: plainText },
    options?.sendOnce ? 1 : 2,
  );
}

/**
 * Send Account Email Verification OTP Email
 */
export async function sendAccountVerificationEmail(
  to: string,
  otp: string,
  locale: string = "ar",
): Promise<EmailResult> {
  const isArabic = locale === "ar";
  const subject = isArabic
    ? "تأكيد بريدك الإلكتروني — برنامج إحياء"
    : "Verify Your Email — Ihyaa Program";

  const plainText = isArabic
    ? `السلام عليكم ورحمة الله وبركاته،\n\nرمز التحقق لتأكيد إنشاء حسابك في برنامج إحياء هو:\n\n${otp}\n\nهذا الرمز صالح لمدة 10 دقائق ولا تشاركه مع أي شخص.\n\nبرنامج إحياء`
    : `Hello,\n\nYour verification code to confirm your account registration with Ihyaa Program is:\n\n${otp}\n\nThis code will expire in 10 minutes. Do not share this code with anyone.\n\nIhyaa Program`;

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    process.env.NEXTAUTH_URL || "https://ihyaa.is-cool.dev";

  const logoSrc = getEmailLogoSrc(appUrl);

  const html = isArabic
    ? `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
  <style>
    @media only screen and (max-width: 480px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 16px !important; }
      .header-cell { padding: 24px 16px 18px !important; }
      .content-cell { padding: 8px 16px 20px !important; }
      .otp-box { padding: 18px 8px !important; margin: 20px 0 !important; }
      .otp-text { font-size: 26px !important; letter-spacing: 6px !important; text-indent: 6px !important; }
      .footer-cell { padding: 14px 16px !important; }
    }
    @media only screen and (max-width: 360px) {
      body { padding: 10px 4px !important; }
      .header-cell { padding: 18px 10px 14px !important; }
      .content-cell { padding: 6px 10px 16px !important; font-size: 13.5px !important; }
      .otp-box { padding: 14px 4px !important; margin: 16px 0 !important; }
      .otp-text { font-size: 20px !important; letter-spacing: 4px !important; text-indent: 4px !important; }
      .footer-cell { padding: 10px 8px !important; font-size: 10.5px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 28px 14px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans Arabic', Helvetica, Arial, sans-serif; background-color: #0b1016; color: #f1f5f9;">
  <table role="presentation" class="email-container" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background: #111822; border: 1px solid rgba(16, 117, 39, 0.35); border-radius: 24px; overflow: hidden; box-shadow: 0 16px 40px rgba(0,0,0,0.55);">
    <tr>
      <td class="header-cell" style="padding: 36px 28px 24px; text-align: center; background: linear-gradient(180deg, rgba(16, 117, 39, 0.25) 0%, rgba(10, 84, 23, 0.05) 75%, transparent 100%);">
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 auto 16px;">
          <tr>
            <td style="width: 72px; height: 72px; text-align: center; vertical-align: middle;">
              <img src="${escapeHtml(logoSrc)}" alt="شعار برنامج إحياء" width="70" height="70" style="display: block; width: 70px; height: 70px; border-radius: 50%; object-fit: cover;" />
            </td>
          </tr>
        </table>
        
        <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #f8fafc; letter-spacing: -0.3px;">
          برنامج إحياء
        </h1>
        <div style="margin-top: 8px;">
          <span style="display: inline-block; padding: 4px 14px; border-radius: 9999px; background: rgba(16, 117, 39, 0.25); border: 1px solid rgba(16, 117, 39, 0.45); color: #34d399; font-size: 12px; font-weight: 600;">
            تأكيد إنشاء الحساب
          </span>
        </div>
      </td>
    </tr>

    <tr>
      <td class="content-cell" style="padding: 8px 32px 28px; text-align: right; line-height: 1.75; color: #e2e8f0; font-size: 14.5px;">
        <p style="margin: 0 0 14px; font-weight: 600; color: #f1f5f9;">السلام عليكم ورحمة الله وبركاته،</p>
        <p style="margin: 0 0 20px; color: #cbd5e1;">
          شكراً لتسجيلك في برنامج إحياء. لتأكيد حسابك والبدء في استخدامه، يرجى إدخال رمز التحقق التالي:
        </p>

        <div class="otp-box" style="text-align: center; margin: 24px 0; padding: 22px 14px; background: rgba(16, 117, 39, 0.15); border: 2px dashed #107527; border-radius: 16px;">
          <span class="otp-text" style="font-family: 'Courier New', Courier, monospace; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #4ade80; text-shadow: 0 2px 10px rgba(74, 222, 128, 0.35); text-indent: 8px; display: inline-block;">
            ${escapeHtml(otp)}
          </span>
        </div>

        <p style="margin: 0 0 8px; font-size: 13px; color: #94a3b8; text-align: center;">
          ⏱️ هذا الرمز صالح لمدة <strong style="color: #f1f5f9;">10 دقائق</strong> فقط.
        </p>
        <p style="margin: 0; font-size: 12px; color: #64748b; text-align: center;">
          إذا لم تقم بإنشاء حساب في برنامج إحياء، يمكنك تجاهل هذه الرسالة بأمان.
        </p>
      </td>
    </tr>

    <tr>
      <td class="footer-cell" style="padding: 18px 28px; background: rgba(0,0,0,0.35); border-top: 1px solid rgba(255,255,255,0.06); text-align: center; font-size: 11.5px; color: #64748b; line-height: 1.6;">
        جميع الحقوق محفوظة &copy; ${new Date().getFullYear()} برنامج إحياء
      </td>
    </tr>
  </table>
</body>
</html>
`
    : `
<!DOCTYPE html>
<html dir="ltr" lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
  <style>
    @media only screen and (max-width: 480px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 16px !important; }
      .header-cell { padding: 24px 16px 18px !important; }
      .content-cell { padding: 8px 16px 20px !important; }
      .otp-box { padding: 18px 8px !important; margin: 20px 0 !important; }
      .otp-text { font-size: 26px !important; letter-spacing: 6px !important; text-indent: 6px !important; }
      .footer-cell { padding: 14px 16px !important; }
    }
    @media only screen and (max-width: 360px) {
      body { padding: 10px 4px !important; }
      .header-cell { padding: 18px 10px 14px !important; }
      .content-cell { padding: 6px 10px 16px !important; font-size: 13.5px !important; }
      .otp-box { padding: 14px 4px !important; margin: 16px 0 !important; }
      .otp-text { font-size: 20px !important; letter-spacing: 4px !important; text-indent: 4px !important; }
      .footer-cell { padding: 10px 8px !important; font-size: 10.5px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 28px 14px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0b1016; color: #f1f5f9;">
  <table role="presentation" class="email-container" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background: #111822; border: 1px solid rgba(16, 117, 39, 0.35); border-radius: 24px; overflow: hidden; box-shadow: 0 16px 40px rgba(0,0,0,0.55);">
    <tr>
      <td class="header-cell" style="padding: 36px 28px 24px; text-align: center; background: linear-gradient(180deg, rgba(16, 117, 39, 0.25) 0%, rgba(10, 84, 23, 0.05) 75%, transparent 100%);">
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 auto 16px;">
          <tr>
            <td style="width: 72px; height: 72px; text-align: center; vertical-align: middle;">
              <img src="${escapeHtml(logoSrc)}" alt="Ihyaa Program Logo" width="70" height="70" style="display: block; width: 70px; height: 70px; border-radius: 50%; object-fit: cover;" />
            </td>
          </tr>
        </table>
        
        <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #f8fafc; letter-spacing: -0.3px;">
          Ihyaa Program
        </h1>
        <div style="margin-top: 8px;">
          <span style="display: inline-block; padding: 4px 14px; border-radius: 9999px; background: rgba(16, 117, 39, 0.25); border: 1px solid rgba(16, 117, 39, 0.45); color: #34d399; font-size: 12px; font-weight: 600;">
            Confirm Account Registration
          </span>
        </div>
      </td>
    </tr>

    <tr>
      <td class="content-cell" style="padding: 8px 32px 28px; text-align: left; line-height: 1.75; color: #e2e8f0; font-size: 14.5px;">
        <p style="margin: 0 0 14px; font-weight: 600; color: #f1f5f9;">Hello,</p>
        <p style="margin: 0 0 20px; color: #cbd5e1;">
          Thank you for signing up with Ihyaa Program. To verify your email address and activate your account, please enter the following verification code:
        </p>

        <div class="otp-box" style="text-align: center; margin: 24px 0; padding: 22px 14px; background: rgba(16, 117, 39, 0.15); border: 2px dashed #107527; border-radius: 16px;">
          <span class="otp-text" style="font-family: 'Courier New', Courier, monospace; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #4ade80; text-shadow: 0 2px 10px rgba(74, 222, 128, 0.35); text-indent: 8px; display: inline-block;">
            ${escapeHtml(otp)}
          </span>
        </div>

        <p style="margin: 0 0 8px; font-size: 13px; color: #94a3b8; text-align: center;">
          ⏱️ This code will expire in <strong style="color: #f1f5f9;">10 minutes</strong>.
        </p>
        <p style="margin: 0; font-size: 12px; color: #64748b; text-align: center;">
          If you did not request this account, you can safely ignore this email.
        </p>
      </td>
    </tr>

    <tr>
      <td class="footer-cell" style="padding: 18px 28px; background: rgba(0,0,0,0.35); border-top: 1px solid rgba(255,255,255,0.06); text-align: center; font-size: 11.5px; color: #64748b; line-height: 1.6;">
        &copy; ${new Date().getFullYear()} Ihyaa Program. All rights reserved.
      </td>
    </tr>
  </table>
</body>
</html>
`;

  return sendBrevoEmail({
    to,
    subject,
    htmlContent: html,
    textContent: plainText,
  });
}

/**
 * Sends a temporary password email to a user for password reset.
 */
export async function sendTempPasswordEmail(
  to: string,
  tempPassword: string,
  locale: string = "ar",
): Promise<EmailResult> {
  const isArabic = locale === "ar";
  const subject = isArabic
    ? "كلمة المرور المؤقتة — برنامج إحياء"
    : "Temporary Password — Ihyaa Program";

  const plainText = isArabic
    ? `السلام عليكم ورحمة الله وبركاته،\n\nلقد تلقينا طلباً لإعادة تعيين كلمة المرور لحسابك في برنامج إحياء.\n\nكلمة المرور المؤقتة الخاصة بك هي:\n${tempPassword}\n\nصلاحية كلمة المرور هذه 15 دقيقة فقط. يرجى تسجيل الدخول بها وتعيين كلمة مرور جديدة فوراً.\n\nإذا لم تطلب إعادة تعيين كلمة المرور، يرجى تجاهل هذه الرسالة.\n\nبرنامج إحياء`
    : `Hello,\n\nWe received a request to reset your password for your Ihyaa Program account.\n\nYour temporary password is:\n${tempPassword}\n\nThis temporary password is valid for 15 minutes only. Please log in with it and set a new password immediately.\n\nIf you did not request this, you can safely ignore this email.\n\nIhyaa Program`;

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    process.env.NEXTAUTH_URL || "https://ihyaa.is-cool.dev";

  const logoSrc = getEmailLogoSrc(appUrl);

  const html = isArabic
    ? `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
  <style>
    @media only screen and (max-width: 480px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 16px !important; }
      .header-cell { padding: 24px 16px 18px !important; }
      .content-cell { padding: 8px 16px 20px !important; }
      .pwd-box { padding: 18px 8px !important; margin: 20px 0 !important; }
      .pwd-text { font-size: 20px !important; letter-spacing: 2px !important; }
      .footer-cell { padding: 14px 16px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 28px 14px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0b1016; color: #f1f5f9;">
  <table role="presentation" class="email-container" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background: #111822; border: 1px solid rgba(16, 117, 39, 0.35); border-radius: 24px; overflow: hidden; box-shadow: 0 16px 40px rgba(0,0,0,0.55);">
    <tr>
      <td class="header-cell" style="padding: 36px 28px 24px; text-align: center; background: linear-gradient(180deg, rgba(16, 117, 39, 0.25) 0%, rgba(10, 84, 23, 0.05) 75%, transparent 100%);">
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 auto 16px;">
          <tr>
            <td style="width: 72px; height: 72px; text-align: center; vertical-align: middle;">
              <img src="${escapeHtml(logoSrc)}" alt="Ihyaa Program Logo" width="70" height="70" style="display: block; width: 70px; height: 70px; border-radius: 50%; object-fit: cover;" />
            </td>
          </tr>
        </table>
        <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #f8fafc; letter-spacing: -0.3px;">
          برنامج إحياء
        </h1>
        <div style="margin-top: 8px;">
          <span style="display: inline-block; padding: 4px 14px; border-radius: 9999px; background: rgba(16, 117, 39, 0.25); border: 1px solid rgba(16, 117, 39, 0.45); color: #34d399; font-size: 12px; font-weight: 600;">
            إعادة تعيين كلمة المرور
          </span>
        </div>
      </td>
    </tr>

    <tr>
      <td class="content-cell" style="padding: 8px 32px 28px; text-align: right; line-height: 1.8; color: #e2e8f0; font-size: 14.5px;">
        <p style="margin: 0 0 14px; font-weight: 600; color: #f1f5f9;">السلام عليكم ورحمة الله وبركاته،</p>
        <p style="margin: 0 0 20px; color: #cbd5e1;">
          تلقينا طلباً لتعيين كلمة مرور جديدة لحسابك. استخدم كلمة المرور المؤقتة التالية لتسجيل الدخول:
        </p>

        <div class="pwd-box" style="text-align: center; margin: 24px 0; padding: 18px 14px; background: rgba(16, 117, 39, 0.15); border: 2px dashed #107527; border-radius: 16px;">
          <span class="pwd-text" style="font-family: 'SF Mono', Monaco, Consolas, monospace; font-size: 22px; font-weight: 800; letter-spacing: 3px; color: #4ade80; display: inline-block;">
            ${escapeHtml(tempPassword)}
          </span>
        </div>

        <p style="margin: 0 0 8px; font-size: 13px; color: #94a3b8; text-align: center;">
          ⏱️ صالحة لمدة <strong style="color: #f1f5f9;">15 دقيقة فقط</strong>.
        </p>
        <p style="margin: 0 0 16px; font-size: 12.5px; color: #cbd5e1; text-align: center;">
          🔒 عند تسجيل الدخول بهذه الكلمة، سيُطلب منك فوراً تحديد كلمة مرورك الجديدة.
        </p>
        <p style="margin: 0; font-size: 12px; color: #64748b; text-align: center;">
          إذا لم تطلب هذا، يمكنك تجاهل هذه الرسالة بأمان.
        </p>
      </td>
    </tr>

    <tr>
      <td class="footer-cell" style="padding: 18px 28px; background: rgba(0,0,0,0.35); border-top: 1px solid rgba(255,255,255,0.06); text-align: center; font-size: 11.5px; color: #64748b; line-height: 1.6;">
        &copy; ${new Date().getFullYear()} برنامج إحياء. جميع الحقوق محفوظة.
      </td>
    </tr>
  </table>
</body>
</html>
`
    : `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
  <style>
    @media only screen and (max-width: 480px) {
      .email-container { width: 100% !important; max-width: 100% !important; border-radius: 16px !important; }
      .header-cell { padding: 24px 16px 18px !important; }
      .content-cell { padding: 8px 16px 20px !important; }
      .pwd-box { padding: 18px 8px !important; margin: 20px 0 !important; }
      .pwd-text { font-size: 20px !important; letter-spacing: 2px !important; }
      .footer-cell { padding: 14px 16px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 28px 14px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0b1016; color: #f1f5f9;">
  <table role="presentation" class="email-container" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background: #111822; border: 1px solid rgba(16, 117, 39, 0.35); border-radius: 24px; overflow: hidden; box-shadow: 0 16px 40px rgba(0,0,0,0.55);">
    <tr>
      <td class="header-cell" style="padding: 36px 28px 24px; text-align: center; background: linear-gradient(180deg, rgba(16, 117, 39, 0.25) 0%, rgba(10, 84, 23, 0.05) 75%, transparent 100%);">
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 auto 16px;">
          <tr>
            <td style="width: 72px; height: 72px; text-align: center; vertical-align: middle;">
              <img src="${escapeHtml(logoSrc)}" alt="Ihyaa Program Logo" width="70" height="70" style="display: block; width: 70px; height: 70px; border-radius: 50%; object-fit: cover;" />
            </td>
          </tr>
        </table>
        <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #f8fafc; letter-spacing: -0.3px;">
          Ihyaa Program
        </h1>
        <div style="margin-top: 8px;">
          <span style="display: inline-block; padding: 4px 14px; border-radius: 9999px; background: rgba(16, 117, 39, 0.25); border: 1px solid rgba(16, 117, 39, 0.45); color: #34d399; font-size: 12px; font-weight: 600;">
            Password Reset
          </span>
        </div>
      </td>
    </tr>

    <tr>
      <td class="content-cell" style="padding: 8px 32px 28px; text-align: left; line-height: 1.75; color: #e2e8f0; font-size: 14.5px;">
        <p style="margin: 0 0 14px; font-weight: 600; color: #f1f5f9;">Hello,</p>
        <p style="margin: 0 0 20px; color: #cbd5e1;">
          We received a request to reset your password. Use the following temporary password to log in:
        </p>

        <div class="pwd-box" style="text-align: center; margin: 24px 0; padding: 18px 14px; background: rgba(16, 117, 39, 0.15); border: 2px dashed #107527; border-radius: 16px;">
          <span class="pwd-text" style="font-family: 'Courier New', Courier, monospace; font-size: 22px; font-weight: 800; letter-spacing: 3px; color: #4ade80; display: inline-block;">
            ${escapeHtml(tempPassword)}
          </span>
        </div>

        <p style="margin: 0 0 8px; font-size: 13px; color: #94a3b8; text-align: center;">
          ⏱️ Valid for <strong style="color: #f1f5f9;">15 minutes only</strong>.
        </p>
        <p style="margin: 0 0 16px; font-size: 12.5px; color: #cbd5e1; text-align: center;">
          🔒 Once you sign in with this temporary password, you will be required to set your new permanent password immediately.
        </p>
        <p style="margin: 0; font-size: 12px; color: #64748b; text-align: center;">
          If you did not request this reset, you can safely ignore this email.
        </p>
      </td>
    </tr>

    <tr>
      <td class="footer-cell" style="padding: 18px 28px; background: rgba(0,0,0,0.35); border-top: 1px solid rgba(255,255,255,0.06); text-align: center; font-size: 11.5px; color: #64748b; line-height: 1.6;">
        &copy; ${new Date().getFullYear()} Ihyaa Program. All rights reserved.
      </td>
    </tr>
  </table>
</body>
</html>
`;

  return sendBrevoEmail({
    to,
    subject,
    htmlContent: html,
    textContent: plainText,
  });
}
