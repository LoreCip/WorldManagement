import React from "react";
import { SettingDefinition } from "../../types/settingsRegistry";
import { useLocalization } from "../../context/LocalizationContext";
import { colors, fonts, radii } from "../theme/theme";

interface SettingsFieldProps {
  definition: SettingDefinition;
  value: boolean | number | string | undefined;
  onChange: (value: boolean | number | string) => void;
  disabled?: boolean;
}

const inputStyle: React.CSSProperties = {
  padding: "0.45rem 0.6rem",
  backgroundColor: colors.bgManuscript,
  border: `1px solid ${colors.borderSubtle}`,
  borderRadius: radii.sm,
  fontFamily: fonts.body,
  fontSize: "0.85rem",
  minWidth: "200px",
};

export const SettingsField: React.FC<SettingsFieldProps> = ({
  definition,
  value,
  onChange,
  disabled,
}) => {
  const { t } = useLocalization();
  const baseKey = `settings.registry.${definition.key}`;
  const descriptionKey = `${baseKey}.description`;
  const description = t(descriptionKey);

  const renderControl = () => {
    switch (definition.type) {
      case "boolean":
        return (
          <label style={{ display: "flex", alignItems: "center", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={Boolean(value)}
              onChange={(e) => onChange(e.target.checked)}
            />
          </label>
        );
      case "select":
        return (
          <select
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
            style={inputStyle}
          >
            {definition.optionKeys?.map((opt) => (
              <option key={opt} value={opt}>
                {t(`${baseKey}.options.${opt}`)}
              </option>
            ))}
          </select>
        );
      case "number":
        return (
          <input
            type="number"
            disabled={disabled}
            value={Number(value)}
            min={definition.min}
            max={definition.max}
            onChange={(e) => onChange(Number(e.target.value))}
            style={{ ...inputStyle, minWidth: "100px" }}
          />
        );
      case "color":
        return (
          <input
            type="color"
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
            style={{ ...inputStyle, width: "48px", height: "32px", padding: "2px", minWidth: 0 }}
          />
        );
      default:
        return (
          <input
            type="text"
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
            style={{ ...inputStyle, width: "280px" }}
          />
        );
    }
  };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "1.5rem",
        padding: "0.85rem 0",
        borderBottom: `1px solid ${colors.borderSubtle}`,
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontFamily: fonts.body,
            fontWeight: 600,
            fontSize: "0.9rem",
            color: colors.textPrimary,
          }}
        >
          {t(`${baseKey}.label`)}
        </div>
        {description !== descriptionKey && (
          <div style={{ fontSize: "0.78rem", color: colors.textFaint, marginTop: "0.2rem" }}>
            {description}
          </div>
        )}
      </div>
      <div style={{ flexShrink: 0 }}>{renderControl()}</div>
    </div>
  );
};
