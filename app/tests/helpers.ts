import type { ChartEntry, PbsBody } from "../src/lib/types.ts";
import type { PlayerData } from "../src/lib/uscPlayer.ts";

/** Um jogador só com recordes, que tem todos os mapas da lista. */
export const playerData = (body: PbsBody, charts: readonly ChartEntry[], id = 1, fetchedAt = 0): PlayerData => ({
  user: { id, username: `P${id}` }, body, fetchedAt, sessions: [], attempts: new Map(), history: [],
  owned: new Set(charts.map((c) => c.chartID)), notes: new Map(), installed: charts.map((c) => ({ hash: `h-${c.chartID}`, chartID: c.chartID })),
  outside: { charts: { fan: 0, unmatched: 0 }, plays: { fan: 0, unmatched: 0, unknown: 0, auto: 0, easier: 0 } },
});
