import { describe, expect, it } from "vitest";
import { GAP_PX, findGaps, fitEvents, makeScale, zoomAt } from "./timeScale";
import { TimelineEventListItem } from "../../types/timeline";

// Date (in giorni) del mondo reale dell'utente: due blocchi separati da ~1435 anni.
const VALUES = [
  -43200, -28800, -28080, -20880, -27000, -21600, 540000, -20880, -19800, -7200, -1800, -720, 0,
  1800, 518400, 524880, 529200, 536400, 538200, 540000,
];
const event = (time_value: number) => ({ time_value }) as TimelineEventListItem;

describe("findGaps", () => {
  it("trova solo il vuoto lungo", () => {
    expect(findGaps(VALUES)).toEqual([{ start: 1800, end: 518400 }]);
  });

  it("non spezza un asse senza contenuto fuori dal vuoto", () => {
    expect(findGaps([0, 1000])).toEqual([]);
  });
});

describe("makeScale", () => {
  const gaps = findGaps(VALUES);

  it("xToValue inverte valueToX, anche dentro il vuoto", () => {
    const s = makeScale(gaps, { center: 0, pixelsPerDay: 0.01 }, 1000);
    for (const v of [-43200, 0, 1800, 200000, 518400, 540000]) {
      expect(s.xToValue(s.valueToX(v))).toBeCloseTo(v, 3);
    }
  });

  it("il vuoto occupa GAP_PX a ogni zoom in cui è compresso", () => {
    for (const pixelsPerDay of [0.001, 0.01, 1]) {
      const s = makeScale(gaps, { center: 0, pixelsPerDay }, 1000);
      expect(s.valueToX(518400) - s.valueToX(1800)).toBeCloseTo(GAP_PX, 6);
    }
  });

  it("le tacche saltano il vuoto", () => {
    const s = makeScale(gaps, { center: 1800, pixelsPerDay: 0.01 }, 1000);
    const segs = s.segments();
    expect(segs).toHaveLength(2);
    expect(segs[0][1]).toBe(1800);
    expect(segs[1][0]).toBe(518400);
  });
});

describe("zoomAt", () => {
  it("tiene fermo il valore sotto il mouse, anche attraverso il vuoto", () => {
    const gaps = findGaps(VALUES);
    const before = { center: 0, pixelsPerDay: 0.005 };
    const x = 900;
    const value = makeScale(gaps, before, 1000).xToValue(x);
    const after = zoomAt(gaps, before, 1000, x, 1.15);
    expect(makeScale(gaps, after, 1000).valueToX(value)).toBeCloseTo(x, 6);
  });
});

describe("fitEvents", () => {
  it("inquadra tutto nel ~77% centrale dello schermo", () => {
    const gaps = findGaps(VALUES);
    const vp = fitEvents(VALUES.map(event), gaps, 1300)!;
    const s = makeScale(gaps, vp, 1300);
    expect(s.valueToX(-43200)).toBeCloseTo(150, 0);
    expect(s.valueToX(540000)).toBeCloseTo(1150, 0);
  });
});
