import { z } from "zod";

/**
 * Variables with a development default, or that only switch a feature off, but that
 * production cannot do without: a missing one should stop the deploy, not surface later as
 * a broken sign-in or an email link to localhost.
 */
const REQUIRED_IN_PRODUCTION = [
  "WEB_URL",
  "API_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
] as const;

/** Features that turn themselves off when their variables are missing. */
const OPTIONAL_FEATURES = [
  { feature: "AI card generation", keys: ["OPENAI_API_KEY"] },
  { feature: "Payments", keys: ["STRIPE_WEBHOOK_SECRET", "STRIPE_PRODUCT_ID_FLUENT"] },
  { feature: "CAPTCHA on sign-up", keys: ["TURNSTILE_SECRET_KEY"] },
  { feature: "Push reminders", keys: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"] },
] as const;

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().url("must be a valid PostgreSQL URL"),
  JWT_SECRET: z.string().min(32, "must be at least 32 characters"),
  WEB_URL: z.string().url("must be a valid URL").default("http://localhost:5173"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  // The Stripe and Resend clients throw on import without a key, so no environment starts
  // without these two. Any "sk_" / "re_" placeholder works in development.
  STRIPE_SECRET_KEY: z.string().startsWith("sk_", 'must start with "sk_"'),
  RESEND_API_KEY: z.string().startsWith("re_", 'must start with "re_"'),
  STRIPE_WEBHOOK_SECRET: z.union([z.string().startsWith("whsec_"), z.literal("")]).default(""),
  STRIPE_PRODUCT_ID_FLUENT: z.union([z.string().startsWith("prod_"), z.literal("")]).default(""),
  OPENAI_API_KEY: z.union([z.string().startsWith("sk-"), z.literal("")]).default(""),
  TURNSTILE_SECRET_KEY: z.string().optional().default(""),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  API_URL: z.string().url("must be a valid URL").optional().default("http://localhost:3000"),
  VAPID_PUBLIC_KEY: z.string().optional().default(""),
  VAPID_PRIVATE_KEY: z.string().optional().default(""),
  VAPID_SUBJECT: z.string().optional().default(""),
});

export type Env = z.infer<typeof envSchema>;

export type EnvResult =
  | { ok: true; env: Env; warnings: string[] }
  | { ok: false; errors: string[] };

/** Checks the variables. Messages name the variable and the rule, never the value. */
export function parseEnv(source: Record<string, string | undefined>): EnvResult {
  const result = envSchema.safeParse(source);
  const errors = result.success
    ? []
    : result.error.issues.map((issue) => {
        const key = issue.path.join(".");
        return source[key] ? `${key}: ${issue.message}` : `${key}: is not set`;
      });

  const production = source.NODE_ENV === "production";
  if (production) {
    for (const key of REQUIRED_IN_PRODUCTION) {
      if (!source[key]) errors.push(`${key}: is not set`);
      else if (key.endsWith("_URL") && !source[key].startsWith("https://")) {
        errors.push(`${key}: must start with https:// in production`);
      }
    }
  }

  if (!result.success || errors.length > 0) return { ok: false, errors: [...new Set(errors)] };

  const warnings = production
    ? OPTIONAL_FEATURES.flatMap(({ feature, keys }) => {
        const missing = keys.filter((key) => !source[key]);
        return missing.length > 0 ? [`${feature} is off: ${missing.join(", ")} not set`] : [];
      })
    : [];
  return { ok: true, env: result.data, warnings };
}

function validateEnv(): Env {
  const result = parseEnv(process.env);
  if (!result.ok) {
    console.error(`Cannot start: ${result.errors.length} environment variable(s) need attention`);
    for (const error of result.errors) console.error(`  ${error}`);
    process.exit(1);
  }
  for (const warning of result.warnings) console.warn(`[env] ${warning}`);
  return result.env;
}

export const env = validateEnv();
