import { afterEach, describe, expect, it } from "vitest";
import { isWholeList, knownFrom, latestKnown } from "../src/lib/knownCharts.ts";
import { tableLamps } from "../src/lib/goal.ts";
import { lampProbability, lampsShown, topClear, LAMPS } from "../src/lib/recommend.ts";
import { skinText, versionOf } from "../src/lib/skin.ts";
import { upgradeSnapshot } from "../src/lib/visits.ts";
import { chartVolforce, setMaxxive, summarizeVolforce } from "../src/lib/volforce.ts";
import type { Player } from "../src/lib/player.ts";
import type { ChartEntry, Lamp, PbsBody } from "../src/lib/types.ts";
import type { KnownFile } from "../src/lib/uscMatch.ts";

afterEach(() => setMaxxive(false));

describe("MAXXIVE", () => {
  it("vale 104 no VF7 e o mesmo que o EXCESSIVE no VF6", () => {
    expect(chartVolforce(18.5, 9_950_000, "MAXXIVE CLEAR", "vf7")).toBe(0.402);
    expect(chartVolforce(18.5, 9_950_000, "MAXXIVE CLEAR", "vf6")).toBe(chartVolforce(18.5, 9_950_000, "EXCESSIVE CLEAR", "vf6"));
  });
  it("só aparece quando está ligado", () => {
    expect([lampsShown().includes("MAXXIVE CLEAR"), tableLamps().includes("MAXXIVE CLEAR"), LAMPS[topClear()]]).toEqual([false, false, "EXCESSIVE CLEAR"]);
    setMaxxive(true);
    expect([lampsShown().includes("MAXXIVE CLEAR"), tableLamps().includes("MAXXIVE CLEAR"), LAMPS[topClear()]]).toEqual([true, true, "MAXXIVE CLEAR"]);
  });
  it("traduz os clears guardados antes de existir", () => {
    const old = { at: 1, pbs: { a: [9_900_000, 2], b: [9_900_000, 3], c: [10_000_000, 4] } } as Parameters<typeof upgradeSnapshot>[0];
    const now = upgradeSnapshot(old);
    expect(Object.values(now.pbs).map((p) => LAMPS[p[1]])).toEqual(["EXCESSIVE CLEAR", "ULTIMATE CHAIN", "PERFECT ULTIMATE CHAIN"]);
    expect(upgradeSnapshot(now)).toBe(now);
  });
});

it("a hipótese de MAXXIVE só conta recordes de quando a barra já existia, e precisa de 10", () => {
  const samples = (n: number) => [
    ...Array.from({ length: 30 }, () => ({ d: 18, pb: { scoreData: { score: 9_900_000, lamp: "EXCESSIVE CLEAR" } } })),
    ...Array.from({ length: n }, (_, i) => ({ d: 18.5, pb: { maxxive: true, scoreData: { score: 9_900_000, lamp: i % 2 ? "MAXXIVE CLEAR" : "EXCESSIVE CLEAR" } } })),
  ] as unknown as Parameters<typeof lampProbability>[0];
  expect(lampProbability(samples(9), 18, 9_800_000, "MAXXIVE CLEAR")).toBeNull();
  expect(lampProbability(samples(10), 18, 9_800_000, "MAXXIVE CLEAR")).toBe(0.5);
});

describe("lista de mapas oficiais", () => {
  const seed = (n: number, official = true) => Array.from({ length: n }, (_, i) => ({ songID: "s", difficulty: "INF", levelNum: 18, data: { hashSHA1: String(i).padStart(40, "0").split("").reverse().join(""), isOfficial: official } }));
  const songs = [{ id: "s", title: "T", artist: "A" }];
  const own = knownFrom(seed(100), songs);
  const none = { read: async () => null, write: async () => {} };
  const net = (n: number, status = 200) => (async (url: string) => new Response(JSON.stringify(String(url).includes("charts") ? seed(n) : songs), { status })) as unknown as typeof fetch;
  it("um mapa novo passa a contar sem atualizar a app", async () => {
    let saved: KnownFile | null = null;
    const next = await latestKnown(own, { store: { ...none, write: async (f) => { saved = f; } }, get: net(103) });
    expect(Object.keys(next.charts)).toHaveLength(103);
    expect(saved).toBe(next);
  });
  it("uma lista a meio, um erro ou falta de rede deixam a que havia", async () => {
    const offline = (async () => { throw new TypeError("rede"); }) as unknown as typeof fetch;
    for (const get of [net(50), net(103, 500), offline]) expect(await latestKnown(own, { store: none, get })).toBe(own);
    for (const bad of [null, {}, { songs: [], charts: own.charts }]) expect(isWholeList(own, bad)).toBe(false);
  });
});

describe("texto para a skin", () => {
  const chart = (chartID: string, levelNum: number) => ({ chartID, levelNum, radar: chartID === "a" ? { notes: 120, peak: 293, tsumami: 80.4, tricky: 0, handtrip: 5, onehand: 60 } : null }) as ChartEntry;
  const charts = [chart("a", 18.5), chart("b", 17.2), chart("c", 19)];
  const pb = (chartID: string, score: number, lamp: Lamp) => ({ chartID, songID: "s", timeAchieved: 1, scoreData: { score, lamp, grade: "S" } });
  const body = { pbs: [pb("a", 9_950_000, "MAXXIVE CLEAR"), pb("b", 9_000_000, "CLEAR")], charts, songs: [{ id: "s" }] } as unknown as PbsBody;
  const player = (recommendations: object[] = []) => ({
    summary: summarizeVolforce(body), index: { charts }, recommendations,
    data: { installed: [{ hash: "a1", chartID: "a" }, { hash: "c3", chartID: "c" }, { hash: "não", chartID: "b" }] },
  }) as unknown as Player;
  it("leva os totais nas duas fórmulas, o lugar no top 50 e o objetivo", () => {
    const { text, version } = skinText(player([{ chart: charts[2], target: { score: 9_800_000, lamp: "MAXXIVE CLEAR" }, gain: 0.012, probability: 0.5 }]), {});
    const mils = (l: number, s: number, lamp: Lamp, f: "vf6" | "vf7") => Math.round(chartVolforce(l, s, lamp, f) * 1000);
    const a6 = mils(18.5, 9_950_000, "MAXXIVE CLEAR", "vf6"), b6 = mils(17.2, 9_000_000, "CLEAR", "vf6"), b7 = mils(17.2, 9_000_000, "CLEAR", "vf7");
    expect(text).toBe(`VF4 ${version} ${a6 + b6} ${402 + b7} 0 0\na1 18.5 ${a6} 402 1 1 120,293,80,0,5,60\nc3 19 0 0 0 0 - 9800000 MAXXIVE 12 5.0 50\n`);
  });
  it("a versão só muda com o conteúdo", () => {
    expect(skinText(player(), {}).version).toBe(skinText(player(), {}).version);
    expect(versionOf("a")).not.toBe(versionOf("b"));
  });
});
