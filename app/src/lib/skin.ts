import { LAMP_SHORT } from "./format.ts";
import { evaluateGoal } from "./goal.ts";
import type { Goals } from "./goals.ts";
import type { Player } from "./player.ts";
import { difficultyOf } from "./recommend.ts";
import { RADAR_KEYS } from "./types.ts";
import { B50_SIZE, chartVolforce } from "./volforce.ts";
import type { Formula } from "./volforce.ts";

const mils = (vf: number) => Math.round(vf * 1000);

/** FNV-1a: textos iguais têm a mesma versão, mesmo em separadores diferentes. */
export function versionOf(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}

/**
 * O que a skin do USC mostra, uma linha por mapa oficial instalado. Os mapas de fãs não vão: é assim que a skin sabe
 * que não dão volforce. O formato está explicado em scripts/common/VfData.lua, na skin.
 */
export function skinText(player: Player, goals: Goals): { version: string; text: string } {
  const { rated } = player.summary;
  const top = (formula: Formula) => {
    const all = rated.map(({ pb: { chartID, scoreData: s }, chart }) => [chartID, mils(chartVolforce(chart.levelNum, s.score, s.lamp, formula))] as const);
    const best = all.sort((a, b) => b[1] - a[1]).slice(0, B50_SIZE);
    return { of: new Map(best), place: new Map(best.map(([id], i) => [id, i + 1])), total: best.reduce((sum, [, vf]) => sum + vf, 0), lowest: best[B50_SIZE - 1]?.[1] ?? 0 };
  };
  const vf6 = top("vf6"), vf7 = top("vf7");
  const charts = new Map(player.index.charts.map((c) => [c.chartID, c]));
  const suggested = new Map(player.recommendations.map((r) => [r.chart.chartID, r]));
  const lines = player.data.installed.flatMap(({ hash, chartID }) => {
    const chart = charts.get(chartID);
    if (!chart || !/^[\da-f]+$/.test(hash)) return [];
    // O objetivo que o jogador guardou vale mais do que o sugerido.
    const mine = goals[chartID]?.target;
    const own = mine ? evaluateGoal(chart, mine.score, mine.lamp, player.summary, player.index, player.model, player.samples) : null;
    const rec = suggested.get(chartID);
    const goal = own && !own.alreadyDone ? own : rec ? { ...rec.target, gain: rec.gain, probability: rec.probability } : null;
    const tail = goal ? [goal.score, LAMP_SHORT[goal.lamp], mils(goal.gain),
      goal.probability === null ? "0" : difficultyOf(goal.probability).toFixed(1), Math.round((goal.probability ?? 0) * 100)] : [];
    return [[hash, chart.levelNum, vf6.of.get(chartID) ?? 0, vf7.of.get(chartID) ?? 0, vf6.place.get(chartID) ?? 0, vf7.place.get(chartID) ?? 0,
      chart.radar ? RADAR_KEYS.map((k) => Math.round(chart.radar![k])).join(",") : "-", ...tail].join(" ")];
  });
  const totals = [vf6.total, vf7.total, vf6.lowest, vf7.lowest].join(" ");
  const version = versionOf([totals, ...lines].join("\n"));
  return { version, text: `${[`VF4 ${version} ${totals}`, ...lines].join("\n")}\n` };
}
