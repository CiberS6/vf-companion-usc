/** Transforma o que se leu do maps.db no que o resto da app conhece: recordes, sessões, tentativas e histórico. */
import { SESSION_GAP_MS, USC_NOTES_RATIO } from "../config.ts";
import { addToHistory } from "./storage.ts";
import type { HistoryPoint } from "./storage.ts";
import type { ApiChart, ApiScore, ApiSong, ChartEntry, Lamp, PB, PbsBody, PlaySession } from "./types.ts";
import type { Library } from "./usc.ts";
import { matcherFor } from "./uscMatch.ts";
import type { KnownFile, LeftOut, Match } from "./uscMatch.ts";
import { B50_SIZE, chartVolforce, gradeOf, hasMaxxive, sumVolforce } from "./volforce.ts";

/** Só há um jogador por ficheiro. O número separa o que a app guarda dele do que é do aparelho. */
export const LOCAL_USER = 1;

export interface PlayerData {
  user: { id: number; username: string };
  body: PbsBody;
  /** Quando o maps.db foi lido. */
  fetchedAt: number;
  /** Da mais recente para a mais antiga. */
  sessions: PlaySession[];
  /** Todas as plays de cada mapa, da mais antiga para a mais recente. */
  attempts: ReadonlyMap<string, ApiScore[]>;
  /** O volforce no fim de cada dia em que se jogou. */
  history: HistoryPoint[];
  /** Mapas oficiais que estão no USC do jogador. Só estes se recomendam. */
  owned: ReadonlySet<string>;
  /** Notas de cada mapa no USC, só dos que o jogador já acabou. */
  notes: ReadonlyMap<string, number>;
  /** Os ficheiros no USC do jogador e o mapa oficial de cada um. */
  installed: readonly { hash: string; chartID: string }[];
  outside: Outside;
}
/** O que o ficheiro tem e não conta. */
export interface Outside {
  charts: Record<Exclude<LeftOut, "unknown">, number>;
  plays: Record<LeftOut | "auto" | "easier", number>;
}

const LAMPS: Lamp[] = ["FAILED", "CLEAR", "EXCESSIVE CLEAR", "MAXXIVE CLEAR", "ULTIMATE CHAIN", "PERFECT ULTIMATE CHAIN"];
const apiChart = ({ chartID, levelNum, difficulty, gameID, sTier }: ChartEntry): ApiChart =>
  ({ chartID, levelNum, difficulty, data: { inGameID: gameID, ...(sTier !== null && { sTier: { value: sTier } }) } });
const songID = (chart: ChartEntry) => `S${chart.gameID}`;
const apiSong = (chart: ChartEntry): ApiSong => ({ id: songID(chart), title: chart.title, artist: chart.artist });

export function playerFrom(library: Library, charts: readonly ChartEntry[], known: KnownFile, username: string): PlayerData {
  const { match, lost } = matcherFor(charts, known);
  const matches = new Map<string, Match>();
  const owned = new Set<string>();
  const installed: { hash: string; chartID: string }[] = [];
  const outside: Outside = { charts: { fan: 0, unmatched: 0 }, plays: { fan: 0, unmatched: 0, unknown: 0, ...library.skipped } };
  for (const c of library.charts) {
    const m = match(c);
    if ("chart" in m) { owned.add(m.chart.chartID); installed.push({ hash: c.hash, chartID: m.chart.chartID }); }
    else if (m.left !== "unknown") outside.charts[m.left]++;
    // O mesmo mapa pode estar em duas pastas, e só uma dizer qual é.
    if (!("chart" in (matches.get(c.hash) ?? {}))) matches.set(c.hash, m);
  }

  const chartById = new Map<string, ChartEntry>();
  const attempts = new Map<string, ApiScore[]>();
  const notes = new Map<string, number>();
  const pbs = new Map<string, PB>();
  const vfs = new Map<string, number>();
  const sessions: PlaySession[] = [];
  let history: HistoryPoint[] = [];
  /** Os recordes de quando a sessão começou. */
  let before = new Map<string, PB>();
  let total = 0;
  const since = hasMaxxive() ? library.plays.find((p) => p.lamp === "MAXXIVE CLEAR")?.at ?? Infinity : Infinity;
  library.plays.forEach((play, i) => {
    let found = matches.get(play.hash);
    if (!found) matches.set(play.hash, (found = lost(play.hash)));
    if (!("chart" in found)) { outside.plays[found.left]++; return; }
    const { chart } = found;
    const { chartID } = chart;
    const lamp = play.lamp === "MAXXIVE CLEAR" && !hasMaxxive() ? "EXCESSIVE CLEAR" : play.lamp;
    const { score, crit, near, error, combo, at } = play;
    chartById.set(chartID, chart);
    if (play.whole) notes.set(chartID, crit + near + error);
    const scoreData = { score, lamp, judgements: { critical: crit, near, miss: error }, optional: { maxCombo: combo } };
    const entry: ApiScore = { scoreID: `P${i}`, chartID, songID: songID(chart), timeAchieved: at, scoreData };
    const tries = attempts.get(chartID);
    if (tries) tries.push(entry); else attempts.set(chartID, [entry]);

    let session = sessions.at(-1);
    if (!session || at - session.session.timeEnded > SESSION_GAP_MS) {
      session = { session: { sessionID: `${at}`, timeStarted: at, timeEnded: at }, scores: [], scoreInfo: [], charts: [], songs: [] };
      sessions.push(session);
      before = new Map(pbs);
    }
    session.session.timeEnded = at;
    session.scores.push(entry);
    const previousPB = before.get(chartID);
    session.scoreInfo.push({ scoreID: entry.scoreID, ...(previousPB && { previousPB: { scoreData: { score: previousPB.scoreData.score, lamp: previousPB.scoreData.lamp } } }) });
    if (!session.charts.some((c) => c.chartID === chartID)) { session.charts.push(apiChart(chart)); session.songs.push(apiSong(chart)); }

    // Tal como no jogo, o recorde junta o melhor score e o melhor clear, mesmo de plays diferentes.
    const old = pbs.get(chartID);
    const better = !old || score > old.scoreData.score;
    const top = old && !better ? old : { chartID, songID: entry.songID, timeAchieved: at, ...(at >= since && { maxxive: true }), scoreData: { ...scoreData, grade: gradeOf(score) } };
    const best = old && LAMPS.indexOf(old.scoreData.lamp) > LAMPS.indexOf(lamp) ? old.scoreData.lamp : lamp;
    pbs.set(chartID, { ...top, scoreData: { ...top.scoreData, lamp: best } });
    const vf = chartVolforce(chart.levelNum, top.scoreData.score, best);
    if (vf !== vfs.get(chartID)) {
      vfs.set(chartID, vf);
      total = sumVolforce([...vfs.values()].sort((a, b) => b - a).slice(0, B50_SIZE));
    }
    history = addToHistory(history, { at, total });
  });
  return {
    user: { id: LOCAL_USER, username }, fetchedAt: library.readAt, sessions: sessions.reverse(), attempts, history, owned, notes, installed, outside,
    body: { pbs: [...pbs.values()], charts: [...chartById.values()].map(apiChart), songs: [...new Map([...chartById.values()].map((c) => [songID(c), apiSong(c)])).values()] },
  };
}

/** A lista de mapas com as notas do USC, que dizem quanto custa um near. Nos que faltam, uma estimativa. */
export const withUscNotes = (charts: readonly ChartEntry[], notes: ReadonlyMap<string, number>): ChartEntry[] =>
  charts.map((c) => ({ ...c, maxChain: notes.get(c.chartID) ?? (c.maxChain === null ? null : Math.round(c.maxChain * USC_NOTES_RATIO)) }));
