import { makeBackup, parseBackup, restoreBackup } from "./backup.ts";
import type { Backup } from "./backup.ts";
import { mergeGoals } from "./goals.ts";
import { mergeMet } from "./met.ts";
import { mergeNotes } from "./notes.ts";
import { mergeSaved } from "./savedSessions.ts";
import { ask } from "./server.ts";

/** Se `mine` tem alguma coisa que o PC ainda não tem. Em caso de empate vale o que lá está, senão dois aparelhos trocavam para sempre. */
export function hasNews(theirs: Backup | null, mine: Backup): boolean {
  if (!theirs) return true;
  if (mergeNotes(theirs.notes, mine.notes) !== theirs.notes) return true;
  return Object.entries(mine.users).some(([id, u]) => {
    const t = theirs.users[id];
    return !t || mergeGoals(t.goals, u.goals) !== t.goals || mergeMet(t.met, u.met) !== t.met || mergeSaved(t.saved, u.saved) !== t.saved
      || (!!u.session && (!t.session || u.session.at > t.session.at));
  });
}

/** O que obriga a página Sessão a recomeçar, quando muda noutro aparelho. */
const sessionsOf = (b: Backup) => JSON.stringify(Object.entries(b.users).map(([id, u]) => [id, u.session, u.saved]));

export interface SharedLink {
  rev: string;
  remote: Backup | null;
  /** As sessões que este separador mostra. */
  shown: string;
}
export const newLink = (): SharedLink => ({ rev: "", remote: null, shown: sessionsOf(makeBackup(0)) });

/** Uma volta: traz o que mudou noutros aparelhos e envia o que mudou neste. Diz o que a página tem de voltar a ler. */
export async function syncShared(link: SharedLink): Promise<"none" | "marks" | "all"> {
  link.shown = sessionsOf(makeBackup(0));
  const res = await ask(`shared?rev=${link.rev}`);
  let changed: "none" | "marks" | "all" = "none";
  if (res.status === 200) {
    const text = await res.text();
    const cut = text.indexOf("\n");
    link.rev = text.slice(0, cut);
    link.remote = parseBackup(text.slice(cut + 1));
    if (link.remote) {
      restoreBackup(link.remote, true);
      const now = sessionsOf(makeBackup(0));
      changed = now === link.shown ? "marks" : "all";
      link.shown = now;
    }
  } else if (res.status !== 204) return "none";
  const mine = makeBackup(Date.now());
  if (hasNews(link.remote, mine)) {
    const sent = await ask(`shared?rev=${link.rev}`, { method: "PUT", body: JSON.stringify(mine) });
    // Se outro aparelho chegou primeiro, a volta seguinte lê o dele e junta outra vez.
    if (sent.ok) { link.rev = await sent.text(); link.remote = mine; }
  }
  return changed;
}
