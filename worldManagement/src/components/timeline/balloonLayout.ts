// Dimensioni condivise fra TimelineCanvas (che calcola la posizione clampata
// del balloon rispetto ai bordi della finestra) e TimelineEventBalloon (che
// le usa per il proprio box). Erano due costanti duplicate con un commento
// "deve combaciare" — un cambiamento in un file senza l'altro rompeva
// silenziosamente il posizionamento vicino ai bordi della finestra.
export const BALLOON_WIDTH = 340;
export const BALLOON_MAX_HEIGHT = 480;
export const BALLOON_GAP = 14; // distanza fra il marker e il balloon
export const SCREEN_MARGIN = 16; // margine minimo dai bordi della finestra

export interface SelectedAnchor {
  x: number; // coordinate locali all'area della timeline
  y: number;
  side: "above" | "below";
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

// Sceglie il lato (sopra/sotto) con piu spazio se quello preferito non basta,
// e tiene il balloon dentro l'area width x height.
export function placeBalloon(
  x: number,
  y: number,
  preferredSide: "above" | "below",
  width: number,
  height: number,
): SelectedAnchor {
  const top = SCREEN_MARGIN;
  const bottom = height - SCREEN_MARGIN;
  const spaceAbove = y - top;
  const spaceBelow = bottom - y;

  let side = preferredSide;
  if (side === "above" && spaceAbove < BALLOON_MAX_HEIGHT && spaceBelow > spaceAbove)
    side = "below";
  else if (side === "below" && spaceBelow < BALLOON_MAX_HEIGHT && spaceAbove > spaceBelow)
    side = "above";

  return {
    x: clamp(x, BALLOON_WIDTH / 2 + SCREEN_MARGIN, width - BALLOON_WIDTH / 2 - SCREEN_MARGIN),
    y:
      side === "above"
        ? clamp(y, top + BALLOON_MAX_HEIGHT, bottom)
        : clamp(y, top, bottom - BALLOON_MAX_HEIGHT),
    side,
  };
}
