import { useCallback, useEffect, useState } from "react";
import { invokeSafe, invokeOrThrow } from "../lib/ipc";
import { beginWorldTransition } from "../lib/worldTransition";
import { useLocalization } from "../context/LocalizationContext";
import { WorldInfo } from "../types/world";

export const useWorlds = () => {
  const { t } = useLocalization();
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
  };
};
