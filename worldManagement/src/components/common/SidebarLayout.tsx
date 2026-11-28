import React from "react";
import { Search } from "lucide-react";
import { colors, fonts, radii } from "../theme/theme";

export interface SidebarLayoutProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  width?: string | number;
  /** Contenuto sotto l'header: search, liste, azioni di modulo... */
  children: React.ReactNode;
}

export const SidebarLayout: React.FC<SidebarLayoutProps> = ({
  icon,
  title,
  subtitle,
  width = "290px",
  children,
}) => {
  return (
    <aside
      style={{
        width,
        borderRight: `1px solid ${colors.borderSubtle}`,
        display: "flex",
        flexDirection: "column",
        padding: "1.5rem 1.1rem",
        backgroundColor: colors.bgPanel,
        color: colors.textPrimary,
        fontFamily: fonts.body,
        boxSizing: "border-box",
        height: "100%",
      }}
    >
      <div style={{ marginBottom: "1.2rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
          <span style={{ fontSize: "1.2rem", lineHeight: 1, display: "flex" }}>{icon}</span>
          <h1 style={{ fontFamily: fonts.display, fontSize: "1.4rem", fontWeight: 600, margin: 0 }}>
            {title}
          </h1>
        </div>

        {subtitle && (
          <div
            style={{
              fontSize: "0.66rem",
              letterSpacing: "0.13em",
              textTransform: "uppercase",
              color: colors.textFaint,
              marginTop: "0.3rem",
              marginLeft: "1.8rem",
            }}
          >
            {subtitle}
          </div>
        )}

        <div
          style={{
            height: "1px",
            marginTop: "1rem",
            background: `linear-gradient(90deg, ${colors.gold}77, transparent 75%)`,
          }}
        />
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {children}
      </div>
    </aside>
  );
};

// Parti comuni alle sidebar di modulo (wiki, mappe, personaggi).

export const SidebarSearch: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}> = ({ value, onChange, placeholder }) => (
  <div style={{ position: "relative", marginBottom: "1.3rem" }}>
    <Search
      size={14}
      color={colors.textFaint}
      strokeWidth={1.75}
      style={{ position: "absolute", left: "0.15rem", top: "50%", transform: "translateY(-50%)" }}
    />
    <input
      type="text"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{
        width: "100%",
        padding: "0.5rem 0.4rem 0.5rem 1.5rem",
        backgroundColor: "transparent",
        border: "none",
        borderBottom: `1px solid ${colors.border}`,
        fontFamily: fonts.body,
        fontSize: "0.88rem",
        borderRadius: 0,
        transition: "border-color 0.15s ease",
      }}
      onFocus={(e) => (e.currentTarget.style.borderBottomColor = colors.gold)}
      onBlur={(e) => (e.currentTarget.style.borderBottomColor = colors.border)}
    />
  </div>
);

export const SidebarEmpty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      color: colors.textFaint,
      fontFamily: fonts.display,
      fontStyle: "italic",
      fontSize: "0.95rem",
      textAlign: "center",
      marginTop: "2rem",
    }}
  >
    {children}
  </div>
);

export const SidebarItem: React.FC<{
  selected: boolean;
  accent: string;
  onClick: () => void;
  indent?: number;
  children: React.ReactNode;
}> = ({ selected, accent, onClick, indent = 0, children }) => (
  <div
    onClick={onClick}
    style={{
      padding: "0.65rem 0.75rem",
      paddingLeft: `${0.75 + indent * 0.85}rem`,
      borderRadius: radii.sm,
      backgroundColor: selected ? colors.bgPanelRaised : "transparent",
      borderLeft: `3px solid ${selected ? accent : "transparent"}`,
      cursor: "pointer",
      marginBottom: "0.3rem",
      transition: "background-color 0.15s ease, border-color 0.15s ease",
    }}
    onMouseEnter={(e) => {
      if (!selected) e.currentTarget.style.backgroundColor = colors.bgPanelRaised + "80";
    }}
    onMouseLeave={(e) => {
      if (!selected) e.currentTarget.style.backgroundColor = "transparent";
    }}
  >
    {children}
  </div>
);
