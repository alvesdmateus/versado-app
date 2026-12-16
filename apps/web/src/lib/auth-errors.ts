import type { TFunction } from "i18next";
import { ApiError } from "./api-client";

const CODE_KEYS: Record<string, string> = {
  INVALID_CREDENTIALS: "errors.invalidCredentials",
  OAUTH_ONLY_ACCOUNT: "errors.googleOnlyAccount",
  ACCOUNT_LOCKED: "errors.accountLocked",
  EMAIL_EXISTS: "errors.emailExists",
  TURNSTILE_REQUIRED: "errors.captcha",
  TURNSTILE_FAILED: "errors.captcha",
};

/** What went wrong on an account screen, in the learner's language. `t` uses the "auth" namespace. */
export function authErrorMessage(t: TFunction<"auth">, err: unknown): string {
  const translate = t as unknown as (key: string) => string;
  if (!(err instanceof ApiError)) return translate("errors.generic");
  const byCode = err.code && CODE_KEYS[err.code];
  if (byCode) return translate(byCode);
  if (err.status === 0) return translate("errors.network");
  if (err.status === 429) return translate("errors.tooManyRequests");
  return translate("errors.generic");
}
