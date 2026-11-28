import React, { useEffect, useRef } from "react";
import { colors, radii, Z_INDEX } from "../theme/theme";
import { useEscape } from "../../hooks/useEscape";

export interface PopoverProps {
  isOpen: boolean;
  onClose: () => void;
  /** Elemento che apre/chiude il popover (bottone, icona...). */
  trigger: React.ReactNode;
  children: React.ReactNode;
}

// Dropdown posizionato sotto il trigger, con click-outside ed ESC per
// chiudere.
export const Popover: React.FC<PopoverProps> = ({
  isOpen,
  onClose,
  trigger,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useEscape(onClose, isOpen);


  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen, onClose]);

  return (
    <div ref={containerRef} style={{ position: "relative", display: "inline-flex" }}>
      {trigger}
      {isOpen && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            right: 0,
            backgroundColor: colors.bgPanel,
            border: `1px solid ${colors.borderSubtle}`,
            borderRadius: radii.md,
            padding: "0.6rem",
            minWidth: "220px",
            zIndex: Z_INDEX.popover,
            display: "flex",
            flexDirection: "column",
            gap: "0.35rem",
            maxHeight: "min(320px, 60vh)",
            overflowY: "auto",
            animation: "common-fade-in 0.12s ease-out",
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
};
