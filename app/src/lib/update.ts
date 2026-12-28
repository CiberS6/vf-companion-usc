import { RELEASE_API_URL, UPDATE_CHECK_MS } from "../config.ts";

const KEY = "vf-usc:release";
const parts = (version: string) => version.split(".").map(Number);

/** Se `a` é mais recente do que `b`. Qualquer coisa que não seja X.Y.Z nunca é. */
export function isNewer(a: string, b: string): boolean {
  if (![a, b].every((v) => /^\d+\.\d+\.\d+$/.test(v))) return false;
  const [x, y] = [parts(a), parts(b)];
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i]! > y[i]!;
}

/** O número da release mais recente que já tenha o setup, ou null. O GitHub só se pergunta de vez em quando. */
export async function latestRelease(now = Date.now()): Promise<string | null> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as { at: number; version: string | null } | null;
    if (kept && now - kept.at >= 0 && now - kept.at < UPDATE_CHECK_MS) return kept.version;
    const res = await fetch(RELEASE_API_URL);
    if (!res.ok) return null;
    const { tag_name: tag, assets } = await res.json() as { tag_name: string; assets: { name: string }[] };
    const version = tag.replace(/^v/, "");
    const ready = assets.some((a) => a.name === `vf-companion-usc-setup-${version}.zip`) ? version : null;
    localStorage.setItem(KEY, JSON.stringify({ at: now, version: ready }));
    return ready;
  } catch { return null; }
}
