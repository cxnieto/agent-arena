import { GUARD, SHOOT, type Action } from "../engine.ts";
import type { AgentFactory } from "./agent.ts";
import { sense, type Senses } from "./senses.ts";

type Name = "hunt" | "attack" | "heal" | "rearm" | "hide";

const next: Record<Name, (s: Senses) => Name> = {
  hunt: (s) => (wounded(s) ? "heal" : s.canShoot ? "attack" : empty(s) ? "rearm" : "hunt"),
  attack: (s) => (wounded(s) ? "heal" : s.canShoot ? "attack" : empty(s) ? "rearm" : "hunt"),
  heal: (s) => (s.me.hp >= 7 || s.toMed === null ? "hunt" : "heal"),
  rearm: (s) => (wounded(s) ? "heal" : s.me.ammo >= 2 ? "hunt" : s.toAmmo === null ? "hide" : "rearm"),
  hide: (s) => (s.me.ammo > 0 ? "hunt" : "hide"),
};

const act: Record<Name, (s: Senses) => Action> = {
  hunt: (s) => (s.canShoot ? SHOOT : (s.toFoe ?? GUARD)),
  attack: () => SHOOT,
  heal: (s) => s.toMed ?? GUARD,
  rearm: (s) => s.toAmmo ?? GUARD,
  hide: (s) => (s.foeCanShoot ? (s.toCover ?? GUARD) : GUARD),
};

const wounded = (s: Senses): boolean => s.me.hp <= 4 && s.toMed !== null;
const empty = (s: Senses): boolean => s.me.ammo === 0;

export const fsm: AgentFactory = () => {
  let current: Name = "hunt";
  return {
    name: "fsm",
    decide(state) {
      const s = sense(state);
      const before = current;
      for (let i = 0; i < 3; i++) {
        const after = next[current](s);
        if (after === current) break;
        current = after;
      }
      return { action: act[current](s), why: before === current ? current : `${before} → ${current}` };
    },
  };
};
