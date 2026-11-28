import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { invokeSafe, invokeOk } from "../lib/ipc";
import {
  settingsRegistry,
  AppSettingsValues,
  SettingKey,
  isAppScoped,
} from "../types/settingsRegistry";
import { CalendarConfig, DEFAULT_CALENDAR } from "../utils/timeConversion";

type SettingValue = boolean | number | string;

// Le impostazioni dell'app (lingua, aggiornamenti) valgono per tutti i mondi:
// stanno nel localStorage della webview invece che nel world.db.
const appStorageKey = (key: string) => `setting.${key}`;

function readAppSetting(key: string): unknown {
  try {
    const raw = localStorage.getItem(appStorageKey(key));
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function useSettingsState() {
  const [values, setValues] = useState<AppSettingsValues | null>(null);

  useEffect(() => {
    invokeSafe<Record<string, string>>("get_all_settings").then((raw) => {
      // Default del registro, sovrascritti da cio che e salvato nel DB (JSON).
      const merged: Record<string, unknown> = Object.fromEntries(
        settingsRegistry.map((d) => [d.key, d.defaultValue]),
      );
      for (const [key, json] of Object.entries(raw ?? {})) {
        try {
          merged[key] = JSON.parse(json);
        } catch {
          merged[key] = json;
        }
      }
      // Quelle dell'app vincono sul DB (che resta come valore iniziale per chi
      // le aveva salvate nel mondo, prima che diventassero globali).
      for (const d of settingsRegistry) {
        const stored = isAppScoped(d.key) ? readAppSetting(d.key) : undefined;
        if (stored !== undefined) merged[d.key] = stored;
      }
      setValues(merged as AppSettingsValues);
    });
  }, []);

  const getSetting = useCallback(
    <K extends SettingKey>(key: K): AppSettingsValues[K] | undefined => values?.[key],
    [values],
  );

  const setSetting = useCallback(async (key: SettingKey, value: SettingValue) => {
    setValues((prev) => prev && { ...prev, [key]: value }); // aggiornamento ottimistico
    if (isAppScoped(key)) {
      try {
        localStorage.setItem(appStorageKey(key), JSON.stringify(value));
      } catch (err) {
        console.warn("Salvataggio impostazione fallito:", err);
      }
      return;
    }
    await invokeOk("save_setting", { key, value: JSON.stringify(value) }); // errore gia loggato
  }, []);

  return { isLoaded: values !== null, getSetting, setSetting };
}

const SettingsContext = createContext<ReturnType<typeof useSettingsState> | null>(null);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <SettingsContext.Provider value={useSettingsState()}>{children}</SettingsContext.Provider>
);

export const useSettings = () => {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings deve essere usato dentro un SettingsProvider");
  return ctx;
};

/** Calendario del mondo attivo, dalle impostazioni (con valori sempre validi). */
export const useCalendar = (): CalendarConfig => {
  const { getSetting } = useSettings();
  // Prima del caricamento getSetting e undefined: si usa il calendario di default.
  const daysPerYear = Math.max(
    1,
    getSetting("timeline_days_per_year") ?? DEFAULT_CALENDAR.daysPerYear,
  );
  const daysPerMonth = Math.min(
    daysPerYear,
    Math.max(1, getSetting("timeline_days_per_month") ?? DEFAULT_CALENDAR.daysPerMonth),
  );
  const names = getSetting("timeline_month_names");
  return useMemo(
    () => ({
      daysPerMonth,
      daysPerYear,
      monthNames:
        names === undefined
          ? DEFAULT_CALENDAR.monthNames
          : names
              .split(",")
              .map((n) => n.trim())
              .filter(Boolean),
    }),
    [daysPerMonth, daysPerYear, names],
  );
};
