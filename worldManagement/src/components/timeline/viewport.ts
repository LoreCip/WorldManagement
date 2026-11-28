import { TimelineEventListItem } from "../../types/timeline";

/** Cosa mostra la timeline: il valore al centro e lo zoom (pixel per giorno). */
export interface TimelineViewport {
  center: number;
  pixelsPerDay: number;
}

const MIN_PIXELS_PER_DAY = 0.00002;
const MAX_PIXELS_PER_DAY = 40;

export const clampZoom = (p: number) =>
  Math.min(MAX_PIXELS_PER_DAY, Math.max(MIN_PIXELS_PER_DAY, p));

/** Viewport che inquadra tutti gli eventi (con un po' di margine), o null se non ce ne sono. */
export function fitEvents(events: TimelineEventListItem[], width: number): TimelineViewport | null {
  if (events.length === 0) return null;
  const values = events.flatMap((e) => [e.time_value, e.end_time_value ?? e.time_value]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min) * 1.3;
  return { center: (min + max) / 2, pixelsPerDay: clampZoom(width / span) };
}
