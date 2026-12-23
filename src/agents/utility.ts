import { GUARD, SHOOT, type Action } from "../engine.ts";
import type { AgentFactory } from "./agent.ts";
import { sense, type Senses } from "./senses.ts";

interface Option {
  name: string;
  action: Action | null;
  score: number;
}

const near = (steps: number): number => (Number.isFinite(steps) ? 1 / (1 + steps / 4) : 0);

function options(s: Senses): Option[] {
  const hurt = 1 - s.me.hp / 10;
  const dry = 1 - Math.min(s.me.ammo, 3) / 3;
  const lead = (s.me.hp - s.foe.hp) / 10;
  return [
    { name: "shoot", action: s.canShoot ? SHOOT : null, score: s.foe.hp <= 3 ? 1.5 : s.foe.guard ? 0.45 : 0.9 },
    { name: "heal", action: s.toMed, score: hurt ** 1.5 * 1.4 * near(s.medSteps) },
    { name: "rearm", action: s.toAmmo, score: dry * near(s.ammoSteps) },
    { name: "chase", action: s.toFoe, score: s.me.ammo > 0 ? 0.4 + lead * 0.4 : 0 },
    { name: "hide", action: s.foeCanShoot ? s.toCover : null, score: s.canShoot ? hurt * 0.7 : 0.75 },
    { name: "guard", action: GUARD, score: s.foeCanShoot ? 0.35 : 0.1 },
  ];
}

export const utility: AgentFactory = () => ({
  name: "utility",
  decide(state) {
    const ranked = options(sense(state))
      .filter((o): o is Option & { action: Action } => o.action !== null)
      .sort((a, b) => b.score - a.score);
    return { action: ranked[0].action, why: ranked.slice(0, 3).map((o) => `${o.name} ${o.score.toFixed(2)}`).join(", ") };
  },
});
