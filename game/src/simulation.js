// The simulation step: clock, weather, fires, regrowth and particles.
import { DAY_LENGTH } from "./config.js";
import { clamp } from "./random.js";
import { addMessage, burst, isNight } from "./world.js";
import { updatePlayer } from "./player.js";
import { updateCreatures } from "./creatures.js";

export function stepGame(state, input, dt) {
  if (state.over) { updateParticles(state, dt); return; }
  state.time += dt;
  state.phase = (state.phase + dt / DAY_LENGTH) % 1;
  updateWeather(state, dt);
  updateFires(state, dt);
  updateRegrowth(state, dt);
  updatePlayer(state, input, dt);
  updateCreatures(state, dt);
  updateParticles(state, dt);
  if (state.messageT > 0) state.messageT -= dt;
  for (const f of state.floaters) { f.t += dt; f.y -= dt * 26; }
  state.floaters = state.floaters.filter((f) => f.t < 1.4);
}

function updateWeather(state, dt) {
  const w = state.weather;
  w.timer -= dt;
  if (w.timer <= 0) {
    w.timer = 35 + state.rng() * 45;
    w.target = state.rng() < 0.38 ? 0.5 + state.rng() * 0.5 : 0;
    if (w.target > 0 && w.rain < 0.1) addMessage(state, "Rain is coming. Fires burn faster, warmth fades.");
  }
  w.rain = clamp(w.rain + (w.target - w.rain) * dt * 0.4, 0, 1);
}

function updateFires(state, dt) {
  for (const s of state.structures) {
    if (s.kind !== "campfire") continue;
    s.flameT += dt * 6;
    const burn = 1 + state.weather.rain * 1.6;
    s.fuel = Math.max(0, s.fuel - dt * burn * 0.55);
    if (s.fuel > 0 && state.rng() < dt * 6) {
      state.particles.push({ x: s.x + (state.rng() - 0.5) * 14, y: s.y - 6, vx: (state.rng() - 0.5) * 12, vy: -34 - state.rng() * 26, t: 0, life: 0.7 + state.rng() * 0.6, color: state.rng() < 0.5 ? "#ffb066" : "#ff7a3c", size: 2 + state.rng() * 2.5 });
    }
    if (s.fuel <= 0 && !s.announcedOut) {
      s.announcedOut = true;
      addMessage(state, "A campfire went out! Feed fires wood with E.");
      burst(state, s.x, s.y, "#8a8f96", 8, 40);
    }
    if (s.fuel > 0) s.announcedOut = false;
  }
  for (const s of state.structures) if (s.shake > 0) s.shake -= dt * 4;
  for (const r of state.resources) if (r.shake > 0) r.shake -= dt * 4;
}

function updateRegrowth(state, dt) {
  for (const r of state.resources) {
    if (r.depleted && r.regrow > 0) {
      r.regrow -= dt;
      if (r.regrow <= 0) { r.depleted = false; r.hp = r.maxHp; }
    }
  }
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 60 * dt;
  }
  state.particles = state.particles.filter((p) => p.t < p.life);
}

export function emptyInput() {
  return { left: false, right: false, up: false, down: false, sprint: false, aiming: false, aimAngle: null, interactPressed: false, attackPressed: false };
}

export { isNight };
