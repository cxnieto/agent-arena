import { AMMO, canSee, distances, MED, neighbor, other, sideToMove, type Action, type State, type Unit } from "../engine.ts";

/** What every hand-made agent can know about the board on its turn. */
export interface Senses {
  me: Unit;
  foe: Unit;
  canShoot: boolean;
  foeCanShoot: boolean;
  foeSteps: number;
  medSteps: number;
  ammoSteps: number;
  toFoe: Action | null;
  toMed: Action | null;
  toAmmo: Action | null;
  toCover: Action | null;
}

export function sense(state: State): Senses {
  const side = sideToMove(state);
  const me = state.units[side];
  const foe = state.units[other(side)];
  const steps = distances(state.walls, me.pos, foe.pos);
  const nearest = (item: number): number => {
    let best = -1;
    state.items.forEach((it, cell) => {
      if (it === item && steps[cell] > 0 && (best < 0 || steps[cell] < steps[best])) best = cell;
    });
    return best;
  };
  const med = nearest(MED);
  const ammo = nearest(AMMO);
  const sees = canSee(state.walls, me.pos, foe.pos);
  return {
    me,
    foe,
    canShoot: me.ammo > 0 && sees,
    foeCanShoot: foe.ammo > 0 && sees,
    foeSteps: distances(state.walls, me.pos)[foe.pos],
    medSteps: med < 0 ? Infinity : steps[med],
    ammoSteps: ammo < 0 ? Infinity : steps[ammo],
    toFoe: stepTowards(state, me.pos, foe.pos),
    toMed: med < 0 ? null : stepTowards(state, me.pos, med),
    toAmmo: ammo < 0 ? null : stepTowards(state, me.pos, ammo),
    toCover: cover(state, me.pos, foe.pos),
  };
}

function stepTowards(state: State, from: number, to: number): Action | null {
  const foe = state.units[other(sideToMove(state))].pos;
  const steps = distances(state.walls, to, to === foe ? -1 : foe);
  for (let d = 0; d < 4; d++) {
    const cell = neighbor(from, d);
    if (cell >= 0 && cell !== foe && steps[cell] >= 0 && steps[cell] === steps[from] - 1) return d as Action;
  }
  return null;
}

function cover(state: State, from: number, foe: number): Action | null {
  for (let d = 0; d < 4; d++) {
    const cell = neighbor(from, d);
    if (cell >= 0 && cell !== foe && !state.walls[cell] && !canSee(state.walls, cell, foe)) return d as Action;
  }
  return null;
}
