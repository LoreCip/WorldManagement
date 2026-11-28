import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { invokeSafe, invokeOk } from "../lib/ipc";
import { settingsRegistry, AppSettingsValues, SettingKey } from "../types/settingsRegistry";

type SettingValue = boolean | number | string;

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
      setValues(merged as AppSettingsValues);
    });
  }, []);

  const getSetting = useCallback(
    <K extends SettingKey>(key: K): AppSettingsValues[K] | undefined => values?.[key],
    [values],
  );

  const setSetting = useCallback(async (key: SettingKey, value: SettingValue) => {
    setValues((prev) => prev && { ...prev, [key]: value }); // aggiornamento ottimistico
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
