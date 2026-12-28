/** Lê o maps.db do USC. Tudo acontece neste browser: o ficheiro nunca sai dele e nunca é alterado. */
import { WINDOWS } from "../config.ts";
import { Sqlite, SqliteError } from "./sqlite.ts";
import type { Lamp } from "./types.ts";

export interface UscChart {
  hash: string;
  title: string;
  artist: string;
  level: number;
  /** NOV, ADV, EXH ou INF. O USC só conhece quatro. */
  slot: string;
  /** Nome da pasta da música, em minúsculas. */
  folder: string;
}
export interface UscPlay {
  hash: string;
  score: number;
  lamp: Lamp;
  crit: number;
  near: number;
  error: number;
  combo: number;
  /** Milissegundos. */
  at: number;
  /** Chegou ao fim: as notas contadas são as do mapa todo. */
  whole: boolean;
}
/** O que interessa de um maps.db. É isto que fica guardado no browser. */
export interface Library {
  charts: UscChart[];
  plays: UscPlay[];
  /** Plays que não contam: com ajudas automáticas, ou com janelas de tempo mais largas do que as normais. */
  skipped: { auto: number; easier: number };
  /** Quando o ficheiro foi lido, e quando foi alterado pela última vez. */
  readAt: number;
  fileAt: number;
}

export type FileErrorKind = "not-usc" | "old" | "no-scores" | "damaged" | "unreadable";
export class FileError extends Error {
  readonly kind: FileErrorKind;
  constructor(kind: FileErrorKind, detail = kind as string) { super(detail); this.name = "FileError"; this.kind = kind; }
}

interface Result { score: number; crit: number; near: number; miss: number; gauge: number; gaugeType: number; gaugeOpt: number }
/** Só existe num USC modificado com a barra MAXXIVE. */
const MAXXIVE_GAUGE = 4;
const isHard = ({ gaugeType, gaugeOpt }: Result) => gaugeType === 1 || (gaugeType === 3 && gaugeOpt > 4);

/** Um near vale metade: o score diz quantas notas tem o mapa. Se faltarem, a música não foi até ao fim. */
export function isWhole({ score, crit, near, miss }: Result): boolean {
  const hits = crit + near + miss;
  if (!score || !hits) return false;
  const all = (10_000_000 * (2 * crit + near)) / (2 * score);
  return Math.abs(all - hits) <= hits * 0.001 + 0.6;
}

/** O mesmo clear que o USC mostra no fim da música (CalculateBadge). Uma música a meio nunca é um clear. */
export function lampOf(r: Result): Lamp {
  if (r.score >= 10_000_000) return "PERFECT ULTIMATE CHAIN";
  if (!isWhole(r)) return "FAILED";
  if (r.miss === 0) return "ULTIMATE CHAIN";
  if (r.gaugeType === 0) return r.gauge >= 0.7 ? "CLEAR" : "FAILED";
  if (r.gauge <= 0) return "FAILED";
  return r.gaugeType === MAXXIVE_GAUGE ? "MAXXIVE CLEAR" : isHard(r) ? "EXCESSIVE CLEAR" : "CLEAR";
}

const CHART_COLUMNS = ["title", "artist", "diff_shortname", "path", "level", "hash"] as const;
const SCORE_COLUMNS = [
  "score", "crit", "near", "miss", "combo", "gauge", "gauge_type", "gauge_opt", "auto_flags", "timestamp", "chart_hash",
  "window_perfect", "window_good", "window_hold", "window_miss", "window_slam",
] as const;

export function readLibrary(buffer: ArrayBuffer, fileAt: number, readAt = Date.now()): Library {
  try {
    const db = new Sqlite(buffer);
    if (!db.has("Charts") || !db.has("Scores")) throw new FileError("not-usc");
    const lacks = (table: string, wanted: readonly string[]) => wanted.some((c) => !db.columns(table).includes(c));
    if (lacks("Charts", CHART_COLUMNS) || lacks("Scores", SCORE_COLUMNS)) throw new FileError("old");
    const num = (v: unknown) => (typeof v === "number" ? v : 0);
    const str = (v: unknown) => (v === null ? "" : String(v));
    const charts = db.rows("Charts", CHART_COLUMNS).map((c): UscChart => ({
      hash: str(c.hash).toLowerCase(), title: str(c.title), artist: str(c.artist), level: num(c.level), slot: str(c.diff_shortname).toUpperCase(),
      folder: (str(c.path).split(/[\\/]/).at(-2) ?? "").toLowerCase(),
    }));
    const skipped = { auto: 0, easier: 0 };
    const plays = db.rows("Scores", SCORE_COLUMNS).flatMap((s): UscPlay[] => {
      if (num(s.auto_flags)) { skipped.auto++; return []; }
      // Mais apertadas do que as normais contam: só tornam o score mais difícil.
      if (WINDOWS.some(([column, most]) => num(s[column]) > most)) { skipped.easier++; return []; }
      const r: Result = { score: num(s.score), crit: num(s.crit), near: num(s.near), miss: num(s.miss), gauge: num(s.gauge), gaugeType: num(s.gauge_type), gaugeOpt: num(s.gauge_opt) };
      return [{
        hash: str(s.chart_hash).toLowerCase(), score: Math.min(10_000_000, r.score), lamp: lampOf(r), crit: r.crit, near: r.near, error: r.miss,
        combo: num(s.combo), at: num(s.timestamp) * 1000, whole: isWhole(r),
      }];
    }).sort((a, b) => a.at - b.at);
    if (!plays.length) throw new FileError("no-scores");
    return { charts, plays, skipped, readAt, fileAt };
  } catch (e) {
    if (e instanceof FileError) throw e;
    if (e instanceof SqliteError && e.message === "not a database") throw new FileError("not-usc");
    throw new FileError("damaged", e instanceof Error ? e.message : String(e));
  }
}
