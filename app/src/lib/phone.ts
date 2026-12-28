import { ask } from "./server.ts";

/** A chave deste aparelho, dada pelo PC quando o código está certo. No próprio PC não é precisa. */
const KEY = "vf-usc:phone-token";
export const phoneToken = {
  get: (): string => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } },
  set: (token: string) => { try { localStorage.setItem(KEY, token); } catch { /* modo privado */ } },
  drop: () => { try { localStorage.removeItem(KEY); } catch { /* modo privado */ } },
};

export type PairResult = "ok" | "wrong" | "expired" | "offline";
/** `code`: os 6 números que o PC mostra, ou a chave que vem no QR e no link. */
export async function pairPhone(code: string): Promise<PairResult> {
  try {
    const res = await ask("pair", { method: "POST", headers: { "X-Phone-Code": code } });
    if (res.ok) { phoneToken.set(await res.text()); return "ok"; }
    return res.status === 403 ? "wrong" : res.status === 410 ? "expired" : "offline";
  } catch { return "offline"; }
}

const LINK = /^#p=([0-9a-f]{32})$/;
export const phoneLink = (address: string, key: string) => `http://${address}:5174/#p=${key}`;
/** A chave que veio no endereço. Tira-a de lá, para não ficar no histórico nem numa página guardada. */
export function takeLinkKey(): string | null {
  const key = LINK.exec(location.hash)?.[1] ?? null;
  if (key) history.replaceState(null, "", location.pathname + location.search);
  return key;
}

/** O que o PC mostra. "waiting": o Windows está a pedir autorização. "refused": o jogador disse que não. */
export interface PhoneState {
  state: "off" | "waiting" | "refused" | "failed" | "on";
  addresses: string[];
  /** null: passaram os 10 minutos ou houve tentativas erradas a mais. */
  code: string | null;
  key: string | null;
  phones: number;
}
async function phone(path: string, method = "GET"): Promise<PhoneState | null> {
  try { const res = await ask(path, { method }); return res.ok ? await res.json() as PhoneState : null; } catch { return null; }
}
export const readPhone = () => phone("phone");
/** Liga, ou pede um código novo se já estiver ligado. */
export const openPhone = () => phone("phone/on", "POST");
export const closePhones = async (): Promise<boolean> => { try { return (await ask("phone/off", { method: "POST" })).ok; } catch { return false; } };
