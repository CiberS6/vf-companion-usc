import { afterEach, describe, expect, it, vi } from "vitest";
import { UPDATE_CHECK_MS } from "../src/config.ts";
import { isNewer, latestRelease } from "../src/lib/update.ts";

afterEach(() => vi.unstubAllGlobals());

describe("versão nova", () => {
  it("compara números, e não texto", () => {
    expect([isNewer("0.10.0", "0.9.9"), isNewer("1.0.0", "0.9.9"), isNewer("0.4.4", "0.4.4"), isNewer("0.4.3", "0.4.4"), isNewer("0.5.0-beta", "0.4.4"), isNewer("0.5.0", "")])
      .toEqual([true, true, false, false, false, false]);
  });
  it("só conta com uma release que já tenha o setup, e não pergunta sempre", async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
    const ask = vi.fn(async (_url: string) => Response.json({ tag_name: "v0.5.0", assets: [{ name: "vf-companion-usc-setup-0.5.0.zip" }] }));
    vi.stubGlobal("fetch", ask);
    expect(await latestRelease(1000)).toBe("0.5.0");
    expect(await latestRelease(2000)).toBe("0.5.0");
    expect(ask).toHaveBeenCalledTimes(1);
    ask.mockResolvedValue(Response.json({ tag_name: "v0.6.0", assets: [] }));
    expect(await latestRelease(1000 + UPDATE_CHECK_MS)).toBeNull();
  });
  it("sem rede ou com um erro do GitHub, não avisa", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
    vi.stubGlobal("fetch", async () => new Response("", { status: 403 }));
    expect(await latestRelease()).toBeNull();
    vi.stubGlobal("fetch", async () => { throw new TypeError("rede"); });
    expect(await latestRelease()).toBeNull();
  });
});
