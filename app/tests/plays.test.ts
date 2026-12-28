import { describe, expect, it } from "vitest";
import { replaySessions } from "../src/lib/plays.ts";
import { sortScores } from "../src/lib/scores.ts";
import type { ApiChart, Lamp, PbsBody, PlaySession } from "../src/lib/types.ts";
import { summarizeVolforce } from "../src/lib/volforce.ts";

const chart = (id: string, levelNum = 18): ApiChart =>
  ({ chartID: id, levelNum, difficulty: "MXM", data: { inGameID: 1 } });
const best = (score: number, lamp: Lamp) => ({ score, lamp });
type Row = [chartID: string, score: number, lamp: Lamp];
const body = (rows: Row[]): PbsBody => ({
  pbs: rows.map(([id, score, lamp], i) => ({ chartID: id, songID: `s-${id}`, timeAchieved: i, scoreData: { score, lamp, grade: "" } })),
  charts: rows.map(([id], i) => chart(id, 17 + i)),
  songs: rows.map(([id]) => ({ id: `s-${id}`, title: `Song ${id}`, artist: "Artist" })),
});
/** Cada play leva o recorde que o mapa tinha antes da sessão. */
const session = (id: string, start: number, plays: Row[], previous: Record<string, ReturnType<typeof best>> = {}): PlaySession => ({
  session: { sessionID: id, timeStarted: start, timeEnded: 0 },
  scores: plays.map(([chartID, score, lamp], i) => ({ scoreID: `${id}${i}`, chartID, songID: `s-${chartID}`, timeAchieved: start + i, scoreData: { score, lamp } })),
  scoreInfo: plays.map(([chartID], i) => ({ scoreID: `${id}${i}`, ...(previous[chartID] && { previousPB: { scoreData: previous[chartID] } }) })),
  charts: [...new Set(plays.map((p) => p[0]))].map((c) => chart(c, c === "b" ? 18 : 17)),
  songs: plays.map(([c]) => ({ id: `s-${c}`, title: `Song ${c}`, artist: "Artist" })),
});

describe("replaySessions", () => {
  const { rated, total } = summarizeVolforce(body([["a", 9_900_000, "EXCESSIVE CLEAR"], ["b", 9_700_000, "CLEAR"]]));
  const old = session("old", 100, [["a", 9_500_000, "EXCESSIVE CLEAR"], ["b", 9_700_000, "CLEAR"]]);
  const recent = session("new", 200, [["a", 9_900_000, "CLEAR"], ["a", 9_000_000, "FAILED"]], { a: best(9_500_000, "EXCESSIVE CLEAR") });

  it("soma os ganhos até ao total atual, em qualquer ordem de entrada", () => {
    const result = replaySessions([recent, old], rated);
    expect(result.map((s) => s.id)).toEqual(["new", "old"]);
    expect(result.reduce((sum, s) => sum + s.gain, 0)).toBeCloseTo(total, 6);
    expect(replaySessions([old, recent], rated)).toEqual(result);
  });
  it("junta melhor score e melhor clear, e só dá ganho à play que melhorou", () => {
    const [worse, better] = replaySessions([recent], rated)[0]!.plays;
    // 17 * 2 * 0.99 * 1.05 * 1.02 = 0.360; antes 17 * 2 * 0.95 * 0.97 * 1.02 = 0.319
    expect(better).toMatchObject({ record: true, gain: 0.041, before: best(9_500_000, "EXCESSIVE CLEAR") });
    expect(worse).toMatchObject({ record: false, gain: 0, before: best(9_900_000, "EXCESSIVE CLEAR") });
  });
  it("um mapa novo não tem recorde anterior", () => {
    const first = replaySessions([old], rated)[0]!.plays.at(-1)!;
    expect(first.before).toBeNull();
    expect(first.gain).toBeCloseTo(0.319, 6);
  });
  it("não dá ganho a quem fica fora do B50", () => {
    const rows = Array.from({ length: 50 }, (_, i): Row => [`x${i}`, 9_900_000, "EXCESSIVE CLEAR"]);
    const full = summarizeVolforce({ ...body([...rows, ["a", 8_000_000, "CLEAR"]]), charts: [...rows.map(([id]) => chart(id, 19)), chart("a", 17)] });
    expect(replaySessions([session("s", 1, [["a", 8_000_000, "CLEAR"]])], full.rated)[0]!.gain).toBe(0);
  });
});

describe("sortScores", () => {
  const { rated } = summarizeVolforce(body([["a", 9_900_000, "EXCESSIVE CLEAR"], ["b", 9_950_000, "CLEAR"], ["c", 9_000_000, "CLEAR"]]));
  const ids = (...args: Parameters<typeof sortScores> extends [unknown, ...infer R] ? R : never) => sortScores(rated, ...args).map((r) => r.pb.chartID);
  it("ordena por score, data e nível", () => {
    expect(ids("score")).toEqual(["b", "a", "c"]);
    expect(ids("date")).toEqual(["c", "b", "a"]);
    expect(ids("level")).toEqual(["c", "b", "a"]);
  });
  it("procura por título, dificuldade e nível", () => {
    expect(ids("vf", "song B")).toEqual(["b"]);
    expect(ids("vf", "mxm 19")).toEqual(["c"]);
  });
});
