import { useCallback, useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { invokeSafe, invokeOrThrow } from "../lib/ipc";
import { beginWorldTransition } from "../lib/worldTransition";
import { useLocalization } from "../context/LocalizationContext";
import { useToast } from "../components/common/Toast";
import { WorldInfo } from "../types/world";

const pickFolder = async (title: string) => {
  const dir = await open({ directory: true, title });
  return typeof dir === "string" ? dir : null;
};

export const useWorlds = () => {
  const { t } = useLocalization();
  const showToast = useToast();
  const [worlds, setWorlds] = useState<WorldInfo[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchWorlds = useCallback(async () => {
    const res = await invokeSafe<WorldInfo[]>("list_worlds");
    if (res !== null) setWorlds(res);
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    fetchWorlds();
  }, [fetchWorlds]);

  // Esegue il comando e poi `after`; un errore viene mostrato inline.
  const run = async (cmd: string, args: Record<string, unknown>, after: () => unknown) => {
    try {
      await invokeOrThrow(cmd, args);
      await after();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const transition = () => beginWorldTransition(t("settings.worlds.switching"));

  return {
    worlds,
    isLoaded,
    error,
    clearError: () => setError(null),
    createWorld: (name: string) => run("create_world", { name }, transition),
    switchWorld: (id: string) => run("switch_world", { id }, transition),
    renameWorld: (id: string, name: string) => run("rename_world", { id, name }, fetchWorlds),
    deleteWorld: (id: string) => run("delete_world", { id }, fetchWorlds),
    exportBackup: async () => {
      const dest = await pickFolder(t("settings.backup.exportTitle"));
      if (!dest) return;
      // Data e ora locali nel nome della cartella, es. "2026-11-28 1530".
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}${pad(now.getMinutes())}`;
      try {
        const path = await invokeOrThrow<string>("export_world_backup", { dest, stamp });
        showToast(t("settings.backup.exported", { path }), "success");
      } catch (err) {
        setError((err as Error).message);
      }
    },
    importBackup: async () => {
      const src = await pickFolder(t("settings.backup.importTitle"));
      if (src) await run("import_world_backup", { src }, transition);
    },
  };
};
