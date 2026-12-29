import { describe, expect, it } from "bun:test";
import { formatDueDate, relativeDay } from "./due-date";

const now = new Date(2026, 11, 15, 22, 0);
const at = (...d: [number, number, number, number, number]) => new Date(...d).toISOString();

describe("formatDueDate", () => {
  it("names today and tomorrow with the hour, by calendar day", () => {
    expect(formatDueDate(at(2026, 11, 15, 23, 30), "en", now)).toMatch(/^today, 11:30\sPM$/);
    // Under 24 hours away, but already the next day.
    expect(formatDueDate(at(2026, 11, 16, 9, 5), "en", now)).toMatch(/^tomorrow, 9:05\sAM$/);
    expect(formatDueDate(at(2026, 11, 16, 14, 30), "pt", now)).toBe("amanhã, 14:30");
    expect(formatDueDate(at(2026, 11, 16, 14, 30), "de", now)).toBe("morgen, 14:30");
  });

  it("gives the day once the hour stops mattering, with the year only when it changes", () => {
    expect(formatDueDate(at(2026, 11, 23, 9, 0), "en", now)).toBe("Wednesday, December 23");
    expect(formatDueDate(at(2026, 11, 23, 9, 0), "es", now)).toBe("miércoles, 23 de diciembre");
    expect(formatDueDate(at(2027, 0, 4, 9, 0), "en", now)).toBe("Monday, January 4, 2027");
  });
});

it("names a day by the calendar, not by hours", () => {
  const now = new Date(2026, 11, 15, 9, 0);
  const on = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
  expect(relativeDay(on(14, 23), "en", now)).toBe("yesterday");
  expect(relativeDay(on(15, 0), "en", now)).toBe("today");
  expect(relativeDay(on(11, 8), "de", now)).toBe("vor 4 Tagen");
  expect(relativeDay(on(16, 23), "pt", now)).toBe("amanhã");
});
