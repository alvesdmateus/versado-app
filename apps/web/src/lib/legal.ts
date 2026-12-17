/**
 * Facts shared by the privacy policy and the account-deletion page. The wording lives in
 * `i18n/locales/<lang>/legal.json`; the inventory behind it in `docs/data-inventory.md`.
 * Change the policy text and `PRIVACY_UPDATED` together.
 */

/** The person or company named as developer and data controller. Must match the Play listing. */
export const DEVELOPER_NAME = "Mateus Alves";

/** A monitored inbox: people use it to ask about their data when the app cannot help them. */
export const PRIVACY_EMAIL = "contactmewsv@gmail.com";

export const PRIVACY_UPDATED = "2026-12-17";

export const PROVIDER_POLICIES: Record<string, string> = {
  neon: "https://www.databricks.com/legal/privacynotice", // Neon is part of Databricks.
  render: "https://render.com/privacy",
  vercel: "https://vercel.com/legal/privacy-policy",
  google: "https://policies.google.com/privacy",
  stripe: "https://stripe.com/privacy",
  resend: "https://resend.com/legal/privacy-policy",
  openai: "https://openai.com/policies/privacy-policy",
  cloudflare: "https://www.cloudflare.com/privacypolicy/",
  sentry: "https://sentry.io/privacy/",
};
