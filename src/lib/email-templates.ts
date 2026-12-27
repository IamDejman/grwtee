/**
 * Branded HTML email templates for GRWTEE. Inline styles only (email client compatibility).
 * Colors: purple #422D64, green #0D674E, cream #F5F3E7, gray #2C3E50
 */

import { emailWordmark } from "./email-wordmark";

const BRAND = {
  purple: "#422D64",
  purpleMedium: "#5B3D8A",
  green: "#0D674E",
  cream: "#F5F3E7",
  creamLight: "#FAF8F3",
  white: "#FFFFFF",
  gray: "#2C3E50",
  grayMuted: "#5a6c7d",
};

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Wrapper: max-width 600px, cream background, padding. */
function wrapBody(inner: string): string {
  return `
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:${BRAND.cream};font-family:Georgia,'Times New Roman',serif;">
  <tr><td style="padding:32px 16px;">
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:560px;margin:0 auto;background-color:${BRAND.white};border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(66,45,100,0.08);">
      ${inner}
    </table>
  </td></tr>
</table>`;
}

/** Header block with the GRWTEE wordmark. */
function header(): string {
  return `
  <tr><td style="background:linear-gradient(135deg,${BRAND.purple} 0%,${BRAND.purpleMedium} 100%);padding:28px 32px;text-align:center;">
    <span style="color:${BRAND.white};font-family:Georgia,serif;">${emailWordmark(26, "white")}</span>
  </td></tr>`;
}

/** Admin notification: new booking request details. */
export function bookingNotificationHtml(params: {
  name: string;
  email: string;
  phone: string;
  serviceLabel: string;
  messageHtml: string;
  siteUrl: string;
}): string {
  const { name, email, phone, serviceLabel, messageHtml, siteUrl } = params;
  const adminUrl = `${siteUrl}/admin/bookings`;
  return wrapBody(`
  ${header()}
  <tr><td style="padding:32px;">
    <p style="margin:0 0 20px 0;font-size:15px;color:${BRAND.gray};line-height:1.6;">A new booking request has been received.</p>
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:${BRAND.creamLight};border-radius:8px;border:1px solid #e8e6df;">
      <tr><td style="padding:20px 24px;">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
          <tr><td style="padding:6px 0;"><span style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:${BRAND.grayMuted};font-weight:600;">Name</span></td></tr>
          <tr><td style="padding:2px 0 14px 0;font-size:16px;color:${BRAND.gray};font-weight:500;">${escapeHtml(name)}</td></tr>
          <tr><td style="padding:6px 0;"><span style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:${BRAND.grayMuted};font-weight:600;">Email</span></td></tr>
          <tr><td style="padding:2px 0 14px 0;"><a href="mailto:${escapeHtml(email)}" style="font-size:16px;color:${BRAND.green};text-decoration:none;font-weight:500;">${escapeHtml(email)}</a></td></tr>
          <tr><td style="padding:6px 0;"><span style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:${BRAND.grayMuted};font-weight:600;">Phone</span></td></tr>
          <tr><td style="padding:2px 0 14px 0;font-size:16px;color:${BRAND.gray};font-weight:500;">${escapeHtml(phone)}</td></tr>
          <tr><td style="padding:6px 0;"><span style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:${BRAND.grayMuted};font-weight:600;">Service</span></td></tr>
          <tr><td style="padding:2px 0 14px 0;font-size:16px;color:${BRAND.purple};font-weight:600;">${escapeHtml(serviceLabel)}</td></tr>
          <tr><td style="padding:6px 0;"><span style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:${BRAND.grayMuted};font-weight:600;">Message</span></td></tr>
          <tr><td style="padding:2px 0 0 0;font-size:15px;color:${BRAND.gray};line-height:1.6;">${messageHtml}</td></tr>
        </table>
      </td></tr>
    </table>
    <p style="margin:24px 0 0 0;text-align:center;">
      <a href="${escapeHtml(adminUrl)}" style="display:inline-block;padding:14px 28px;background-color:${BRAND.green};color:${BRAND.white};text-decoration:none;font-size:14px;font-weight:600;border-radius:999px;letter-spacing:0.02em;">View in admin</a>
    </p>
  </td></tr>
  <tr><td style="padding:16px 32px 24px;text-align:center;">
    <p style="margin:0;font-size:12px;color:${BRAND.grayMuted};">
      <a href="${escapeHtml(adminUrl)}" style="color:${BRAND.grayMuted};text-decoration:underline;">${escapeHtml(adminUrl)}</a>
    </p>
  </td></tr>
  `);
}

/** Newsletter — double opt-in confirmation email. */
export function subscribeConfirmHtml(params: { confirmUrl: string }): string {
  const { confirmUrl } = params;
  return wrapBody(`
  ${header()}
  <tr><td style="padding:36px 32px;">
    <h1 style="margin:0 0 12px 0;font-size:22px;color:${BRAND.purple};">Confirm your subscription</h1>
    <p style="margin:0 0 20px 0;font-size:15px;color:${BRAND.gray};line-height:1.65;">Thanks for signing up to the <strong style="color:${BRAND.purple};">${emailWordmark(12, "purple")}</strong> mailing list. Please confirm your email address to start receiving updates, new services, and styling stories.</p>
    <p style="margin:28px 0;text-align:center;">
      <a href="${escapeHtml(confirmUrl)}" style="display:inline-block;padding:14px 32px;background-color:${BRAND.green};color:${BRAND.white};text-decoration:none;font-size:14px;font-weight:600;border-radius:999px;letter-spacing:0.02em;">Confirm subscription</a>
    </p>
    <p style="margin:0;font-size:13px;color:${BRAND.grayMuted};line-height:1.6;">If the button doesn't work, paste this link into your browser:<br/><a href="${escapeHtml(confirmUrl)}" style="color:${BRAND.green};word-break:break-all;">${escapeHtml(confirmUrl)}</a></p>
    <p style="margin:24px 0 0 0;font-size:13px;color:${BRAND.grayMuted};line-height:1.6;">If you didn't sign up, you can safely ignore this email.</p>
  </td></tr>
  `);
}

/** /delete-account: the link that confirms deleting a GRWTEE app account. */
export function accountDeletionConfirmHtml(params: { confirmUrl: string; hours: number }): string {
  const { confirmUrl, hours } = params;
  return wrapBody(`
  ${header()}
  <tr><td style="padding:36px 32px;">
    <h1 style="margin:0 0 12px 0;font-size:22px;color:${BRAND.purple};">Delete your ${emailWordmark(17, "purple")} account?</h1>
    <p style="margin:0 0 20px 0;font-size:15px;color:${BRAND.gray};line-height:1.65;">Someone asked to delete the ${emailWordmark(11, "purple")} app account for this email address. If it was you, open the link to confirm. Your profile, photos, wardrobe, lookbooks, plans, messages and try-ons are deleted, and this can't be undone.</p>
    <p style="margin:28px 0;text-align:center;">
      <a href="${escapeHtml(confirmUrl)}" style="display:inline-block;padding:14px 32px;background-color:${BRAND.purple};color:${BRAND.white};text-decoration:none;font-size:14px;font-weight:600;border-radius:999px;letter-spacing:0.02em;">Review and delete</a>
    </p>
    <p style="margin:0;font-size:13px;color:${BRAND.grayMuted};line-height:1.6;">The link works for ${hours} hours. If the button doesn't work, paste this link into your browser:<br/><a href="${escapeHtml(confirmUrl)}" style="color:${BRAND.green};word-break:break-all;">${escapeHtml(confirmUrl)}</a></p>
    <p style="margin:24px 0 0 0;font-size:13px;color:${BRAND.grayMuted};line-height:1.6;">If you didn't ask for this, ignore this email: nothing changes unless the link is used.</p>
  </td></tr>
  `);
}

/** Inner Circle waitlist - confirmation that signup was received. */
export function waitlistConfirmHtml(params: { name?: string | null }): string {
  return wrapBody(`
  ${header()}
  <tr><td style="padding:36px 32px;">
    <p style="margin:0 0 16px 0;font-size:18px;color:${BRAND.gray};line-height:1.5;">${escapeHtml(greeting(params.name))}</p>
    <h1 style="margin:0 0 12px 0;font-size:22px;color:${BRAND.purple};">You're on the list.</h1>
    <p style="margin:0 0 18px 0;font-size:15px;color:${BRAND.gray};line-height:1.65;">Thanks for joining the Inner Circle waiting list. When the doors open, you'll be among the first to know - and the first to get in.</p>
    <p style="margin:0 0 18px 0;font-size:15px;color:${BRAND.gray};line-height:1.65;">Inside, every month is sorted: your wardrobe digitised, your weekly looks pre-planned, and a stylist on call when you need one.</p>
    <p style="margin:24px 0 0 0;font-size:15px;color:${BRAND.gray};line-height:1.6;">Outfits sorted.<br/><strong style="color:${BRAND.purple};">${emailWordmark(12, "purple")}</strong></p>
  </td></tr>
  `);
}

/** App account approved by the stylist: they can sign in now. */
export function accountApprovedHtml(params: { name?: string | null }): string {
  return wrapBody(`
  ${header()}
  <tr><td style="padding:36px 32px;">
    <p style="margin:0 0 16px 0;font-size:18px;color:${BRAND.gray};line-height:1.5;">${escapeHtml(greeting(params.name))}</p>
    <h1 style="margin:0 0 12px 0;font-size:22px;color:${BRAND.purple};">Your account is ready.</h1>
    <p style="margin:0 0 18px 0;font-size:15px;color:${BRAND.gray};line-height:1.65;">Your stylist has approved your ${emailWordmark(11, "purple")} account. Open the app and sign in to get started.</p>
    <p style="margin:24px 0 0 0;font-size:15px;color:${BRAND.gray};line-height:1.6;">Outfits sorted.<br/><strong style="color:${BRAND.purple};">${emailWordmark(12, "purple")}</strong></p>
  </td></tr>
  `);
}

/** Newsletter — wrap admin-authored broadcast HTML with brand header + unsubscribe footer. */
export function broadcastWrapperHtml(params: {
  contentHtml: string;
  unsubscribeUrl: string;
}): string {
  const { contentHtml, unsubscribeUrl } = params;
  return wrapBody(`
  ${header()}
  <tr><td style="padding:36px 32px;font-size:15px;color:${BRAND.gray};line-height:1.65;">
    ${contentHtml}
  </td></tr>
  <tr><td style="padding:20px 32px 28px;text-align:center;border-top:1px solid #e8e6df;">
    <p style="margin:0;font-size:12px;color:${BRAND.grayMuted};line-height:1.6;">
      You're receiving this because you subscribed to the ${emailWordmark(10, "purple")} mailing list.<br/>
      <a href="${escapeHtml(unsubscribeUrl)}" style="color:${BRAND.grayMuted};text-decoration:underline;">Unsubscribe</a>
    </p>
  </td></tr>
  `);
}

/**
 * The first word of a name typed into a public form, for a greeting, or null.
 * Only letters, apostrophes and hyphens get through, so nobody can use a form
 * to put a link or a message into an email sent from GRWTEE to someone else.
 */
export function safeFirstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0] ?? "";
  return /^\p{L}[\p{L}\p{M}'’-]{0,29}$/u.test(first) ? first : null;
}

/** "Hi Ada," or "Hi," when the name can't be used. */
export function greeting(name: string | null | undefined): string {
  const first = safeFirstName(name);
  return first ? `Hi ${first},` : "Hi,";
}

/** Customer confirmation: we received your request. */
export function bookingConfirmationHtml(params: {
  name: string;
  serviceLabel: string;
}): string {
  const { name, serviceLabel } = params;
  return wrapBody(`
  ${header()}
  <tr><td style="padding:36px 32px;">
    <p style="margin:0 0 16px 0;font-size:18px;color:${BRAND.gray};line-height:1.5;">${escapeHtml(greeting(name))}</p>
    <p style="margin:0 0 20px 0;font-size:15px;color:${BRAND.gray};line-height:1.65;">Thank you for reaching out to <strong style="color:${BRAND.purple};">${emailWordmark(12, "purple")}</strong>. We've received your booking request and will get back to you within <strong>24–48 hours</strong>.</p>
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:${BRAND.creamLight};border-radius:8px;border:1px solid #e8e6df;">
      <tr><td style="padding:16px 20px;">
        <span style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:${BRAND.grayMuted};font-weight:600;">Service interest</span>
        <p style="margin:6px 0 0 0;font-size:16px;color:${BRAND.purple};font-weight:600;">${escapeHtml(serviceLabel)}</p>
      </td></tr>
    </table>
    <p style="margin:28px 0 0 0;font-size:15px;color:${BRAND.gray};line-height:1.6;">Warm regards,<br/><strong style="color:${BRAND.purple};">${emailWordmark(12, "purple")}</strong></p>
  </td></tr>
  `);
}
