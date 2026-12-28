/** O maps.db que o jogador escolheu: o que se leu dele e, se o browser deixar, a ligação ao ficheiro. Fica só neste browser. */
import { FileError, readLibrary } from "./usc.ts";
import type { Library } from "./usc.ts";

/** O que o Chrome e o Edge acrescentam e o TypeScript não conhece. Só se pede leitura. */
export interface MapsHandle {
  getFile(): Promise<File>;
  queryPermission(options: { mode: "read" }): Promise<PermissionState>;
  requestPermission(options: { mode: "read" }): Promise<PermissionState>;
}
type Picker = (options: { id: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<MapsHandle[]>;
const picker = () => (globalThis as { showOpenFilePicker?: Picker }).showOpenFilePicker;

/** null se o browser não tiver esta janela ou se ela falhar; "closed" se o jogador a fechou. */
export async function pickMaps(): Promise<MapsHandle | "closed" | null> {
  const show = picker();
  if (!show) return null;
  try {
    return (await show({ id: "maps", types: [{ description: "maps.db", accept: { "application/octet-stream": [".db"] } }] }))[0] ?? null;
  } catch (e) {
    return e instanceof DOMException && e.name === "AbortError" ? "closed" : null;
  }
}

export async function readFile(file: File): Promise<Library> {
  let buffer: ArrayBuffer;
  try { buffer = await file.arrayBuffer(); } catch { throw new FileError("unreadable"); }
  return readLibrary(buffer, file.lastModified);
}

/** Sobe quando `Library` mudar: o que estava guardado deixa de servir. */
const FORMAT = 1;
interface Kept { format: number; library: Library; handle: MapsHandle | null }
const DB = "vf-usc", STORE = "maps", KEY = "last";

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
/** Em modo privado pode falhar: a app funciona na mesma, só não se lembra. */
export const keepMaps = (library: Library, handle: MapsHandle | null): Promise<unknown> =>
  run("readwrite", (s) => s.put({ format: FORMAT, library, handle } satisfies Kept, KEY)).catch(() => undefined);
export const forgetMaps = (): Promise<unknown> => run("readwrite", (s) => s.delete(KEY)).catch(() => undefined);
export async function keptMaps(): Promise<Kept | null> {
  const kept = await run<Kept | undefined>("readonly", (s) => s.get(KEY)).catch(() => undefined);
  return kept?.format === FORMAT ? kept : null;
}
