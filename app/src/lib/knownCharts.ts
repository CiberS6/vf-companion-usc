import { CHARTS_CHECK_MS, CHARTS_WAIT_MS, MIN_CHART_RATIO, SEEDS_BASE } from "../config.ts";
import type { ListStore } from "./chartList.ts";
import { HASH_LENGTH } from "./uscMatch.ts";
import type { KnownFile } from "./uscMatch.ts";

/**
 * Os mapas do USC que o Tachi conhece, oficiais e de fãs, pelo hash. A app traz uma cópia e vai buscar a mais recente
 * sozinha: um mapa oficial novo passa a dar volforce sem ser preciso atualizar a app. Só recebe: não envia nada.
 */
export const KNOWN_FILES = ["charts-usc-controller.json", "songs-usc.json"] as const;
interface SeedChart { songID: string; difficulty: string; levelNum: number; data: { hashSHA1: string; isOfficial: boolean } }
interface SeedSong { id: string; title: string; artist: string }

export function knownFrom(charts: readonly SeedChart[], songs: readonly SeedSong[]): KnownFile {
  const byID = new Map(songs.map((s) => [s.id, s]));
  const at = new Map<string, number>();
  const out: KnownFile = { songs: [], charts: {} };
  for (const { songID, difficulty, levelNum, data } of charts) {
    const song = byID.get(songID);
    if (!song) throw new Error(`Mapa sem música: ${data.hashSHA1}`);
    if (!at.has(songID)) at.set(songID, out.songs.push([song.title, song.artist]) - 1);
    const key = data.hashSHA1.slice(0, HASH_LENGTH);
    if (key in out.charts) throw new Error(`Dois hashes começam por ${key}: aumenta HASH_LENGTH`);
    out.charts[key] = [at.get(songID)!, difficulty, levelNum, data.isOfficial ? 1 : 0];
  }
  return out;
}

const size = (k: KnownFile) => Object.keys(k.charts).length;
/** Só serve se estiver inteira: uma lista a meio punha mapas oficiais de fora. */
export function isWholeList(own: KnownFile, other: unknown): other is KnownFile {
  const k = other as KnownFile | null;
  return !!k && Array.isArray(k.songs) && !!k.charts && typeof k.charts === "object" && size(k) >= size(own) * MIN_CHART_RATIO
    && Object.values(k.charts).every((c) => Array.isArray(c) && Array.isArray(k.songs[c[0]]) && typeof c[1] === "string" && Number.isFinite(c[2]));
}

const NAME = "vf-usc-known-charts", KEY = "/known-charts.json";
const cacheStore: ListStore<KnownFile> = {
  async read() {
    const found = "caches" in globalThis ? await (await caches.open(NAME)).match(KEY) : undefined;
    return found ? { file: await found.json(), checkedAt: Number(found.headers.get("X-Checked")) || 0 } : null;
  },
  async write(file, checkedAt) {
    if ("caches" in globalThis) await (await caches.open(NAME)).put(KEY, new Response(JSON.stringify(file), { headers: { "X-Checked": String(checkedAt) } }));
  },
};

/** `own`: a que veio com a app. Tal como na lista de mapas, se a rede for lenta a nova fica para a próxima abertura. */
export async function latestKnown(own: KnownFile, { store = cacheStore, now = Date.now(), wait = CHARTS_WAIT_MS, get = fetch as typeof fetch } = {}): Promise<KnownFile> {
  const saved = await store.read().catch(() => null);
  const best = isWholeList(own, saved?.file) ? saved.file : own;
  if (saved && now >= saved.checkedAt && now - saved.checkedAt < CHARTS_CHECK_MS * 4) return best;
  const online = (async () => {
    const [charts, songs] = await Promise.all(KNOWN_FILES.map(async (f) => {
      const res = await get(`${SEEDS_BASE}/${f}`);
      if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
      return res.json() as Promise<unknown>;
    }));
    const next = knownFrom(charts as SeedChart[], songs as SeedSong[]);
    if (!isWholeList(own, next)) return best;
    await store.write(next, now).catch(() => undefined);
    return next;
  })().catch(() => best);
  return Promise.race([online, new Promise<KnownFile>((done) => { setTimeout(() => done(best), wait); })]);
}
