import { GUARD, SHOOT, type Action } from "../engine.ts";
import type { AgentFactory } from "./agent.ts";
import { sense, type Senses } from "./senses.ts";

/** The small world the planner reasons about, instead of the full board. */
interface Facts {
  armed: boolean;
  inSight: boolean;
  healthy: boolean;
  foeDown: boolean;
}

interface Operator {
  name: string;
  needs: Partial<Facts>;
  gives: Partial<Facts>;
  cost: (s: Senses) => number;
  act: (s: Senses) => Action | null;
}

const operators: Operator[] = [
  {
    name: "shoot until it falls",
    needs: { armed: true, inSight: true, healthy: true },
    gives: { foeDown: true },
    cost: (s) => Math.ceil(s.foe.hp / 3),
    act: (s) => (s.canShoot ? SHOOT : s.toFoe),
  },
  {
    name: "risk it wounded",
    needs: { armed: true, inSight: true },
    gives: { foeDown: true },
    cost: (s) => Math.ceil(s.foe.hp / 3) * (s.foe.hp <= 3 ? 1 : 4),
    act: (s) => (s.canShoot ? SHOOT : s.toFoe),
  },
  { name: "get closer", needs: {}, gives: { inSight: true }, cost: (s) => s.foeSteps, act: (s) => s.toFoe },
  { name: "take ammo", needs: {}, gives: { armed: true, inSight: false }, cost: (s) => s.ammoSteps, act: (s) => s.toAmmo },
  { name: "take medkit", needs: {}, gives: { healthy: true, inSight: false }, cost: (s) => s.medSteps, act: (s) => s.toMed },
];

const KEYS = ["armed", "inSight", "healthy", "foeDown"] as const;
const id = (f: Facts): string => KEYS.map((k) => Number(f[k])).join("");
const holds = (f: Facts, needs: Partial<Facts>): boolean => KEYS.every((k) => needs[k] === undefined || needs[k] === f[k]);

/** Uniform-cost search. There are 16 possible worlds, so no heuristic is needed. */
export function plan(start: Facts, s: Senses): Operator[] | null {
  const open = [{ facts: start, cost: 0, steps: [] as Operator[] }];
  const done = new Set<string>();
  while (open.length > 0) {
    open.sort((a, b) => a.cost - b.cost);
    const node = open.shift()!;
    if (node.facts.foeDown) return node.steps;
    if (done.has(id(node.facts))) continue;
    done.add(id(node.facts));
    for (const op of operators) {
      const cost = op.cost(s);
      if (!Number.isFinite(cost) || cost < 0 || !holds(node.facts, op.needs)) continue;
      open.push({ facts: { ...node.facts, ...op.gives }, cost: node.cost + cost, steps: [...node.steps, op] });
    }
  }
  return null;
}

export const goap: AgentFactory = () => ({
  name: "goap",
  decide(state) {
    const s = sense(state);
    const start = { armed: s.me.ammo > 0, inSight: s.canShoot, healthy: s.me.hp >= 5, foeDown: false };
    const steps = plan(start, s);
    const action = steps?.[0]?.act(s) ?? (s.foeCanShoot ? s.toCover : null) ?? GUARD;
    return { action, why: steps ? steps.map((o) => o.name).join(" → ") : "no plan, stay safe" };
  },
});
