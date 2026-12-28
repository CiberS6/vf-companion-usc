/**
 * Mede as previsões com as plays de um maps.db: em cada sessão, prevê só com o que se sabia antes dela e compara com o
 * que o jogador fez. Uso: npm run calibrate -- <cópia do maps.db> [sessões]
 */
import { evaluateGoal } from "../src/lib/goal.ts";
import { fitPlayer } from "../src/lib/player.ts";
import { LAMPS } from "../src/lib/recommend.ts";
import type { ApiScore, Lamp } from "../src/lib/types.ts";
import { playerFrom } from "../src/lib/uscPlayer.ts";
import { openMaps } from "./maps-lib.ts";

const { library, data, all, known } = await openMaps(process.argv[2]);
const SCORES = [9_000_000, 9_300_000, 9_500_000, 9_700_000, 9_800_000, 9_900_000, 9_950_000];
const rank = (l: Lamp) => LAMPS.indexOf(l);

const group = (scores: ApiScore[]) => {
  const out = new Map<string, ApiScore[]>();
  for (const s of scores) out.set(s.chartID, [...(out.get(s.chartID) ?? []), s]);
  return out;
};
interface Case { p: number; done: boolean }
const cases = new Map<string, Case[]>();
const add = (group: string, c: Case) => cases.set(group, [...(cases.get(group) ?? []), c]);

const sessions = data.sessions.slice(0, Number(process.argv[3] ?? 120));
for (const { session, scores } of sessions) {
  const before = playerFrom({ ...library, plays: library.plays.filter((p) => p.at < session.timeStarted) }, all.charts, known, "");
  const { index, summary, samples, model } = fitPlayer(before, all);
  if (!model || samples.length < 30) continue;
  for (const [id, plays] of group(scores)) {
    const chart = all.charts.find((c) => c.chartID === id);
    if (!chart) continue;
    const now = summary.rated.find((r) => r.pb.chartID === id)?.pb.scoreData;
    const kind = now ? "já jogado" : "novo";
    const best = Math.max(...plays.map((p) => p.scoreData.score));
    const ask = (group: string, score: number, lamp: Lamp, done: boolean) => {
      const p = evaluateGoal(chart, score, lamp, summary, index, model, samples).probability;
      if (p !== null) add(`${kind}, ${group}`, { p, done });
    };
    for (const T of SCORES) if (!now || T > now.score) ask("score", T, now?.lamp ?? "FAILED", best >= T);
    const lamp = Math.max(...plays.map((p) => rank(p.scoreData.lamp)));
    // Só o clear: com o score que se fez nesta sessão ou o que já existia.
    const own = now ? Math.max(now.score, 1) : 1;
    for (const goal of ["CLEAR", "EXCESSIVE CLEAR", "ULTIMATE CHAIN"] as Lamp[]) {
      if ((now && rank(now.lamp) >= rank(goal))) continue;
      ask(goal, own, goal, lamp >= rank(goal));
    }
  }
}

const loss = (list: Case[], p: (c: Case) => number) => -list.reduce((s, c) => { const x = Math.min(0.999, Math.max(0.001, p(c))); return s + Math.log(c.done ? x : 1 - x); }, 0) / list.length;
const pct = (x: number) => `${Math.round(x * 100)}%`.padStart(4);
const mean = (list: Case[], f: (c: Case) => number) => list.reduce((s, c) => s + f(c), 0) / list.length;
console.log(`${sessions.length} sessões`);
for (const [group, list] of [...cases].sort((a, b) => a[0].localeCompare(b[0]))) {
  const done = mean(list, (c) => Number(c.done));
  console.log(`\n${group}: ${list.length} casos, previsto ${pct(mean(list, (c) => c.p))}, cumprido ${pct(done)}; perda ${loss(list, (c) => c.p).toFixed(3)} (sempre a média: ${loss(list, () => done).toFixed(3)})`);
  for (const [from, to] of [[0, 0.05], [0.05, 0.15], [0.15, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1.01]] as const) {
    const bin = list.filter((c) => c.p >= from && c.p < to);
    if (bin.length) console.log(`  ${pct(from)}–${pct(Math.min(1, to))}: ${String(bin.length).padStart(4)} casos, previsto ${pct(mean(bin, (c) => c.p))}, cumprido ${pct(mean(bin, (c) => Number(c.done)))}`);
  }
}
