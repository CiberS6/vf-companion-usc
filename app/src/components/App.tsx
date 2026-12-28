import { useCallback, useEffect, useMemo, useState } from "react";
import { I18nContext, i18nFor, LANG_NAMES, LANGS, readLang, writeLang } from "../i18n/index.tsx";
import type { Lang } from "../i18n/index.tsx";
import { latestList } from "../lib/chartList.ts";
import { latestKnown } from "../lib/knownCharts.ts";
import { takeLinkKey } from "../lib/phone.ts";
import { newLink, syncShared } from "../lib/shared.ts";
import { later } from "../lib/timer.ts";
import { serverSkin } from "../lib/server.ts";
import { skinText } from "../lib/skin.ts";
import { buildChartIndex } from "../lib/model.ts";
import type { ChartIndex } from "../lib/model.ts";
import { analyzePlayer } from "../lib/player.ts";
import type { Player } from "../lib/player.ts";
import { mergeGoals } from "../lib/goals.ts";
import type { Goals, Target } from "../lib/goals.ts";
import { findMet, mergeMet, withRecords } from "../lib/met.ts";
import type { Met } from "../lib/met.ts";
import { takeSnapshot } from "../lib/visits.ts";
import type { Snapshot } from "../lib/visits.ts";
import { readGoals, readMarks, readFormula, readMaxxive, readMet, readName, recordVisit, toggleMark, writeFormula, writeGoals, writeMaxxive, writeMarks, writeMet, writeName } from "../lib/storage.ts";
import type { Marks } from "../lib/storage.ts";
import type { ChartEntry, ChartsFile } from "../lib/types.ts";
import { playerFrom } from "../lib/uscPlayer.ts";
import type { KnownFile } from "../lib/uscMatch.ts";
import { setFormula, setMaxxive } from "../lib/volforce.ts";
import type { Formula } from "../lib/volforce.ts";
import { ChartDialog, OpenChart } from "./ChartDialog.tsx";
import { Rank } from "./Milestone.tsx";
import { B50Table } from "./B50Table.tsx";
import { Calculator } from "./Calculator.tsx";
import { RandomChart } from "./RandomChart.tsx";
import { FileButton } from "./FilePicker.tsx";
import { History } from "./History.tsx";
import { GoalsContext } from "./goals.tsx";
import { MarksContext } from "./marks.tsx";
import { GameContext, PickToast, usePick } from "./PickButton.tsx";
import { PairForm, PhonePanel } from "./PhonePanel.tsx";
import { Profile } from "./Profile.tsx";
import { Recommendations } from "./Recommendations.tsx";
import { Session } from "./Session.tsx";
import { AppUpdate } from "./AppUpdate.tsx";
import { BackupData } from "./BackupData.tsx";
import { InstallButton } from "./InstallButton.tsx";
import { ThemePicker } from "./ThemePicker.tsx";
import { Today } from "./Today.tsx";
import { Skills } from "./Skills.tsx";
import { ChartsById, Notice } from "./ui.tsx";
import { useMaps } from "./useMaps.ts";
import { CHART_INDEX_SITE, JACKETS_URL, SERVER_POLL_MS } from "../config.ts";

const TABS = ["today", "recs", "session", "skills", "calc", "goal", "b50", "history"] as const;
type Tab = (typeof TABS)[number];

export function App() {
  const [lang, setLang] = useState<Lang>(readLang);
  const i18n = i18nFor(lang);
  const { t, dates } = i18n;
  useEffect(() => { document.documentElement.lang = lang === "pt" ? "pt-PT" : lang === "zh" ? "zh-Hans" : lang; document.title = t.app.title; }, [lang, t]);
  const [chartsAt, setChartsAt] = useState<string | null>(null);
  const [index, setIndex] = useState<ChartIndex | null>(null);
  const chartsById = useMemo(() => new Map(index?.charts.map((c) => [c.chartID, c])), [index]);
  const [chartsFailed, setChartsFailed] = useState(false);
  const [known, setKnown] = useState<KnownFile | null>(null);
  const [name, setName] = useState(readName);
  useEffect(() => writeName(name), [name]);
  const [formula, chooseFormula] = useState<Formula>(readFormula);
  // Antes de qualquer conta desta passagem: tudo o que está em baixo usa a fórmula escolhida.
  setFormula(formula);
  const maps = useMaps();
  const { library } = maps;
  // Sem escolha do jogador, conta-se com o MAXXIVE se já houver algum nos scores dele.
  const [wantsMaxxive, chooseMaxxive] = useState(readMaxxive);
  const maxxive = useMemo(() => wantsMaxxive ?? !!library?.plays.some((p) => p.lamp === "MAXXIVE CLEAR"), [wantsMaxxive, library]);
  setMaxxive(maxxive);
  const analyzed = useMemo(() => (library && index && known ? analyzePlayer(playerFrom(library, index.charts, known, ""), index) : null), [library, index, known, formula, maxxive]);
  const username = name || t.profile.you;
  const player = useMemo((): Player | null => analyzed && { ...analyzed, data: { ...analyzed.data, user: { ...analyzed.data.user, username } } }, [analyzed, username]);
  const [tab, setTab] = useState<Tab>("calc");
  const [picked, setPicked] = useState<ChartEntry | null>(null);
  const [detail, setDetail] = useState<ChartEntry | null>(null);
  const [marks, setMarks] = useState<Marks>(readMarks);
  const [lastVisit, setLastVisit] = useState<Snapshot | null>(null);

  const loadCharts = useCallback(async () => {
    setChartsFailed(false);
    try {
      const [own, ids] = await Promise.all(["charts.json", "usc-charts.json"].map(async (file) => {
        const res = await fetch(import.meta.env.BASE_URL + file);
        if (!res.ok) throw new Error(`${file}: ${res.status}`);
        return res.json() as Promise<unknown>;
      }));
      const [file, officials] = await Promise.all([latestList(own as ChartsFile), latestKnown(ids as KnownFile)]);
      setKnown(officials);
      setIndex(buildChartIndex(file.charts));
      setChartsAt(file.generatedAt);
    } catch {
      setChartsFailed(true);
    }
  }, []);
  useEffect(() => { void loadCharts(); }, [loadCharts]);

  // Scores novos: compara-os com os da visita anterior. O primeiro ficheiro abre a página Hoje.
  const hasPlayer = analyzed !== null;
  useEffect(() => setTab(hasPlayer ? "today" : "calc"), [hasPlayer]);
  useEffect(() => { if (analyzed) setLastVisit(recordVisit(analyzed.data.user.id, takeSnapshot(analyzed.summary, analyzed.data.fetchedAt))); }, [analyzed]);
  // Charts que já saíram do jogo não estão na lista e por isso não têm detalhe.
  const openChart = useCallback((chartID: string) => {
    setDetail(index?.charts.find((c) => c.chartID === chartID) ?? null);
  }, [index]);

  const toggle = useCallback((list: keyof Marks, chartID: string) => setMarks((m) => toggleMark(m, list, chartID)), []);
  useEffect(() => writeMarks(marks), [marks]);
  const marksValue = useMemo(() => ({ ...marks, toggle }), [marks, toggle]);
  const userId = player?.data.user.id ?? 0;
  const [chosen, setChosen] = useState<{ userId: number; goals: Goals; met: Met[] }>({ userId: 0, goals: {}, met: [] });
  // Outro jogador: troca já os objetivos, antes de desenhar.
  if (chosen.userId !== userId) setChosen({ userId, goals: userId ? readGoals(userId) : {}, met: userId ? readMet(userId) : [] });
  useEffect(() => { if (chosen.userId) { writeGoals(chosen.userId, chosen.goals); writeMet(chosen.userId, chosen.met); } }, [chosen]);
  const addGoals = useCallback((goals: Goals, met: Met[] = []) => setChosen((c) => {
    const next = { ...c, goals: mergeGoals(c.goals, goals), met: mergeMet(c.met, met) };
    return next.goals === c.goals && next.met === c.met ? c : next;
  }), []);
  // Scores novos ou objetivos novos: vê quais já estão cumpridos e guarda o recorde de partida dos outros.
  useEffect(() => {
    if (!player || chosen.userId !== player.data.user.id) return;
    const found = findMet(chosen.goals, player.summary, player.data.fetchedAt);
    addGoals(withRecords(chosen.goals, player.summary), found);
  }, [player, chosen, addGoals]);
  const goalsValue = useMemo(() => ({
    goals: chosen.goals,
    met: chosen.met,
    choose: (chartID: string, target: Target | null) => addGoals({ [chartID]: { target, at: Math.max(Date.now(), (chosen.goals[chartID]?.at ?? 0) + 1) } }),
  }), [chosen, addGoals]);
  // Os mapas escondidos saem de todas as sugestões, mas continuam no B50 e na pesquisa.
  const visible = useMemo(() => player && {
    ...player,
    recommendations: player.recommendations.filter((r) => !marks.hidden.has(r.chart.chartID)),
    ucs: player.ucs.filter((u) => !marks.hidden.has(u.current.pb.chartID)),
  }, [player, marks.hidden]);

  // A skin do USC recebe os números pelo programa do zip. Se ele reabrir, volta a recebê-los.
  const installed = useMemo(() => new Map(maps.server ? player?.data.installed.map((c) => [c.chartID, c.hash]) : []), [player, !maps.server]);
  const game = usePick(installed, maps.server);
  const skin = useMemo(() => (visible && maps.server ? skinText(visible, chosen.goals) : null), [visible, chosen.goals, !maps.server]);
  const shown = maps.server?.skin;
  // Com a página do PC aberta, é só ela que envia: dois aparelhos com fórmulas diferentes trocavam o texto sem parar.
  const sends = maps.server && (!maps.server.phone || !maps.server.deskOpen);
  useEffect(() => { if (sends && skin && shown !== skin.version) void serverSkin(skin.text).catch(() => undefined); }, [skin, shown, sends]);

  // Já aceite, mas abriu outra vez o QR: a chave não fica no endereço.
  useEffect(() => { if (maps.server?.phone) takeLinkKey(); }, [maps.server?.phone]);

  // Com telemóveis ligados, objetivos, favoritos e sessões são os mesmos em todos.
  const sharing = !!maps.server?.sharing && userId > 0;
  const [sessionRound, setSessionRound] = useState(0);
  useEffect(() => {
    if (!sharing) return;
    const link = newLink();
    let stop = () => {}, live = true;
    const step = async () => {
      const changed = await syncShared(link).catch(() => "none" as const);
      if (!live) return;
      if (changed !== "none") {
        setMarks(readMarks());
        setChosen({ userId, goals: readGoals(userId), met: readMet(userId) });
      }
      if (changed === "all") setSessionRound((n) => n + 1);
      stop = later(() => void step(), SERVER_POLL_MS);
    };
    void step();
    return () => { live = false; stop(); };
  }, [sharing, userId]);

  return (
    <I18nContext value={i18n}>
    <MarksContext value={marksValue}>
    <GoalsContext value={goalsValue}>
    <OpenChart value={openChart}>
    <ChartsById value={chartsById}>
    <GameContext value={game}>
      <header className="top-bar">
        <a href={import.meta.env.BASE_URL} className="brand"><span aria-hidden="true">∇</span> VF Companion</a>
        <ThemePicker />
        {/* O select nativo fica por cima, invisível: abre bem em qualquer telemóvel. */}
        <label className="lang" title={t.app.language}>
          <span aria-hidden="true">🌐 {lang.toUpperCase()}</span>
          <select aria-label={t.app.language} value={lang} onChange={(e) => { const next = e.target.value as Lang; setLang(next); writeLang(next); }}>
            {LANGS.map((l) => <option key={l} value={l} lang={l}>{LANG_NAMES[l]}</option>)}
          </select>
        </label>
      </header>
      <main>
        <AppUpdate version={maps.server?.version ?? null} />
        {maps.error && <Notice tone="error">{t.file.errors[maps.error]}</Notice>}
        {chartsFailed && (
          <Notice tone="error">{t.app.chartsFailed} <button type="button" className="link" onClick={() => void loadCharts()}>{t.common.retry}</button></Notice>
        )}
        {maps.locked && <PairForm />}
        {maps.lost && maps.server?.phone && <Notice tone="error">{t.phone.errors.offline}</Notice>}
        {maps.server && !maps.server.phone && <PhonePanel />}
        {player ? (
          <Profile player={player} link={maps} name={name} onName={setName} formula={formula} onFormula={(next) => { chooseFormula(next); writeFormula(next); }}
            maxxive={maxxive} onMaxxive={(on) => { chooseMaxxive(on); writeMaxxive(on); }} />
        ) : maps.server?.phone && !maps.server.maps ? <Notice>{t.phone.noFile}</Notice> : !maps.locked && !maps.starting && !library && (
          <div className="intro">
            <h1>{t.app.introTitle}</h1>
            <p>{t.app.introText}</p>
            <p><FileButton link={maps} primary /></p>
            <p className="hint">{t.file.where}</p>
            <p className="hint">{t.file.privacy}</p>
          </div>
        )}
        {index && !maps.locked && (
          <>
            {player && (
              <nav className="tabs" aria-label={t.app.sections}>
                {TABS.map((id) => (
                  <button type="button" key={id} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>{t.app.tabs[id]}</button>
                ))}
              </nav>
            )}
            {visible && tab === "today" && <Today key={`today|${visible.data.user.id}`} player={visible} index={visible.index} last={lastVisit} onGo={setTab} />}
            {/* As recomendações ficam montadas, para não perder filtros nem objetivos abertos. */}
            {visible && <div hidden={tab !== "recs"}><Recommendations key={visible.data.user.id} player={visible} index={visible.index} /></div>}
            {visible && tab === "session" && <Session key={`session|${visible.data.user.id}|${sessionRound}`} player={visible} index={visible.index} />}
            {visible && <div hidden={tab !== "goal"}><Rank key={`${formula}|${maxxive}|${visible.data.user.id}|${visible.data.fetchedAt}`} player={visible} index={visible.index} /></div>}
            {player && tab === "history" && <History player={player} />}
            {(!player || tab === "calc") && <Calculator index={player?.index ?? index} player={player} chart={picked} onChart={setPicked} random={<RandomChart index={player?.index ?? index} player={visible} />} />}
            {player && tab === "skills" && <Skills player={player} index={player.index} />}
            {player && tab === "b50" && <B50Table player={player} index={index} />}
          </>
        )}
        {!index && !chartsFailed && <p className="hint" role="status">{t.app.loadingCharts}</p>}
      </main>
      <footer>
        {t.app.footer} <a href="https://github.com/zkldi/Tachi" target="_blank" rel="noreferrer">Tachi</a>,{" "}
        <a href={CHART_INDEX_SITE} target="_blank" rel="noreferrer">{t.app.chartSite}</a>
        {chartsAt && <p>{t.app.chartsDate(dates.date(new Date(chartsAt)))}</p>}
        <InstallButton />
        <BackupData />
        {JACKETS_URL && <p>{t.app.jackets}</p>}
      </footer>
      {detail && index && <ChartDialog key={detail.chartID} chart={detail} index={player?.index ?? index} player={player} onClose={() => setDetail(null)} />}
    <PickToast />
    </GameContext>
    </ChartsById>
    </OpenChart>
    </GoalsContext>
    </MarksContext>
    </I18nContext>
  );
}
