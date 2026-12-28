import type { Part } from "./chartParts.ts";
import type { Marks } from "./storage.ts";

/** Favorito, escondido ou nenhum (null), e quando mudou. */
export interface Mark { list: keyof Marks | null; at: number }
/** Partes marcadas numa chart. */
export interface PartNote { parts: Part[]; at: number }
/** O que o jogador anotou nos mapas e vai na cópia dos dados. Por chartID. */
export interface Notes { marks: Readonly<Record<string, Mark>>; parts: Readonly<Record<string, PartNote>> }

export const isPart = (p: unknown): p is Part =>
  Number.isFinite((p as Part | null)?.from) && Number.isFinite((p as Part).to) && (p as Part).from >= 0 && (p as Part).to > (p as Part).from;

const entries = <T>(raw: unknown, ok: (value: T) => boolean): Record<string, T> =>
  Object.fromEntries(Object.entries((raw && typeof raw === "object" ? raw : {}) as Record<string, T>).filter(([, v]) => !!v && ok(v)));
export function cleanNotes(raw: unknown): Notes {
  const { marks, parts } = (raw ?? {}) as { marks?: unknown; parts?: unknown };
  return {
    marks: entries<Mark>(marks, (m) => Number.isFinite(m.at) && (m.list === null || m.list === "favourites" || m.list === "hidden")),
    parts: entries<PartNote>(parts, (p) => Number.isFinite(p.at) && Array.isArray(p.parts) && p.parts.every(isPart)),
  };
}

function newest<T extends { at: number }>(a: Readonly<Record<string, T>>, b: Readonly<Record<string, T>>) {
  const newer = Object.entries(b).filter(([id, x]) => x.at > (a[id]?.at ?? -1));
  return newer.length ? { ...a, ...Object.fromEntries(newer) } : a;
}
/** Fica, em cada mapa, com a mudança mais recente. Devolve `a` se `b` não trouxer nada de novo. */
export function mergeNotes(a: Notes, b: Notes): Notes {
  const marks = newest(a.marks, b.marks), parts = newest(a.parts, b.parts);
  return marks === a.marks && parts === a.parts ? a : { marks, parts };
}

export const marksOf = (notes: Notes): Marks => {
  const of = (list: keyof Marks) => new Set(Object.entries(notes.marks).filter(([, m]) => m.list === list).map(([id]) => id));
  return { favourites: of("favourites"), hidden: of("hidden") };
};
