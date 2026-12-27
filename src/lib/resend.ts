import { getConfig } from "@/lib/config";
import { Resend } from "resend";

// Logs name the recipient's domain only, and no subject: subjects can
// include a client's name (WEB-24).
function recipientForLog(to: string): string {
  const at = to.lastIndexOf("@");
  return at >= 0 ? `*${to.slice(at)}` : "*";
}

export type SendEmailOptions = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
};

/**
 * Send an email via Resend. Uses RESEND_API_KEY and RESEND_FROM from config/env.
 * Returns { error } if Resend is not configured or send fails.
 */
export async function sendEmail(options: SendEmailOptions): Promise<{ error?: unknown }> {
  const apiKey = await getConfig("RESEND_API_KEY", process.env.RESEND_API_KEY);
  const from = await getConfig(
    "RESEND_FROM",
    process.env.RESEND_FROM || "GRWTEE <onboarding@resend.dev>"
  );

  if (!apiKey) {
    console.error("[Resend] RESEND_API_KEY is not set");
    return { error: new Error("RESEND_API_KEY is not set") };
  }

  const fromAddress = from ?? "GRWTEE <onboarding@resend.dev>";
  console.log("[Resend] Sending email to=%s", recipientForLog(options.to));

  const send = (key: string) =>
    new Resend(key).emails.send({
      from: fromAddress,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
      replyTo: options.replyTo
    });
  let { data, error } = await send(apiKey);
  const envKey = process.env.RESEND_API_KEY;
  if (envKey && envKey !== apiKey && (error?.statusCode === 401 || error?.statusCode === 403)) {
    // A key saved in the database outlives the one in Vercel, which is the one that gets rotated.
    console.warn("[Resend] The saved RESEND_API_KEY was refused (%s). Trying the one in the environment.", error.message);
    ({ data, error } = await send(envKey));
  }

  if (error) {
    const message = String((error as { message?: string })?.message ?? error);
    console.error("[Resend] Send failed to=%s error=%s", recipientForLog(options.to), message);
    if (message.includes("domain is not verified")) {
      console.error(
        "[Resend] Fix: verify your domain at https://resend.com/domains or set RESEND_FROM to GRWTEE <onboarding@resend.dev> (admin Settings → Env Vars)"
      );
    }
    return { error };
  }

  console.log("[Resend] Sent to=%s id=%s", recipientForLog(options.to), (data as { id?: string })?.id ?? "-");
  return {};
}
