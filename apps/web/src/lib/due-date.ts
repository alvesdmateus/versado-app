const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "yesterday", "3 days ago", "tomorrow": the day something happened or will, by the learner's own calendar. */
export function relativeDay(iso: string, locale: string, now = new Date()): string {
  const days = Math.round((startOfDay(new Date(iso)) - startOfDay(now)) / 86_400_000);
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
}

/**
 * When a check comes back, in the learner's own time and language: "tomorrow, 14:30" while the hour
 * matters, then just the day ("Tuesday, December 23"). Reads after a colon, so no grammar is needed.
 */
export function formatDueDate(iso: string, locale: string, now = new Date()): string {
  const due = new Date(iso);
  const days = Math.round((startOfDay(due) - startOfDay(now)) / 86_400_000);
  if (days <= 1) {
    const day = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
    const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(due);
    return `${day}, ${time}`;
  }
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(due.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  }).format(due);
}
