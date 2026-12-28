import { FRESH_SESSIONS, USE_SKILLS_IN_PREDICTIONS } from "../config.ts";
import { fitCombos, fitFresh, fitNewLamps, fitReplays, sessionTries } from "./calibration.ts";
import { gameRadar } from "./gameRadar.ts";
import type { GameRadar } from "./gameRadar.ts";
import { fitModel, fitSamples } from "./model.ts";
import type { ChartIndex, PlayerModel, Sample } from "./model.ts";
import { replaySessions } from "./plays.ts";
import type { PlayedSession } from "./plays.ts";
import { countUnplayed, recommend, recommendUc } from "./recommend.ts";
import type { Recommendation, UcRecommendation } from "./recommend.ts";
import { withUscNotes } from "./uscPlayer.ts";
import type { PlayerData } from "./uscPlayer.ts";
import { summarizeVolforce } from "./volforce.ts";
import type { VolforceSummary } from "./volforce.ts";

/** A sessão mais recente, já com o VF que cada play deu, e quando acabou. */
export interface Recap { ended: number; session: PlayedSession }

/** Tudo o que a interface precisa de saber sobre um jogador. */
export interface Player {
  data: PlayerData;
  /** Só os mapas que o jogador tem no USC: é o que se pesquisa, recomenda e sorteia. */
  index: ChartIndex;
  summary: VolforceSummary;
  samples: Sample[];
  /** null quando nenhum PB serve para o modelo. */
  model: PlayerModel | null;
  recommendations: Recommendation[];
  ucs: UcRecommendation[];
  /** Mapas nunca jogados que ainda podem entrar no B50. */
  unplayed: number;
  radar: GameRadar;
  lastScoreAt: number | null;
  recap: Recap | null;
}

/** O volforce e o modelo, sem as recomendações. `all`: a lista oficial inteira. */
export function fitPlayer(data: PlayerData, all: ChartIndex) {
  const index = { ...all, charts: withUscNotes(all.charts.filter((c) => data.owned.has(c.chartID)), data.notes) };
  const summary = summarizeVolforce(data.body);
  const samples = fitSamples(summary, index);
  const model = samples.length ? fitModel(samples, USE_SKILLS_IN_PREDICTIONS) : null;
  if (model) {
    const tries = data.sessions.slice(0, FRESH_SESSIONS).flatMap(sessionTries);
    model.fresh = fitFresh(tries, model, index);
    model.replays = fitReplays(tries, model, index);
    model.combos = fitCombos(tries, model, index);
    model.newLamps = fitNewLamps(tries, model, index, samples);
    model.recent = new Map([...data.attempts].map(([id, plays]) => [id, plays.map((p) => p.scoreData)]));
  }
  return { index, summary, samples, model };
}

export function analyzePlayer(data: PlayerData, all: ChartIndex): Player {
  const { index, summary, samples, model } = fitPlayer(data, all);
  const latest = data.sessions[0];
  const [session] = latest ? replaySessions([latest], summary.rated) : [];
  return {
    data, index, summary, samples, model,
    recommendations: model ? recommend(summary, index, model, samples) : [],
    ucs: model ? recommendUc(summary, index, model, samples) : [],
    unplayed: countUnplayed(summary, index),
    radar: gameRadar(summary.rated, all.charts),
    lastScoreAt: latest?.session.timeEnded ?? null,
    recap: latest && session ? { ended: latest.session.timeEnded, session } : null,
  };
}
