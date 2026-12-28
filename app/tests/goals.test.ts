import { describe, expect, it } from "vitest";
import { applyGoals, cleanGoals, mergeGoals } from "../src/lib/goals.ts";
import type { Goals, Target } from "../src/lib/goals.ts";
import type { SessionItem } from "../src/lib/session.ts";

const A: Target = { score: 9_900_000, lamp: "EXCESSIVE CLEAR" }, B: Target = { score: 9_800_000, lamp: "CLEAR" };
const item = (chartID: string, target: Target | null): SessionItem => ({ chartID, phase: "farm", target, done: false });

describe("objetivos escolhidos", () => {
  it("em cada mapa ganha a escolha mais recente, e dois aparelhos chegam ao mesmo", () => {
    const pc: Goals = { x: { target: A, at: 5 }, y: { target: B, at: 1 } }, phone: Goals = { x: { target: null, at: 6 }, z: { target: B, at: 2 } };
    expect(mergeGoals(pc, phone)).toEqual({ x: { target: null, at: 6 }, y: { target: B, at: 1 }, z: { target: B, at: 2 } });
    expect(mergeGoals(phone, pc)).toEqual(mergeGoals(pc, phone));
    expect(mergeGoals(pc, pc)).toBe(pc);
  });
  it("na sessão usa o escolhido, e voltar ao sugerido repõe o que lá estava", () => {
    const items = [item("x", B), item("y", null)];
    const chosen = applyGoals(items, { x: { target: A, at: 1 } }, () => false);
    expect(chosen[0]).toMatchObject({ target: A, suggested: B });
    expect(chosen[1]).toBe(items[1]);
    expect(applyGoals(chosen, { x: { target: A, at: 1 } }, () => false)).toBe(chosen);
    expect(applyGoals(chosen, { x: { target: null, at: 2 } }, () => false)).toEqual(items);
    // Já cumprido: uma lista nova mantém o objetivo dela.
    expect(applyGoals(items, { x: { target: A, at: 1 } }, () => true)).toBe(items);
  });
  it("ignora dados estragados", () => {
    expect(cleanGoals({ a: { at: 1, target: A }, b: { at: "1", target: A }, c: null, d: { at: 1 }, e: { at: 2, target: null } })).toEqual({ a: { at: 1, target: A }, e: { at: 2, target: null } });
    expect(cleanGoals([1])).toEqual({});
  });
});
