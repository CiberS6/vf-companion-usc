import { useCallback, useEffect, useRef, useState } from "react";
import { FILE_POLL_MS, SERVER_POLL_MS } from "../config.ts";
import { forgetMaps, keepMaps, keptMaps, pickMaps, readFile } from "../lib/mapsFile.ts";
import type { MapsHandle } from "../lib/mapsFile.ts";
import { phoneToken } from "../lib/phone.ts";
import { serverChoose, serverForget, serverMaps, serverStatus } from "../lib/server.ts";
import type { ServerStatus } from "../lib/server.ts";
import { later } from "../lib/timer.ts";
import { FileError, readLibrary } from "../lib/usc.ts";
import type { FileErrorKind, Library } from "../lib/usc.ts";

export interface MapsLink {
  library: Library | null;
  /** Ainda não se sabe se há um ficheiro guardado. */
  starting: boolean;
  busy: boolean;
  error: FileErrorKind | null;
  /** "server": o programa lê-o do disco. "live": o ficheiro volta a ler-se sozinho. "ask": basta um clique. "none": é preciso escolhê-lo outra vez. */
  access: "server" | "live" | "ask" | "none";
  /** Devolve false se o browser não souber abrir a janela: usa-se então o campo de ficheiro normal. */
  choose: () => Promise<boolean>;
  open: (file: File) => Promise<void>;
  refresh: () => Promise<boolean>;
  forget: () => void;
  /** null sem o programa do zip. */
  server: ServerStatus | null;
  /** Este telemóvel ainda não foi aceite pelo PC, ou deixou de o ser. */
  locked: boolean;
  /** O programa deixou de responder: o que se vê é o último que se leu. */
  lost: boolean;
}

/** A ligação ao maps.db: guarda o último, e volta a lê-lo quando o USC o muda. */
export function useMaps(): MapsLink {
  const [library, setLibrary] = useState<Library | null>(null);
  const [handle, setHandle] = useState<MapsHandle | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [starting, setStarting] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FileErrorKind | null>(null);
  const [server, setServer] = useState<ServerStatus | null>(null);
  const [locked, setLocked] = useState(false);
  const [lost, setLost] = useState(false);
  const reading = useRef(false);
  const see = useCallback((status: ServerStatus | "locked" | null) => {
    if (status === "locked") phoneToken.drop();
    setLocked(status === "locked");
    setServer((old) => (status === "locked" ? null : JSON.stringify(old) === JSON.stringify(status) ? old : status));
  }, []);

  /** `quiet`: sem avisos. O USC pode estar a meio de escrever; daqui a pouco tenta-se outra vez. */
  const read = useCallback(async (source: MapsHandle | File, from: MapsHandle | null, quiet = false) => {
    if (reading.current) return;
    reading.current = true;
    if (!quiet) { setBusy(true); setError(null); }
    try {
      const next = await readFile("getFile" in source ? await source.getFile() : source);
      setLibrary(next);
      setHandle(from);
      setAllowed(from !== null);
      setError(null);
      await keepMaps(next, from);
    } catch (e) {
      if (quiet) return;
      if (!(e instanceof FileError)) console.error(e);
      setError(e instanceof FileError ? e.kind : "unreadable");
    } finally {
      reading.current = false;
      if (!quiet) setBusy(false);
    }
  }, []);

  const readServer = useCallback(async (quiet: boolean) => {
    if (reading.current) return;
    reading.current = true;
    if (!quiet) { setBusy(true); setError(null); }
    try {
      const found = await serverMaps();
      if (!found) { if (!quiet) setError("damaged"); return; }
      const next = readLibrary(found.buffer, found.at);
      setLibrary(next);
      setError(null);
      await keepMaps(next, null);
    } catch (e) {
      if (!(e instanceof FileError)) console.error(e);
      setError(e instanceof FileError ? e.kind : "unreadable");
    } finally {
      reading.current = false;
      if (!quiet) setBusy(false);
    }
  }, []);

  useEffect(() => {
    let live = true;
    void (async () => {
      const kept = await keptMaps();
      const ok = kept?.handle ? (await kept.handle.queryPermission({ mode: "read" }).catch(() => "denied")) === "granted" : false;
      const status = await serverStatus();
      if (!live) return;
      see(status);
      if (kept) { setLibrary(kept.library); setHandle(kept.handle); setAllowed(ok); }
      setStarting(false);
    })();
    return () => { live = false; };
  }, []);

  const fileAt = library?.fileAt;
  useEffect(() => {
    if (!handle || !allowed || server?.maps) return;
    const check = async () => {
      if (document.hidden) return;
      const file = await handle.getFile().catch(() => null);
      // Espera um pouco depois da última escrita, para não o apanhar a meio.
      if (file && file.lastModified !== fileAt && Date.now() - file.lastModified > 2000) await read(handle, handle, true);
    };
    void check();
    const timer = setInterval(() => void check(), FILE_POLL_MS);
    const seen = () => void check();
    document.addEventListener("visibilitychange", seen);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", seen); };
  }, [handle, allowed, fileAt, read, !server?.maps]);

  // Com o programa, pergunta-lhe se o ficheiro mudou. Cada data só se tenta uma vez, para um ficheiro estragado não repetir.
  const tried = useRef(0);
  const mapsAt = server?.maps && !server.maps.busy ? server.maps.at : 0;
  useEffect(() => {
    if (!mapsAt || mapsAt === fileAt || tried.current === mapsAt) return;
    tried.current = mapsAt;
    void readServer(fileAt !== undefined);
  }, [mapsAt, fileAt, readServer]);
  const hasServer = server !== null;
  useEffect(() => {
    if (!hasServer) return;
    let stop = () => {}, live = true, missed = 0;
    const next = () => { stop = later(() => void (async () => {
      const status = await serverStatus();
      if (!live) return;
      // Se o programa fechar, fica o que se sabia: pode voltar a abrir.
      if (status) see(status);
      // Uma falha só pode ser o Wi-Fi a hesitar.
      missed = status ? 0 : missed + 1;
      setLost(missed > 1);
      next();
    })(), SERVER_POLL_MS); };
    next();
    return () => { live = false; stop(); };
  }, [hasServer]);

  const choose = useCallback(async () => {
    if (hasServer) {
      setBusy(true);
      try { if (await serverChoose()) { tried.current = 0; see(await serverStatus()); } } catch { setError("unreadable"); } finally { setBusy(false); }
      return true;
    }
    const picked = await pickMaps();
    if (picked === null) return false;
    if (picked !== "closed") await read(picked, picked);
    return true;
  }, [read, hasServer]);
  const refresh = useCallback(async () => {
    if (server?.maps) { await readServer(false); return true; }
    if (!handle) return choose();
    const state = await handle.requestPermission({ mode: "read" }).catch(() => "denied");
    if (state === "granted") await read(handle, handle); else setError("unreadable");
    return true;
  }, [handle, choose, read, readServer, server]);
  return {
    library, starting, busy, error, server, locked, lost, access: server?.maps ? "server" : !handle ? "none" : allowed ? "live" : "ask", choose, refresh,
    open: useCallback((file: File) => read(file, null), [read]),
    forget: useCallback(() => { void forgetMaps(); if (hasServer) void serverForget(); setServer((s) => s && { ...s, maps: null }); setLibrary(null); setHandle(null); setAllowed(false); setError(null); }, [hasServer]),
  };
}
