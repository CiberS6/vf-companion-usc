import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanNotes, marksOf, mergeNotes } from "../src/lib/notes.ts";
import type { Notes } from "../src/lib/notes.ts";
import { cleanChoice, drawOne, filterCharts, levelChoices } from "../src/lib/random.ts";
import { cleanNames } from "../src/lib/session.ts";
import { readNotes, readParts, writeMarks, writeNotes, writeParts } from "../src/lib/storage.ts";
import type { ChartEntry, Difficulty } from "../src/lib/types.ts";

const chart = (chartID: string, difficulty: Difficulty, levelNum: number, gameID = 7) => ({ chartID, difficulty, levelNum, gameID }) as ChartEntry;
const charts = [chart("a", "MXM", 18.5), chart("b", "EXH", 17), chart("c", "HVN", 18, 8), chart("d", "MXM", 18.2, 9)];

describe("anotações nos mapas", () => {
  afterEach(() => vi.unstubAllGlobals());
  const base: Notes = { marks: { a: { list: "favourites", at: 5 } }, parts: { a: { parts: [{ from: 0, to: 96 }], at: 5 } } };
  it("fica a mudança mais recente de cada mapa, e tirar também conta", () => {
    const other: Notes = { marks: { a: { list: null, at: 9 }, b: { list: "hidden", at: 1 } }, parts: { a: { parts: [], at: 2 } } };
    const both = mergeNotes(base, other);
    expect([...marksOf(both).favourites, "|", ...marksOf(both).hidden]).toEqual(["|", "b"]);
    expect(both.parts.a!.parts).toHaveLength(1);
    expect(mergeNotes(both, other)).toBe(both);
    expect(mergeNotes(other, base).marks).toEqual(both.marks);
  });
  it("ignora dados estragados", () => {
    expect(cleanNotes("x")).toEqual({ marks: {}, parts: {} });
    expect(cleanNotes({ marks: { a: null, b: { list: "x", at: 1 } }, parts: { a: { at: 1, parts: [{ from: 9, to: 1 }] } } })).toEqual({ marks: {}, parts: {} });
  });
  it("guarda a hora de cada mudança e lê o que já existia sem hora", () => {
    const items = new Map([["vf-usc:marks", '{"favourites":["a"],"hidden":[]}'], ["vf-usc:chart-parts", '{"a":[{"from":0,"to":48}]}']]);
    vi.stubGlobal("localStorage", { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => items.set(k, v) });
    expect(readNotes()).toEqual({ marks: { a: { list: "favourites", at: 1 } }, parts: { a: { parts: [{ from: 0, to: 48 }], at: 1 } } });
    writeMarks({ favourites: new Set(), hidden: new Set(["b"]) });
    writeParts("a", []);
    const notes = readNotes();
    expect(notes.marks.a!.list).toBeNull();
    expect(notes.marks.a!.at).toBeGreaterThan(1);
    expect(notes.parts.a).toMatchObject({ parts: [] });
    writeNotes(mergeNotes(notes, { marks: {}, parts: { b: { parts: [{ from: 0, to: 96 }], at: 3 } } }));
    expect(readParts("b")).toHaveLength(1);
    expect(mergeNotes(notes, readNotes()).marks).toBe(notes.marks);
  });
});

describe("nomes das partes", () => {
  it("ficam só os que servem, com um tamanho máximo", () => {
    expect(cleanNames({ farm: "  ", risk: ` ${"x".repeat(40)}`, "não serve": "a", p1a2: "Minha" })).toEqual({ risk: "x".repeat(24), p1a2: "Minha" });
  });
});

describe("mapa ao calhas", () => {
  it("filtra por nível inteiro, subnível e dificuldade", () => {
    const ids = (levels: string[], ...difficulties: Difficulty[]) => filterCharts(charts, { levels, difficulties }).map((c) => c.chartID).join("");
    expect([ids([]), ids(["18"]), ids(["18.0"]), ids(["18"], "MXM"), ids(["20"]), ids(["17", "18.5"]), ids([], "EXH", "HVN")]).toEqual(["abcd", "acd", "c", "ad", "", "ab", "bc"]);
    expect(levelChoices(charts)).toEqual(["18", "18.5", "18.2", "18.0", "17"]);
  });
  it("lê as escolhas guardadas e ignora o que estiver estragado", () => {
    const saved = { source: "choose", levels: ["18", "18.5"], difficulties: ["MXM"] };
    expect(cleanChoice(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(cleanChoice({ source: "x", levels: ["a", 3], difficulties: "MXM" })).toEqual({ source: "any", levels: [], difficulties: [] });
    expect(cleanChoice(null).source).toBe("any");
  });
  it("não repete o anterior se houver outro", () => {
    expect(drawOne(["a", "b"], "a", () => 0)).toBe("b");
    expect(drawOne(["a"], "a")).toBe("a");
    expect(drawOne([], null)).toBeNull();
  });
});
