/** O programa do zip (portable/server.ps1): lê o maps.db do disco e passa à skin do USC o que a app calcula. */
export interface ServerStatus {
  /** null enquanto o jogador não escolher o ficheiro. `busy`: o USC está a escrever nele. */
  maps: { at: number; busy: boolean } | null;
  /** A versão do texto que a skin está a receber. */
  skin: string | null;
  /** O mapa que ainda está à espera de o USC o escolher. */
  pick: string | null;
}
const url = (path: string) => `${import.meta.env.BASE_URL}usc/${path}`;

/** null sem o programa: com `npm run dev`, ou noutro site, esse endereço não existe ou devolve a própria página. */
export async function serverStatus(): Promise<ServerStatus | null> {
  try {
    const res = await fetch(url("status"), { cache: "no-store" });
    if (!res.ok || !res.headers.get("Content-Type")?.includes("json")) return null;
    const body = await res.json() as { app?: string } & ServerStatus;
    return body.app === "vf-companion-usc" ? { maps: body.maps, skin: body.skin, pick: body.pick } : null;
  } catch { return null; }
}
/** null se o USC o estiver a mudar: tenta-se outra vez daqui a pouco. */
export async function serverMaps(): Promise<{ buffer: ArrayBuffer; at: number } | null> {
  const res = await fetch(url("maps.db"), { cache: "no-store" });
  const at = Number(res.headers.get("X-Changed-At"));
  return res.ok && at ? { buffer: await res.arrayBuffer(), at } : null;
}
/** Abre a janela do Windows para escolher o ficheiro. false se o jogador a fechou. */
export const serverChoose = async (): Promise<boolean> => (await fetch(url("choose"), { method: "POST" })).ok;
/** O USC vai para este mapa assim que estiver na escolha de músicas. Vazio cancela. */
export const serverPick = async (hash: string): Promise<boolean> => (await fetch(url("pick"), { method: "POST", body: hash })).ok;
export const serverForget = async (): Promise<unknown> => fetch(url("forget"), { method: "POST" });
export const serverSkin = async (text: string): Promise<unknown> => fetch(url("skin"), { method: "POST", body: text });
