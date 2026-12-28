import { cleanGoals } from "./goals.ts";
import { cleanMet } from "./met.ts";
import { cleanNotes, mergeNotes } from "./notes.ts";
import { cleanSaved, keptSessions } from "./savedSessions.ts";
import { cleanBlocks, cleanNames, isSession } from "./session.ts";
import {
  readBuiltBlocks, readGoals, readMet, readNotes, readSaved, readSession, readSessionAt, readSessionNames,
  storedUsers, writeBuiltBlocks, writeGoals, writeMet, writeNotes, writeSaved, writeSession, writeSessionAt, writeSessionNames,
} from "./storage.ts";
import type { Goals } from "./goals.ts";
import type { Met } from "./met.ts";
import type { Notes } from "./notes.ts";
import type { SavedSession } from "./savedSessions.ts";
import type { Block, PhaseNames, SessionItem } from "./session.ts";

const APP = "vf-companion-usc";

/** O que o jogador fez na app. Os scores não entram, porque estão no maps.db. */
interface UserBackup {
  goals: Goals; met: Met[]; saved: SavedSession[];
  session: { items: SessionItem[]; at: number; names: PhaseNames; blocks?: Block[] } | null;
}
export interface Backup { app: typeof APP; format: 1; at: number; notes: Notes; users: Record<string, UserBackup> }

export function makeBackup(at: number): Backup {
  const users = Object.fromEntries(storedUsers().map((id): [string, UserBackup] => {
    const items = readSession(id);
    const blocks = readBuiltBlocks(id);
    return [String(id), { goals: readGoals(id), met: readMet(id), saved: readSaved(id),
      session: items && { items, at: readSessionAt(id), names: readSessionNames(id), ...(blocks && { blocks }) } }];
  }));
  return { app: APP, format: 1, at, notes: readNotes(), users };
}

/** null se não for um ficheiro desta app. O que vier estragado lá dentro fica de fora. */
export function parseBackup(text: string): Backup | null {
  let raw: Backup | null;
  try { raw = JSON.parse(text) as Backup | null; } catch { return null; }
  if (raw?.app !== APP || raw.format !== 1 || !Number.isFinite(raw.at) || !raw.users || typeof raw.users !== "object") return null;
  const users = Object.fromEntries(Object.entries(raw.users).filter(([id, u]) => Number(id) > 0 && !!u && typeof u === "object").map(([id, u]): [string, UserBackup] => {
    const s = u.session;
    const blocks = cleanBlocks(s?.blocks);
    return [id, { goals: cleanGoals(u.goals), met: cleanMet(u.met), saved: cleanSaved(u.saved),
      session: s && isSession(s.items) && Number.isFinite(s.at) ? { items: s.items, at: s.at, names: cleanNames(s.names), ...(blocks && { blocks }) } : null }];
  }));
  return { app: APP, format: 1, at: raw.at, notes: cleanNotes(raw.notes), users };
}

export interface BackupCount { favourites: number; hidden: number; parts: number; goals: number; met: number; sessions: number }
export function countBackup({ notes, users }: Backup): BackupCount {
  const marks = Object.values(notes.marks);
  const sum = (of: (u: UserBackup) => number) => Object.values(users).reduce((n, u) => n + of(u), 0);
  return {
    favourites: marks.filter((m) => m.list === "favourites").length, hidden: marks.filter((m) => m.list === "hidden").length,
    parts: Object.values(notes.parts).filter((p) => p.parts.length).length,
    goals: sum((u) => Object.values(u.goals).filter((c) => c.target).length), met: sum((u) => u.met.length), sessions: sum((u) => keptSessions(u.saved).length),
  };
}

/** `tieWins`: entre duas listas da mesma hora fica a que vem de fora. É o caso de um telemóvel novo, que fez a dele sozinho.
 * Junta o ficheiro ao que já cá está: em cada coisa ganha a mudança mais recente, e nada do aparelho se perde. */
export function restoreBackup(b: Backup, tieWins = false): void {
  writeNotes(mergeNotes(readNotes(), b.notes));
  for (const [key, u] of Object.entries(b.users)) {
    const id = Number(key);
    writeGoals(id, u.goals);
    writeMet(id, u.met);
    writeSaved(id, u.saved);
    if (u.session && (!readSession(id) || u.session.at > readSessionAt(id) || (tieWins && u.session.at === readSessionAt(id)))) {
      writeSession(id, u.session.items);
      writeSessionAt(id, u.session.at);
      writeSessionNames(id, u.session.names);
      if (u.session.blocks) writeBuiltBlocks(id, u.session.blocks);
    }
  }
}
