import React, { useRef, useState, useMemo } from "react";
import { TimelineEventListItem, TimelineEra } from "../../types/timeline";
import { computeNiceTicks, formatTimeValue, formatDuration } from "../../utils/timeConversion";
import { colors, fonts, radii } from "../theme/theme";
import { useLocalization } from "../../context/LocalizationContext";
import { useCalendar } from "../../context/SettingsContext";
import { SCREEN_MARGIN, SelectedAnchor, placeBalloon } from "./balloonLayout";
import { Gap, TimelineViewport, makeScale, zoomAt } from "./timeScale";

interface TimelineCanvasProps {
  events: TimelineEventListItem[];
  eras?: TimelineEra[];
  /** Vuoti lunghi disegnati compressi (asse spezzato). */
  gaps: Gap[];
  todayValue?: number | null;
  selectedId?: string | null;
  onSelectEvent: (id: string) => void;
  /** x/y del click, in coordinate locali al canvas. */
  onCreateEvent: (timeValue: number, x: number, y: number) => void;
  viewport: TimelineViewport;
  onViewportChange: (viewport: TimelineViewport) => void;
  width: number;
  height: number;
  /** Dove aprire il balloon di un evento nuovo (non ancora sulla timeline). */
  newEventPoint?: { x: number; y: number } | null;
  /** Disegna il balloon nella posizione calcolata; il canvas lo mette sopra di se. */
  renderBalloon?: (anchor: SelectedAnchor) => React.ReactNode;
}

const LABEL_FONT = 14;
const LABEL_MAX_CHARS = 34;
const MARKER_R = 7;

const POINT_LANE_STEP = 44;
// Sotto l'asse prima ci sono anni e interruzioni, poi la prima corsia.
const POINT_LANE_BASE = 62;
const POINT_LABEL_GAP_PX = 12;
// Eventi che non trovano corsia e distano meno di cosi finiscono nello stesso "+N".
const OVERFLOW_MERGE_PX = 40;

const BAR_HEIGHT = 16;
const BAR_LANE_STEP = 48;
const BAR_LANE_BASE = 28;
const BAR_MIN_GAP_PX = 6;

const LABEL_EDGE_MARGIN = 60;

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

interface Cluster {
  x: number;
  items: TimelineEventListItem[];
}

const ERA_FONT = 13;

// Larghezza reale di un testo nel font dato; stima grossolana dove non c'e un
// canvas (test). Senza cache: col font non ancora caricato darebbe valori vecchi.
const measureCtx =
  typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
function textWidth(
  text: string,
  fontSize: number,
  fontWeight = 500,
  family: string = fonts.display,
) {
  if (!measureCtx) return text.length * fontSize * 0.56;
  measureCtx.font = `${fontWeight} ${fontSize}px ${family}`;
  return measureCtx.measureText(text).width;
}

// Accorcia il testo con "…" finche sta in maxWidth; null se non ne resta abbastanza.
function fitText(
  text: string,
  maxWidth: number,
  fontSize: number,
  fontWeight: number,
  family: string,
) {
  if (textWidth(text, fontSize, fontWeight, family) <= maxWidth) return text;
  let cut = text;
  while (cut.length > 3 && textWidth(cut + "…", fontSize, fontWeight, family) > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return cut.length > 3 ? cut.trimEnd() + "…" : null;
}

const eventLabel = (ev: TimelineEventListItem, maxLen = LABEL_MAX_CHARS) =>
  `${ev.category_icon ? ev.category_icon + " " : ""}${
    ev.title.length > maxLen ? ev.title.slice(0, maxLen - 2) + "…" : ev.title
  }`;

// Geometria di una barra con durata: le barre stanno SOPRA l'asse, una corsia
// per lane; l'etichetta e centrata sulla porzione visibile della barra.
function barGeometry(x1: number, x2: number, lane: number, axisY: number, width: number) {
  const barBottom = axisY - BAR_LANE_BASE - lane * BAR_LANE_STEP;
  const visibleX1 = Math.max(x1, LABEL_EDGE_MARGIN);
  const visibleX2 = Math.min(x2, width - LABEL_EDGE_MARGIN);
  const labelX = visibleX2 > visibleX1 ? (visibleX1 + visibleX2) / 2 : (x1 + x2) / 2;
  return { barBottom, barTop: barBottom - BAR_HEIGHT, labelX };
}

interface PlacedPoint {
  event: TimelineEventListItem;
  x: number;
  lane: number;
}

// Eventi puntuali in corsie sotto l'asse: ognuno va nella prima corsia in cui la
// sua etichetta non tocca quella precedente. Chi non trova posto finisce in un "+N".
function layoutPoints(
  events: TimelineEventListItem[],
  valueToX: (v: number) => number,
  laneCount: number,
) {
  const laneEnd: number[] = Array(laneCount).fill(-Infinity);
  const placed: PlacedPoint[] = [];
  const overflow: Cluster[] = [];
  for (const event of [...events].sort((a, b) => a.time_value - b.time_value)) {
    const x = valueToX(event.time_value);
    const lane = laneEnd.findIndex((end) => end + POINT_LABEL_GAP_PX <= x);
    if (lane !== -1) {
      // Misurata in grassetto: l'etichetta selezionata non deve invadere la successiva.
      laneEnd[lane] = x + MARKER_R * 2 + textWidth(eventLabel(event), LABEL_FONT, 700) + 12;
      placed.push({ event, x, lane });
      continue;
    }
    const last = overflow[overflow.length - 1];
    if (last && x - last.x < OVERFLOW_MERGE_PX) last.items.push(event);
    else overflow.push({ x, items: [event] });
  }
  return { placed, overflow };
}

interface LanedBar {
  event: TimelineEventListItem;
  x1: number;
  x2: number;
  lane: number;
}

const TextChip: React.FC<{
  x: number;
  y: number;
  text: string;
  color: string;
  fontWeight: number;
  fontSize?: number;
  anchor?: "middle" | "start";
}> = ({ x, y, text, color, fontWeight, fontSize = LABEL_FONT, anchor = "middle" }) => {
  const approxWidth = textWidth(text, fontSize, fontWeight) + 12;
  const rectX = anchor === "middle" ? x - approxWidth / 2 : x - 4;
  return (
    <g>
      <rect
        x={rectX}
        y={y - fontSize - 2}
        width={approxWidth}
        height={fontSize + 6}
        rx={4}
        fill={colors.bgVoid}
        opacity={0.9}
      />
      <text
        x={x}
        y={y}
        fill={color}
        fontSize={fontSize}
        fontWeight={fontWeight}
        fontFamily={fonts.display}
        textAnchor={anchor}
      >
        {text}
      </text>
    </g>
  );
};

export const TimelineCanvas: React.FC<TimelineCanvasProps> = ({
  events,
  eras,
  gaps,
  todayValue,
  selectedId,
  onSelectEvent,
  onCreateEvent,
  viewport,
  onViewportChange,
  width,
  height,
  newEventPoint,
  renderBalloon,
}) => {
  const { t } = useLocalization();
  const calendar = useCalendar();

  const containerRef = useRef<HTMLDivElement>(null);
  const { center: centerValue, pixelsPerDay } = viewport;
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [openOverflow, setOpenOverflow] = useState<Cluster | null>(null);

  const dragStartX = useRef(0);
  const dragStartCenter = useRef(0);
  const didDrag = useRef(false);

  const scale = useMemo(() => makeScale(gaps, viewport, width), [gaps, viewport, width]);
  const { valueToX, xToValue } = scale;

  // Tacche solo sui tratti non compressi; il passo dipende dallo zoom reale.
  const ticks = useMemo(
    () => computeNiceTicks(scale.segments(), width / pixelsPerDay, width, calendar),
    [scale, width, pixelsPerDay, calendar],
  );

  const pointEvents = useMemo(() => events.filter((e) => !e.end_time_value), [events]);
  const barEvents = useMemo(() => events.filter((e) => !!e.end_time_value), [events]);

  const lanedBars = useMemo<LanedBar[]>(() => {
    const sorted = [...barEvents].sort((a, b) => a.time_value - b.time_value);
    const laneEndX: number[] = [];
    const result: LanedBar[] = [];

    for (const ev of sorted) {
      const x1 = valueToX(ev.time_value);
      const x2 = valueToX(ev.end_time_value!);
      let lane = laneEndX.findIndex((endX) => endX + BAR_MIN_GAP_PX <= x1);
      if (lane === -1) {
        lane = laneEndX.length;
        laneEndX.push(x2);
      } else {
        laneEndX[lane] = x2;
      }
      result.push({ event: ev, x1, x2, lane });
    }
    return result;
  }, [barEvents, valueToX]);

  // L'asse sta appena sotto le corsie delle barre: il resto dell'altezza va agli eventi puntuali.
  const barLaneCount = lanedBars.reduce((max, b) => Math.max(max, b.lane + 1), 0);
  const axisY = clamp(BAR_LANE_BASE + barLaneCount * BAR_LANE_STEP + 40, 120, height / 2);
  const laneY = (lane: number) => axisY + POINT_LANE_BASE + lane * POINT_LANE_STEP;
  // Una corsia resta per i "+N"; 40px in fondo per la nota.
  const laneCount = Math.max(
    1,
    Math.floor((height - 40 - axisY - POINT_LANE_BASE) / POINT_LANE_STEP),
  );

  const stem = (x: number, markerY: number, isSelected = false) => (
    <line
      x1={x}
      y1={axisY}
      x2={x}
      y2={markerY}
      stroke={isSelected ? colors.gold : `${colors.gold}55`}
      strokeWidth={isSelected ? 2 : 1.2}
    />
  );

  const { placed, overflow } = useMemo(
    () => layoutPoints(pointEvents, valueToX, laneCount),
    [pointEvents, valueToX, laneCount],
  );

  // Titoli delle ere: accorciati alla larghezza visibile dell'era e, se si
  // sovrappongono (ere annidate o vicine), spostati su una riga sotto.
  const eraLabels = useMemo(() => {
    const laneEnd: number[] = [];
    const labels = new Map<string, { text: string; x: number; y: number }>();
    for (const era of [...(eras ?? [])].sort((a, b) => a.start_value - b.start_value)) {
      const x1 = Math.max(0, valueToX(era.start_value));
      const x2 = Math.min(width, valueToX(era.end_value));
      const text = fitText(era.label.toUpperCase(), x2 - x1 - 12, ERA_FONT, 600, fonts.body);
      if (!text || x2 < 0 || x1 > width) continue;
      const w = textWidth(text, ERA_FONT, 600, fonts.body);
      const x = (x1 + x2) / 2;
      let lane = laneEnd.findIndex((end) => end + 12 <= x - w / 2);
      if (lane === -1) lane = laneEnd.push(0) - 1;
      laneEnd[lane] = x + w / 2;
      labels.set(era.id, { text, x, y: 18 + lane * 17 });
    }
    return labels;
  }, [eras, valueToX, width]);

  // Posizione locale del marker selezionato (coordinate SVG), con un lato "preferito"
  // in base al tipo di elemento — usato solo come punto di partenza.
  const selectedLocalAnchor = useMemo<{
    x: number;
    y: number;
    preferredSide: "above" | "below";
  } | null>(() => {
    if (!selectedId) return null;

    const laned = lanedBars.find((b) => b.event.id === selectedId);
    if (laned) {
      const { barTop, labelX } = barGeometry(laned.x1, laned.x2, laned.lane, axisY, width);
      if (labelX < -100 || labelX > width + 100) return null;
      return { x: labelX, y: barTop, preferredSide: "above" };
    }

    // Il marker dell'evento, o il "+N" che lo contiene.
    const point = placed.find((p) => p.event.id === selectedId);
    const hidden = overflow.find((c) => c.items.some((e) => e.id === selectedId));
    const x = point?.x ?? hidden?.x;
    if (x === undefined || x < -100 || x > width + 100) return null;
    const lane = point ? point.lane : laneCount;
    return { x, y: axisY + POINT_LANE_BASE + lane * POINT_LANE_STEP, preferredSide: "below" };
  }, [selectedId, placed, overflow, lanedBars, axisY, laneCount, width]);

  const balloonAnchor = selectedLocalAnchor
    ? placeBalloon(
        selectedLocalAnchor.x,
        selectedLocalAnchor.y,
        selectedLocalAnchor.preferredSide,
        width,
        height,
      )
    : !selectedId && newEventPoint
      ? placeBalloon(newEventPoint.x, newEventPoint.y, "below", width, height)
      : null;

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    const mouseX = e.clientX - (rect?.left ?? 0);
    onViewportChange(zoomAt(gaps, viewport, width, mouseX, e.deltaY < 0 ? 1.15 : 1 / 1.15));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsPanning(true);
    didDrag.current = false;
    dragStartX.current = e.clientX;
    dragStartCenter.current = centerValue;
    setOpenOverflow(null);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPanning) return;
    const deltaX = e.clientX - dragStartX.current;
    if (Math.abs(deltaX) > 3) didDrag.current = true;
    onViewportChange(scale.panFrom(dragStartCenter.current, deltaX));
  };

  const endDrag = () => setIsPanning(false);

  // Nuovo evento solo con doppio clic sullo sfondo: il clic singolo serve a
  // scorrere/deselezionare (i marker fermano la propagazione dei loro clic).
  const handleTrackClick = (e: React.MouseEvent) => {
    if (e.detail !== 2 || didDrag.current) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    onCreateEvent(xToValue(x), x, e.clientY - rect.top);
  };

  return (
    <>
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
        onClick={handleTrackClick}
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          overflow: "hidden",
          backgroundColor: colors.bgVoid,
          cursor: isPanning ? "grabbing" : "grab",
          userSelect: "none",
        }}
      >
        <svg width={width} height={height} style={{ display: "block" }}>
          {/* Fasce/ere di sfondo — disegnate per prime, sotto a tutto il resto */}
          {(eras ?? []).map((era) => {
            const x1 = valueToX(era.start_value);
            const x2 = valueToX(era.end_value);
            if (x2 < 0 || x1 > width) return null;
            const clampedX1 = Math.max(0, x1);
            const clampedX2 = Math.min(width, x2);
            const label = eraLabels.get(era.id);

            return (
              <g key={era.id}>
                <rect
                  x={clampedX1}
                  y={0}
                  width={Math.max(0, clampedX2 - clampedX1)}
                  height={height}
                  fill={era.color}
                  opacity={0.08}
                />
                <rect x={x1} y={0} width={2} height={height} fill={era.color} opacity={0.35} />
                <rect x={x2} y={0} width={2} height={height} fill={era.color} opacity={0.35} />
                {label && (
                  <text
                    x={label.x}
                    y={label.y}
                    fill={era.color}
                    fontSize={ERA_FONT}
                    fontWeight={600}
                    fontFamily={fonts.body}
                    textAnchor="middle"
                    opacity={0.85}
                  >
                    {label.text}
                  </text>
                )}
              </g>
            );
          })}

          <line x1={0} y1={axisY} x2={width} y2={axisY} stroke={colors.border} strokeWidth={2} />

          {/* Interruzioni: i vuoti lunghi sono compressi in una banda fissa */}
          {scale.gaps.map((g) => {
            const x1 = valueToX(g.start);
            const x2 = valueToX(g.end);
            if (x2 < 0 || x1 > width) return null;
            const mid = (x1 + x2) / 2;
            const slash = (x: number) => (
              <line
                x1={x - 5}
                y1={axisY + 9}
                x2={x + 5}
                y2={axisY - 9}
                stroke={colors.textFaint}
                strokeWidth={2}
              />
            );
            return (
              <g key={g.start} pointerEvents="none">
                <rect
                  x={x1}
                  y={0}
                  width={x2 - x1}
                  height={height}
                  fill={colors.bgPanel}
                  opacity={0.55}
                />
                <rect x={mid - 9} y={axisY - 3} width={18} height={6} fill={colors.bgVoid} />
                {slash(mid - 6)}
                {slash(mid + 6)}
                <TextChip
                  x={mid}
                  y={axisY + 46}
                  text={`≈ ${formatDuration(g.start, g.end, "year", calendar)}`}
                  color={colors.textSecondary}
                  fontWeight={600}
                  fontSize={12}
                />
              </g>
            );
          })}

          {/* Marcatore "oggi della campagna" */}
          {todayValue != null &&
            (() => {
              const x = valueToX(todayValue);
              if (x < -20 || x > width + 20) return null;
              return (
                <g>
                  <line
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={height}
                    stroke={colors.crimsonBright}
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                    opacity={0.75}
                  />
                  <rect
                    x={x - 24}
                    y={height - 22}
                    width={48}
                    height={18}
                    rx={4}
                    fill={colors.crimsonBright}
                    opacity={0.9}
                  />
                  <text
                    x={x}
                    y={height - 9}
                    fill={colors.bgVoid}
                    fontSize={10}
                    fontWeight={700}
                    fontFamily={fonts.body}
                    textAnchor="middle"
                  >
                    {t("timeline.canvas.today")}
                  </text>
                </g>
              );
            })()}

          {ticks.map((tick) => {
            const x = valueToX(tick.value);
            if (x < -50 || x > width + 50) return null;
            return (
              <g key={tick.value}>
                <line
                  x1={x}
                  y1={axisY - 6}
                  x2={x}
                  y2={axisY + 6}
                  stroke={colors.borderSubtle}
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={axisY + 24}
                  fill={colors.textFaint}
                  fontSize={13}
                  fontFamily={fonts.body}
                  textAnchor="middle"
                >
                  {tick.label}
                </text>
              </g>
            );
          })}

          {/* Barre con durata — sempre SOPRA l'asse */}
          {lanedBars.map(({ event: ev, x1, x2, lane }) => {
            if (x2 < -50 || x1 > width + 50) return null;
            const isSelected = ev.id === selectedId;
            const color = ev.category_color ?? colors.gold;
            const { barBottom, barTop, labelX } = barGeometry(x1, x2, lane, axisY, width);

            return (
              <g
                key={ev.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectEvent(ev.id);
                }}
                onMouseEnter={() => setHoveredId(ev.id)}
                onMouseLeave={() => setHoveredId(null)}
                style={{ cursor: "pointer" }}
              >
                <line
                  x1={x1}
                  y1={barBottom}
                  x2={x1}
                  y2={axisY}
                  stroke={`${colors.gold}55`}
                  strokeWidth={1.2}
                />
                <rect
                  x={Math.min(x1, x2)}
                  y={barTop}
                  width={Math.max(2, Math.abs(x2 - x1))}
                  height={BAR_HEIGHT}
                  rx={BAR_HEIGHT / 2}
                  fill={color}
                  opacity={isSelected ? 1 : 0.78}
                  stroke={isSelected ? colors.textPrimary : "none"}
                  strokeWidth={isSelected ? 1.5 : 0}
                />
                <TextChip
                  x={labelX}
                  y={barTop - 8}
                  text={eventLabel(ev)}
                  color={isSelected ? colors.gold : colors.textSecondary}
                  fontWeight={isSelected ? 700 : 500}
                />
                {hoveredId === ev.id && !isSelected && (
                  <TextChip
                    x={labelX}
                    y={barTop - 24}
                    text={formatDuration(ev.time_value, ev.end_time_value!, ev.precision, calendar)}
                    color={colors.textFaint}
                    fontWeight={400}
                    fontSize={12}
                  />
                )}
              </g>
            );
          })}

          {/* Steli di tutti gli eventi puntuali, sotto a marker ed etichette (che li coprono) */}
          {placed.map(({ event: ev, x, lane }) => (
            <g key={ev.id}>{stem(x, laneY(lane), ev.id === selectedId)}</g>
          ))}
          {overflow.map((cluster) => (
            <g key={cluster.items[0].id}>{stem(cluster.x, laneY(laneCount))}</g>
          ))}

          {/* Eventi puntuali — sempre SOTTO l'asse, una corsia per etichetta */}
          {placed.map(({ event: ev, x, lane }) => {
            if (x < -80 || x > width + 80) return null;
            const markerY = laneY(lane);
            const isSelected = ev.id === selectedId;
            const isHovered = hoveredId === ev.id;
            const color = ev.category_color ?? colors.gold;

            return (
              <g
                key={ev.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectEvent(ev.id);
                }}
                onMouseEnter={() => setHoveredId(ev.id)}
                onMouseLeave={() => setHoveredId(null)}
                style={{ cursor: "pointer" }}
              >
                <circle
                  cx={x}
                  cy={markerY}
                  r={isSelected || isHovered ? MARKER_R + 2 : MARKER_R}
                  fill={isSelected ? color : colors.bgPanelRaised}
                  stroke={color}
                  strokeWidth={isSelected ? 0 : 2}
                />
                <TextChip
                  x={x + MARKER_R * 2}
                  y={markerY + 5}
                  text={eventLabel(ev)}
                  color={isSelected ? colors.gold : colors.textPrimary}
                  fontWeight={isSelected ? 700 : 500}
                  anchor="start"
                />
                {isHovered && !isSelected && (
                  <TextChip
                    x={x + MARKER_R * 2}
                    y={markerY + 24}
                    text={formatTimeValue(ev.time_value, ev.precision, calendar)}
                    color={colors.textFaint}
                    fontWeight={400}
                    fontSize={12}
                    anchor="start"
                  />
                )}
              </g>
            );
          })}

          {/* Eventi senza corsia libera: un "+N" che apre l'elenco */}
          {overflow.map((cluster) => {
            if (cluster.x < -80 || cluster.x > width + 80) return null;
            const y = laneY(laneCount);
            return (
              <g
                key={cluster.items[0].id}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenOverflow(openOverflow === cluster ? null : cluster);
                }}
                style={{ cursor: "pointer" }}
              >
                <circle
                  cx={cluster.x}
                  cy={y}
                  r={12}
                  fill={colors.bgPanelRaised}
                  stroke={colors.gold}
                  strokeWidth={2}
                />
                <text
                  x={cluster.x}
                  y={y + 4}
                  fill={colors.gold}
                  fontSize={12}
                  fontWeight={700}
                  fontFamily={fonts.body}
                  textAnchor="middle"
                >
                  +{cluster.items.length}
                </text>
              </g>
            );
          })}
        </svg>

        {openOverflow && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "absolute",
              // Clampata come il balloon: senza questo, un cluster vicino al
              // bordo sinistro/destro del canvas apre il popup mezzo tagliato
              // fuori dall'area visibile.
              left: `${clamp(openOverflow.x, 100 + SCREEN_MARGIN, Math.max(100 + SCREEN_MARGIN, width - 100 - SCREEN_MARGIN))}px`,
              top: "50%",
              transform: "translate(-50%, -50%)",
              backgroundColor: colors.bgPanel,
              border: `1px solid ${colors.borderSubtle}`,
              borderRadius: radii.md,
              padding: "0.5rem",
              minWidth: "200px",
              maxHeight: "260px",
              overflowY: "auto",
              zIndex: 60,
              boxShadow: "0 4px 18px rgba(0,0,0,0.4)",
            }}
          >
            {openOverflow.items.map((ev) => (
              <button
                key={ev.id}
                onClick={() => {
                  onSelectEvent(ev.id);
                  setOpenOverflow(null);
                }}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  border: "none",
                  color: colors.textPrimary,
                  fontFamily: fonts.body,
                  fontSize: "0.82rem",
                  padding: "0.35rem 0.4rem",
                  cursor: "pointer",
                  borderRadius: radii.sm,
                }}
                className="hover-row"
              >
                {ev.category_icon ? `${ev.category_icon} ` : ""}
                {ev.title}
                <span
                  style={{ color: colors.textFaint, marginLeft: "0.4rem", fontSize: "0.72rem" }}
                >
                  {formatTimeValue(ev.time_value, ev.precision, calendar)}
                </span>
              </button>
            ))}
          </div>
        )}

        <div
          style={{
            position: "absolute",
            bottom: "0.8rem",
            left: "1rem",
            fontSize: "0.72rem",
            color: colors.textFaint,
            fontFamily: fonts.body,
            pointerEvents: "none",
          }}
        >
          {t("timeline.canvas.footnote")}
        </div>
      </div>
      {/* Fuori dal div del canvas: niente overflow:hidden e i click non creano eventi. */}
      {balloonAnchor && renderBalloon?.(balloonAnchor)}
    </>
  );
};
