import { useState } from "react";
import { STALE_SCORES_MS } from "../config.ts";
import { useI18n } from "../i18n/index.tsx";
import { formatVf } from "../lib/format.ts";
import type { Player } from "../lib/player.ts";
import { FORMULAS, nextClassAt } from "../lib/volforce.ts";
import type { Formula } from "../lib/volforce.ts";
import { Emblem } from "./Emblem.tsx";
import { FileButton } from "./FilePicker.tsx";
import { Notice } from "./ui.tsx";
import type { MapsLink } from "./useMaps.ts";

interface Props { player: Player; link: MapsLink; name: string; onName: (name: string) => void; formula: Formula; onFormula: (formula: Formula) => void; maxxive: boolean; onMaxxive: (on: boolean) => void }

export function Profile({ player, link, name: chosen, onName, formula, onFormula, maxxive, onMaxxive }: Props) {
  const { t, dates } = useI18n();
  const { user, fetchedAt, history, outside } = player.data;
  const { total, floor, rated } = player.summary;
  const next = nextClassAt(total);
  const before = history.at(-2);
  const change = before ? total - before.total : 0;
  const [draft, setDraft] = useState<string | null>(null);
  const saveName = () => { if (draft !== null) onName(draft.trim()); setDraft(null); };
  const left = outside.plays;
  const notes = [
    left.fan + outside.charts.fan > 0 && t.file.fan(outside.charts.fan, left.fan),
    left.unmatched + outside.charts.unmatched > 0 && t.file.unmatched(outside.charts.unmatched, left.unmatched),
    left.unknown > 0 && t.file.unknown(left.unknown), left.auto > 0 && t.file.auto(left.auto), left.easier > 0 && t.file.easier(left.easier),
  ].filter(Boolean);
  const stale = player.lastScoreAt !== null && Date.now() - player.lastScoreAt > STALE_SCORES_MS;

  return (
    <div className="profile">
      <Emblem total={total} />
      <div className="who">
        {draft === null
          ? <p className="user"><span>{user.username}</span> <button type="button" className="link" onClick={() => setDraft(chosen)}>{t.session.rename}</button></p>
          : <form onSubmit={(e) => { e.preventDefault(); saveName(); }}><input autoFocus aria-label={t.profile.name} value={draft} maxLength={24} placeholder={t.profile.you} autoComplete="off" spellCheck={false} onChange={(e) => setDraft(e.target.value)} onBlur={saveName} /></form>}
        <div className="meter-filter formula" role="group" aria-label={t.profile.formula}>
          {FORMULAS.map((f) => <button type="button" key={f} aria-pressed={formula === f} onClick={() => onFormula(f)}>{f.toUpperCase()}</button>)}
          <button type="button" aria-pressed={maxxive} title={t.profile.maxxive} onClick={() => onMaxxive(!maxxive)}>MAXXIVE</button>
        </div>
        <dl className="facts">
          {before && Math.abs(change) >= 0.0005 && <div><dt>{t.profile.since(dates.date(before.at))}</dt><dd className={change > 0 ? "up" : ""}>{change > 0 ? "+" : "−"}{formatVf(Math.abs(change))}</dd></div>}
          {next && <div><dt>{t.profile.next}</dt><dd>{t.profile.left(formatVf(next.next - total))}</dd></div>}
          <div><dt>{t.profile.floor}</dt><dd>{floor ? formatVf(floor) : t.profile.unfilled}</dd></div>
          <div><dt>{t.profile.played}</dt><dd>{rated.length}</dd></div>
          {player.lastScoreAt !== null && <div><dt>{t.profile.last}</dt><dd>{dates.date(player.lastScoreAt)}</dd></div>}
        </dl>
        <p className="hint">
          {t.profile.readAt(dates.dateTime(fetchedAt))} <FileButton link={link} again />{!link.server?.phone && <> · <button type="button" className="link" onClick={link.forget}>{t.file.forget}</button></>}
        </p>
        <p className="hint">{t.file.access[link.access]}</p>
        {stale && <Notice>{t.profile.stale}</Notice>}
        <details className="why">
          <summary>{t.profile.whyTitle}</summary>
          <p>{t.profile.why}</p>
          <p>{t.profile.maxxive}</p>
        </details>
        {notes.length > 0 && (
          <details className="why">
            <summary>{t.file.outside}</summary>
            <ul>{notes.map((n) => <li key={String(n)}>{n}</li>)}</ul>
            <p>{t.file.outsideWhy}</p>
          </details>
        )}
      </div>
    </div>
  );
}
