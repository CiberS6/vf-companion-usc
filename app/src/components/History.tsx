import { useMemo, useState } from "react";
import { SCORES_PAGE, SESSIONS_PER_LOAD } from "../config.ts";
import { rich, useI18n } from "../i18n/index.tsx";
import { formatScore, formatVf, LAMP_SHORT } from "../lib/format.ts";
import type { Player } from "../lib/player.ts";
import { replaySessions } from "../lib/plays.ts";
import type { Play, PlayedSession } from "../lib/plays.ts";
import { sortScores } from "../lib/scores.ts";
import type { ScoreSort } from "../lib/scores.ts";
import { gradeOf } from "../lib/volforce.ts";
import { ChartButton } from "./ChartDialog.tsx";
import { HistoryChart } from "./HistoryChart.tsx";
import { SessionRecap } from "./SessionRecap.tsx";
import { ChartName, Judgements, Notice } from "./ui.tsx";

type View = "plays" | "gains" | "scores";
const SORTS = [["vf", "byVf"], ["date", "byDate"], ["score", "byScore"], ["level", "byLevel"]] as const;

export function History({ player }: { player: Player }) {
  const { t } = useI18n();
  const [view, setView] = useState<View>("plays");
  return (
    <section aria-labelledby="history-title">
      <h2 id="history-title">{t.history.title}</h2>
      <HistoryChart history={player.data.history} note={t.history.source} />
      <div className="choices views" role="group" aria-label={t.common.list}>
        {([["plays", t.history.recent], ["gains", t.history.gave], ["scores", t.history.scores]] as const).map(([id, label]) => (
          <button type="button" key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>
        ))}
      </div>
      <div hidden={view === "scores"}><RecentPlays player={player} onlyGains={view === "gains"} /></div>
      {view === "scores" && <AllScores player={player} />}
    </section>
  );
}

function RecentPlays({ player, onlyGains }: { player: Player; onlyGains: boolean }) {
  const { t } = useI18n();
  const [count, setCount] = useState(SESSIONS_PER_LOAD);
  const sessions = useMemo(() => player.data.sessions.slice(0, count), [player, count]);

  const replayed = useMemo(() => replaySessions(sessions, player.summary.rated), [sessions, player]);
  const gaining = replayed.flatMap((s) => s.plays).filter((p) => p.gain > 0);
  const shown = replayed.map((s) => ({ ...s, list: onlyGains ? s.plays.filter((p) => p.gain > 0) : s.plays })).filter((s) => s.list.length);
  const left = player.data.sessions.length - sessions.length;

  return (
    <>
      {sessions.length > 0 && (
        <p className="hint">
          {rich(t.history.sum(sessions.length, gaining.length, `+${formatVf(replayed.reduce((sum, s) => sum + s.gain, 0))}`))}
        </p>
      )}
      {shown.map((s) => (
        <div className="group" key={s.id}>
          <SessionHead session={s} player={player} />
          <ul className="rows">{s.list.map((p) => <PlayRow key={p.scoreID} play={p} />)}</ul>
        </div>
      ))}
      {sessions.length > 0 && !shown.length && <Notice>{t.history.noGains}</Notice>}
      {left > 0 && <button type="button" className="ghost" onClick={() => setCount(count + SESSIONS_PER_LOAD)}>{t.history.older(left)}</button>}
    </>
  );
}

function SessionHead({ session, player }: { session: PlayedSession; player: Player }) {
  const { t, dates } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="session-head">
        <h3>{dates.weekday(session.startedAt)} <small>{t.history.plays(session.plays.length)}{session.gain > 0 && <>, <b className="up">+{formatVf(session.gain)}</b></>}</small></h3>
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t.common.close : t.recap.open}</button>
      </div>
      {open && <SessionRecap session={session} player={player} />}
    </>
  );
}

function PlayRow({ play: p }: { play: Play }) {
  const { t, dates } = useI18n();
  const before = p.before && `${formatScore(p.before.score)} ${LAMP_SHORT[p.before.lamp]}`;
  return (
    <li>
      <div>
        <ChartButton chartID={p.chartID}><ChartName chartID={p.chartID} title={p.title} difficulty={p.difficulty} level={p.level} /></ChartButton>
        <p className="path"><span>{formatScore(p.score)} {gradeOf(p.score)}</span> <i>{LAMP_SHORT[p.lamp]}</i></p>
        <Judgements of={p.detail} />
        <p className="hint">
          {dates.time(p.at)} · {!before ? t.history.first : p.record ? t.history.newRecord(before) : t.history.record(before)}
        </p>
      </div>
      <div className="card-gain">{p.gain > 0 && <b>+{formatVf(p.gain)}</b>}<small>VF {formatVf(p.vf)}</small></div>
    </li>
  );
}

function AllScores({ player }: { player: Player }) {
  const { t, dates } = useI18n();
  const [text, setText] = useState("");
  const [sort, setSort] = useState<ScoreSort>("vf");
  const [count, setCount] = useState(SCORES_PAGE);
  const found = useMemo(() => sortScores(player.summary.rated, sort, text), [player, sort, text]);
  const b50 = useMemo(() => new Set(player.summary.b50), [player]);
  return (
    <>
      <div className="filters wide-first">
        <label>{t.history.search}<input value={text} placeholder={t.history.searchHint} onChange={(e) => { setText(e.target.value); setCount(SCORES_PAGE); }} /></label>
        <label>{t.history.sort}
          <select value={sort} onChange={(e) => { setSort(e.target.value as ScoreSort); setCount(SCORES_PAGE); }}>
            {SORTS.map(([id, label]) => <option key={id} value={id}>{t.history[label]}</option>)}
          </select>
        </label>
      </div>
      <p className="hint" role="status">{t.history.count(found.length)}</p>
      <ul className="rows">
        {found.slice(0, count).map((r) => (
          <li key={r.pb.chartID}>
            <div>
              <ChartButton chartID={r.pb.chartID}><ChartName chartID={r.pb.chartID} title={r.song.title} difficulty={r.chart.difficulty} level={r.chart.levelNum} /></ChartButton>
              <p className="path"><span>{formatScore(r.pb.scoreData.score)} {gradeOf(r.pb.scoreData.score)}</span> <i>{LAMP_SHORT[r.pb.scoreData.lamp]}</i></p>
              <Judgements of={r.pb.scoreData} />
              {r.pb.timeAchieved !== null && <p className="hint">{dates.date(r.pb.timeAchieved)}</p>}
            </div>
            <div className="card-gain"><span className="plain">{formatVf(r.vf)}</span>{b50.has(r) && <small> {t.history.inB50}</small>}</div>
          </li>
        ))}
      </ul>
      {found.length > count && <button type="button" className="ghost" onClick={() => setCount(count + SCORES_PAGE)}>{t.common.more(found.length - count)}</button>}
    </>
  );
}
