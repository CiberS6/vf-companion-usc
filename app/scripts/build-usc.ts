/**
 * Gera public/usc-charts.json: os mapas do USC que o Tachi conhece, pelo hash. A app também a atualiza sozinha.
 * Uso: npm run usc-charts                     (descarrega os dois ficheiros do Tachi)
 *      npm run usc-charts -- <charts> <songs> (usa cópias já descarregadas)
 */
import { readFile, writeFile } from "node:fs/promises";
import { SEEDS_BASE } from "../src/config.ts";
import { KNOWN_FILES, knownFrom } from "../src/lib/knownCharts.ts";

const [charts, songs] = await Promise.all(KNOWN_FILES.map(async (name, i) => {
  const path = process.argv[2 + i];
  if (path) return JSON.parse(await readFile(path, "utf8"));
  const res = await fetch(`${SEEDS_BASE}/${name}`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
}));
const out = knownFrom(charts, songs);
if (Object.keys(out.charts).length < 5000) throw new Error("Poucos mapas: o formato do Tachi pode ter mudado");
await writeFile("public/usc-charts.json", JSON.stringify(out));
console.log(`${Object.keys(out.charts).length} mapas, ${out.songs.length} músicas`);
