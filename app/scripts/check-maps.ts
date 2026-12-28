/** Lê um maps.db e mostra o volforce e o que ficou de fora. Uso: npm run check -- <cópia do maps.db> */
import { chartVolforce, sumVolforce, volforceClass } from "../src/lib/volforce.ts";
import { openMaps } from "./maps-lib.ts";

const { library, data, player: p, took } = await openMaps(process.argv[2]);
const { name, tier } = volforceClass(p.summary.total);
console.log(`VF ${p.summary.total.toFixed(3)} (${name} ${tier}), 50.º ${p.summary.floor}, ${p.summary.rated.length} mapas jogados, ${data.owned.size} mapas oficiais no USC`);
const vf6 = p.summary.rated.map(({ chart, pb: { scoreData: s } }) => chartVolforce(chart.levelNum, s.score, s.lamp, "vf6")).sort((a, b) => b - a).slice(0, 50);
console.log(`Em VF6: ${sumVolforce(vf6).toFixed(3)}, 50.º ${vf6[49] ?? 0}`);
console.log(`${library.plays.length} plays, ${data.sessions.length} sessões, ${data.history.length} dias; o último dia do histórico dá ${data.history.at(-1)?.total}`);
console.log("fora:", JSON.stringify(data.outside));
console.log(`${p.recommendations.length} recomendações, ${p.ucs.length} UC; leitura ${took.read} ms, contas ${took.sums} ms`);
