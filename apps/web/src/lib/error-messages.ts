import type { TFunction } from "i18next";
import { ApiError } from "./api-client";
import { isTwaSession } from "./twa";

export interface ErrorInfo {
  title: string;
  description: string;
  errorCode: string;
}

const CODE_KEY_MAP: Record<string, string> = {
  AI_LIMIT_REACHED: "codes.aiLimitReached",
  TIER_LIMIT: "codes.tierLimit",
  REVIEW_LIMIT_REACHED: "codes.reviewLimitReached",
  DECK_LIMIT_REACHED: "codes.deckLimitReached",
  CARD_LIMIT_REACHED: "codes.cardLimitReached",
  ACCOUNT_LOCKED: "codes.accountLocked",
  AI_SERVICE_UNAVAILABLE: "codes.aiServiceUnavailable",
  AI_RATE_LIMITED: "codes.aiRateLimited",
};

export type LimitKind = "ai" | "review" | "deck" | "card" | "exam" | "generic";

/**
 * Plan limits, whose usual copy (ours and the API's) offers an upgrade. In the Android app they use the
 * neutral `errors:limits.*` copy instead.
 */
const LIMIT_KIND_MAP: Record<string, LimitKind> = {
  AI_LIMIT_REACHED: "ai",
  REVIEW_LIMIT_REACHED: "review",
  DECK_LIMIT_REACHED: "deck",
  CARD_LIMIT_REACHED: "card",
  EXAM_LIMIT_REACHED: "exam",
  TRACK_CARD_LIMIT_REACHED: "generic",
  TIER_LIMIT: "generic",
  FLUENT_REQUIRED: "generic",
};

function getNeutralLimit(code?: string): LimitKind | undefined {
  return code && isTwaSession() ? LIMIT_KIND_MAP[code] : undefined;
}

const STATUS_KEY_MAP: Record<number, string> = {
  0: "statuses.network",
  401: "statuses.unauthorized",
  403: "statuses.forbidden",
  429: "statuses.tooManyRequests",
  500: "statuses.serverError",
  503: "statuses.serviceUnavailable",
};

function buildErrorCode(status: number, code?: string): string {
  if (status === 0) return "ERROR: NETWORK_FAILURE";
  return code ? `ERROR: ${status}_${code}` : `ERROR: ${status}`;
}

export function getErrorInfo(
  t: TFunction,
  status: number,
  code?: string,
  _message?: string
): ErrorInfo {
  const errorCode = buildErrorCode(status, code);

  const limit = getNeutralLimit(code);
  if (limit) {
    return {
      title: t(`limits.${limit}.title`),
      description: t(`limits.${limit}.description`),
      errorCode,
    };
  }

  // Check code-specific mapping first
  if (code && CODE_KEY_MAP[code]) {
    const key = CODE_KEY_MAP[code];
    return { title: t(`${key}.title`), description: t(`${key}.description`), errorCode };
  }

  // Fall back to status-based mapping
  const statusKey = STATUS_KEY_MAP[status];
  if (statusKey) {
    return { title: t(`${statusKey}.title`), description: t(`${statusKey}.description`), errorCode };
  }

  // Generic fallback
  return { title: t("default.title"), description: t("default.description"), errorCode };
}

/** Text for errors shown inside a form or dialog, where the API's own message is displayed. */
export function getInlineErrorMessage(t: TFunction, error: unknown, fallback: string): string {
  const limit = error instanceof ApiError ? getNeutralLimit(error.code) : undefined;
  if (limit) return t(`errors:limits.${limit}.description`);
  return error instanceof Error ? error.message : fallback;
}

export function getErrorInfoFromError(t: TFunction, error: unknown): ErrorInfo {
  if (error instanceof ApiError) {
    return getErrorInfo(t, error.status, error.code, error.message);
  }
  return { title: t("default.title"), description: t("default.description"), errorCode: "ERROR: UNKNOWN" };
}
