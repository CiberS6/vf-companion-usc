import { MET_MAX } from "../config.ts";
import type { Goals, Target } from "./goals.ts";
import { LAMPS } from "./recommend.ts";
import type { Lamp } from "./types.ts";
import { B50_SIZE, chartVolforce, currentFormula, sumVolforce } from "./volforce.ts";
import type { Formula, RatedPb, VolforceSummary } from "./volforce.ts";

/** Um objetivo guardado pelo jogador que já foi cumprido. */
export interface Met {
  chartID: string;
  target: Target;
  /** O recorde com que ficou cumprido. */
  score: number;
  lamp: Lamp;
  at: number;
  /** Quanto o volforce total subiu por causa deste mapa, em VF7. null se não se souber o recorde que havia antes. */
  gain: number | null;
  /** O mesmo em VF6. Falta nos que foram guardados antes de a app o ter. */
  gain6?: number | null;
}

const isResult = (r: unknown): r is Target =>
  !!r && Number.isFinite((r as Target).score) && LAMPS.includes((r as Target).lamp);
export const reaches = (pb: Target, target: Target) =>
  pb.score >= target.score && LAMPS.indexOf(pb.lamp) >= LAMPS.indexOf(target.lamp);
/** O ganho na fórmula escolhida. */
export const metGain = (m: Met): number | null => (currentFormula() === "vf6" ? m.gain6 ?? null : m.gain);
export const metKey = (m: Met) => `${m.chartID}|${m.target.score}|${m.target.lamp}`;

export function cleanMet(raw: unknown): Met[] {
  return Array.isArray(raw) ? raw.filter((m): m is Met => typeof m?.chartID === "string" && isResult(m.target) && isResult(m)
    && Number.isFinite((m as Met).at) && ((m as Met).gain === null || Number.isFinite((m as Met).gain)) && ((m as Met).gain6 == null || Number.isFinite((m as Met).gain6))) : [];
}

/** Junta as listas de dois aparelhos, da mais recente para a mais antiga. Devolve `a` se `b` não trouxer nada de novo. */
export function mergeMet(a: Met[], b: Met[]): Met[] {
  const all = new Map<string, Met>();
  for (const m of [...a, ...b]) {
    const old = all.get(metKey(m));
    // O mesmo objetivo visto por dois aparelhos: fica o que sabe o ganho e, a seguir, o que o viu primeiro.
    if (!old || (old.gain === null) > (m.gain === null) || ((old.gain === null) === (m.gain === null) && m.at < old.at)) all.set(metKey(m), m);
  }
  const next = [...all.values()].sort((x, y) => y.at - x.at || (metKey(x) < metKey(y) ? -1 : 1)).slice(0, MET_MAX);
  return next.length === a.length && next.every((m, i) => m === a[i]) ? a : next;
}

/** Quanto o total desceria se este mapa voltasse ao recorde que tinha (null = nunca jogado). */
function gainOver(current: RatedPb, before: Target | null, { rated }: VolforceSummary, formula: Formula): number {
  const vfOf = ({ chart, pb: { scoreData: s } }: RatedPb) => chartVolforce(chart.levelNum, s.score, s.lamp, formula);
  const total = (vfs: number[]) => sumVolforce(vfs.sort((a, b) => b - a).slice(0, B50_SIZE));
  const others = rated.filter((r) => r !== current).map(vfOf);
  const old = before ? [chartVolforce(current.chart.levelNum, before.score, before.lamp, formula)] : [];
  return Math.max(0, Math.round((total([...others, vfOf(current)]) - total([...others, ...old])) * 1000) / 1000);
}

/** Objetivos que os scores de agora já cumprem. */
export function findMet(goals: Goals, summary: VolforceSummary, readAt: number): Met[] {
  const pbs = new Map(summary.rated.map((r) => [r.pb.chartID, r]));
  return Object.entries(goals).flatMap(([chartID, { target, at, from }]) => {
    const current = pbs.get(chartID);
    if (!target || !current || !reaches(current.pb.scoreData, target)) return [];
    const { score, lamp } = current.pb.scoreData;
    // A data da play, se foi depois de escolher o objetivo; senão, só se sabe quando a app viu o score.
    const played = current.pb.timeAchieved;
    return [{ chartID, target: { score: target.score, lamp: target.lamp }, score, lamp, at: played !== null && played > at ? played : readAt,
      gain: from === undefined ? null : gainOver(current, from, summary, "vf7"), gain6: from === undefined ? null : gainOver(current, from, summary, "vf6") }];
  });
}

/** Junta a cada objetivo por cumprir o recorde que havia, para mais tarde se saber quanto rendeu. Devolve o mesmo se nada faltar. */
export function withRecords(goals: Goals, summary: VolforceSummary): Goals {
  const missing = Object.entries(goals).filter(([, c]) => c.target && c.from === undefined);
  if (!missing.length) return goals;
  const pbs = new Map(summary.rated.map((r) => [r.pb.chartID, r.pb.scoreData]));
  const known = missing.flatMap(([id, c]) => {
    const pb = pbs.get(id);
    // Mais 1 ms: assim conta como a escolha mais recente.
    return pb && reaches(pb, c.target!) ? [] : [[id, { ...c, from: pb ? { score: pb.score, lamp: pb.lamp } : null, at: c.at + 1 }] as const];
  });
  return known.length ? { ...goals, ...Object.fromEntries(known) } : goals;
}
