/** Descobre a que mapa oficial corresponde cada mapa do USC. */
import type { ChartEntry } from "./types.ts";
import type { UscChart } from "./usc.ts";

/** public/usc-charts.json: os mapas do USC que o Tachi conhece, pelo início do hash. */
export interface KnownFile {
  /** [título, artista] */
  songs: [string, string][];
  /** hash → [posição em `songs`, dificuldade, nível, 1 se for oficial] */
  charts: Record<string, [number, string, number, 0 | 1]>;
}
export const HASH_LENGTH = 12;

/** Porque é que um mapa ficou de fora: feito por fãs, sem par nos oficiais, ou desconhecido (já apagado do USC). */
export type LeftOut = "fan" | "unmatched" | "unknown";
export type Match = { chart: ChartEntry } | { left: LeftOut };

/** Só letras e algarismos. Um título só com símbolos fica como está. */
const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") || s.trim();
/** No USC, todas as dificuldades acima de EXH são INF. */
const slotOf = (difficulty: string) => (["NOV", "ADV", "EXH"].includes(difficulty) ? difficulty : "INF");

interface Song { title: string; artist: string; charts: ChartEntry[]; folders: Set<string> }

export interface Matcher { match: (c: UscChart) => Match; lost: (hash: string) => Match }
let last: { charts: readonly ChartEntry[]; known: KnownFile; matcher: Matcher } | null = null;
/** Preparar as listas demora, e elas só mudam quando sai uma lista nova. */
export function matcherFor(charts: readonly ChartEntry[], known: KnownFile): Matcher {
  if (last?.charts !== charts || last.known !== known) last = { charts, known, matcher: createMatcher(charts, known) };
  return last.matcher;
}

function createMatcher(charts: readonly ChartEntry[], known: KnownFile): Matcher {
  const songs = new Map<number, Song>();
  for (const chart of charts) {
    let song = songs.get(chart.gameID);
    if (!song) songs.set(chart.gameID, (song = { title: chart.title, artist: chart.artist, charts: [], folders: new Set() }));
    song.charts.push(chart);
    const folder = chart.jacket?.split("/")[0];
    if (folder) song.folders.add(folder.toLowerCase());
  }
  const group = (keys: (s: Song) => Iterable<string>) => {
    const out = new Map<string, Song[]>();
    for (const song of songs.values()) for (const key of keys(song)) out.set(key, [...(out.get(key) ?? []), song]);
    return out;
  };
  const byFolder = group((s) => s.folders);
  const byTitle = group((s) => [norm(s.title)]);
  const sameArtist = (a: string, b: string) => {
    const x = norm(a), y = norm(b);
    return !!x && !!y && (x.includes(y) || y.includes(x));
  };
  const left = (why: LeftOut): Match => ({ left: why });

  /** A música, e se só o título e o artista a ligam (nada na pasta o confirma). */
  function songFor(c: UscChart): { song: Song; byName: boolean } | null {
    const numbered = /^\d+$/.test(c.folder);
    const own = numbered ? songs.get(Number(c.folder)) : undefined;
    const inFolder = numbered ? (own ? [own] : []) : byFolder.get(c.folder) ?? [];
    const titled = byTitle.get(norm(c.title)) ?? [];
    // Títulos repetidos: decide o artista.
    const named = titled.length > 1 ? titled.filter((s) => sameArtist(s.artist, c.artist)) : titled;
    const both = inFolder.filter((s) => titled.includes(s));
    if (both.length === 1) return { song: both[0]!, byName: false };
    // Uma pasta com um número pode ser o título da música ("2094"), e não o número dela.
    if (numbered && named.length === 1) return { song: named[0]!, byName: true };
    if (inFolder.length === 1) return { song: inFolder[0]!, byName: false };
    if (inFolder.length && titled.length) return null;
    return named.length === 1 ? { song: named[0]!, byName: true } : null;
  }

  const match = (c: UscChart): Match => {
    const entry = known.charts[c.hash.slice(0, HASH_LENGTH)];
    if (entry && !entry[3]) return left("fan");
    const found = songFor(c);
    if (!found) return left("unmatched");
    let options = found.song.charts.filter((x) => slotOf(x.difficulty) === c.slot);
    // Quase nenhuma música tem duas dificuldades de topo: aí decide o nível.
    if (options.length > 1) options = options.filter((x) => Math.floor(x.levelNum) === c.level);
    const chart = options.length === 1 ? options[0]! : null;
    // Só pelo nome, um nível muito diferente quer dizer que é outro mapa, quase sempre de fãs.
    if (!chart || (found.byName && Math.abs(Math.floor(chart.levelNum) - c.level) > 1)) return left("unmatched");
    return { chart };
  };

  /** Um mapa com scores que já não está no USC: só se sabe quem é se o Tachi o conhecer. */
  const lost = (hash: string): Match => {
    const entry = known.charts[hash.slice(0, HASH_LENGTH)];
    if (!entry) return left("unknown");
    const [title, artist] = known.songs[entry[0]]!;
    return match({ hash, title, artist, slot: entry[1], level: entry[2], folder: "" });
  };
  return { match, lost };
}
