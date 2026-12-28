import { SESSION_RECENT_MS } from "../config.ts";
import { useI18n } from "../i18n/index.tsx";
import type { Player } from "../lib/player.ts";
import { SessionRecap } from "./SessionRecap.tsx";

/** Lista toda feita: mostra o resumo da sessão, se os scores de hoje já foram lidos. */
export function Finished({ player }: { player: Player }) {
  const { t } = useI18n();
  const recap = player.recap && Date.now() - player.recap.ended < SESSION_RECENT_MS ? player.recap.session : null;
  return (
    <div className="card finished">
      <h3>{t.session.finished.title}</h3>
      {recap ? <SessionRecap session={recap} player={player} /> : <p>{t.session.finished.text}</p>}
    </div>
  );
}
