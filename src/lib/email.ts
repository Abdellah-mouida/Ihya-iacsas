/**
 * Brevo Transactional Email Service
 * Powered by Brevo HTTP REST API (v3)
 * Server-side only
 *
 * All emails share one fluid, table-based layout (renderEmail) that works
 * from 300px phones up to desktop, in Gmail, Apple Mail, Outlook and Yahoo.
 */

import { shouldBlockOutboundEmail } from "@/lib/email-guard";

type EmailResult = {
  success: boolean;
  error?: string;
  messageId?: string;
  suppressed?: boolean;
};

/* -------------------------------------------------------------------------- */
/*  Config                                                                    */
/* -------------------------------------------------------------------------- */

const SENDER_NAME = "Ihyaa Program";
const SENDER_EMAIL = "no-reply@ihyaa.is-cool.dev";
const MAX_SEND_ATTEMPTS = 2;

const BRAND_NAME = { ar: "برنامج إحياء", en: "Ihyaa Program" } as const;

/* -------------------------------------------------------------------------- */
/*  Logo                                                                      */
/* -------------------------------------------------------------------------- */
/**
 * Mail clients (Gmail, Outlook, Yahoo) strip inline <svg> and block
 * `data:` image URIs, so the logo MUST be a PNG served from a public https URL.
 *
 * Resolution order:
 *   1. EMAIL_LOGO_URL (or the legacy NEXT_PUBLIC_CLOUDINARY_LOGO_URL)
 *   2. <public app url>/images/logo-email-240.png
 *   3. DEFAULT_LOGO_URL
 *
 * Localhost / http URLs are skipped because a recipient's mail client can
 * never reach them.
 */
const LOGO_PUBLIC_PATH = "/images/logo-email-240.png";
const DEFAULT_LOGO_URL =
  "https://res.cloudinary.com/ihyaa/image/upload/v1/branding/logo-circle.png";

function isPublicHttpsUrl(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return (
      protocol === "https:" &&
      hostname !== "localhost" &&
      hostname !== "127.0.0.1" &&
      !hostname.endsWith(".local")
    );
  } catch {
    return false;
  }
}

function getAppUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    process.env.NEXTAUTH_URL ||
    "https://ihyaa.is-cool.dev";
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" ? parsed.origin : "https://ihyaa.is-cool.dev";
  } catch {
    return "https://ihyaa.is-cool.dev";
  }
}

function getEmailLogoSrc(): string {
  const explicit =
    process.env.EMAIL_LOGO_URL || process.env.NEXT_PUBLIC_CLOUDINARY_LOGO_URL;
  if (explicit && isPublicHttpsUrl(explicit)) return explicit;

  const appUrl = getAppUrl();
  if (appUrl && isPublicHttpsUrl(appUrl)) return `${appUrl}${LOGO_PUBLIC_PATH}`;

  return DEFAULT_LOGO_URL;
}

/* -------------------------------------------------------------------------- */
/*  Design tokens                                                             */
/*  Solid hex only (no rgba) so Outlook desktop renders the same colours.     */
/* -------------------------------------------------------------------------- */

const C = {
  page: "#0b1016",
  card: "#111822",
  cardBorder: "#1b4a2b",
  header: "#12261b",
  headerTop: "#14532d",
  footer: "#0a0e13",
  hairline: "#1c2530",
  panel: "#0f2a1b",
  panelBorder: "#1f5a33",
  notice: "#161e29",
  brand: "#107527",
  heading: "#f8fafc",
  text: "#e2e8f0",
  body: "#cbd5e1",
  muted: "#94a3b8",
  footerText: "#8a98ab",
  accent: "#34d399",
  code: "#4ade80",
  warn: "#fbbf24",
  badge: "#173d25",
  badgeBorder: "#1f6b3a",
  badgeSuccess: "#14532d",
  badgeSuccessBorder: "#10b981",
} as const;

const FONT_EN =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_AR =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Tahoma, 'Noto Sans Arabic', Roboto, Arial, sans-serif";
const FONT_MONO =
  "'SF Mono', Menlo, Monaco, Consolas, 'Courier New', monospace";

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

/** Escape anything dynamic before it goes into HTML. */
function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const strong = (text: string, color: string = C.heading) =>
  `<strong style="color:${color};">${text}</strong>`;

/** One row of the content table. Spacing is padding (Outlook ignores margins). */
const row = (html: string, bottom = 18) =>
  `<tr><td style="padding:0 0 ${bottom}px;">${html}</td></tr>`;

const greeting = (text: string) =>
  row(
    `<p style="margin:0;font-weight:600;color:${C.heading};">${esc(text)}</p>`,
    12,
  );

/** `html` is trusted, developer-written markup. Escape dynamic values with esc(). */
const paragraph = (html: string, bottom = 20) =>
  row(`<p style="margin:0;color:${C.body};">${html}</p>`, bottom);

const smallPrint = (text: string) =>
  row(
    `<p style="margin:0;font-size:12.5px;line-height:1.6;color:${C.footerText};text-align:center;">${esc(text)}</p>`,
    0,
  );

/** Centered pill with a hint line (expiry, security note...). */
const notice = (html: string) =>
  row(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
  <tr>
    <td align="center" bgcolor="${C.notice}" style="background-color:${C.notice};border-radius:10px;padding:10px 14px;font-size:13px;line-height:1.6;color:${C.muted};text-align:center;">${html}</td>
  </tr>
</table>`,
    14,
  );

/**
 * Dashed code box for OTPs and temporary passwords.
 * Sized so 8 characters still fit inside a 300px screen; long values wrap
 * instead of forcing horizontal scroll.
 */
function codeBlock(value: string, kind: "otp" | "password"): string {
  const isOtp = kind === "otp";
  const size = isOtp ? 30 : 18;
  const spacing = isOtp ? 6 : 1;

  return row(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
  <tr>
    <td align="center" bgcolor="${C.panel}" style="background-color:${C.panel};border:2px dashed ${C.brand};border-radius:14px;padding:18px 10px;text-align:center;">
      <span dir="ltr" class="${isOtp ? "code-otp" : "code-pwd"}" style="display:inline-block;max-width:100%;font-family:${FONT_MONO};font-size:${size}px;line-height:1.3;font-weight:800;letter-spacing:${spacing}px;padding-left:${spacing}px;color:${C.code};word-break:break-all;overflow-wrap:anywhere;">${esc(value)}</span>
    </td>
  </tr>
</table>`,
    18,
  );
}

/** Event summary card: title + icon rows. Rows stack and wrap naturally. */
function eventCard(
  title: string,
  details: Array<{ icon: string; label: string; value: string }>,
): string {
  const rows = details
    .map(
      (d) => `<tr>
        <td valign="top" width="26" style="padding:4px 0;font-size:14px;line-height:1.6;">${d.icon}</td>
        <td valign="top" style="padding:4px 0;font-size:13.5px;line-height:1.6;color:${C.muted};word-break:break-word;">${strong(esc(d.label) + ":", C.body)} ${esc(d.value)}</td>
      </tr>`,
    )
    .join("");

  return row(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
  <tr>
    <td bgcolor="${C.panel}" style="background-color:${C.panel};border:1px solid ${C.panelBorder};border-radius:14px;padding:16px;">
      <h3 style="margin:0 0 10px;font-size:17px;line-height:1.4;font-weight:700;color:${C.heading};word-break:break-word;">${esc(title)}</h3>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>
    </td>
  </tr>
</table>`,
    20,
  );
}

/* -------------------------------------------------------------------------- */
/*  Shared layout                                                             */
/* -------------------------------------------------------------------------- */

interface LayoutOptions {
  isArabic: boolean;
  subject: string;
  /** Inbox preview line (hidden in the body). */
  preheader: string;
  /** Pill under the brand name. */
  badge: string;
  badgeTone?: "default" | "success";
  /** Rows built with the helpers above. */
  content: string[];
  /** Footer lines (HTML-safe, already escaped). */
  footer: string[];
}

function renderEmail(o: LayoutOptions): string {
  const { isArabic } = o;
  const dir = isArabic ? "rtl" : "ltr";
  const lang = isArabic ? "ar" : "en";
  const align = isArabic ? "right" : "left";
  const font = isArabic ? FONT_AR : FONT_EN;
  const brand = isArabic ? BRAND_NAME.ar : BRAND_NAME.en;
  const logoAlt = esc(isArabic ? `شعار ${brand}` : `${brand} logo`);
  const success = o.badgeTone === "success";

  return `<!DOCTYPE html>
<html dir="${dir}" lang="${lang}" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <title>${esc(o.subject)}</title>
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
  <style>
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; }

    /* Base styles are already safe at 300px; these only tighten things up. */
    @media only screen and (max-width: 480px) {
      .page-pad { padding: 12px 8px !important; }
      .card { border-radius: 16px !important; }
      .header-cell { padding: 24px 16px 18px !important; }
      .content-cell { padding: 22px 18px 24px !important; }
      .footer-cell { padding: 14px 16px !important; }
      .code-otp { font-size: 28px !important; letter-spacing: 5px !important; padding-left: 5px !important; }
    }
    @media only screen and (max-width: 340px) {
      .page-pad { padding: 8px 4px !important; }
      .header-cell { padding: 20px 12px 16px !important; }
      .content-cell { padding: 18px 14px 20px !important; font-size: 14px !important; }
      .footer-cell { padding: 12px 12px !important; font-size: 11.5px !important; }
      .logo { width: 56px !important; height: 56px !important; }
      .brand-title { font-size: 20px !important; }
      .code-otp { font-size: 24px !important; letter-spacing: 4px !important; padding-left: 4px !important; }
      .code-pwd { font-size: 16px !important; }
    }
  </style>
</head>
<body id="body" dir="${dir}" style="margin:0;padding:0;width:100%;background-color:${C.page};color:${C.text};font-family:${font};">
  <!-- Inbox preview text -->
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${esc(o.preheader)}${"&zwnj;&nbsp;".repeat(40)}</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="width:100%;background-color:${C.page};">
    <tr>
      <td align="center" class="page-pad" style="padding:20px 10px;">
        <!--[if mso]><table role="presentation" align="center" width="520" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
        <table role="presentation" class="card" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.card}" style="width:100%;max-width:520px;margin:0 auto;background-color:${C.card};border:1px solid ${C.cardBorder};border-radius:20px;border-collapse:separate;border-spacing:0;overflow:hidden;">

          <!-- Header -->
          <tr>
            <td class="header-cell" align="center" bgcolor="${C.header}" style="padding:28px 20px 20px;background-color:${C.header};background-image:linear-gradient(180deg,${C.headerTop} 0%,${C.header} 100%);text-align:center;font-family:${font};">
              <img class="logo" src="${getEmailLogoSrc()}" width="72" height="72" alt="${logoAlt}" style="display:block;margin:0 auto 14px;width:72px;height:72px;border:0;outline:none;text-decoration:none;border-radius:50%;font-size:12px;color:${C.heading};">
              <h1 class="brand-title" style="margin:0;font-size:24px;line-height:1.3;font-weight:800;color:${C.heading};">${esc(brand)}</h1>
              <div style="margin-top:10px;line-height:1.5;">
                <span style="display:inline-block;padding:5px 14px;border-radius:14px;background-color:${success ? C.badgeSuccess : C.badge};border:1px solid ${success ? C.badgeSuccessBorder : C.badgeBorder};color:${C.accent};font-size:12.5px;line-height:1.5;font-weight:700;">${esc(o.badge)}</span>
              </div>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td class="content-cell" dir="${dir}" style="padding:24px 22px 26px;text-align:${align};font-family:${font};font-size:14.5px;line-height:1.75;color:${C.text};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${o.content.join("\n                ")}
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td class="footer-cell" align="center" bgcolor="${C.footer}" style="padding:16px 20px;background-color:${C.footer};border-top:1px solid ${C.hairline};text-align:center;font-family:${font};font-size:12px;line-height:1.6;color:${C.footerText};">
              ${o.footer.join("<br>")}
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
}

const copyright = (isArabic: boolean) =>
  isArabic
    ? `&copy; ${new Date().getFullYear()} ${BRAND_NAME.ar}. جميع الحقوق محفوظة.`
    : `&copy; ${new Date().getFullYear()} ${BRAND_NAME.en}. All rights reserved.`;

/* -------------------------------------------------------------------------- */
/*  Transport                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Sends a transactional email through Brevo's v3 SMTP REST API.
 */
async function sendBrevoEmail(payload: {
  to: string;
  subject: string;
  htmlContent: string;
  textContent: string;
}, maxAttempts = MAX_SEND_ATTEMPTS): Promise<EmailResult> {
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
          sender: { name: SENDER_NAME, email: SENDER_EMAIL },
          to: [{ email: payload.to }],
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
        console.warn(
          `[Brevo] Email sending attempt ${attempt} failed:`,
          errorMessage,
        );
      }
    } catch (err) {
      lastError =
        err instanceof Error
          ? err.message
          : "Could not connect to email service.";
      if (process.env.NODE_ENV !== "production") {
        console.error(`[Brevo] Network error on attempt ${attempt}:`, err);
      }
    }

    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }

  return { success: false, error: lastError };
}

/* -------------------------------------------------------------------------- */
/*  Emails                                                                    */
/* -------------------------------------------------------------------------- */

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

  const htmlContent = renderEmail({
    isArabic,
    subject,
    preheader: isArabic
      ? "رمز التحقق الخاص بك صالح لمدة 10 دقائق."
      : "Your verification code is valid for 10 minutes.",
    badge: isArabic ? "تأكيد التسجيل في الفعالية" : "Event Registration Verification",
    content: isArabic
      ? [
          greeting("السلام عليكم ورحمة الله وبركاته،"),
          paragraph(
            "شكراً لاهتمامك بحضور فعاليات برنامج إحياء. لإتمام التحقق من بريدك الإلكتروني ومتابعة طلبك، يُرجى إدخال رمز التحقق التالي:",
          ),
          codeBlock(otp, "otp"),
          notice(
            `⏳ هذا الرمز صالح لمدة ${strong("10 دقائق", C.warn)} فقط. يُرجى عدم مشاركته مع أي طرف آخر.`,
          ),
        ]
      : [
          greeting("Hello,"),
          paragraph(
            "Thank you for registering for an Ihyaa Program event. To verify your email and complete your request, please enter the following verification code:",
          ),
          codeBlock(otp, "otp"),
          notice(
            `⏳ This code expires in ${strong("10 minutes", C.warn)}. Please do not share it with anyone.`,
          ),
        ],
    footer: [
      isArabic
        ? "إذا لم تطلب هذا الرمز، يمكنك تجاهل هذه الرسالة بأمان."
        : "If you did not request this verification code, you can safely ignore this email.",
      copyright(isArabic),
    ],
  });

  return sendBrevoEmail({ to, subject, htmlContent, textContent: plainText });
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
  const dateWithTime = eventDetails.time
    ? `${formattedDate} (${eventDetails.time})`
    : formattedDate;

  const eventPath = eventDetails.url?.startsWith("/") ? eventDetails.url : "/events";
  const eventUrl = `${getAppUrl()}${eventPath}`;

  const subject = isArabic
    ? `تمت الموافقة على حجزك في فعالية: ${eventTitle} — برنامج إحياء`
    : `Your booking is approved for: ${eventTitle} — Ihyaa Program`;

  const plainText = isArabic
    ? `السلام عليكم ورحمة الله وبركاته،\n\nتمت الموافقة على حجزك وتأكيد حضورك في الفعالية:\n${eventTitle}\n\nالموعد: ${dateWithTime}\nالمكان: ${eventDetails.location}\n\nتفاصيل الفعالية: ${eventUrl}\n\nنتطلع لحضورك ومشاركتك معنا!\n\nبرنامج إحياء`
    : `Hello,\n\nYour booking has been approved and your attendance confirmed for:\n${eventTitle}\n\nDate: ${dateWithTime}\nLocation: ${eventDetails.location}\n\nEvent details: ${eventUrl}\n\nWe look forward to seeing you there!\n\nIhyaa Program`;

  const htmlContent = renderEmail({
    isArabic,
    subject,
    preheader: isArabic
      ? `تمت الموافقة على حجزك في: ${eventTitle}`
      : `Your booking is approved for: ${eventTitle}`,
    badge: isArabic ? "تمت الموافقة على الحجز" : "Booking Approved",
    badgeTone: "success",
    content: isArabic
      ? [
          greeting("السلام عليكم ورحمة الله وبركاته،"),
          paragraph(
            `تمت الموافقة على طلب حجزك وأصبح ${strong("حجزك مؤكداً", C.accent)}.`,
          ),
          eventCard(eventTitle, [
            { icon: "📅", label: "الموعد", value: dateWithTime },
            { icon: "📍", label: "المكان", value: eventDetails.location },
          ]),
          paragraph(`<a href="${esc(eventUrl)}" style="color:${C.accent};text-decoration:underline;">تفاصيل الفعالية</a>`),
          paragraph(
            "نتطلع لحضورك ومشاركتك القيّمة. في حال تعذر حضورك، يُرجى التواصل معنا لإتاحة الفرصة لغيرك.",
            0,
          ),
        ]
      : [
          greeting("Hello,"),
          paragraph(
            `Your booking request has been approved and your ${strong("booking is confirmed", C.accent)}.`,
          ),
          eventCard(eventTitle, [
            { icon: "📅", label: "Date", value: dateWithTime },
            { icon: "📍", label: "Location", value: eventDetails.location },
          ]),
          paragraph(`<a href="${esc(eventUrl)}" style="color:${C.accent};text-decoration:underline;">View event details</a>`),
          paragraph(
            "We look forward to welcoming you. If you can no longer attend, please let us know so we can offer your place to someone else.",
            0,
          ),
        ],
    footer: [copyright(isArabic)],
  });

  return sendBrevoEmail(
    { to, subject, htmlContent, textContent: plainText },
    options?.sendOnce ? 1 : MAX_SEND_ATTEMPTS,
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

  const htmlContent = renderEmail({
    isArabic,
    subject,
    preheader: isArabic
      ? "أكّد بريدك الإلكتروني لتفعيل حسابك."
      : "Confirm your email to activate your account.",
    badge: isArabic ? "تأكيد إنشاء الحساب" : "Confirm Account Registration",
    content: isArabic
      ? [
          greeting("السلام عليكم ورحمة الله وبركاته،"),
          paragraph(
            "شكراً لتسجيلك في برنامج إحياء. لتأكيد حسابك والبدء في استخدامه، يرجى إدخال رمز التحقق التالي:",
          ),
          codeBlock(otp, "otp"),
          notice(`⏱️ هذا الرمز صالح لمدة ${strong("10 دقائق")} فقط.`),
          smallPrint(
            "إذا لم تقم بإنشاء حساب في برنامج إحياء، يمكنك تجاهل هذه الرسالة بأمان.",
          ),
        ]
      : [
          greeting("Hello,"),
          paragraph(
            "Thank you for signing up with Ihyaa Program. To verify your email address and activate your account, please enter the following verification code:",
          ),
          codeBlock(otp, "otp"),
          notice(`⏱️ This code will expire in ${strong("10 minutes")}.`),
          smallPrint(
            "If you did not request this account, you can safely ignore this email.",
          ),
        ],
    footer: [copyright(isArabic)],
  });

  return sendBrevoEmail({ to, subject, htmlContent, textContent: plainText });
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

  const htmlContent = renderEmail({
    isArabic,
    subject,
    preheader: isArabic
      ? "كلمة المرور المؤقتة صالحة لمدة 15 دقيقة."
      : "Your temporary password is valid for 15 minutes.",
    badge: isArabic ? "إعادة تعيين كلمة المرور" : "Password Reset",
    content: isArabic
      ? [
          greeting("السلام عليكم ورحمة الله وبركاته،"),
          paragraph(
            "تلقينا طلباً لتعيين كلمة مرور جديدة لحسابك. استخدم كلمة المرور المؤقتة التالية لتسجيل الدخول:",
          ),
          codeBlock(tempPassword, "password"),
          notice(`⏱️ صالحة لمدة ${strong("15 دقيقة فقط")}.`),
          notice(
            "🔒 عند تسجيل الدخول بهذه الكلمة، سيُطلب منك فوراً تحديد كلمة مرورك الجديدة.",
          ),
          smallPrint("إذا لم تطلب هذا، يمكنك تجاهل هذه الرسالة بأمان."),
        ]
      : [
          greeting("Hello,"),
          paragraph(
            "We received a request to reset your password. Use the following temporary password to log in:",
          ),
          codeBlock(tempPassword, "password"),
          notice(`⏱️ Valid for ${strong("15 minutes only")}.`),
          notice(
            "🔒 Once you sign in with this temporary password, you will be required to set your new permanent password immediately.",
          ),
          smallPrint(
            "If you did not request this reset, you can safely ignore this email.",
          ),
        ],
    footer: [copyright(isArabic)],
  });

  return sendBrevoEmail({ to, subject, htmlContent, textContent: plainText });
}
