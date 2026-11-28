import { describe, expect, it } from "vitest";
import {
  DEFAULT_CALENDAR,
  computeNiceTicks,
  monthName,
  monthsPerYear,
  timeInputToValue,
  valueToTimeInput,
} from "./timeConversion";

describe("timeConversion", () => {
  it("round-trips year/month/day through timeInputToValue and valueToTimeInput", () => {
    const input = { year: 12, month: 3, day: 15 };
    const value = timeInputToValue(input, DEFAULT_CALENDAR);
    expect(valueToTimeInput(value, DEFAULT_CALENDAR)).toEqual(input);
  });

  it("defaults null month/day to the first month/day", () => {
    expect(timeInputToValue({ year: 1, month: null, day: null }, DEFAULT_CALENDAR)).toBe(
      timeInputToValue({ year: 1, month: 1, day: 1 }, DEFAULT_CALENDAR),
    );
  });

  it("supports calendars whose months don't divide the year", () => {
    // 13 mesi da 28 giorni + 1 giorno: l'ultimo mese e corto.
    const cal = { daysPerMonth: 28, daysPerYear: 365, monthNames: ["Primo"] };
    expect(monthsPerYear(cal)).toBe(14);
    const last = { year: -3, month: 14, day: 1 };
    expect(valueToTimeInput(timeInputToValue(last, cal), cal)).toEqual(last);
    expect(monthName(1, cal)).toBe("Primo");
    expect(monthName(2, cal)).toBe("2");
  });

  it("places year ticks on whole years of the calendar", () => {
    const cal = { ...DEFAULT_CALENDAR, daysPerYear: 400, daysPerMonth: 40 };
    const ticks = computeNiceTicks([[0, 4000]], 4000, 900, cal);
    expect(ticks.length).toBeGreaterThan(1);
    for (const tick of ticks) expect(tick.value % 400).toBe(0);
  });
});
