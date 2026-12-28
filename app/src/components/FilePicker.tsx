import { useRef } from "react";
import { useI18n } from "../i18n/index.tsx";
import type { MapsLink } from "./useMaps.ts";

/** Botão para escolher o maps.db, ou para o voltar a ler. */
export function FileButton({ link, again = false, primary = false }: { link: MapsLink; again?: boolean; primary?: boolean }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const go = async () => { if (!(await (again ? link.refresh() : link.choose()))) input.current?.click(); };
  return (
    <>
      <button type="button" className={primary ? "ghost primary" : "link"} disabled={link.busy} onClick={() => void go()}>{link.busy ? t.app.reading : again ? t.common.update : t.file.choose}</button>
      <input ref={input} type="file" accept=".db" hidden aria-label={t.file.choose}
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void link.open(file); }} />
    </>
  );
}
