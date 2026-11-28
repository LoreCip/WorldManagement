import React, { useRef } from "react";
import { TimelineEventListItem } from "../../types/timeline";
import { colors, fonts } from "../theme/theme";
import { Gap, TimelineViewport, fitEvents, makeScale } from "./timeScale";
import { useLocalization } from "../../context/LocalizationContext";
import { Button } from "../common/Button";

interface TimelineMinimapProps {
  events: TimelineEventListItem[];
  gaps: Gap[];
  viewport: TimelineViewport;
  width: number;
  onJumpTo: (value: number) => void;
  onShowAll: () => void;
}

const HEIGHT = 44;
const GAP_PX = 16;
// Quando si e molto zoomati la minimappa mostra una finestra larga WINDOW_MULTIPLIER
// volte il viewport, centrata su di esso: il rettangolo resta visibile e il drag preciso.
const WINDOW_MULTIPLIER = 8;

export const TimelineMinimap: React.FC<TimelineMinimapProps> = ({
  events,
  gaps,
  viewport,
  width,
  onJumpTo,
  onShowAll,
}) => {
  const { t } = useLocalization();

  const containerRef = useRef<HTMLDivElement>(null);
  const isDraggingViewport = useRef(false);
  const dragStartX = useRef(0);

  const full = fitEvents(events, gaps, width, GAP_PX);
  if (!full) return null;

  const isWindowed = viewport.pixelsPerDay / WINDOW_MULTIPLIER > full.pixelsPerDay;
  const mini = makeScale(
    gaps,
    isWindowed
      ? { center: viewport.center, pixelsPerDay: viewport.pixelsPerDay / WINDOW_MULTIPLIER }
      : full,
    width,
    GAP_PX,
  );

  const main = makeScale(gaps, viewport, width);
  const viewX1 = mini.valueToX(main.xToValue(0));
  const viewX2 = mini.valueToX(main.xToValue(width));
  const rectWidth = Math.max(6, viewX2 - viewX1); // mai sotto i 6px: resta sempre afferrabile

  const handleMouseDown = (e: React.MouseEvent) => {
    isDraggingViewport.current = true;
    dragStartX.current = e.clientX;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingViewport.current) return;
    const deltaPx = e.clientX - dragStartX.current;
    dragStartX.current = e.clientX;
    onJumpTo(mini.xToValue(mini.valueToX(viewport.center) + deltaPx));
  };

  const endDrag = () => (isDraggingViewport.current = false);

  const handleTrackClick = (e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    onJumpTo(mini.xToValue(e.clientX - rect.left));
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseUp={endDrag}
      onMouseLeave={endDrag}
      onClick={handleTrackClick}
      style={{
        position: "relative",
        width: "100%",
        height: `${HEIGHT}px`,
        backgroundColor: colors.bgPanel,
        borderTop: `1px solid ${colors.borderSubtle}`,
        cursor: "pointer",
        userSelect: "none",
      }}
    >
      <svg width={width} height={HEIGHT} style={{ display: "block" }}>
        <line
          x1={0}
          y1={HEIGHT / 2}
          x2={width}
          y2={HEIGHT / 2}
          stroke={colors.borderSubtle}
          strokeWidth={1}
        />

        {mini.gaps.map((g) => (
          <rect
            key={g.start}
            x={mini.valueToX(g.start)}
            y={HEIGHT / 2 - 7}
            width={GAP_PX}
            height={14}
            fill={colors.bgVoid}
            stroke={colors.borderSubtle}
            strokeDasharray="2 2"
          />
        ))}

        {events.map((ev) => {
          const x = mini.valueToX(ev.time_value);
          if (x < -10 || x > width + 10) return null; // fuori dalla finestra corrente, non disegnare
          return (
            <circle
              key={ev.id}
              cx={x}
              cy={HEIGHT / 2}
              r={2.5}
              fill={ev.category_color ?? colors.gold}
              opacity={0.85}
            />
          );
        })}

        <rect
          x={Math.max(0, viewX1)}
          y={4}
          width={rectWidth}
          height={HEIGHT - 8}
          fill={`${colors.gold}22`}
          stroke={colors.gold}
          strokeWidth={1.4}
          rx={4}
          onMouseDown={handleMouseDown}
          style={{ cursor: "grab" }}
        />
      </svg>

      <div
        style={{
          position: "absolute",
          top: "2px",
          left: "6px",
          fontSize: "0.62rem",
          color: colors.textFaint,
          fontFamily: fonts.body,
          pointerEvents: "none",
        }}
      >
        {isWindowed ? t("timeline.minimap.localView") : t("timeline.minimap.fullView")}
      </div>

      {isWindowed && (
        <Button
          variant="secondary"
          pill
          onClick={(e) => {
            e.stopPropagation();
            onShowAll();
          }}
          style={{
            position: "absolute",
            top: "2px",
            right: "6px",
            fontSize: "0.62rem",
            padding: "1px 6px",
            color: colors.gold,
            borderColor: `${colors.gold}55`,
          }}
        >
          {t("timeline.minimap.showAll")}
        </Button>
      )}
    </div>
  );
};
