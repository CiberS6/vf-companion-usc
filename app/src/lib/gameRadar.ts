import { MAX_REACH, RADAR_GOAL_SIGMAS, SCORE_STEP } from "../config.ts";
import { predict } from "./model.ts";
import type { ChartIndex, PlayerModel } from "./model.ts";
import type { ChartEntry, Radar } from "./types.ts";
import { RADAR_KEYS } from "./types.ts";
import type { RatedPb } from "./volforce.ts";

const TOP = 50;
/** No jogo os valores de cada chart vão de 0 a 200. */
const MAX_VALUE = 200;
/** Parte do radar que vem do score. Na arcada, os outros 25% vêm do EX score, que o USC não guarda. */
const SCORE_SHARE = 0.75;
/** Máximo de cada atributo na arcada: 50 charts de nível 20 com valor 200 e EX score perfeito. */
export const GAME_RADAR_MAX = 250;

/** Quanto um chart dá a um atributo. Fórmula descoberta por jogadores, com o nível inteiro: https://note.com/cloudy_boy/n/n458e55e6a91b */
export function radarPoints(level: number, value: number, score: number): number {
  // O jogo corta a percentagem do score às centésimas (98.22%).
  const percent = Math.floor(score / 1000) / 10_000;
  return (1.5 + 0.05 * Math.floor(level)) * Math.min(MAX_VALUE, value) * SCORE_SHARE * percent;
}

export interface RadarSource {
  rated: RatedPb;
  points: number;
}

export interface GameRadar {
  values: Radar;
  /** Os charts que contam para cada atributo, do que dá mais para o que dá menos. */
  sources: Record<keyof Radar, RadarSource[]>;
}

/**
 * Radar do jogador como no jogo: os 50 melhores de cada atributo, uma dificuldade por música.
 */
export function gameRadar(rated: RatedPb[], charts: readonly ChartEntry[]): GameRadar {
  const entries = new Map(charts.map((c) => [c.chartID, c]));
  const values = {} as Radar;
  const sources = {} as GameRadar["sources"];
  for (const key of RADAR_KEYS) {
    const bySong = new Map<string, RadarSource>();
    for (const r of rated) {
      const entry = entries.get(r.pb.chartID);
      if (!entry?.radar) continue;
      const points = radarPoints(r.chart.levelNum, entry.radar[key], r.pb.scoreData.score);
      if (points > (bySong.get(r.pb.songID)?.points ?? 0)) bySong.set(r.pb.songID, { rated: r, points });
    }
    sources[key] = [...bySong.values()].sort((a, b) => b.points - a.points).slice(0, TOP);
    values[key] = sources[key].reduce((s, x) => s + x.points, 0) / 100;
  }
  return { values, sources };
}

export interface RadarGoal {
  chart: ChartEntry;
  current: RatedPb | null;
  /** Score que o jogador tem cerca de 40% de hipótese de fazer. */
  score: number;
  /** Quanto sobe o atributo no radar do jogador. */
  gain: number;
  /** Quanto o mapa passava a valer nesse atributo, na escala do radar. */
  worth: number;
}

export const RADAR_SORTS = ["gain", "hardest", "easiest"] as const;
export type RadarSort = (typeof RADAR_SORTS)[number];
/** `level` é o nível inteiro; `top` é a dificuldade máxima. null não filtra. */
export interface RadarFilter { level: number | null; top: number | null; played: "" | "new" | "played" }

/** Filtra e ordena a lista completa. Em caso de empate, vem primeiro o que sobe mais. */
export function arrangeRadarGoals(goals: RadarGoal[], { level, top, played }: RadarFilter, sort: RadarSort, index: ChartIndex): RadarGoal[] {
  const way = sort === "gain" ? 0 : sort === "hardest" ? -1 : 1;
  return goals
    .filter((g) => (level === null || Math.floor(g.chart.levelNum) === level)
      && (top === null || index.features.get(g.chart.chartID)!.d <= top)
      && (!played || (played === "new") === (g.current === null)))
    .sort((a, b) => way * (a.chart.levelNum - b.chart.levelNum) || b.gain - a.gain);
}

/**
 * Mapas que mais sobem um atributo do radar.
 */
export function radarGoals(
  key: keyof Radar, radar: GameRadar, rated: RatedPb[], index: ChartIndex, model: PlayerModel,
): RadarGoal[] {
  const entries = new Map(index.charts.map((c) => [c.chartID, c]));
  const pbs = new Map(rated.map((r) => [r.pb.chartID, r]));
  const sources = radar.sources[key];
  const bySong = new Map(sources.flatMap((s) => {
    const entry = entries.get(s.rated.pb.chartID);
    return entry ? [[entry.gameID, s.points] as const] : [];
  }));
  const floor = sources.length < TOP ? 0 : sources[TOP - 1]!.points;
  const out: RadarGoal[] = [];
  for (const chart of index.charts) {
    if (!chart.radar) continue;
    const current = pbs.get(chart.chartID) ?? null;
    const level = current?.chart.levelNum ?? chart.levelNum;
    const now = bySong.get(chart.gameID) ?? floor;
    if (radarPoints(level, chart.radar[key], 10_000_000) <= now) continue;
    const features = index.features.get(chart.chartID)!;
    if (!current && features.d > model.experience + MAX_REACH) continue;
    const pbScore = current?.pb.scoreData.score ?? null;
    const { mu, sigma } = predict(model, features, pbScore);
    const score = Math.floor((10_000_000 - Math.exp(mu - RADAR_GOAL_SIGMAS * sigma)) / SCORE_STEP) * SCORE_STEP;
    if (score <= (pbScore ?? 0)) continue;
    const points = radarPoints(level, chart.radar[key], score);
    const gain = (points - now) / 100;
    if (gain >= 0.005) out.push({ chart, current, score, gain, worth: points / 100 });
  }
  return out.sort((a, b) => b.gain - a.gain);
}
