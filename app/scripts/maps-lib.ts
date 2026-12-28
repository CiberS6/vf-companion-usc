/** Abre um maps.db fora do browser, só para leitura, para os scripts de medição. */
import { readFile, stat } from "node:fs/promises";
import { buildChartIndex } from "../src/lib/model.ts";
import { analyzePlayer } from "../src/lib/player.ts";
import type { ChartsFile } from "../src/lib/types.ts";
import { readLibrary } from "../src/lib/usc.ts";
import { playerFrom } from "../src/lib/uscPlayer.ts";
import type { KnownFile } from "../src/lib/uscMatch.ts";

export async function openMaps(path: string | undefined) {
  if (!path) throw new Error("Falta o caminho do maps.db");
  const file = await readFile(path);
  const { charts } = JSON.parse(await readFile("public/charts.json", "utf8")) as ChartsFile;
  const known = JSON.parse(await readFile("public/usc-charts.json", "utf8")) as KnownFile;
  const start = performance.now();
  const library = readLibrary(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, (await stat(path)).mtimeMs);
  const data = playerFrom(library, charts, known, "");
  const read = performance.now();
  const all = buildChartIndex(charts);
  const player = analyzePlayer(data, all);
  return { library, data, all, known, player, took: { read: Math.round(read - start), sums: Math.round(performance.now() - read) } };
}
