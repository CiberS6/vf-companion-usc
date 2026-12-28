import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { SESSION_GAP_MS } from "../src/config.ts";
import { columnNames } from "../src/lib/sqlite.ts";
import type { ChartEntry, Difficulty } from "../src/lib/types.ts";
import { FileError, isWhole, lampOf, readLibrary } from "../src/lib/usc.ts";
import type { UscChart, UscPlay } from "../src/lib/usc.ts";
import { matcherFor } from "../src/lib/uscMatch.ts";
import type { KnownFile } from "../src/lib/uscMatch.ts";
import { playerFrom, withUscNotes } from "../src/lib/uscPlayer.ts";
import { summarizeVolforce } from "../src/lib/volforce.ts";

// O score do USC: um critical vale 1 e um near vale metade.
const result = (crit: number, near: number, miss: number, over = {}) =>
  ({ score: Math.floor((10_000_000 * (2 * crit + near)) / (2 * (crit + near + miss))), crit, near, miss, gauge: 1, gaugeType: 0, gaugeOpt: 0, ...over });

/** Um maps.db a sério, feito pelo SQLite. */
function database(fill: (db: DatabaseSync) => void): ArrayBuffer {
  const dir = mkdtempSync(join(tmpdir(), "vf-usc-"));
  try {
    const path = join(dir, "maps.db");
    const db = new DatabaseSync(path, { enableForeignKeyConstraints: false });
    try { fill(db); } finally { db.close(); }
    return new Uint8Array(readFileSync(path)).buffer;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const CHARTS = "CREATE TABLE Charts(folderId INTEGER, title TEXT, artist TEXT, diff_shortname TEXT, path TEXT, level INTEGER, hash TEXT, FOREIGN KEY(folderId) REFERENCES Folders(rowid))";
const SCORES = "CREATE TABLE Scores(score INTEGER, crit INTEGER, near INTEGER, miss INTEGER, combo INTEGER, gauge REAL, gauge_type INTEGER, gauge_opt INTEGER, auto_flags INTEGER, timestamp INTEGER, chart_hash TEXT, window_perfect INTEGER, window_good INTEGER, window_hold INTEGER, window_miss INTEGER, window_slam INTEGER)";
const NORMAL = [46, 150, 150, 300, 84];
const addScore = (db: DatabaseSync, hash: string, at: number, windows = NORMAL, auto = 0) =>
  db.prepare("INSERT INTO Scores VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(9_900_000, 980, 20, 0, 1000, 0.95, 0, 0, auto, at, hash, ...windows);
const kindOf = (buffer: ArrayBuffer) => { try { readLibrary(buffer, 0); return null; } catch (e) { return e instanceof FileError ? e.kind : e; } };

describe("clear de uma play", () => {
  it("depende da barra e dos errors", () => {
    expect(lampOf(result(900, 90, 10, { gauge: 0.7 }))).toBe("CLEAR");
    expect(lampOf(result(900, 90, 10, { gauge: 0.69 }))).toBe("FAILED");
    expect(lampOf(result(900, 90, 10, { gauge: 0.1, gaugeType: 1 }))).toBe("EXCESSIVE CLEAR");
    expect(lampOf(result(900, 90, 10, { gauge: 0, gaugeType: 1 }))).toBe("FAILED");
    expect(lampOf(result(900, 90, 10, { gauge: 0.1, gaugeType: 2 }))).toBe("CLEAR");
    expect(lampOf(result(900, 90, 10, { gauge: 0.1, gaugeType: 4 }))).toBe("MAXXIVE CLEAR");
    expect(lampOf(result(900, 90, 10, { gauge: 0, gaugeType: 4 }))).toBe("FAILED");
    expect(lampOf(result(900, 100, 0, { gaugeType: 4 }))).toBe("ULTIMATE CHAIN");
    expect(lampOf(result(900, 100, 0, { gauge: 0.1 }))).toBe("ULTIMATE CHAIN");
    expect(lampOf(result(1000, 0, 0))).toBe("PERFECT ULTIMATE CHAIN");
  });
  it("uma música a meio nunca é um clear, mesmo sem errors", () => {
    const half = { ...result(1000, 0, 0), crit: 500, score: 5_000_000 };
    expect(isWhole(result(1500, 37, 12))).toBe(true);
    expect(isWhole(half)).toBe(false);
    expect(lampOf(half)).toBe("FAILED");
  });
});

describe("leitura do maps.db", () => {
  it("percebe as colunas, mesmo com chaves e nomes entre aspas", () => {
    expect(columnNames('CREATE TABLE x(a INTEGER, "b c" TEXT DEFAULT \'x,y\', d DECIMAL(1,2), FOREIGN KEY(a) REFERENCES y(rowid))')).toEqual(["a", "b c", "d"]);
  });
  it("lê tabelas com muitas páginas, textos enormes e outros alfabetos", () => {
    const long = "長い".repeat(5000);
    const { charts, plays } = readLibrary(database((db) => {
      db.exec(`${CHARTS}; ${SCORES}; BEGIN`);
      const add = db.prepare("INSERT INTO Charts VALUES(?,?,?,?,?,?,?)");
      for (let i = 0; i < 3000; i++) add.run(null, i === 1234 ? long : `Título ${i}`, "ä", "inf", `C:\\songs\\Pasta ${i}\\x.ksh`, i % 21, `HASH${i}`);
      for (let i = 0; i < 2000; i++) addScore(db, `HASH${i}`, 1_700_000_000 + i);
      db.exec("COMMIT");
    }), 5);
    expect([charts.length, plays.length]).toEqual([3000, 2000]);
    expect(charts[1234]!.title).toBe(long);
    expect(charts[7]).toEqual({ hash: "hash7", title: "Título 7", artist: "ä", level: 7, slot: "INF", folder: "pasta 7" });
    expect(plays[3]).toMatchObject({ hash: "hash3", score: 9_900_000, crit: 980, near: 20, at: 1_700_000_003_000, whole: true, lamp: "ULTIMATE CHAIN" });
  });
  it("deixa de fora ajudas automáticas e janelas mais largas, mas aceita as mais apertadas", () => {
    const { plays, skipped } = readLibrary(database((db) => {
      db.exec(`${CHARTS}; ${SCORES}`);
      addScore(db, "a", 1);
      addScore(db, "b", 2, [23, 75, 75, 150, 42]);
      addScore(db, "c", 3, [60, 150, 150, 300, 84]);
      addScore(db, "d", 4, NORMAL, 1);
    }), 0);
    expect(plays.map((p) => p.hash)).toEqual(["a", "b"]);
    expect(skipped).toEqual({ auto: 1, easier: 1 });
  });
  it("diz o que está mal no ficheiro", () => {
    expect(kindOf(new TextEncoder().encode("olá".repeat(500)).buffer)).toBe("not-usc");
    expect(kindOf(new ArrayBuffer(0))).toBe("not-usc");
    expect(kindOf(database((db) => db.exec("CREATE TABLE outra(a)")))).toBe("not-usc");
    expect(kindOf(database((db) => db.exec(`${CHARTS}; CREATE TABLE Scores(score INTEGER)`)))).toBe("old");
    expect(kindOf(database((db) => db.exec(`${CHARTS}; ${SCORES}`)))).toBe("no-scores");
    const whole = database((db) => { db.exec(`${CHARTS}; ${SCORES}`); for (let i = 0; i < 500; i++) addScore(db, "a", i); });
    expect(kindOf(whole.slice(0, Math.floor(whole.byteLength / 2)))).toBe("damaged");
  });
});

const entry = (chartID: string, gameID: number, title: string, artist: string, difficulty: Difficulty, levelNum: number, folder: string | null = null): ChartEntry =>
  ({ chartID, gameID, title, artist, aliases: [], difficulty, levelNum, sTier: null, radar: null, maxChain: 1000, jacket: folder && `${folder}/1` });
const official = [
  entry("a-mxm", 1, "Alpha", "One", "MXM", 18.5, "alpha_one"), entry("a-exh", 1, "Alpha", "One", "EXH", 15, "alpha_one"),
  entry("b-inf", 2, "Beta", "Two", "INF", 17, "beta_two"), entry("b-ult", 2, "Beta", "Two", "ULT", 19.2, "beta_two"),
  entry("x-1", 3, "Same", "Red", "MXM", 16), entry("x-2", 4, "Same", "Blue", "MXM", 18), entry("n", 2094, "Other", "Z", "MXM", 18),
];
const known: KnownFile = {
  songs: [["Alpha", "One"], ["Alpha", "Fan"]],
  charts: { aaaaaaaaaaaa: [0, "INF", 18, 1], ffffffffffff: [1, "INF", 18, 0] },
};
const usc = (over: Partial<UscChart>): UscChart => ({ hash: "0", title: "Alpha", artist: "One", level: 18, slot: "INF", folder: "", ...over });

describe("a que mapa oficial corresponde", () => {
  const { match, lost } = matcherFor(official, known);
  const id = (c: Partial<UscChart>) => { const m = match(usc(c)); return "chart" in m ? m.chart.chartID : m.left; };
  it("usa a pasta, o número da música ou o título", () => {
    expect(id({ title: "outro nome", folder: "alpha_one" })).toBe("a-mxm");
    expect(id({ title: "outro nome", folder: "1", slot: "EXH", level: 15 })).toBe("a-exh");
    expect(id({ title: "ＡＬＰＨＡ!" })).toBe("a-mxm");
  });
  it("com duas dificuldades de topo decide o nível, e com títulos iguais o artista", () => {
    expect([id({ title: "Beta", artist: "Two", level: 19 }), id({ title: "Beta", artist: "Two", level: 17 })]).toEqual(["b-ult", "b-inf"]);
    expect([id({ title: "Same", artist: "Blue" }), id({ title: "Same", artist: "?" })]).toEqual(["x-2", "unmatched"]);
  });
  it("na dúvida fica de fora", () => {
    expect(id({ hash: "ffffffffffff00" })).toBe("fan");
    expect(id({ title: "Gama" })).toBe("unmatched");
    // Só pelo nome e com outro nível: é outro mapa.
    expect(id({ level: 12 })).toBe("unmatched");
    expect(id({ slot: "NOV" })).toBe("unmatched");
  });
  it("um mapa já apagado ainda se reconhece pelo hash", () => {
    expect(lost("aaaaaaaaaaaa99")).toMatchObject({ chart: { chartID: "a-mxm" } });
    expect(lost("ffffffffffff99")).toEqual({ left: "fan" });
    expect(lost("123456789012")).toEqual({ left: "unknown" });
  });
});

describe("jogador a partir do ficheiro", () => {
  const HOUR = 3_600_000;
  const play = (hash: string, at: number, score: number, over: Partial<UscPlay> = {}): UscPlay =>
    ({ hash, at, score, lamp: "CLEAR", crit: 1000, near: 20, error: 7, combo: 100, whole: true, ...over });
  const charts = [usc({ hash: "h1" }), usc({ hash: "h2", title: "Beta", artist: "Two", level: 17 }), usc({ hash: "h3", title: "De fã" })];
  const start = new Date(2026, 5, 1, 12).getTime();
  const data = playerFrom({ charts, skipped: { auto: 2, easier: 1 }, readAt: 9, fileAt: 8, plays: [
    play("h1", start, 9_500_000, { lamp: "EXCESSIVE CLEAR" }),
    play("h1", start + HOUR, 9_700_000),
    play("h3", start + HOUR, 9_999_000),
    play("h1", start + 2 * HOUR + SESSION_GAP_MS, 9_600_000),
    play("h2", start + 50 * HOUR, 9_800_000, { whole: false, lamp: "FAILED" }),
    play("zz", start + 51 * HOUR, 9_800_000),
  ] }, official, known, "Alguém");
  it("o recorde junta o melhor score e o melhor clear", () => {
    expect(data.body.pbs.map((p) => [p.chartID, p.scoreData.score, p.scoreData.lamp])).toEqual([["a-mxm", 9_700_000, "EXCESSIVE CLEAR"], ["b-inf", 9_800_000, "FAILED"]]);
    expect(data.attempts.get("a-mxm")).toHaveLength(3);
  });
  it("separa as sessões pelo tempo parado e sabe o recorde de antes de cada uma", () => {
    expect(data.sessions.map((s) => s.scores.length)).toEqual([1, 1, 2]);
    expect(data.sessions[2]!.scoreInfo.every((i) => !i.previousPB)).toBe(true);
    expect(data.sessions[1]!.scoreInfo[0]!.previousPB!.scoreData).toEqual({ score: 9_700_000, lamp: "EXCESSIVE CLEAR" });
  });
  it("o histórico tem um valor por dia e acaba no total de agora", () => {
    expect(data.history).toHaveLength(2);
    expect(data.history.at(-1)!.total).toBeCloseTo(summarizeVolforce(data.body).total, 9);
  });
  it("conta o que ficou de fora e só recomenda mapas que o jogador tem", () => {
    expect(data.outside).toEqual({ charts: { fan: 0, unmatched: 1 }, plays: { fan: 0, unmatched: 1, unknown: 1, auto: 2, easier: 1 } });
    expect([...data.owned].sort()).toEqual(["a-mxm", "b-inf"]);
  });
  it("usa as notas do USC quando as sabe, e nunca as de uma música a meio", () => {
    const notes = new Map(withUscNotes(official, data.notes).map((c) => [c.chartID, c.maxChain]));
    expect(notes.get("a-mxm")).toBe(1027);
    expect([...data.notes.keys()]).toEqual(["a-mxm"]);
    expect(notes.get("b-inf")).toBe(927);
  });
});
