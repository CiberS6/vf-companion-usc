import type { SessionItem } from "./session.ts";
import type { Lamp } from "./types.ts";

export interface Target { score: number; lamp: Lamp }
/** Objetivo escolhido pelo jogador num mapa. `target` null = voltou ao sugerido; guarda-se para a cópia dos dados saber qual é a mais recente. */
export interface Choice {
  target: Target | null;
  at: number;
  /** O recorde que havia quando se escolheu; null = nunca jogado. Falta até a app o ver. */
  from?: Target | null;
}
/** Por chartID. */
export type Goals = Readonly<Record<string, Choice>>;

export function cleanGoals(raw: unknown): Goals {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw as Record<string, Choice | null>).filter(([, c]) =>
    !!c && Number.isFinite(c.at) && (c.target === null || (Number.isFinite(c.target?.score) && typeof c.target?.lamp === "string"))
    && (c.from == null || (Number.isFinite(c.from.score) && typeof c.from.lamp === "string")))) as Goals;
}

/** Fica, em cada mapa, com a escolha mais recente. Devolve `a` se `b` não trouxer nada de novo. */
export function mergeGoals(a: Goals, b: Goals): Goals {
  const newer = Object.entries(b).filter(([id, c]) => c.at > (a[id]?.at ?? -1));
  return newer.length ? { ...a, ...Object.fromEntries(newer) } : a;
}

const same = (a: Target | null, b: Target | null) => a?.score === b?.score && a?.lamp === b?.lamp;

/**
 * Põe na sessão os objetivos escolhidos. Um já cumprido não substitui o da lista, e voltar ao sugerido
 * repõe o que lá estava. Devolve a mesma lista se nada mudar.
 */
export function applyGoals(items: SessionItem[], goals: Goals, met: (chartID: string, target: Target) => boolean): SessionItem[] {
  let changed = false;
  const next = items.map((item) => {
    const choice = goals[item.chartID];
    if (!choice) return item;
    if (choice.target === null) {
      if (item.suggested === undefined) return item;
      changed = true;
      const { suggested, ...rest } = item;
      return { ...rest, target: suggested };
    }
    if (same(choice.target, item.target) || met(item.chartID, choice.target)) return item;
    changed = true;
    return { ...item, target: choice.target, suggested: item.suggested === undefined ? item.target : item.suggested };
  });
  return changed ? next : items;
}
