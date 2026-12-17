import type { Price } from "./billing-api";

export interface FluentPlan extends Price {
  period: "monthly" | "quarterly" | "yearly";
  months: number;
  /** Whole percent saved against paying monthly, 0 when there is nothing to compare or save. */
  savings: number;
}

const PERIODS = [
  { period: "monthly", months: 1 },
  { period: "quarterly", months: 3 },
  { period: "yearly", months: 12 },
] as const;

function monthsOf({ recurring }: Price): number {
  return recurring ? recurring.intervalCount * (recurring.interval === "year" ? 12 : 1) : 0;
}

/**
 * The plans to offer, shortest first and all in one currency: that of the plan the learner already
 * picked, else the local one, else dollars, else whatever is sold.
 */
export function getFluentPlans(prices: Price[], currency: string, pickedId?: string | null): FluentPlan[] {
  const picked = prices.find((price) => price.id === pickedId);
  const available = new Set(prices.map((price) => price.currency));
  const shown =
    picked?.currency ?? [currency, "usd"].find((candidate) => available.has(candidate)) ?? prices[0]?.currency;
  const pool = prices.filter((price) => price.currency === shown);
  const monthly = pool.find((price) => monthsOf(price) === 1);

  return PERIODS.flatMap(({ period, months }) => {
    const price =
      picked && monthsOf(picked) === months ? picked : pool.find((candidate) => monthsOf(candidate) === months);
    if (!price) return [];
    const full = (monthly?.unitAmount ?? 0) * months;
    const savings = full > 0 ? Math.max(0, Math.floor((100 * (full - price.unitAmount)) / full)) : 0;
    return [{ ...price, period, months, savings }];
  });
}
