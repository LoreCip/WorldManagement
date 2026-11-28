import React from "react";
import { useSettings } from "../context/SettingsContext";
import { settingsRegistry } from "../types/settingsRegistry";
import { SettingsField } from "../components/settings/SettingsField";
import { WorldSwitcher } from "../components/settings/WorldSwitcher";
import { colors, fonts } from "../components/theme/theme";
import { useLocalization } from "../context/LocalizationContext";

// Impostazioni raggruppate per categoria, nell'ordine del registro.
const GROUPED = new Map<string, (typeof settingsRegistry)[number][]>();
for (const d of settingsRegistry)
  GROUPED.set(d.categoryKey, [...(GROUPED.get(d.categoryKey) ?? []), d]);

export const SettingsView: React.FC = () => {
  const { t } = useLocalization();
  const { isLoaded, getSetting, setSetting } = useSettings();

  if (!isLoaded) {
    return (
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: colors.textFaint,
        }}
      >
        {t("settings.loadMessage")}
      </div>
    );
  }

  return (
    <div
      style={{ flex: 1, overflowY: "auto", padding: "2.5rem 3rem", backgroundColor: colors.bgVoid }}
    >
      <h1
        style={{
          fontFamily: fonts.display,
          fontSize: "1.6rem",
          color: colors.textPrimary,
          margin: "0 0 0.3rem",
        }}
      >
        {t("settings.title")}
      </h1>
      <p style={{ color: colors.textFaint, fontSize: "0.85rem", margin: "0 0 2rem" }}>
        {t("settings.subtitle")}
      </p>

      <div style={{ maxWidth: "680px" }}>
        <WorldSwitcher />
        {[...GROUPED].map(([categoryKey, defs]) => (
          <div key={categoryKey} style={{ marginBottom: "2.2rem" }}>
            <h2
              style={{
                fontFamily: fonts.display,
                fontSize: "1.05rem",
                color: colors.gold,
                margin: "0 0 0.5rem",
                paddingBottom: "0.4rem",
                borderBottom: `1px solid ${colors.border}`,
              }}
            >
              {t(categoryKey)}
            </h2>
            {defs.map((def) => (
              <SettingsField
                key={def.key}
                definition={def}
                value={getSetting(def.key)}
                onChange={(v) => setSetting(def.key, v)}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
