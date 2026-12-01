// Creatures: wolves that hunt at night and rabbits that graze by day.
import { FIRE_LIGHT_RADIUS, TORCH_LIGHT_RADIUS } from "./config.js";
import { dist, angleLerp } from "./random.js";
import { moveEntity, nearestFire, spawnWolf, spawnRabbit, isNight, addMessage } from "./world.js";
import { damagePlayer } from "./player.js";

export function updateCreatures(state, dt) {
  updateWolves(state, dt);
  updateRabbits(state, dt);
  manageNightSpawns(state);
}

function manageNightSpawns(state) {
  const night = isNight(state);
  if (night && !state.nightSpawned) {
    state.nightSpawned = true;
    const count = 2 + state.day;
    for (let i = 0; i < count; i++) spawnWolf(state);
    addMessage(state, "Night falls. Wolves are coming — stay by the fire!");
    state.events.push("wolves");
  }
  if (!night && state.nightSpawned && state.phase < 0.5) {
    state.nightSpawned = false;
    state.day++;
    state.stats.nights++;
    state.wolves.length = 0;
    addMessage(state, "Dawn of day " + state.day + ". You survived the night!");
    state.events.push("dawn");
    while (state.rabbits.length < 7) spawnRabbit(state);
  }
}

function updateWolves(state, dt) {
  const p = state.player;
  const fire = nearestFire(state, p.x, p.y);
  const playerLit = fire && fire.dist < FIRE_LIGHT_RADIUS;
  const torchLit = state.tools.torch;
  for (const w of state.wolves) {
    if (w.hurtT > 0) w.hurtT -= dt * 3;
    if (w.attackT > 0) w.attackT -= dt;
    const dPlayer = dist(w.x, w.y, p.x, p.y);
    const wFire = nearestFire(state, w.x, w.y);
    const inFirelight = wFire && wFire.dist < FIRE_LIGHT_RADIUS * 0.82;
    let tx = p.x, ty = p.y, speed = w.speed;
    // Firelight holds wolves at bay: they circle the light edge, lunging only
    // when the player strays out or the fire is dying.
    if (inFirelight && playerLit && !(wFire.fire.fuel < 12)) {
      const a = Math.atan2(w.y - wFire.fire.y, w.x - wFire.fire.x) + dt * 0.35;
      tx = wFire.fire.x + Math.cos(a) * FIRE_LIGHT_RADIUS * 0.92;
      ty = wFire.fire.y + Math.sin(a) * FIRE_LIGHT_RADIUS * 0.92;
      speed = w.speed * 0.7;
    }
    if (torchLit && dPlayer < TORCH_LIGHT_RADIUS * 0.8 && !inFirelight) speed = w.speed * 0.45;
    const want = Math.atan2(ty - w.y, tx - w.x);
    w.angle = angleLerp(w.angle, want, dt * 5);
    // Walls block the path: chew through the nearest one in the way.
    const wall = blockingWall(state, w, tx, ty);
    if (wall && dist(w.x, w.y, wall.x, wall.y) < 52) {
      if (w.attackT <= 0) {
        w.attackT = 0.8;
        wall.hp -= 2; wall.shake = 1;
        state.events.push("wallhit");
        if (wall.hp <= 0) {
          state.structures.splice(state.structures.indexOf(wall), 1);
          addMessage(state, "A wall was torn down!");
        }
      }
    } else if (dPlayer > 30) {
      moveEntity(state, w, Math.cos(w.angle) * speed * dt, Math.sin(w.angle) * speed * dt, 12);
    }
    if (dPlayer < 36 && w.attackT <= 0 && !state.over) {
      w.attackT = 0.9;
      w.lungeT = 1;
      damagePlayer(state, 7, "wolves");
      addMessage(state, "A wolf bites you! Fight back or reach the fire.");
    }
    if (w.lungeT > 0) w.lungeT -= dt * 3;
  }
}

function blockingWall(state, wolf, tx, ty) {
  for (const s of state.structures) {
    if (s.kind !== "wall") continue;
    const d = dist(wolf.x, wolf.y, s.x, s.y);
    if (d > 90) continue;
    const toWall = Math.atan2(s.y - wolf.y, s.x - wolf.x);
    const toTarget = Math.atan2(ty - wolf.y, tx - wolf.x);
    let diff = Math.abs(((toWall - toTarget) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    if (diff < 0.7) return s;
  }
  return null;
}

function updateRabbits(state, dt) {
  const p = state.player;
  for (const r of state.rabbits) {
    r.hopT += dt * 3;
    const d = dist(r.x, r.y, p.x, p.y);
    if (d < 120) r.fleeT = Math.max(r.fleeT, 0.6);
    if (r.fleeT > 0) {
      r.fleeT -= dt;
      const away = Math.atan2(r.y - p.y, r.x - p.x);
      r.angle = angleLerp(r.angle, away, dt * 8);
      moveEntity(state, r, Math.cos(r.angle) * 165 * dt, Math.sin(r.angle) * 165 * dt, 8);
    } else if (state.rng() < dt * 0.4) {
      r.angle = state.rng() * Math.PI * 2;
    } else {
      moveEntity(state, r, Math.cos(r.angle) * 22 * dt, Math.sin(r.angle) * 22 * dt, 8);
    }
  }
}
