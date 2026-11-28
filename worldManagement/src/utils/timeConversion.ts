import { TimeInput, TimePrecision } from "../types/timeline";

// Calendario convenzionale semplificato: mesi di lunghezza fissa.
// Non rappresenta un vero calendario reale, serve solo a dare un ordinamento
// coerente e uno "spazio" prevedibile fra le date sull'asse.
export interface CalendarConfig {
  daysPerMonth: number;
  daysPerYear: number;
  /** Nomi dei mesi, in ordine; i mesi senza nome mostrano il numero. */
  monthNames: string[];
}

const MONTH_NAMES = [
  "Nevaio",
  "Gelo",
  "Disgelo",
  "Germoglio",
  "Fioritura",
  "Sole Alto",
  "Mietitura",
  "Bracia",
  "Foglia Caduta",
  "Nebbia",
  "Brina",
  "Notte Lunga",
];

export const DEFAULT_CALENDAR: CalendarConfig = {
  daysPerMonth: 30,
  daysPerYear: 360,
  monthNames: MONTH_NAMES,
};

/** Mesi in un anno: l'ultimo può essere più corto se i giorni non si dividono esatti. */
export const monthsPerYear = (calendar: CalendarConfig) =>
  Math.ceil(calendar.daysPerYear / calendar.daysPerMonth);

export function monthName(m: number, calendar: CalendarConfig): string {
  return calendar.monthNames[m - 1] || String(m);
}

export function timeInputToValue(input: TimeInput, calendar: CalendarConfig): number {
  const { daysPerMonth, daysPerYear } = calendar;
  const month = input.month ?? 1;
  const day = input.day ?? 1;
  return input.year * daysPerYear + (month - 1) * daysPerMonth + (day - 1);
}

export function valueToTimeInput(value: number, calendar: CalendarConfig): TimeInput {
  const { daysPerMonth, daysPerYear } = calendar;
  const year = Math.floor(value / daysPerYear);
  const rem = value - year * daysPerYear;
  const month = Math.floor(rem / daysPerMonth) + 1;
  const day = (rem % daysPerMonth) + 1;
  return { year, month, day };
}

export function formatTimeValue(
  value: number,
  precision: TimePrecision,
  calendar: CalendarConfig,
): string {
  const { year, month, day } = valueToTimeInput(value, calendar);
  if (precision === "year") return `Anno ${year}`;
  if (precision === "month") return `${monthName(month ?? 1, calendar)}, Anno ${year}`;
  return `${day} ${monthName(month ?? 1, calendar)}, Anno ${year}`;
}

// --- Nice ticks ---
// Intervalli "puliti" in giorni (unità interna dell'asse), multipli di mese e anno.
const tickSteps = ({ daysPerMonth: m, daysPerYear: y }: CalendarConfig) => [
  1,
  5,
  10,
  ...[1, 3, 6].map((k) => k * m).filter((d) => d > 10 && d < y),
  ...[1, 5, 10, 25, 50, 100, 250, 500, 1000, 5000, 10000, 50000].map((k) => k * y),
];

export interface TickInfo {
  value: number;
  label: string;
}

/** Tacche "pulite" sui tratti visibili dell'asse (in giorni reali). Il passo e unico,
 *  scelto su quanti giorni stanno in `pixelWidth` (fuori dai vuoti la scala e reale). */
export function computeNiceTicks(
  segments: [number, number][],
  visibleDays: number,
  pixelWidth: number,
  calendar: CalendarConfig,
  minPixelsBetweenTicks = 90,
): TickInfo[] {
  const range = Math.max(1, visibleDays);
  const maxTicks = Math.max(2, Math.floor(pixelWidth / minPixelsBetweenTicks));

  const steps = tickSteps(calendar);
  let step = steps[steps.length - 1];
  for (const candidate of steps) {
    if (range / candidate <= maxTicks) {
      step = candidate;
      break;
    }
  }

  const ticks: TickInfo[] = [];
  for (const [min, max] of segments) {
    for (let v = Math.ceil(min / step) * step; v <= max; v += step) {
      ticks.push({ value: v, label: tickLabel(v, step, calendar) });
    }
  }
  return ticks;
}

function tickLabel(value: number, step: number, calendar: CalendarConfig): string {
  const { year, month, day } = valueToTimeInput(value, calendar);
  if (step < calendar.daysPerMonth) return `${day} ${monthName(month ?? 1, calendar)} ${year}`;
  if (step < calendar.daysPerYear) return `${monthName(month ?? 1, calendar)} ${year}`;
  if (step < calendar.daysPerYear * 1000) return `${year}`;
  return `${Math.round(year / 1000)} mila`;
}

export function formatDuration(
  start: number,
  end: number,
  precision: TimePrecision,
  calendar: CalendarConfig,
): string {
  const days = end - start;
  if (days <= 0) return formatTimeValue(start, precision, calendar);
  if (days < calendar.daysPerMonth) return `${days} giorni`;
  if (days < calendar.daysPerYear) return `${Math.round(days / calendar.daysPerMonth)} mesi`;
  const years = Math.round(days / calendar.daysPerYear);
  return years === 1 ? "1 anno" : `${years} anni`;
}
