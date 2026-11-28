import React from "react";
import { BaseEdge, EdgeLabelRenderer, EdgeProps, getBezierPath } from "@xyflow/react";
import { colors, fonts, radii } from "../theme/theme";
import { useLocalization } from "../../context/LocalizationContext";
import { GraphEdgeData } from "../../types/relations";

export interface RelationEdgeFlowData extends Record<string, unknown> {
  edge: GraphEdgeData;
  label?: string;
  description?: string;
}

/** Colore dell'arco in base alla categoria della relazione (genealogica vs. sociale). */
export function relationColor(type: GraphEdgeData["type"]): string {
  switch (type) {
    case "parent_child":
    case "foster":
      return colors.gold;
    case "spouse":
      return colors.crimsonBright;
    case "sibling":
      return colors.indigo;
    case "ally":
    case "member_of":
      return colors.verdigris;
    case "rival":
      return colors.crimson;
    case "vassal":
      return colors.textSecondary;
    default:
      return colors.textFaint;
  }
}

const pillBase: React.CSSProperties = {
  position: "absolute",
  backgroundColor: colors.bgPanel,
  borderRadius: radii.pill,
  padding: "2px 8px",
  fontFamily: fonts.body,
  fontSize: "0.65rem",
  fontWeight: 600,
  whiteSpace: "nowrap",
  pointerEvents: "all",
  display: "flex",
  alignItems: "center",
  gap: "4px",
};

// Un solo componente per i tre tipi di arco registrati in React Flow:
// - "relation": arco standard colorato per tipo di relazione;
// - "uncertain": tratteggiato e attenuato (relazioni non confermate / dicerie);
// - "gap": discendenza certa ma con generazioni intermedie non documentate,
//   disegnata come curva con un varco al centro (pathLength=100 + dasharray in
//   percentuale: dash 0-42%, gap 42-58%, dash 58-100%, curvatura invariata).
// Bezier ovunque, uniforme su tutti i tipi indipendentemente dal lato del nodo.
export const RelationEdge: React.FC<EdgeProps> = ({ id, type, data, markerEnd, style, ...pos }) => {
  const { t } = useLocalization();
  const { edge, label, description } = data as RelationEdgeFlowData;
  const [path, labelX, labelY] = getBezierPath(pos);
  const transform = `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`;
  const stroke = relationColor(edge.type);

  let line: React.ReactNode;
  let pill: React.ReactNode = null;

  if (type === "gap") {
    const count = edge.generationalGapCount;
    line = (
      <path
        id={id}
        d={path}
        fill="none"
        stroke={edge.isUncertain ? `${colors.gold}99` : colors.gold}
        strokeWidth={1.8}
        pathLength={100}
        strokeDasharray={edge.isUncertain ? "3 3.5 3 3.5" : "42 16"}
        markerEnd={markerEnd}
      />
    );
    pill = (
      <div
        className="nodrag nopan"
        title={description || t("relations.gap.hint")}
        style={{
          ...pillBase,
          transform,
          backgroundColor: colors.bgPanelRaised,
          color: colors.gold,
          border: `1px solid ${colors.gold}77`,
          padding: "3px 10px",
          fontFamily: fonts.display,
          fontStyle: "italic",
          fontSize: "0.72rem",
        }}
      >
        <span>⋯</span>
        {count ? t("relations.gap.unknownGenerations", { count }) : t("relations.gap.label")}
      </div>
    );
  } else if (type === "uncertain") {
    line = (
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{ stroke, strokeWidth: 1.4, strokeDasharray: "3 5", opacity: 0.6 }}
      />
    );
    pill = (
      <div
        className="nodrag nopan"
        title={description || t("relations.uncertain.tooltip")}
        style={{
          ...pillBase,
          transform,
          color: stroke,
          border: `1px dashed ${stroke}66`,
          padding: "2px 9px",
          fontStyle: "italic",
          fontWeight: 500,
          opacity: 0.85,
        }}
      >
        <span>❓</span>
        {label || t("relations.uncertain.label")}
      </div>
    );
  } else {
    line = (
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{ ...style, stroke, strokeWidth: 1.6 }}
      />
    );
    if (label)
      pill = (
        <div
          className="nodrag nopan"
          title={description}
          style={{
            ...pillBase,
            transform,
            color: stroke,
            border: `1px solid ${stroke}55`,
            letterSpacing: "0.02em",
          }}
        >
          {label}
        </div>
      );
  }

  return (
    <>
      {line}
      {pill && <EdgeLabelRenderer>{pill}</EdgeLabelRenderer>}
    </>
  );
};
