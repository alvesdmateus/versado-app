/**
 * The calendar day ("2026-12-16") a moment falls on where the learner is, so an evening session in
 * São Paulo is not filed under tomorrow. An unknown or missing time zone counts in UTC.
 */
export function localDay(timeZone: string | undefined): (date: Date) => string {
  let format: Intl.DateTimeFormat;
  try {
    format = dayFormat(timeZone ?? "UTC");
  } catch {
    format = dayFormat("UTC");
  }
  return (date) => {
    const part = Object.fromEntries(format.formatToParts(date).map((p) => [p.type, p.value]));
    return `${part.year}-${part.month}-${part.day}`;
  };
}

const dayFormat = (timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });

/** The last `count` days up to and including `today`, oldest first. */
export function lastDays(today: string, count: number): string[] {
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) =>
    new Date(end - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10)
  );
}
