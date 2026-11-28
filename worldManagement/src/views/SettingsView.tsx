import React, { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { useSettings } from "../context/SettingsContext";
import { settingsRegistry, isAppScoped } from "../types/settingsRegistry";
import { SettingsField } from "../components/settings/SettingsField";
import { WorldSwitcher } from "../components/settings/WorldSwitcher";
import { requestUpdateCheck } from "../components/common/UpdateNotification";
import { Button } from "../components/common/Button";
import { colors, fonts } from "../components/theme/theme";
import { useLocalization } from "../context/LocalizationContext";
import { invokeSafe } from "../lib/ipc";

type Definition = (typeof settingsRegistry)[number];

// Impostazioni visibili raggruppate per categoria, nell'ordine del registro.
const GROUPED = new Map<string, Definition[]>();
for (const d of settingsRegistry)
  if (!("hidden" in d)) GROUPED.set(d.categoryKey, [...(GROUPED.get(d.categoryKey) ?? []), d]);
const GROUPS = [...GROUPED];
const APP_GROUPS = GROUPS.filter(([, defs]) => isAppScoped(defs[0].key));
const WORLD_GROUPS = GROUPS.filter(([, defs]) => !isAppScoped(defs[0].key));

// Cambiare la lunghezza di mesi/anni sposterebbe le date gia salvate (in giorni).
const CALENDAR_LENGTH_KEYS = new Set(["timeline_days_per_month", "timeline_days_per_year"]);

const sectionTitleStyle: React.CSSProperties = {
  fontFamily: fonts.display,
  fontSize: "1.05rem",
  color: colors.gold,
  margin: "0 0 0.5rem",
  paddingBottom: "0.4rem",
  borderBottom: `1px solid ${colors.border}`,
};

export const SettingsView: React.FC = () => {
  const { t } = useLocalization();
  const { isLoaded, getSetting, setSetting } = useSettings();
  const [version, setVersion] = useState("");
  const [calendarLocked, setCalendarLocked] = useState(false);

  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch(() => {});
    Promise.all([
      invokeSafe<unknown[]>("get_all_timeline_events"),
      invokeSafe<unknown[]>("get_timeline_eras"),
      invokeSafe<{ current_date_value: number | null }>("get_campaign_settings"),
    ]).then(([events, eras, campaign]) =>
      setCalendarLocked(!!events?.length || !!eras?.length || campaign?.current_date_value != null),
    );
  }, []);

  const renderField = (def: Definition) => (
    <SettingsField
      key={def.key}
      definition={def}
      value={getSetting(def.key)}
      disabled={calendarLocked && CALENDAR_LENGTH_KEYS.has(def.key)}
      onChange={(v) => setSetting(def.key, v)}
    />
  );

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
        {APP_GROUPS.map(([categoryKey, defs]) => (
          <div key={categoryKey} style={{ marginBottom: "2.2rem" }}>
            <h2 style={sectionTitleStyle}>{t(categoryKey)}</h2>
            {defs.map(renderField)}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "1.5rem",
                padding: "0.85rem 0",
              }}
            >
              <span style={{ fontSize: "0.85rem", color: colors.textSecondary }}>
                {t("settings.updates.version", { version: version || "?" })}
              </span>
              <Button variant="secondary" size="sm" onClick={requestUpdateCheck}>
                {t("settings.updates.checkNow")}
              </Button>
            </div>
          </div>
        ))}

        <WorldSwitcher />

        {WORLD_GROUPS.map(([categoryKey, defs]) => (
          <div key={categoryKey} style={{ marginBottom: "2.2rem" }}>
            <h2 style={sectionTitleStyle}>{t(categoryKey)}</h2>
            {defs.some((d) => CALENDAR_LENGTH_KEYS.has(d.key)) && calendarLocked && (
              <p style={{ fontSize: "0.78rem", color: colors.textFaint, margin: "0.3rem 0 0" }}>
                {t("settings.calendarLocked")}
              </p>
            )}
            {defs.map(renderField)}
          </div>
        ))}
      </div>
    </div>
  );
};
