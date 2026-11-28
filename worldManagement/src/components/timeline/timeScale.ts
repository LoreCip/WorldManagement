import { TimelineEventListItem } from "../../types/timeline";

/** Cosa mostra la timeline: il valore (giorni reali) al centro e lo zoom. */
export interface TimelineViewport {
  center: number;
  pixelsPerDay: number;
}

/** Tratto vuoto tra due date, disegnato compresso ("asse spezzato"). */
export interface Gap {
  start: number;
  end: number;
}

const MIN_PIXELS_PER_DAY = 0.00002;
const MAX_PIXELS_PER_DAY = 40;
// Un vuoto diventa un'interruzione se occupa più di questa frazione dell'intera storia.
const GAP_MIN_FRACTION = 0.2;
/** Larghezza a schermo di un'interruzione, a qualunque zoom. */
export const GAP_PX = 72;

export const clampZoom = (p: number) =>
  Math.min(MAX_PIXELS_PER_DAY, Math.max(MIN_PIXELS_PER_DAY, p));

/** Vuoti lunghi tra le date date (inizi/fine eventi, ere, oggi). Le barre possono
 *  attraversarli: contano solo i loro estremi. */
export function findGaps(values: number[]): Gap[] {
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  const span = sorted[sorted.length - 1] - sorted[0];
  const gaps: Gap[] = [];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] > span * GAP_MIN_FRACTION) {
      gaps.push({ start: sorted[i - 1], end: sorted[i] });
    }
  }
  // Senza nulla da mostrare fuori dai vuoti (es. due soli eventi) non si spezza niente.
  const content = span - gaps.reduce((sum, g) => sum + g.end - g.start, 0);
  return content > 0 ? gaps : [];
}

/** Mappatura giorni ↔ pixel con i vuoti compressi a `gapPx`. Fuori dai vuoti la
 *  scala è quella reale (pixelsPerDay); un vuoto già più stretto di gapPx resta com'è. */
export function makeScale(
  gaps: Gap[],
  { center, pixelsPerDay }: TimelineViewport,
  width: number,
  gapPx = GAP_PX,
) {
  const active = gaps.filter((g) => (g.end - g.start) * pixelsPerDay > gapPx);
  const compressed = gapPx / pixelsPerDay; // giorni "compressi" occupati da un vuoto

  // Giorni reali → giorni compressi (asse continuo, pendenza 1 fuori dai vuoti).
  const warp = (v: number) => {
    let shift = 0;
    for (const g of active) {
      if (v <= g.start) break;
      const len = g.end - g.start;
      if (v < g.end) return v - shift - (v - g.start) * (1 - compressed / len);
      shift += len - compressed;
    }
    return v - shift;
  };

  const unwarp = (u: number) => {
    let shift = 0;
    for (const g of active) {
      const start = g.start - shift;
      if (u <= start) break;
      const len = g.end - g.start;
      if (u < start + compressed) return g.start + ((u - start) * len) / compressed;
      shift += len - compressed;
    }
    return u + shift;
  };

  const centerU = warp(center);
  const valueToX = (v: number) => width / 2 + (warp(v) - centerU) * pixelsPerDay;
  const xToValue = (x: number) => unwarp(centerU + (x - width / 2) / pixelsPerDay);

  /** Tratti visibili non compressi, [da, a] in giorni reali (per le tacche). */
  const segments = () => {
    const min = xToValue(0);
    const max = xToValue(width);
    const result: [number, number][] = [];
    let from = min;
    for (const g of active) {
      if (g.end <= from) continue;
      if (g.start >= max) break;
      if (g.start > from) result.push([from, g.start]);
      from = g.end;
    }
    if (from < max) result.push([from, max]);
    return result;
  };

  /** Viewport spostato di dx pixel rispetto a `from` (stesso zoom di questa scala). */
  const panFrom = (from: number, dx: number): TimelineViewport => ({
    center: unwarp(warp(from) - dx / pixelsPerDay),
    pixelsPerDay,
  });

  return { gaps: active, valueToX, xToValue, warp, unwarp, segments, panFrom };
}

/** Zoom che tiene fermo il valore sotto il punto x. */
export function zoomAt(
  gaps: Gap[],
  viewport: TimelineViewport,
  width: number,
  x: number,
  factor: number,
): TimelineViewport {
  const valueAtX = makeScale(gaps, viewport, width).xToValue(x);
  const pixelsPerDay = clampZoom(viewport.pixelsPerDay * factor);
  const next = makeScale(gaps, { center: valueAtX, pixelsPerDay }, width);
  return next.panFrom(valueAtX, x - width / 2);
}

/** Viewport che inquadra tutti gli eventi (con un po' di margine), o null se non ce ne sono. */
export function fitEvents(
  events: TimelineEventListItem[],
  gaps: Gap[],
  width: number,
  gapPx = GAP_PX,
): TimelineViewport | null {
  if (events.length === 0) return null;
  const values = events.flatMap((e) => [e.time_value, e.end_time_value ?? e.time_value]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const inside = gaps.filter((g) => g.start >= min && g.end <= max);
  // Larghezza utile = schermo meno margine e interruzioni, divisa sui giorni non compressi.
  const gapDays = inside.reduce((sum, g) => sum + g.end - g.start, 0);
  const usable = width / 1.3 - inside.length * gapPx;
  const pixelsPerDay = clampZoom(
    inside.length > 0 && usable > 0
      ? usable / Math.max(1, max - min - gapDays)
      : width / (Math.max(1, max - min) * 1.3),
  );
  const scale = makeScale(gaps, { center: 0, pixelsPerDay }, width, gapPx);
  return { center: scale.unwarp((scale.warp(min) + scale.warp(max)) / 2), pixelsPerDay };
}
