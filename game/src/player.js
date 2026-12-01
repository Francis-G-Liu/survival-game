// Player actions: movement, gathering, fighting, and survival vitals.
import { PLAYER_SPEED, SPRINT_SPEED, INTERACT_RANGE, ATTACK_RANGE, FIRE_LIGHT_RADIUS } from "./config.js";
import { clamp, dist } from "./random.js";
import { moveEntity, nearestResource, nearestFire, addFloater, addMessage, burst, isNight } from "./world.js";
import { feedFire } from "./crafting.js";

export function updatePlayer(state, input, dt) {
  const p = state.player;
  if (state.over) return;
  let mx = 0, my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const len = Math.hypot(mx, my);
  p.moving = len > 0;
  const sprinting = input.sprint && p.stamina > 2 && p.moving;
  const speed = sprinting ? SPRINT_SPEED : PLAYER_SPEED;
  if (p.moving) {
    moveEntity(state, p, (mx / len) * speed * dt, (my / len) * speed * dt, 14);
    p.walkT += dt * (sprinting ? 13 : 9);
    if (!input.aiming) p.angle = Math.atan2(my, mx);
  }
  if (input.aiming && input.aimAngle !== null) p.angle = input.aimAngle;
  p.stamina = clamp(p.stamina + (sprinting ? -26 : 16) * dt, 0, 100);
  if (p.swing > 0) p.swing -= dt * 4;
  if (p.hurtT > 0) p.hurtT -= dt * 3;
  if (input.interactPressed) interact(state);
  if (input.attackPressed) attack(state);
  updateVitals(state, dt);
}

function updateVitals(state, dt) {
  const p = state.player;
  p.hunger = clamp(p.hunger - dt * 0.55, 0, 100);
  const fire = nearestFire(state, p.x, p.y);
  const nearFire = fire && fire.dist < FIRE_LIGHT_RADIUS;
  const night = isNight(state);
  let warmthRate = nearFire ? 14 : night ? -2.6 : 3;
  if (state.weather.rain > 0.3 && !nearFire) warmthRate -= 2.2;
  p.warmth = clamp(p.warmth + warmthRate * dt, 0, 100);
  if (p.hunger <= 0) damagePlayer(state, dt * 2.2, "starving");
  if (p.warmth <= 0) damagePlayer(state, dt * 1.8, "freezing");
  if (p.hunger > 55 && p.warmth > 40 && p.hp < 100) p.hp = clamp(p.hp + dt * 1.1, 0, 100);
}

export function damagePlayer(state, amount, cause) {
  const p = state.player;
  if (state.over) return;
  p.hp -= amount;
  p.hurtT = 1;
  if (amount > 1.5) state.events.push("hurt");
  if (p.hp <= 0) {
    p.hp = 0;
    state.over = true;
    state.deathCause = cause || "the wild";
    addMessage(state, "The wild claimed you on day " + state.day + ".");
    state.events.push("death");
  }
}

export function interact(state) {
  const p = state.player;
  if (p.swing > 0.3) return;
  const fire = nearestFire(state, p.x, p.y);
  if (fire && fire.dist < 60) { p.swing = 1; feedFire(state, fire.fire); return; }
  const res = nearestResource(state, p.x, p.y, INTERACT_RANGE);
  if (!res) { addMessage(state, "Nothing to gather here. Find trees, rocks or bushes."); return; }
  p.swing = 1;
  p.angle = Math.atan2(res.y - p.y, res.x - p.x);
  res.shake = 1;
  let power = 1;
  if (res.kind === "tree" && state.tools.axe) power = 2;
  res.hp -= power;
  state.events.push("chop");
  if (res.kind === "tree") burst(state, res.x, res.y - 20, "#7fae56", 5, 60);
  if (res.kind === "rock") burst(state, res.x, res.y - 8, "#c8ced6", 5, 60);
  if (res.hp <= 0) harvest(state, res);
}

function harvest(state, res) {
  res.depleted = true;
  res.regrow = res.kind === "bush" || res.kind === "grass" ? 45 : 0;
  const gain = (item, n, color) => {
    state.inv[item] += n;
    state.stats.gathered += n;
    addFloater(state, res.x, res.y - 36, "+" + n + " " + item, color);
  };
  if (res.kind === "tree") { gain("wood", state.tools.axe ? 4 : 3, "#e8c48a"); burst(state, res.x, res.y, "#7fae56", 14, 110); }
  if (res.kind === "rock") { gain("stone", 3, "#d5dbe2"); burst(state, res.x, res.y, "#c8ced6", 12, 110); }
  if (res.kind === "bush") { gain("berry", 3, "#ff9db8"); gain("fiber", 1, "#b7dd8e"); }
  if (res.kind === "grass") { gain("fiber", 2, "#b7dd8e"); }
  state.events.push("pickup");
}

export function attack(state) {
  const p = state.player;
  if (p.swing > 0.3) return;
  p.swing = 1;
  state.events.push("swing");
  const dmg = state.tools.spear ? 3 : 1;
  let hit = false;
  for (const w of state.wolves) {
    if (dist(p.x, p.y, w.x, w.y) < ATTACK_RANGE + 14) {
      const a = Math.atan2(w.y - p.y, w.x - p.x);
      let d = Math.abs(((a - p.angle) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
      if (d < 1.2) { hurtWolf(state, w, dmg); hit = true; }
    }
  }
  for (const r of state.rabbits) {
    if (dist(p.x, p.y, r.x, r.y) < ATTACK_RANGE) { hurtRabbit(state, r, dmg); hit = true; }
  }
  if (!hit) {
    const res = nearestResource(state, p.x, p.y, INTERACT_RANGE);
    if (res) interact(state);
  }
}

export function hurtWolf(state, wolf, dmg) {
  wolf.hp -= dmg;
  wolf.hurtT = 1;
  const p = state.player;
  const a = Math.atan2(wolf.y - p.y, wolf.x - p.x);
  wolf.x += Math.cos(a) * 22; wolf.y += Math.sin(a) * 22;
  burst(state, wolf.x, wolf.y, "#d84a4a", 7, 90);
  state.events.push("hit");
  if (wolf.hp <= 0) {
    state.wolves.splice(state.wolves.indexOf(wolf), 1);
    state.inv.meat += 2;
    state.stats.kills++;
    addFloater(state, wolf.x, wolf.y - 30, "+2 meat", "#ff9d8a");
    addMessage(state, "Wolf slain! Cook its meat at the fire.");
  }
}

export function hurtRabbit(state, rabbit, dmg) {
  rabbit.hp -= dmg;
  rabbit.fleeT = 2;
  burst(state, rabbit.x, rabbit.y, "#e8e2d4", 5, 70);
  if (rabbit.hp <= 0) {
    state.rabbits.splice(state.rabbits.indexOf(rabbit), 1);
    state.inv.meat += 1;
    state.stats.kills++;
    addFloater(state, rabbit.x, rabbit.y - 26, "+1 meat", "#ff9d8a");
    state.events.push("pickup");
  }
}
