export const SIZE = 9;
export const CELLS = SIZE * SIZE;
export const MAX_HP = 10;
export const MAX_AMMO = 6;
export const RANGE = 5;
export const DAMAGE = 3;
export const STORM = 60;

export type Side = 0 | 1;
export type Item = 0 | 1 | 2;
export const NONE: Item = 0;
export const MED: Item = 1;
export const AMMO: Item = 2;

/** 0 to 3 move north, east, south and west. */
export type Action = 0 | 1 | 2 | 3 | 4 | 5;
export const SHOOT: Action = 4;
export const GUARD: Action = 5;
export const ACTION_NAMES = ["north", "east", "south", "west", "shoot", "guard"] as const;

export interface Unit {
  pos: number;
  hp: number;
  ammo: number;
  guard: boolean;
}

export interface State {
  walls: readonly boolean[];
  items: Item[];
  units: [Unit, Unit];
  ply: number;
}

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const sideToMove = (state: State): Side => (state.ply % 2) as Side;
export const other = (side: Side): Side => (1 - side) as Side;
export const xOf = (cell: number): number => cell % SIZE;
export const yOf = (cell: number): number => Math.floor(cell / SIZE);

export function neighbor(cell: number, direction: number): number {
  const x = xOf(cell);
  const y = yOf(cell);
  if (direction === 0) return y > 0 ? cell - SIZE : -1;
  if (direction === 1) return x < SIZE - 1 ? cell + 1 : -1;
  if (direction === 2) return y < SIZE - 1 ? cell + SIZE : -1;
  return x > 0 ? cell - 1 : -1;
}

/** Steps from a cell to every other one, -1 where there is no way. */
export function distances(walls: readonly boolean[], from: number, blocked = -1): number[] {
  const steps = new Array<number>(CELLS).fill(-1);
  steps[from] = 0;
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    for (let d = 0; d < 4; d++) {
      const next = neighbor(queue[i], d);
      if (next < 0 || walls[next] || next === blocked || steps[next] >= 0) continue;
      steps[next] = steps[queue[i]] + 1;
      queue.push(next);
    }
  }
  return steps;
}

/** A shot travels along a row or a column until it meets a wall. */
export function canSee(walls: readonly boolean[], a: number, b: number): boolean {
  if (a === b || (xOf(a) !== xOf(b) && yOf(a) !== yOf(b))) return false;
  const step = xOf(a) === xOf(b) ? SIZE * Math.sign(b - a) : Math.sign(b - a);
  if (Math.abs(b - a) / Math.abs(step) > RANGE) return false;
  for (let cell = a + step; cell !== b; cell += step) if (walls[cell]) return false;
  return true;
}

/** The map looks the same turned upside down, so neither side starts with an advantage. */
export function createState(seed: number): State {
  const rng = mulberry32(seed);
  const start = SIZE - 1;
  const mirror = (cell: number): number => CELLS - 1 - cell;
  for (;;) {
    const walls = new Array<boolean>(CELLS).fill(false);
    const items = new Array<Item>(CELLS).fill(NONE);
    const taken = new Set([start, mirror(start), (CELLS - 1) / 2]);
    const place = (count: number, put: (cell: number) => void): void => {
      while (count > 0) {
        const cell = Math.floor(rng() * CELLS);
        if (taken.has(cell)) continue;
        for (const c of [cell, mirror(cell)]) {
          taken.add(c);
          put(c);
        }
        count--;
      }
    };
    place(9, (c) => (walls[c] = true));
    place(1, (c) => (items[c] = MED));
    place(2, (c) => (items[c] = AMMO));
    const steps = distances(walls, start);
    if (walls.some((wall, c) => !wall && steps[c] < 0) || canSee(walls, start, mirror(start))) continue;
    const unit = (pos: number): Unit => ({ pos, hp: MAX_HP, ammo: 2, guard: false });
    return { walls, items, units: [unit(mirror(start)), unit(start)], ply: 0 };
  }
}

export function clone(state: State): State {
  const [a, b] = state.units;
  return { walls: state.walls, items: state.items.slice(), units: [{ ...a }, { ...b }], ply: state.ply };
}

export function legalActions(state: State): Action[] {
  const side = sideToMove(state);
  const me = state.units[side];
  const foe = state.units[other(side)];
  const actions: Action[] = [];
  for (let d = 0; d < 4; d++) {
    const cell = neighbor(me.pos, d);
    if (cell >= 0 && !state.walls[cell] && cell !== foe.pos) actions.push(d as Action);
  }
  if (me.ammo > 0 && canSee(state.walls, me.pos, foe.pos)) actions.push(SHOOT);
  actions.push(GUARD);
  return actions;
}

/** Changes the state in place. Callers that need the old one clone it first. */
export function apply(state: State, action: Action): void {
  const side = sideToMove(state);
  const me = state.units[side];
  const foe = state.units[other(side)];
  me.guard = action === GUARD;
  if (action === SHOOT) {
    me.ammo--;
    foe.hp -= foe.guard ? 1 : DAMAGE;
  } else if (action !== GUARD) {
    me.pos = neighbor(me.pos, action);
    if (state.items[me.pos] === MED) me.hp = Math.min(MAX_HP, me.hp + 4);
    if (state.items[me.pos] === AMMO) me.ammo = Math.min(MAX_AMMO, me.ammo + 2);
    state.items[me.pos] = NONE;
  }
  if (state.ply >= STORM) me.hp--;
  state.ply++;
}

export function winner(state: State): Side | null {
  if (state.units[0].hp <= 0) return 1;
  if (state.units[1].hp <= 0) return 0;
  return null;
}
