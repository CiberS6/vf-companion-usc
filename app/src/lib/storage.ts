import { HISTORY_DAYS, VISIT_PLAYERS } from "../config.ts";
import { cleanBlocks, cleanNames, DEFAULT_BLOCKS, isSession } from "./session.ts";
import type { Block, PhaseNames, SessionItem } from "./session.ts";
import { cleanGoals, mergeGoals } from "./goals.ts";
import type { Goals } from "./goals.ts";
import { cleanMet, mergeMet } from "./met.ts";
import type { Met } from "./met.ts";
import { addVisit, upgradeSnapshot } from "./visits.ts";
import type { Snapshot, Visits } from "./visits.ts";
import { cleanSaved, mergeSaved } from "./savedSessions.ts";
import type { SavedSession } from "./savedSessions.ts";
import { cleanChoice } from "./random.ts";
import type { RandomChoice } from "./random.ts";
import { cleanNotes, isPart, marksOf } from "./notes.ts";
import type { Notes } from "./notes.ts";
import type { Part } from "./chartParts.ts";
import { FORMULAS } from "./volforce.ts";
import type { Formula } from "./volforce.ts";

/** O que fica guardado neste browser. Em modo privado a página funciona na mesma, só não se lembra. */
const PREFIX = "vf-usc:";

function read(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(PREFIX + key) ?? "null"); } catch { return null; }
}
function write(key: string, value: unknown): void {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* sem espaço ou modo privado */ }
}
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((x) => typeof x === "string") : []);

/** Favoritos e mapas escondidos. São do aparelho, não de um jogador. */
export interface Marks {
  favourites: ReadonlySet<string>;
  hidden: ReadonlySet<string>;
}
export function readMarks(): Marks {
  const raw = read("marks") as { favourites?: unknown; hidden?: unknown } | null;
  return { favourites: new Set(strings(raw?.favourites)), hidden: new Set(strings(raw?.hidden)) };
}
const keepMarks = (m: Marks) => write("marks", { favourites: [...m.favourites], hidden: [...m.hidden] });
const listOf = (m: Marks, id: string): keyof Marks | null => (m.favourites.has(id) ? "favourites" : m.hidden.has(id) ? "hidden" : null);
const record = (key: string) => {
  const raw = read(key);
  return (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
};
/** Guarda também quando mudou cada mapa, para a cópia dos dados saber o que é mais recente. */
export function writeMarks(m: Marks): void {
  const old = readMarks();
  const changed = [...new Set([old, m].flatMap((x) => [...x.favourites, ...x.hidden]))].filter((id) => listOf(old, id) !== listOf(m, id));
  if (!changed.length) return;
  const times = record("marks-at");
  write("marks-at", { ...times, ...Object.fromEntries(changed.map((id) => [id, Math.max(Date.now(), (Number(times[id]) || 0) + 1)])) });
  keepMarks(m);
}

/** Favoritos, escondidos e partes marcadas, com a hora de cada um. Os de antes de haver horas contam como muito antigos. */
export function readNotes(): Notes {
  const marks = readMarks(), times = record("marks-at"), parts = allParts(), info = record("chart-parts-info");
  return cleanNotes({
    marks: Object.fromEntries([...new Set([...marks.favourites, ...marks.hidden, ...Object.keys(times)])].map((id) => [id, { list: listOf(marks, id), at: Number(times[id]) || 1 }])),
    parts: Object.fromEntries([...new Set([...Object.keys(parts), ...Object.keys(info)])].map((id) => [id, { at: 1, ...(info[id] as object | undefined), parts: readParts(id) }])),
  });
}
export function writeNotes(notes: Notes): void {
  keepMarks(marksOf(notes));
  write("marks-at", Object.fromEntries(Object.entries(notes.marks).map(([id, m]) => [id, m.at])));
  write("chart-parts", Object.fromEntries(Object.entries(notes.parts).flatMap(([id, p]) => (p.parts.length ? [[id, p.parts]] : []))));
  write("chart-parts-info", Object.fromEntries(Object.entries(notes.parts).map(([id, { parts: _, ...info }]) => [id, info])));
}

/** Marca ou desmarca. Um mapa não pode ser favorito e estar escondido ao mesmo tempo. */
export function toggleMark(marks: Marks, list: keyof Marks, chartID: string): Marks {
  const other = list === "favourites" ? "hidden" : "favourites";
  const next = new Set(marks[list]);
  const rest = new Set(marks[other]);
  if (!next.delete(chartID)) { next.add(chartID); rest.delete(chartID); }
  return { [list]: next, [other]: rest } as unknown as Marks;
}

export interface HistoryPoint {
  at: number;
  total: number;
}
const day = (at: number) => new Date(at).toDateString();

/** Um ponto por dia: o último valor visto nesse dia. */
export function addToHistory(history: HistoryPoint[], point: HistoryPoint): HistoryPoint[] {
  return [...history.filter((p) => day(p.at) !== day(point.at)), point].sort((a, b) => a.at - b.at).slice(-HISTORY_DAYS);
}
/** Jogadores com alguma coisa guardada neste aparelho. */
export function storedUsers(): number[] {
  try {
    const ids = Object.keys(localStorage).flatMap((key) => /^vf-usc:(?:goals|goals-met|saved-sessions|session):(\d+)$/.exec(key)?.[1] ?? []);
    return [...new Set(ids)].map(Number);
  } catch { return []; }
}

export function readSession(userId: number): SessionItem[] | null {
  const raw = read(`session:${userId}`);
  return isSession(raw) ? raw : null;
}
/** Quando o jogador mudou a lista pela última vez, para a cópia dos dados saber qual é a mais recente. 0 = nunca. */
export const readSessionAt = (userId: number): number => { const at = read(`session-at:${userId}`); return Number.isFinite(at) ? at as number : 0; };
export const writeSessionAt = (userId: number, at: number) => write(`session-at:${userId}`, at);
export const writeSession = (userId: number, items: SessionItem[]) => write(`session:${userId}`, items);

/** Nomes das partes da sessão e a última play que já contou para ela. */
export const readSessionNames = (userId: number): PhaseNames => cleanNames(read(`session-names:${userId}`));
export const writeSessionNames = (userId: number, names: PhaseNames) => write(`session-names:${userId}`, names);
export const readPlaysAt = (userId: number): number | undefined => { const at = read(`session-plays-at:${userId}`); return Number.isFinite(at) ? at as number : undefined; };
export const writePlaysAt = (userId: number, at: number) => write(`session-plays-at:${userId}`, at);

/** Sessões guardadas com nome, por jogador. Junta ao que já lá está, por causa dos outros separadores do browser. */
export const readSaved = (userId: number): SavedSession[] => cleanSaved(read(`saved-sessions:${userId}`));
export const writeSaved = (userId: number, saved: SavedSession[]) => write(`saved-sessions:${userId}`, mergeSaved(readSaved(userId), saved));

/** Objetivo escolhido em cada mapa, por jogador. */
export const readGoals = (userId: number): Goals => cleanGoals(read(`goals:${userId}`));
/** Junta ao que já lá está, porque outro separador do browser pode ter guardado entretanto. */
export const writeGoals = (userId: number, goals: Goals) => write(`goals:${userId}`, mergeGoals(readGoals(userId), goals));

/** Objetivos já cumpridos, por jogador. Junta ao que já lá está, como os objetivos. */
export const readMet = (userId: number): Met[] => cleanMet(read(`goals-met:${userId}`));
export const writeMet = (userId: number, met: Met[]) => write(`goals-met:${userId}`, mergeMet(readMet(userId), met));

const isSnapshot = (s: unknown): s is Snapshot =>
  !!s && Number.isFinite((s as Snapshot).at) && !!(s as Snapshot).pbs && typeof (s as Snapshot).pbs === "object";
/** Guarda os scores de agora e devolve os da visita anterior, ou null se for a primeira. */
export function recordVisit(userId: number, now: Snapshot): Snapshot | null {
  const raw = read("visits");
  const all = (Array.isArray(raw) ? raw : []).filter((v): v is Visits & { userId: number } =>
    Number.isFinite(v?.userId) && isSnapshot(v.last) && (v.base === null || isSnapshot(v.base)));
  const mine = all.find((v) => v.userId === userId);
  const next = addVisit(mine ? { base: mine.base && upgradeSnapshot(mine.base), last: upgradeSnapshot(mine.last) } : null, now);
  write("visits", [{ userId, base: next.base, last: next.last }, ...all.filter((v) => v.userId !== userId)].slice(0, VISIT_PLAYERS));
  return next.base;
}

/** As partes que o jogador está a preparar: são do aparelho. */
export const readSessionBlocks = (): Block[] => cleanBlocks(read("session-options")) ?? [...DEFAULT_BLOCKS];
export const writeSessionBlocks = (blocks: readonly Block[]) => write("session-options", blocks);
/** As partes com que se fez a lista de agora. */
export const readBuiltBlocks = (userId: number): Block[] | undefined => cleanBlocks(read(`session-blocks:${userId}`)) ?? undefined;
export const writeBuiltBlocks = (userId: number, blocks: readonly Block[]) => write(`session-blocks:${userId}`, blocks);

export const readRandom = (): RandomChoice => cleanChoice(read("random"));
export const writeRandom = (choice: RandomChoice) => write("random", choice);

/** O nome que o jogador quer ver no perfil e nas imagens. */
export const readName = (): string => { const name = read("name"); return typeof name === "string" ? name : ""; };
export const writeName = (name: string) => write("name", name);

export const readFormula = (): Formula => { const saved = read("formula"); return FORMULAS.find((f) => f === saved) ?? "vf7"; };
export const writeFormula = (formula: Formula) => write("formula", formula);
/** null: o jogador ainda não escolheu, e a app decide pelos scores dele. */
export const readMaxxive = (): boolean | null => { const saved = read("maxxive"); return typeof saved === "boolean" ? saved : null; };
export const writeMaxxive = (on: boolean) => write("maxxive", on);

/** O resumo de sessão que o jogador já fechou. */
export const readRecapSeen = (userId: number): string => String(read(`recap-seen:${userId}`) ?? "");
export const writeRecapSeen = (userId: number, seen: string) => write(`recap-seen:${userId}`, seen);
/** Mapas novos que o jogador já deu como vistos. */
export const readChartsSeen = (): string[] => strings(read("charts-seen"));
export const writeChartsSeen = (ids: string[]) => write("charts-seen", ids);

/** Partes marcadas pelo jogador em cada chart. São do aparelho, como os favoritos. */
const allParts = () => record("chart-parts");
export function readParts(chartID: string): Part[] {
  const raw = allParts()[chartID];
  return Array.isArray(raw) ? raw.filter(isPart) : [];
}
export function writeParts(chartID: string, parts: Part[]): void {
  const all = record("chart-parts-info");
  const before = Number((all[chartID] as { at?: unknown } | undefined)?.at) || 0;
  write("chart-parts-info", { ...all, [chartID]: { at: Math.max(Date.now(), before + 1) } });
  const { [chartID]: _, ...rest } = allParts();
  write("chart-parts", parts.length ? { ...rest, [chartID]: parts } : rest);
}
export const readStrengthShown = (): boolean => read("skill-strength") === true;
export const writeStrengthShown = (on: boolean) => write("skill-strength", on);

export const readPartsShown = (): boolean => read("chart-parts-shown") !== false;
export const writePartsShown = (on: boolean) => write("chart-parts-shown", on);
