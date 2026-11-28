import React from "react";
import { X } from "lucide-react";
import { colors, fonts, Z_INDEX } from "../theme/theme";
import { useEscape } from "../../hooks/useEscape";
import { Button } from "./Button";

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  width?: string | number;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  title,
  width = "320px",
  footer,
  children,
}) => {

  useEscape(onClose, isOpen);

  if (!isOpen) return null;

  return (
    <aside
      style={{
        width,
        flexShrink: 0,
        height: "100%",
        minHeight: 0,
        borderLeft: `1px solid ${colors.borderSubtle}`,
        backgroundColor: colors.bgPanel,
        color: colors.textPrimary,
        padding: "1.3rem 1.1rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.9rem",
        overflowY: "auto",
        zIndex: Z_INDEX.drawer,
        animation: "common-slide-in-right 0.15s ease-out",
      }}
    >
      {title && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ fontFamily: fonts.display, margin: 0, fontSize: "1.15rem" }}>{title}</h3>
          <Button
            variant="ghost"
            iconOnly
            size="sm"
            icon={X}
            onClick={onClose}
            aria-label="Chiudi"
            style={{ border: "none" }}
          />
        </div>
      )}

      {children}

      {footer && (
        <div
          style={{
            marginTop: "auto",
            paddingTop: "0.8rem",
            borderTop: `1px solid ${colors.borderSubtle}`,
          }}
        >
          {footer}
        </div>
      )}
    </aside>
  );
};
