// World generation: terrain zones, gatherable resources, and the game state.
import { WORLD_W, WORLD_H, DAY_LENGTH, TILE } from "./config.js";
import { makeRng, valueNoise, clamp } from "./random.js";

export function terrainAt(state, x, y) {
  const n = valueNoise(x / 340, y / 340, state.seed);
  const m = valueNoise(x / 150 + 40, y / 150 + 40, state.seed + 7);
  const pond = valueNoise(x / 420 + 90, y / 420 + 90, state.seed + 13);
  if (pond > 0.72) return "water";
  if (n > 0.62) return "forest";
  if (n < 0.34) return "rocky";
  if (m > 0.66) return "meadow";
  return "grass";
}

export function createGameState(seed) {
  const rng = makeRng(seed);
  const state = {
    seed, rng, time: 0, phase: 0.08, day: 1, over: false, won: false,
    player: { x: WORLD_W / 2, y: WORLD_H / 2, hp: 100, hunger: 82, warmth: 90, stamina: 100, angle: -Math.PI / 2, swing: 0, hurtT: 0, walkT: 0, moving: false },
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0 },
    tools: { axe: false, spear: false, torch: false },
    resources: [], structures: [], wolves: [], rabbits: [], particles: [], floaters: [], drops: [],
    weather: { rain: 0, target: 0, timer: 30 },
    selected: 0, craftOpen: true, placing: null, message: "", messageT: 0,
    stats: { gathered: 0, crafted: 0, built: 0, kills: 0, nights: 0, eaten: 0 },
    nightSpawned: false, events: [],
  };
  scatterResources(state);
  for (let i = 0; i < 7; i++) spawnRabbit(state);
  return state;
}

function scatterResources(state) {
  const rng = state.rng;
  const counts = { tree: 130, rock: 70, bush: 55, grass: 40 };
  for (const kind of Object.keys(counts)) {
    for (let i = 0; i < counts[kind]; i++) {
      const x = 60 + rng() * (WORLD_W - 120), y = 60 + rng() * (WORLD_H - 120);
      const t = terrainAt(state, x, y);
      if (t === "water") continue;
      if (kind === "tree" && t === "rocky" && rng() < 0.7) continue;
      if (kind === "rock" && t === "forest" && rng() < 0.6) continue;
      if (Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 90) continue;
      state.resources.push(makeResource(kind, x, y, rng));
    }
  }
  // A friendly starter cluster near spawn so the first minute teaches gathering.
  const cx = WORLD_W / 2, cy = WORLD_H / 2;
  state.resources.push(makeResource("tree", cx - 120, cy - 60, rng));
  state.resources.push(makeResource("tree", cx + 130, cy - 40, rng));
  state.resources.push(makeResource("rock", cx + 90, cy + 80, rng));
  state.resources.push(makeResource("bush", cx - 100, cy + 90, rng));
  state.resources.push(makeResource("grass", cx - 40, cy + 120, rng));
}

export function makeResource(kind, x, y, rng) {
  const hp = kind === "tree" ? 5 : kind === "rock" ? 4 : 3;
  return { kind, x, y, hp, maxHp: hp, scale: 0.85 + rng() * 0.4, sway: rng() * Math.PI * 2, shake: 0, depleted: false, regrow: 0 };
}

export function spawnRabbit(state) {
  const rng = state.rng;
  state.rabbits.push({
    x: 100 + rng() * (WORLD_W - 200), y: 100 + rng() * (WORLD_H - 200),
    angle: rng() * Math.PI * 2, hopT: rng() * 2, hp: 2, fleeT: 0,
  });
}

export function spawnWolf(state) {
  const p = state.player, rng = state.rng;
  const a = rng() * Math.PI * 2, d = 620 + rng() * 200;
  const x = clamp(p.x + Math.cos(a) * d, 40, WORLD_W - 40);
  const y = clamp(p.y + Math.sin(a) * d, 40, WORLD_H - 40);
  state.wolves.push({ x, y, hp: 6, angle: a + Math.PI, attackT: 0, hurtT: 0, speed: 118 + rng() * 26 + state.day * 4, lungeT: 0 });
}

export function isNight(state) { return state.phase > 0.62 && state.phase < 0.97; }
export function darknessAt(state) {
  const ph = state.phase;
  if (ph < 0.5) return 0;
  if (ph < 0.62) return (ph - 0.5) / 0.12 * 0.82;
  if (ph < 0.93) return 0.82;
  return 0.82 * (1 - (ph - 0.93) / 0.07);
}
export function phaseName(state) {
  const ph = state.phase;
  if (ph < 0.06) return "Dawn";
  if (ph < 0.45) return "Day";
  if (ph < 0.62) return "Dusk";
  if (ph < 0.93) return "Night";
  return "Dawn";
}

export function addMessage(state, text) { state.message = text; state.messageT = 3.2; }
export function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color: color || "#fff3c4", t: 0 });
}
export function burst(state, x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = state.rng() * Math.PI * 2, s = (0.3 + state.rng() * 0.7) * (speed || 90);
    state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, t: 0, life: 0.4 + state.rng() * 0.5, color, size: 2 + state.rng() * 3 });
  }
}

export function solidAt(state, x, y, r) {
  if (x < r || y < r || x > WORLD_W - r || y > WORLD_H - r) return true;
  if (terrainAt(state, x, y) === "water") return true;
  for (const s of state.structures) {
    if (s.kind === "wall" && Math.abs(x - s.x) < 26 + r * 0.6 && Math.abs(y - s.y) < 26 + r * 0.6) return true;
    if (s.kind === "campfire" && Math.hypot(x - s.x, y - s.y) < 20 + r * 0.5) return true;
  }
  for (const res of state.resources) {
    if (!res.depleted && res.kind === "tree" && Math.hypot(x - res.x, y - res.y) < 10 + r * 0.5) return true;
  }
  return false;
}

export function moveEntity(state, e, dx, dy, r) {
  if (!solidAt(state, e.x + dx, e.y, r)) e.x += dx;
  if (!solidAt(state, e.x, e.y + dy, r)) e.y += dy;
}

export function nearestResource(state, x, y, range) {
  let best = null, bd = range;
  for (const res of state.resources) {
    if (res.depleted) continue;
    const d = Math.hypot(res.x - x, res.y - y);
    if (d < bd) { bd = d; best = res; }
  }
  return best;
}

export function nearestFire(state, x, y) {
  let best = null, bd = Infinity;
  for (const s of state.structures) {
    if (s.kind !== "campfire" || s.fuel <= 0) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bd) { bd = d; best = s; }
  }
  return best ? { fire: best, dist: bd } : null;
}

export { TILE, DAY_LENGTH };
