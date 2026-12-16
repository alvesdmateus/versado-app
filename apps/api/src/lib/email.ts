import { Resend } from "resend";
import { env } from "../env";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

/**
 * Send an account email. Resend reports failures in its result instead of throwing, so they
 * are logged here; callers must not surface them, since that would tell strangers which
 * addresses have an account.
 */
async function deliver(message: { to: string; subject: string; html: string; link: string }): Promise<void> {
  const { to, subject, html, link } = message;
  if (!resend) {
    if (env.NODE_ENV === "development") console.log(`[email] ${subject}: ${link}`);
    else console.error(`[email] "${subject}" not sent: RESEND_API_KEY is not set`);
    return;
  }
  try {
    const { error } = await resend.emails.send({ from: env.EMAIL_FROM, to, subject, html });
    if (error) console.error(`[email] "${subject}" not sent: ${error.name}: ${error.message}`);
  } catch (err) {
    console.error(`[email] "${subject}" not sent:`, err);
  }
}

export async function sendPasswordResetEmail(
  email: string,
  token: string
): Promise<void> {
  const resetUrl = `${env.WEB_URL}/auth/reset-password?token=${token}`;

  await deliver({
    to: email,
    link: resetUrl,
    subject: "Reset your Versado password",
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2>Reset Your Password</h2>
        <p>You requested a password reset. Click the button below to set a new password:</p>
        <a href="${resetUrl}" style="display: inline-block; background: #3b82f6; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin: 16px 0;">
          Reset Password
        </a>
        <p style="color: #6b7280; font-size: 14px;">This link expires in 1 hour. If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  });
}

export async function sendVerificationEmail(
  email: string,
  token: string
): Promise<void> {
  const verifyUrl = `${env.WEB_URL}/auth/verify-email?token=${token}`;

  await deliver({
    to: email,
    link: verifyUrl,
    subject: "Verify your Versado email",
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2>Verify Your Email</h2>
        <p>Welcome to Versado! Please verify your email address:</p>
        <a href="${verifyUrl}" style="display: inline-block; background: #3b82f6; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin: 16px 0;">
          Verify Email
        </a>
        <p style="color: #6b7280; font-size: 14px;">This link expires in 24 hours.</p>
      </div>
    `,
  });
}
