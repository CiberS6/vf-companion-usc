import { useEffect, useRef, useState } from "react";
import { RELEASES_URL } from "../config.ts";
import { useI18n } from "../i18n/index.tsx";
import { serverUpdate } from "../lib/server.ts";
import { isNewer, latestRelease } from "../lib/update.ts";
import { Notice } from "./ui.tsx";

/** Aviso de uma versão nova. `version` é a instalada pelo setup: sem ela, não há nada que o botão possa atualizar. */
export function AppUpdate({ version }: { version: string | null }) {
  const { t } = useI18n();
  const [latest, setLatest] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");
  useEffect(() => { if (version) void latestRelease().then(setLatest); }, [version]);

  // O programa novo já respondeu: esta página ainda é a antiga.
  const first = useRef(version);
  useEffect(() => {
    if (first.current && version && version !== first.current) location.reload();
    first.current ??= version;
  }, [version]);

  if (!version || !latest || !isNewer(latest, version)) return null;
  const install = () => {
    setState("working");
    void serverUpdate().then((ok) => { if (!ok) setState("failed"); }, () => setState("failed"));
  };
  return (
    <Notice tone={state === "failed" ? "error" : "info"}>
      <p role="status">{state === "working" ? t.update.working : state === "failed" ? t.update.failed : t.update.available(latest)}</p>
      <p>
        <button type="button" className="ghost primary" onClick={install}>{t.update.go}</button>{" "}
        <a href={RELEASES_URL} target="_blank" rel="noreferrer">{t.update.changes}</a>
      </p>
    </Notice>
  );
}
