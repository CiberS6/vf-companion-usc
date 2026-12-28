import { createContext, useContext, useEffect, useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { serverPick } from "../lib/server.ts";
import type { ServerStatus } from "../lib/server.ts";
import type { ChartEntry } from "../lib/types.ts";
import { ChartsById } from "./ui.tsx";

interface Game {
  /** chartID → hash do ficheiro no USC. Vazio sem o programa do zip: aí os botões não aparecem. */
  installed: ReadonlyMap<string, string>;
  /** Hash do mapa que está à espera do USC. */
  pending: string | null;
  asked: { chartID: string; failed: boolean } | null;
  ask: (chartID: string) => void;
}
export const GameContext = createContext<Game>({ installed: new Map(), pending: null, asked: null, ask: () => {} });

/** O salto que o jogador pediu. Entre o clique e a resposta seguinte do programa, vale o clique. */
export function usePick(installed: ReadonlyMap<string, string>, server: ServerStatus | null): Game {
  const [asked, setAsked] = useState<Game["asked"]>(null);
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => { setPending(server?.pick ?? null); }, [server]);
  const ask = (chartID: string) => void (async () => {
    const hash = installed.get(chartID);
    if (!hash) return;
    const stop = pending === hash;
    const ok = await serverPick(stop ? "" : hash).catch(() => false);
    setPending(ok && !stop ? hash : null);
    setAsked(ok && stop ? null : { chartID, failed: !ok });
  })();
  return { installed, pending, asked, ask };
}

const ICON = { go: <path d="M4 12h14M12 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />, stop: <path d="M6 6h12v12H6z" fill="currentColor" /> };

/** Em pequeno, ao lado do nome do mapa em qualquer lista. */
export function PickIcon({ chartID }: { chartID: string }) {
  const { t } = useI18n();
  const { installed, pending, ask } = useContext(GameContext);
  const chart = useContext(ChartsById).get(chartID);
  const hash = installed.get(chartID);
  if (!hash || !chart) return null;
  const waiting = pending === hash;
  const label = `${waiting ? t.pick.stop : t.pick.go}: ${chart.title}`;
  return (
    <button type="button" className="pick-icon" aria-label={label} title={label} onClick={() => ask(chartID)}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">{waiting ? ICON.stop : ICON.go}</svg>
    </button>
  );
}

/** Por extenso, no detalhe do mapa e na pesquisa. */
export function PickButton({ chart }: { chart: ChartEntry }) {
  const { t } = useI18n();
  const { installed, pending, ask } = useContext(GameContext);
  const hash = installed.get(chart.chartID);
  if (!hash) return null;
  return <div className="pick"><button type="button" className="ghost primary" onClick={() => ask(chart.chartID)}>{pending === hash ? t.pick.stop : t.pick.go}</button></div>;
}

const TOAST_MS = 6000;
/** O que aconteceu ao último salto, ao fundo da página. Enquanto espera pelo USC, fica à vista. */
export function PickToast() {
  const { t } = useI18n();
  const { installed, pending, asked } = useContext(GameContext);
  const chart = useContext(ChartsById).get(asked?.chartID ?? "");
  const waiting = !!asked && pending !== null && pending === installed.get(asked.chartID);
  const [gone, setGone] = useState<Game["asked"]>(null);
  useEffect(() => {
    if (!asked || waiting) return;
    const timer = window.setTimeout(() => setGone(asked), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [asked, waiting]);
  return <div className="pick-toast" role="status">{chart && asked && asked !== gone && <p><b>{chart.title}</b> {asked.failed ? t.pick.failed : waiting ? t.pick.waiting : t.pick.done}</p>}</div>;
}
