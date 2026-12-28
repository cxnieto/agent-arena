import results from "../results/latest.json";
import type { Agent } from "../src/agents/agent.ts";
import { agents } from "../src/agents/index.ts";
import {
  ACTION_NAMES, AMMO, createState, MAX_HP, MED, mulberry32, SHOOT, sideToMove, SIZE, STORM, winner, xOf, yOf, type State,
} from "../src/engine.ts";
import { takeTurn, type Turn } from "../src/match.ts";

const byId = <T extends Element>(id: string): T => document.querySelector<T>(`#${id}`)!;
const pickA = byId<HTMLSelectElement>("a");
const pickB = byId<HTMLSelectElement>("b");
const seed = byId<HTMLInputElement>("seed");
const board = byId<SVGSVGElement>("board");
const time = byId<HTMLInputElement>("time");
const speed = byId<HTMLInputElement>("speed");
const playButton = byId<HTMLButtonElement>("play");
const log = byId<HTMLOListElement>("log");
const status = byId<HTMLDivElement>("status");

const COLORS = ["#1f5fd6", "#cf3340"];
const ABOUT: Record<string, [name: string, how: string]> = {
  random: ["Random", "Any legal move, without thinking."],
  fsm: ["State machine", "Always in one mode, such as attack or flee, with fixed rules to change it."],
  "behavior-tree": ["Behavior tree", "Goes down a list of priorities and does the first one it can."],
  utility: ["Utility", "Gives points to every move and takes the best."],
  goap: ["GOAP", "Chooses a goal and plans the steps to reach it."],
  mcts: ["MCTS", "Plays hundreds of imaginary games before each move."],
  llm: ["Language model", "A tiny model of 135M that reads the board as text."],
};
const nameOf = (id: string): string => ABOUT[id.split(":")[0]]?.[0] ?? id;
const MOVES: Record<string, string> = { north: "Goes up", south: "Goes down", west: "Goes left", east: "Goes right", shoot: "Shoots", guard: "Covers" };
const CELL = 100;

let players: [Agent, Agent];
let state: State;
let rng: () => number;
let turns: Turn[] = [];
let shown = 0;
let playing = false;
let busy = false;

function svg(tag: string, attributes: Record<string, string | number>, parent: Element = board): SVGElement {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attributes)) element.setAttribute(k, String(v));
  parent.append(element);
  return element;
}

const center = (cell: number): [number, number] => [xOf(cell) * CELL + CELL / 2, yOf(cell) * CELL + CELL / 2];

function draw(at: State, last?: Turn): void {
  board.replaceChildren();
  for (let i = 1; i < SIZE; i++) {
    svg("path", { d: `M${i * CELL} 0V900M0 ${i * CELL}H900`, stroke: "#dbe2ee", "stroke-width": 2 });
  }
  at.walls.forEach((wall, cell) => {
    if (!wall) return;
    const box = { x: xOf(cell) * CELL + 5, width: 90, rx: 9 };
    svg("rect", { ...box, y: yOf(cell) * CELL + 14, height: 82, fill: "#2c3750" });
    svg("rect", { ...box, y: yOf(cell) * CELL + 4, height: 76, fill: "#58678a" });
  });
  at.items.forEach((item, cell) => {
    const [x, y] = center(cell);
    if (item === MED) svg("path", { d: `M${x - 20} ${y}h40M${x} ${y - 20}v40`, stroke: "#1d8a4e", "stroke-width": 15, "stroke-linecap": "round" });
    if (item === AMMO)
      for (const dx of [-13, 0, 13]) svg("rect", { x: x + dx - 4, y: y - 17, width: 8, height: 34, rx: 4, fill: "#a86a00" });
  });
  if (last?.decision.action === SHOOT) {
    const [x1, y1] = center(at.units[last.side].pos);
    const [x2, y2] = center(at.units[1 - last.side].pos);
    svg("line", { x1, y1, x2, y2, stroke: COLORS[last.side], "stroke-width": 7, "stroke-dasharray": "18 12", "stroke-linecap": "round" });
  }
  at.units.forEach((unit, side) => {
    const [x, y] = center(unit.pos);
    const dead = unit.hp <= 0;
    if (unit.guard) svg("circle", { cx: x, cy: y, r: 43, fill: "none", stroke: COLORS[side], "stroke-width": 5 });
    if (side === 0) svg("circle", { cx: x, cy: y, r: 30, fill: COLORS[side], opacity: dead ? 0.25 : 1 });
    else svg("rect", { x: x - 27, y: y - 27, width: 54, height: 54, rx: 9, fill: COLORS[side], opacity: dead ? 0.25 : 1 });
    const label = svg("text", { x, y: y + 10, "text-anchor": "middle", "font-size": 28, "font-weight": 700, fill: "#fff", "font-family": "system-ui" });
    label.textContent = String(Math.max(0, unit.hp));
  });
}

/** The engine speaks of compass points and percentages; who watches sees arrows of the board. */
function explain(agent: string, why: string): string {
  const words: Record<string, string> = { north: "up", south: "down", west: "left", east: "right", guard: "cover" };
  const text = why.replace(/\b(north|south|west|east|guard)\b/g, (w) => words[w]);
  return agent === "mcts" ? `Would win with ${text}` : text;
}

function element(tag: string, className: string, text = ""): HTMLElement {
  return Object.assign(document.createElement(tag), { className, textContent: text });
}

function show(index: number): void {
  shown = index;
  const at = index < turns.length ? turns[index].before : state;
  draw(at, turns[index - 1]);
  time.max = String(turns.length);
  time.value = String(index);
  status.replaceChildren(
    ...at.units.map((unit, side) => {
      const row = element("div", "bar");
      const track = element("div", "track");
      const fill = element("div", "fill");
      fill.style.width = `${(100 * Math.max(0, unit.hp)) / MAX_HP}%`;
      fill.style.background = COLORS[side];
      track.append(fill);
      row.append(element("span", side ? "b" : "a", nameOf(players[side].name)), track, element("span", "", unit.ammo === 1 ? "1 bullet" : `${unit.ammo} bullets`));
      return row;
    }),
  );
  const won = winner(at);
  const message = won !== null ? `${nameOf(players[won].name)} wins after ${at.ply} moves` : at.ply >= STORM ? "Storm: each move now costs 1 health" : "";
  status.append(element("div", `result ${won === 1 ? "b" : "a"}`, message));
  [...log.children].forEach((li, i) => li.classList.toggle("on", i === index - 1));
  const current = log.children[index - 1] as HTMLElement | undefined;
  if (current) log.scrollTop = current.offsetTop - log.offsetTop - log.clientHeight / 2;
  playButton.textContent = playing ? "Pause" : won !== null ? "Watch again" : "Play";
}

function restart(): void {
  playing = false;
  const n = Math.max(1, Math.floor(Number(seed.value)) || 1);
  state = createState(n);
  rng = mulberry32(n ^ 0x9e3779b9);
  players = [agents[pickA.value](), agents[pickB.value]()];
  byId("a-is").textContent = ABOUT[pickA.value]?.[1] ?? "";
  byId("b-is").textContent = ABOUT[pickB.value]?.[1] ?? "";
  turns = [];
  log.replaceChildren();
  show(0);
}

async function advance(): Promise<boolean> {
  if (busy) return false;
  if (shown < turns.length) {
    show(shown + 1);
    return true;
  }
  if (winner(state) !== null) return false;
  busy = true;
  const game = state;
  const turn = await takeTurn(game, players[sideToMove(game)], rng);
  busy = false;
  if (game !== state) return false;
  turns.push(turn);
  const li = element("li", "");
  const n = turns.length;
  li.append(
    element("span", "n", String(n)),
    element("span", turn.side ? "b" : "a", MOVES[ACTION_NAMES[turn.decision.action]] ?? ACTION_NAMES[turn.decision.action]),
    element("span", "", explain(players[turn.side].name, turn.decision.why)),
  );
  li.onclick = () => {
    playing = false;
    show(n);
  };
  log.append(li);
  show(n);
  return true;
}

async function loop(): Promise<void> {
  while (playing) {
    if (!(await advance())) playing = false;
    else await new Promise((done) => setTimeout(done, 1000 / Number(speed.value)));
  }
  show(shown);
}

function table(): void {
  const percent = (v: number): string => `${Math.round(v * 100)}%`;
  const rows = results.table.map((r) => [
    nameOf(r.name), String(r.rating), percent(r.won / r.games), `${percent(r.interval[0])} to ${percent(r.interval[1])}`, String(r.games), `${r.ms.toFixed(2)} ms`,
  ]);
  const line = (cells: string[], tag: string): HTMLElement => {
    const tr = element("tr", "");
    tr.append(...cells.map((c) => element(tag, "", c)));
    return tr;
  };
  byId("ratings").replaceChildren(line(["Technique", "Rating", "Games won", "Likely range", "Games", "Time per move"], "th"), ...rows.map((r) => line(r, "td")));
  const { calls, invalid } = results.llm;
  byId("note").textContent = calls
    ? `The language model ran on a local server, so it cannot be picked above. It gave a move against the rules in ${invalid} of ${calls} turns.`
    : "";
}

for (const [select, chosen] of [[pickA, "goap"], [pickB, "mcts"]] as const) {
  for (const name of Object.keys(agents)) select.append(new Option(nameOf(name), name, false, name === chosen));
  select.onchange = restart;
}
seed.onchange = restart;
byId<HTMLButtonElement>("restart").onclick = restart;
byId<HTMLButtonElement>("step").onclick = () => {
  playing = false;
  void advance();
};
playButton.onclick = () => {
  if (playing) playing = false;
  else {
    if (shown === turns.length && winner(state) !== null) show(0);
    playing = true;
    void loop();
  }
  show(shown);
};
time.oninput = () => {
  playing = false;
  show(Number(time.value));
};
table();
restart();
