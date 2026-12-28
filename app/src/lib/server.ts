import { phoneToken } from "./phone.ts";

/** O programa do zip (portable/server.ps1): lê o maps.db do disco e passa à skin do USC o que a app calcula. */
export interface ServerStatus {
  /** null enquanto o jogador não escolher o ficheiro. `busy`: o USC está a escrever nele. */
  maps: { at: number; busy: boolean } | null;
  /** A versão do texto que a skin está a receber. */
  skin: string | null;
  /** O mapa que ainda está à espera de o USC o escolher. */
  pick: string | null;
  /** A versão instalada pelo setup. null sem ele: aí a app não se atualiza sozinha. */
  version: string | null;
  /** Esta página está num telemóvel. */
  phone: boolean;
  /** Há uma página aberta no PC: é ela que trata da skin. */
  deskOpen: boolean;
  /** Os telemóveis estão ligados: os dados do jogador passam a ser iguais em todos. */
  sharing: boolean;
}
const url = (path: string) => `${import.meta.env.BASE_URL}usc/${path}`;

/** Com a chave deste telemóvel, se a tiver. */
export function ask(path: string, init: RequestInit = {}): Promise<Response> {
  const token = phoneToken.get();
  return fetch(url(path), { cache: "no-store", ...init, headers: { ...init.headers, ...(token && { "X-Phone-Token": token }) } });
}

/** "locked": é um telemóvel que o PC ainda não aceitou. null sem o programa: com `npm run dev`, ou noutro site, esse endereço não existe ou devolve a própria página. */
export async function serverStatus(): Promise<ServerStatus | "locked" | null> {
  try {
    const res = await ask("status");
    if (res.status === 401) return "locked";
    if (!res.ok || !res.headers.get("Content-Type")?.includes("json")) return null;
    const body = await res.json() as { app?: string } & ServerStatus;
    return body.app === "vf-companion-usc" ? { maps: body.maps, skin: body.skin, pick: body.pick, version: body.version ?? null, phone: !!body.phone, deskOpen: !!body.deskOpen, sharing: !!body.sharing } : null;
  } catch { return null; }
}
/** null se o USC o estiver a mudar: tenta-se outra vez daqui a pouco. */
export async function serverMaps(): Promise<{ buffer: ArrayBuffer; at: number } | null> {
  const res = await ask("maps.db");
  const at = Number(res.headers.get("X-Changed-At"));
  return res.ok && at ? { buffer: await res.arrayBuffer(), at } : null;
}
/** Abre a janela do Windows para escolher o ficheiro. false se o jogador a fechou. */
export const serverChoose = async (): Promise<boolean> => (await ask("choose", { method: "POST" })).ok;
/** O USC vai para este mapa assim que estiver na escolha de músicas. Vazio cancela. */
export const serverPick = async (hash: string): Promise<boolean> => (await ask("pick", { method: "POST", body: hash })).ok;
/** Abre a janela que descarrega e instala a versão nova. */
export const serverUpdate = async (): Promise<boolean> => (await ask("update", { method: "POST" })).ok;
export const serverForget = async (): Promise<unknown> => ask("forget", { method: "POST" });
export const serverSkin = async (text: string): Promise<unknown> => ask("skin", { method: "POST", body: text });
