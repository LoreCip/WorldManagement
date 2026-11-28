import { invoke } from "@tauri-apps/api/core";

// Wrapper unico per le chiamate IPC Tauri: logga e rilancia l'errore.
export async function invokeOrThrow<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(cmd, args);
  } catch (err) {
    console.error(`Errore IPC [${cmd}]:`, err);
    throw err instanceof Error ? err : new Error(String(err));
  }
}

/** Letture: null se la chiamata fallisce. NON usare per comandi che ritornano
 *  `()` in Rust (arrivano come null anche in caso di successo): usa invokeOk. */
export const invokeSafe = <T>(cmd: string, args?: Record<string, unknown>) =>
  invokeOrThrow<T>(cmd, args).catch(() => null);

/** Mutation senza valore di ritorno: true se riuscita. */
export const invokeOk = (cmd: string, args?: Record<string, unknown>) =>
  invokeOrThrow(cmd, args).then(
    () => true,
    () => false,
  );
