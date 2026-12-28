import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { phoneLink, takeLinkKey } from "../src/lib/phone.ts";
import { QR_MAX_BYTES, qrCode } from "../src/lib/qr.ts";
import { newLink, syncShared } from "../src/lib/shared.ts";
import { readGoals, readMarks, readSession, readSessionAt, writeGoals, writeMarks, writeSession, writeSessionAt } from "../src/lib/storage.ts";

/** Um PC a fingir, com as mesmas regras do server.ps1, e dois aparelhos com o seu próprio armazenamento. */
let rev = 0, body = "", puts = 0;
const device = () => {
  const kept = new Map<string, string>();
  const storage = new Proxy({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } }, {
    ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  });
  const use = () => vi.stubGlobal("localStorage", storage);
  use();
  const link = newLink();
  return { use, sync: () => { use(); return syncShared(link); } };
};
const item = (chartID: string) => ({ chartID, phase: "farm" as const, target: null, done: false });

beforeEach(() => {
  rev = 0; body = ""; puts = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const asked = /rev=(.*)$/.exec(url)![1];
    if (init?.method !== "PUT") return asked === String(rev) ? new Response(null, { status: 204 }) : new Response(`${rev}\n${body}`);
    if (asked !== String(rev)) return new Response(null, { status: 409 });
    puts++; rev++; body = String(init.body);
    return new Response(String(rev));
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("os mesmos dados em dois aparelhos", () => {
  it("junta os dos dois e depois fica quieto", async () => {
    const pc = device();
    writeMarks({ favourites: new Set(["a"]), hidden: new Set() });
    writeGoals(1, { a: { target: { score: 9_900_000, lamp: "CLEAR" }, at: 10, from: null } });
    const phone = device();
    writeMarks({ favourites: new Set(), hidden: new Set(["b"]) });
    writeGoals(1, { b: { target: { score: 9_800_000, lamp: "CLEAR" }, at: 20, from: null } });
    await pc.sync();
    expect(await phone.sync()).toBe("marks");
    expect(await pc.sync()).toBe("marks");
    for (const d of [pc, phone]) {
      d.use();
      expect([...readMarks().favourites, ...readMarks().hidden]).toEqual(["a", "b"]);
      expect(Object.keys(readGoals(1)).sort()).toEqual(["a", "b"]);
    }
    const before = puts;
    for (let i = 0; i < 3; i++) { expect(await phone.sync()).toBe("none"); expect(await pc.sync()).toBe("none"); }
    expect(puts).toBe(before);
  });
  it("a lista feita sozinha num telemóvel novo não apaga a do PC, e depois ganha a última mudança", async () => {
    const pc = device();
    writeSession(1, [item("pc")]);
    const phone = device();
    writeSession(1, [item("phone")]);
    await pc.sync();
    expect(await phone.sync()).toBe("all");
    expect(readSession(1)![0]!.chartID).toBe("pc");
    writeSession(1, [item("changed")]); writeSessionAt(1, 50);
    await phone.sync();
    expect(await pc.sync()).toBe("all");
    expect([readSession(1)![0]!.chartID, readSessionAt(1)]).toEqual(["changed", 50]);
    expect([await phone.sync(), await pc.sync()]).toEqual(["none", "none"]);
  });
  it("se os dois mudarem ao mesmo tempo, nada se perde", async () => {
    const pc = device(), phone = device();
    await pc.sync(); await phone.sync(); await pc.sync();
    pc.use(); writeMarks({ favourites: new Set(["a"]), hidden: new Set() });
    phone.use(); writeMarks({ favourites: new Set(["b"]), hidden: new Set() });
    await pc.sync(); await phone.sync(); await phone.sync(); await pc.sync();
    expect([...readMarks().favourites].sort()).toEqual(["a", "b"]);
  });
});

describe("QR e link", () => {
  const link = phoneLink("192.168.100.200", "0123456789abcdef0123456789abcdef");
  it("o maior endereço cabe, e o desenho é o que foi conferido com outra biblioteca", () => {
    expect(new TextEncoder().encode(link).length).toBeLessThanOrEqual(QR_MAX_BYTES);
    expect(createHash("sha256").update(JSON.stringify(qrCode(link, 0))).digest("hex").slice(0, 16)).toMatchInlineSnapshot(`"3d1949048a1815a2"`);
    expect(() => qrCode("x".repeat(QR_MAX_BYTES + 1))).toThrow();
  });
  it("tira a chave do endereço", () => {
    const replaceState = vi.fn();
    vi.stubGlobal("history", { replaceState });
    vi.stubGlobal("location", { hash: new URL(link).hash, pathname: "/", search: "" });
    expect(takeLinkKey()).toBe("0123456789abcdef0123456789abcdef");
    expect(replaceState).toHaveBeenCalledWith(null, "", "/");
    vi.stubGlobal("location", { hash: "#p=nada", pathname: "/", search: "" });
    expect(takeLinkKey()).toBeNull();
  });
});
