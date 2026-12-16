/**
 * Facts shared by the privacy policy and the account-deletion page. The wording lives in
 * `i18n/locales/<lang>/legal.json`; the inventory behind it in `docs/data-inventory.md`.
 * Change the policy text and `PRIVACY_UPDATED` together.
 */

/** The person or company named as developer and data controller. Must match the Play listing. */
export const DEVELOPER_NAME = "[developer name]";

/** A monitored inbox: people use it to ask about their data when the app cannot help them. */
export const PRIVACY_EMAIL = "[privacy contact]";

export const PRIVACY_UPDATED = "2026-12-15";

/**
 * The crash reporting or analytics tool, or null while there is none. Setting it swaps the
 * "we don't use one" paragraph for one naming the tool and adds it to the list of services.
 * Check that `privacy.crash.named` in every language matches what the tool really collects.
 */
export const CRASH_ANALYTICS: { name: string; url: string } | null = null;

export const PROVIDER_POLICIES: Record<string, string> = {
  neon: "https://www.databricks.com/legal/privacynotice", // Neon is part of Databricks.
  render: "https://render.com/privacy",
  vercel: "https://vercel.com/legal/privacy-policy",
  google: "https://policies.google.com/privacy",
  stripe: "https://stripe.com/privacy",
  resend: "https://resend.com/legal/privacy-policy",
  openai: "https://openai.com/policies/privacy-policy",
  cloudflare: "https://www.cloudflare.com/privacypolicy/",
};
