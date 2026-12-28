/** Troca public/charts.json pela lista mais recente do VF Companion online. Uso: npm run charts */
import { readFile, writeFile } from "node:fs/promises";
import { ONLINE_CHARTS_URL } from "../src/config.ts";
import { newerList } from "../src/lib/chartList.ts";
import type { ChartsFile } from "../src/lib/types.ts";

const PATH = "public/charts.json";
const own = JSON.parse(await readFile(PATH, "utf8")) as ChartsFile;
const res = await fetch(ONLINE_CHARTS_URL);
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const next = newerList(own, await res.json());
if (next === own) console.log("A lista já é a mais recente.");
else { await writeFile(PATH, JSON.stringify(next)); console.log(`${next.charts.length} mapas, de ${next.generatedAt}`); }
