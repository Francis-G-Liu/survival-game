// All drawing: terrain, creatures, firelight, weather, HUD and screens.
import { WORLD_W, WORLD_H, VIEW_W, VIEW_H, TILE, FIRE_LIGHT_RADIUS, TORCH_LIGHT_RADIUS, ITEMS, RECIPES } from "./config.js";
import { clamp, lerp, hash2 } from "./random.js";
import { terrainAt, darknessAt, phaseName, nearestFire } from "./world.js";
import { recipeState } from "./crafting.js";

const TERRAIN_COLORS = {
  grass: ["#5d7d43", "#55743d", "#648748"],
  forest: ["#4a6b3a", "#425f34", "#517442"],
  meadow: ["#7d9a4e", "#749148", "#86a356"],
  rocky: ["#7a7668", "#716d60", "#837e70"],
  water: ["#3d6b8a", "#37637f", "#44738f"],
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  const terrain = document.createElement("canvas");
  const light = document.createElement("canvas");
  light.width = VIEW_W; light.height = VIEW_H;
  let terrainSeed = null;
  const camera = { x: 0, y: 0 };

  function buildTerrain(state) {
    terrain.width = WORLD_W; terrain.height = WORLD_H;
    const g = terrain.getContext("2d");
    for (let ty = 0; ty < WORLD_H / TILE; ty++) {
      for (let tx = 0; tx < WORLD_W / TILE; tx++) {
        const t = terrainAt(state, tx * TILE + TILE / 2, ty * TILE + TILE / 2);
        const shades = TERRAIN_COLORS[t];
        g.fillStyle = shades[Math.floor(hash2(tx, ty, state.seed) * shades.length)];
        g.fillRect(tx * TILE, ty * TILE, TILE + 1, TILE + 1);
        const h = hash2(tx * 3 + 1, ty * 3 + 2, state.seed + 5);
        if (t === "meadow" && h > 0.55) {
          g.fillStyle = h > 0.85 ? "#e8d06a" : "#d8a0b8";
          g.beginPath(); g.arc(tx * TILE + 12 + h * 26, ty * TILE + 14 + h * 20, 2.6, 0, 7); g.fill();
        }
        if (t === "rocky" && h > 0.6) {
          g.fillStyle = "rgba(60,58,52,0.35)";
          g.beginPath(); g.ellipse(tx * TILE + 25, ty * TILE + 26, 9, 6, h * 3, 0, 7); g.fill();
        }
        if (t === "water" && h > 0.5) {
          g.strokeStyle = "rgba(200,230,255,0.25)"; g.lineWidth = 1.6;
          g.beginPath(); g.moveTo(tx * TILE + 8, ty * TILE + 12 + h * 24);
          g.lineTo(tx * TILE + 30, ty * TILE + 12 + h * 24); g.stroke();
        }
      }
    }
    terrainSeed = state.seed;
  }

  function draw(state, ui) {
    if (terrainSeed !== state.seed) buildTerrain(state);
    const p = state.player;
    camera.x = clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    camera.y = clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
    ctx.drawImage(terrain, camera.x, camera.y, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);
    drawEntities(state);
    drawParticles(state);
    drawLighting(state);
    drawRain(state);
    drawFloaters(state);
    drawHud(state, ui);
    if (ui.screen === "title") drawTitle(state, ui);
    if (ui.screen === "pause") drawPause(state);
    if (state.over) drawGameOver(state);
  }

  function sx(x) { return x - camera.x; }
  function sy(y) { return y - camera.y; }
  function onScreen(x, y, m) { return x > camera.x - m && x < camera.x + VIEW_W + m && y > camera.y - m && y < camera.y + VIEW_H + m; }

  function drawEntities(state) {
    const drawables = [];
    for (const r of state.resources) if (onScreen(r.x, r.y, 80)) drawables.push({ y: r.y, fn: () => drawResource(state, r) });
    for (const s of state.structures) if (onScreen(s.x, s.y, 90)) drawables.push({ y: s.y, fn: () => drawStructure(state, s) });
    for (const r of state.rabbits) if (onScreen(r.x, r.y, 60)) drawables.push({ y: r.y, fn: () => drawRabbit(r) });
    for (const w of state.wolves) if (onScreen(w.x, w.y, 90)) drawables.push({ y: w.y, fn: () => drawWolf(state, w) });
    drawables.push({ y: state.player.y, fn: () => drawPlayer(state) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    drawOffscreenThreats(state);
  }

  function drawResource(state, r) {
    const x = sx(r.x) + (r.shake > 0 ? Math.sin(r.shake * 30) * 3 * r.shake : 0), y = sy(r.y);
    const t = state.time;
    if (r.kind === "tree") {
      if (r.depleted) {
        ctx.fillStyle = "#6b4a2c"; ctx.fillRect(x - 7, y - 6, 14, 10);
        return;
      }
      const s = r.scale;
      ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.beginPath(); ctx.ellipse(x + 6, y + 4, 26 * s, 9 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#6b4a2c"; ctx.fillRect(x - 4, y - 16 * s, 8, 18 * s);
      const sway = Math.sin(t * 1.2 + r.sway) * 2;
      const greens = ["#2f5d33", "#3a6e3e", "#47824a"];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = greens[i];
        ctx.beginPath(); ctx.arc(x + sway * (i + 1) * 0.4, y - (26 + i * 13) * s, (24 - i * 4) * s, 0, 7); ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,220,0.18)";
      ctx.beginPath(); ctx.arc(x - 7 * s + sway, y - 42 * s, 8 * s, 0, 7); ctx.fill();
    } else if (r.kind === "rock") {
      if (r.depleted) { ctx.fillStyle = "#8a8f96"; ctx.beginPath(); ctx.ellipse(x, y, 10, 6, 0, 0, 7); ctx.fill(); return; }
      const s = r.scale;
      ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.beginPath(); ctx.ellipse(x + 4, y + 5, 22 * s, 8 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#8d949d";
      ctx.beginPath();
      ctx.moveTo(x - 20 * s, y + 6); ctx.lineTo(x - 12 * s, y - 14 * s); ctx.lineTo(x + 2 * s, y - 20 * s);
      ctx.lineTo(x + 17 * s, y - 9 * s); ctx.lineTo(x + 20 * s, y + 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#aab2bc";
      ctx.beginPath(); ctx.moveTo(x - 12 * s, y - 14 * s); ctx.lineTo(x + 2 * s, y - 20 * s); ctx.lineTo(x + 6 * s, y - 6 * s); ctx.lineTo(x - 4 * s, y - 4 * s); ctx.closePath(); ctx.fill();
    } else if (r.kind === "bush") {
      const s = r.scale;
      ctx.fillStyle = "rgba(0,0,0,0.2)"; ctx.beginPath(); ctx.ellipse(x + 3, y + 4, 20 * s, 7 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#3e6e35";
      ctx.beginPath(); ctx.arc(x, y - 8 * s, 17 * s, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x - 11 * s, y - 3 * s, 11 * s, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 11 * s, y - 3 * s, 11 * s, 0, 7); ctx.fill();
      if (!r.depleted) {
        ctx.fillStyle = "#d84a7a";
        for (let i = 0; i < 6; i++) {
          const a = i * 1.15 + r.sway;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * 11 * s, y - 8 * s + Math.sin(a) * 7 * s, 3, 0, 7); ctx.fill();
        }
      }
    } else if (r.kind === "grass") {
      if (r.depleted) return;
      ctx.strokeStyle = "#8fae4e"; ctx.lineWidth = 2.4;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.moveTo(x + i * 5, y + 4);
        ctx.quadraticCurveTo(x + i * 6, y - 8, x + i * 8 + Math.sin(t * 2 + r.sway) * 2, y - 15); ctx.stroke();
      }
    }
    if (!r.depleted && r.hp < r.maxHp) {
      ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(x - 16, y - 62 * (r.scale || 1), 32, 5);
      ctx.fillStyle = "#e8c48a"; ctx.fillRect(x - 15, y - 61 * (r.scale || 1), 30 * (r.hp / r.maxHp), 3);
    }
  }

  function drawStructure(state, s) {
    const x = sx(s.x), y = sy(s.y);
    if (s.kind === "campfire") {
      ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.beginPath(); ctx.ellipse(x, y + 6, 24, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#8d949d";
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * 17, y + Math.sin(a) * 8, 5, 0, 7); ctx.fill();
      }
      ctx.strokeStyle = "#6b4a2c"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x - 12, y + 5); ctx.lineTo(x + 10, y - 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 12, y + 5); ctx.lineTo(x - 10, y - 3); ctx.stroke();
      if (s.fuel > 0) {
        const f = 0.8 + Math.sin(s.flameT * 2.1) * 0.15 + Math.sin(s.flameT * 5.3) * 0.08;
        const size = f * clamp(s.fuel / 60, 0.35, 1);
        flame(x, y - 2, 20 * size, "#ff7a3c");
        flame(x, y - 4, 13 * size, "#ffb066");
        flame(x, y - 6, 7 * size, "#ffe9a8");
      } else {
        ctx.fillStyle = "#555a60"; ctx.beginPath(); ctx.ellipse(x, y, 9, 5, 0, 0, 7); ctx.fill();
      }
      ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(x - 18, y + 14, 36, 5);
      ctx.fillStyle = s.fuel > 25 ? "#ff9a3c" : "#d84a4a"; ctx.fillRect(x - 17, y + 15, 34 * clamp(s.fuel / 140, 0, 1), 3);
    } else if (s.kind === "wall") {
      const sh = s.shake > 0 ? Math.sin(s.shake * 34) * 2.5 * s.shake : 0;
      ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.beginPath(); ctx.ellipse(x + sh, y + 16, 27, 7, 0, 0, 7); ctx.fill();
      for (let i = -2; i <= 2; i++) {
        ctx.fillStyle = i % 2 ? "#8a6238" : "#96693c";
        ctx.fillRect(x + sh + i * 10 - 4, y - 30 + Math.abs(i) * 2, 9, 46);
        ctx.beginPath();
        ctx.moveTo(x + sh + i * 10 - 4, y - 30 + Math.abs(i) * 2);
        ctx.lineTo(x + sh + i * 10 + 0.5, y - 38 + Math.abs(i) * 2);
        ctx.lineTo(x + sh + i * 10 + 5, y - 30 + Math.abs(i) * 2); ctx.fill();
      }
      ctx.fillStyle = "#6b4a2c"; ctx.fillRect(x + sh - 26, y - 16, 52, 6);
      if (s.hp < s.maxHp) {
        ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(x - 18, y - 50, 36, 5);
        ctx.fillStyle = "#e8c48a"; ctx.fillRect(x - 17, y - 49, 34 * (s.hp / s.maxHp), 3);
      }
    }
  }

  function flame(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.6, y);
    ctx.quadraticCurveTo(x - r * 0.5, y - r * 1.1, x, y - r * 1.7);
    ctx.quadraticCurveTo(x + r * 0.5, y - r * 1.1, x + r * 0.6, y);
    ctx.quadraticCurveTo(x, y + r * 0.35, x - r * 0.6, y);
    ctx.fill();
  }

  function drawPlayer(state) {
    const p = state.player;
    const x = sx(p.x), y = sy(p.y);
    const bob = p.moving ? Math.sin(p.walkT) * 2.4 : Math.sin(state.time * 2) * 0.8;
    ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.beginPath(); ctx.ellipse(x, y + 14, 15, 6, 0, 0, 7); ctx.fill();
    const fx = Math.cos(p.angle), fy = Math.sin(p.angle);
    // legs
    ctx.strokeStyle = "#4a3b2c"; ctx.lineWidth = 5; ctx.lineCap = "round";
    const step = p.moving ? Math.sin(p.walkT) * 7 : 0;
    ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x - fy * 5 + fx * step * 0.4, y + 13); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + fy * 5 - fx * step * 0.4, y + 13); ctx.stroke();
    // cloak body
    ctx.fillStyle = p.hurtT > 0.4 ? "#c4554a" : "#7a4a6e";
    ctx.beginPath(); ctx.ellipse(x, y - 4 + bob * 0.4, 13, 15, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#8f5a82";
    ctx.beginPath(); ctx.ellipse(x + fx * 3, y - 8 + bob * 0.4, 9, 10, 0, 0, 7); ctx.fill();
    // head + hood
    ctx.fillStyle = "#e8c49a"; ctx.beginPath(); ctx.arc(x + fx * 2, y - 19 + bob * 0.4, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = "#5d3a54";
    ctx.beginPath(); ctx.arc(x + fx * 1, y - 21 + bob * 0.4, 8.4, Math.PI * 0.9, Math.PI * 2.05); ctx.fill();
    // tool arm + swing
    const swingA = p.angle + (p.swing > 0 ? (1 - p.swing) * 1.7 - 0.85 : 0.5);
    const hx = x + Math.cos(swingA) * 17, hy = y - 6 + Math.sin(swingA) * 17;
    ctx.strokeStyle = "#e8c49a"; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(x + fx * 6, y - 8); ctx.lineTo(hx, hy); ctx.stroke();
    if (state.tools.spear) {
      ctx.strokeStyle = "#8a6238"; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(hx - Math.cos(swingA) * 8, hy - Math.sin(swingA) * 8);
      ctx.lineTo(hx + Math.cos(swingA) * 26, hy + Math.sin(swingA) * 26); ctx.stroke();
      ctx.fillStyle = "#c8ced6";
      ctx.beginPath();
      const tx2 = hx + Math.cos(swingA) * 34, ty2 = hy + Math.sin(swingA) * 34;
      ctx.moveTo(tx2, ty2);
      ctx.lineTo(hx + Math.cos(swingA) * 22 - Math.sin(swingA) * 4, hy + Math.sin(swingA) * 22 + Math.cos(swingA) * 4);
      ctx.lineTo(hx + Math.cos(swingA) * 22 + Math.sin(swingA) * 4, hy + Math.sin(swingA) * 22 - Math.cos(swingA) * 4);
      ctx.fill();
    } else if (state.tools.axe) {
      ctx.strokeStyle = "#8a6238"; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(swingA) * 16, hy + Math.sin(swingA) * 16); ctx.stroke();
      ctx.fillStyle = "#9aa3ad";
      ctx.beginPath(); ctx.arc(hx + Math.cos(swingA) * 18, hy + Math.sin(swingA) * 18, 6, swingA, swingA + 2.4); ctx.fill();
    }
    if (state.tools.torch) {
      const tx3 = x - fy * 14, ty3 = y - 12 + bob * 0.4;
      ctx.strokeStyle = "#6b4a2c"; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(tx3, ty3 + 8); ctx.lineTo(tx3, ty3 - 4); ctx.stroke();
      flame(tx3, ty3 - 6, 7 + Math.sin(state.time * 9) * 1.4, "#ffb066");
    }
    if (p.swing > 0) {
      ctx.strokeStyle = "rgba(255,240,200,0.55)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y - 6, 34, p.angle - 0.9, p.angle + 0.9); ctx.stroke();
    }
  }

  function drawWolf(state, w) {
    const x = sx(w.x), y = sy(w.y);
    const lunge = w.lungeT > 0 ? w.lungeT * 8 : 0;
    const fx = Math.cos(w.angle), fy = Math.sin(w.angle);
    ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.beginPath(); ctx.ellipse(x, y + 10, 20, 7, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(x + fx * lunge, y + fy * lunge); ctx.rotate(w.angle);
    ctx.fillStyle = w.hurtT > 0.4 ? "#8a4a4a" : "#3d4048";
    ctx.beginPath(); ctx.ellipse(0, 0, 21, 10.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#4c505c";
    ctx.beginPath(); ctx.ellipse(-3, -2, 16, 7.5, 0, 0, 7); ctx.fill();
    // head + snout + ears
    ctx.fillStyle = "#3d4048";
    ctx.beginPath(); ctx.arc(19, 0, 8.5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(24, -4); ctx.lineTo(33, 0); ctx.lineTo(24, 4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(14, -7); ctx.lineTo(17, -14); ctx.lineTo(20, -7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(14, 7); ctx.lineTo(17, 14); ctx.lineTo(20, 7); ctx.fill();
    // tail
    ctx.strokeStyle = "#3d4048"; ctx.lineWidth = 4.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-19, 0); ctx.quadraticCurveTo(-27, -4, -31, -9); ctx.stroke();
    // legs
    ctx.lineWidth = 3.6;
    const trot = Math.sin(state.time * 11 + w.x * 0.05) * 4;
    ctx.beginPath(); ctx.moveTo(11, 7); ctx.lineTo(11 + trot, 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-11, 7); ctx.lineTo(-11 - trot, 14); ctx.stroke();
    // glowing eyes
    ctx.fillStyle = "#ffd34a";
    ctx.beginPath(); ctx.arc(23, -3.4, 1.9, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(23, 3.4, 1.9, 0, 7); ctx.fill();
    ctx.restore();
    if (w.hp < 6) {
      ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(x - 17, y - 26, 34, 5);
      ctx.fillStyle = "#d84a4a"; ctx.fillRect(x - 16, y - 25, 32 * (w.hp / 6), 3);
    }
  }

  function drawRabbit(r) {
    const x = sx(r.x), y = sy(r.y);
    const hop = Math.abs(Math.sin(r.hopT)) * 5;
    ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.beginPath(); ctx.ellipse(x, y + 6, 10, 4, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(x, y - hop); ctx.rotate(r.angle);
    ctx.fillStyle = "#ddd6c8";
    ctx.beginPath(); ctx.ellipse(0, 0, 11, 7, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(10, 0, 5.4, 0, 7); ctx.fill();
    ctx.strokeStyle = "#ddd6c8"; ctx.lineWidth = 3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(8, -3); ctx.lineTo(4, -12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(11, -3); ctx.lineTo(9, -13); ctx.stroke();
    ctx.fillStyle = "#3a3a3a"; ctx.beginPath(); ctx.arc(12, -1.6, 1.2, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawOffscreenThreats(state) {
    for (const w of state.wolves) {
      if (onScreen(w.x, w.y, 0)) continue;
      const x = clamp(sx(w.x), 26, VIEW_W - 26), y = clamp(sy(w.y), 26, VIEW_H - 26);
      ctx.fillStyle = "rgba(216,74,74,0.9)";
      ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x + 8, y + 6); ctx.lineTo(x - 8, y + 6); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("!", x, y + 4);
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), p.size, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawLighting(state) {
    const dark = darknessAt(state);
    // Dusk tint
    const ph = state.phase;
    if (ph > 0.45 && ph < 0.66) {
      ctx.fillStyle = "rgba(230,120,60," + (0.16 * Math.sin((ph - 0.45) / 0.21 * Math.PI)) + ")";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (ph > 0.9 || ph < 0.1) {
      ctx.fillStyle = "rgba(240,170,90,0.10)";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (dark <= 0.01) return;
    const g = light.getContext("2d");
    g.clearRect(0, 0, VIEW_W, VIEW_H);
    g.fillStyle = "rgba(8,10,34," + dark + ")";
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.globalCompositeOperation = "destination-out";
    const cut = (x, y, r, strength) => {
      const grad = g.createRadialGradient(x, y, r * 0.12, x, y, r);
      grad.addColorStop(0, "rgba(0,0,0," + strength + ")");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    };
    for (const s of state.structures) {
      if (s.kind === "campfire" && s.fuel > 0 && onScreen(s.x, s.y, FIRE_LIGHT_RADIUS)) {
        const flick = 1 + Math.sin(s.flameT * 3.1) * 0.05;
        cut(sx(s.x), sy(s.y), FIRE_LIGHT_RADIUS * flick * clamp(s.fuel / 70, 0.4, 1), 0.96);
      }
    }
    if (state.tools.torch) cut(sx(state.player.x), sy(state.player.y), TORCH_LIGHT_RADIUS, 0.85);
    cut(sx(state.player.x), sy(state.player.y), 92, 0.45);
    g.globalCompositeOperation = "source-over";
    ctx.drawImage(light, 0, 0);
    // warm glow tint over fire areas
    ctx.globalCompositeOperation = "lighter";
    for (const s of state.structures) {
      if (s.kind === "campfire" && s.fuel > 0 && onScreen(s.x, s.y, FIRE_LIGHT_RADIUS)) {
        const grad = ctx.createRadialGradient(sx(s.x), sy(s.y), 6, sx(s.x), sy(s.y), FIRE_LIGHT_RADIUS * 0.8);
        grad.addColorStop(0, "rgba(255,150,60,0.20)");
        grad.addColorStop(1, "rgba(255,150,60,0)");
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(sx(s.x), sy(s.y), FIRE_LIGHT_RADIUS * 0.8, 0, 7); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function drawRain(state) {
    const rain = state.weather.rain;
    if (rain < 0.03) return;
    ctx.strokeStyle = "rgba(190,220,250," + (0.55 * rain) + ")";
    ctx.lineWidth = 1.6;
    const t = state.time * 640;
    ctx.beginPath();
    for (let i = 0; i < 190 * rain; i++) {
      const x = (hash2(i, 7, 3) * (VIEW_W + 120) + t * 0.22) % (VIEW_W + 120) - 60;
      const y = (hash2(i, 11, 5) * VIEW_H + t) % VIEW_H;
      ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 13);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(60,80,110," + (0.13 * rain) + ")";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function drawFloaters(state) {
    ctx.font = "bold 15px sans-serif"; ctx.textAlign = "center";
    for (const f of state.floaters) {
      ctx.globalAlpha = clamp(1 - f.t / 1.4, 0, 1);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillText(f.text, sx(f.x) + 1, sy(f.y) + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, sx(f.x), sy(f.y));
    }
    ctx.globalAlpha = 1;
  }

  function bar(x, y, w, frac, color, label, value) {
    ctx.fillStyle = "rgba(16,18,22,0.72)";
    roundRect(x - 4, y - 4, w + 86, 24, 6); ctx.fill();
    ctx.fillStyle = "#f3ead2"; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "left";
    ctx.fillText(label, x, y + 12);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    roundRect(x + 62, y + 2, w, 12, 4); ctx.fill();
    ctx.fillStyle = color;
    if (frac > 0.01) { roundRect(x + 62, y + 2, Math.max(6, w * frac), 12, 4); ctx.fill(); }
    ctx.fillStyle = "#fff"; ctx.font = "bold 11px sans-serif";
    ctx.fillText(String(Math.round(value)), x + 66 + w, y + 12);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawItemIcon(kind, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (kind === "log") {
      ctx.fillStyle = "#8a6238"; ctx.fillRect(-11, -4, 22, 9);
      ctx.fillStyle = "#d8b078"; ctx.beginPath(); ctx.arc(11, 0.5, 4.6, 0, 7); ctx.fill();
      ctx.fillStyle = "#b07a3f"; ctx.beginPath(); ctx.arc(11, 0.5, 2.4, 0, 7); ctx.fill();
    } else if (kind === "stone") {
      ctx.fillStyle = "#9aa3ad";
      ctx.beginPath(); ctx.moveTo(-10, 6); ctx.lineTo(-6, -6); ctx.lineTo(3, -9); ctx.lineTo(10, -2); ctx.lineTo(9, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#c3cad2"; ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(3, -9); ctx.lineTo(4, -1); ctx.lineTo(-2, 0); ctx.closePath(); ctx.fill();
    } else if (kind === "berry") {
      ctx.fillStyle = "#c2456e";
      ctx.beginPath(); ctx.arc(-4, 2, 5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(4, 3, 5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -3, 5, 0, 7); ctx.fill();
      ctx.fillStyle = "#5d8a3a"; ctx.beginPath(); ctx.ellipse(2, -8, 5, 2.6, 0.6, 0, 7); ctx.fill();
    } else if (kind === "fiber") {
      ctx.strokeStyle = "#7fae56"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 5, 8); ctx.quadraticCurveTo(i * 6, -2, i * 8, -9); ctx.stroke(); }
    } else if (kind === "meat") {
      ctx.fillStyle = "#c45a4a"; ctx.beginPath(); ctx.ellipse(-2, -1, 9, 7, 0.5, 0, 7); ctx.fill();
      ctx.fillStyle = "#e8e2d4"; ctx.beginPath(); ctx.arc(7, 6, 3.4, 0, 7); ctx.fill();
    } else if (kind === "cooked") {
      ctx.fillStyle = "#e08a3c"; ctx.beginPath(); ctx.ellipse(-2, -1, 9, 7, 0.5, 0, 7); ctx.fill();
      ctx.strokeStyle = "#8a4a1e"; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-7, -4); ctx.lineTo(2, 3); ctx.stroke();
      ctx.fillStyle = "#e8e2d4"; ctx.beginPath(); ctx.arc(7, 6, 3.4, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function drawHud(state, ui) {
    const p = state.player;
    bar(18, 16, 150, p.hp / 100, p.hp < 30 ? "#e04a3a" : "#d84a4a", "HEALTH", p.hp);
    bar(18, 46, 150, p.hunger / 100, "#e08a3c", "HUNGER", p.hunger);
    bar(18, 76, 150, p.warmth / 100, "#5aa8d8", "WARMTH", p.warmth);
    bar(18, 106, 150, p.stamina / 100, "#7fae56", "STAMINA", p.stamina);
    drawClock(state);
    drawMinimap(state);
    drawHotbar(state);
    if (state.craftOpen && ui.screen === "play") drawCraftPanel(state, ui);
    if (state.messageT > 0 && state.message) {
      ctx.font = "bold 16px sans-serif"; ctx.textAlign = "center";
      const w = ctx.measureText(state.message).width + 36;
      ctx.fillStyle = "rgba(16,18,22,0.78)";
      roundRect(VIEW_W / 2 - w / 2, VIEW_H - 162, w, 34, 8); ctx.fill();
      ctx.fillStyle = "#ffe9a8";
      ctx.fillText(state.message, VIEW_W / 2, VIEW_H - 140);
    }
    // contextual prompt
    const fire = nearestFire(state, p.x, p.y);
    let prompt = "";
    if (fire && fire.dist < 60) prompt = "E: feed fire wood   ·   C: cook meat";
    if (prompt) {
      ctx.font = "13px sans-serif"; ctx.textAlign = "center";
      ctx.fillStyle = "rgba(255,243,196,0.9)";
      ctx.fillText(prompt, VIEW_W / 2, VIEW_H - 176);
    }
    if (p.hurtT > 0.3) {
      ctx.fillStyle = "rgba(200,40,30," + (0.22 * p.hurtT) + ")";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (state.placing) {
      ctx.font = "bold 15px sans-serif"; ctx.textAlign = "center";
      ctx.fillStyle = "#ffe9a8";
      ctx.fillText("Click to place the " + state.placing + " — Esc cancels", VIEW_W / 2, 96);
    }
  }

  function drawClock(state) {
    const cx = VIEW_W / 2;
    ctx.fillStyle = "rgba(16,18,22,0.72)";
    roundRect(cx - 118, 12, 236, 66, 10); ctx.fill();
    ctx.fillStyle = "#f3ead2"; ctx.font = "bold 15px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("Day " + state.day + " · " + phaseName(state), cx, 33);
    // sun/moon progress track across the cycle
    ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 72, 46); ctx.lineTo(cx + 72, 46); ctx.stroke();
    const sunUp = state.phase < 0.62;
    ctx.fillStyle = sunUp ? "#ffd34a" : "#dfe8ff";
    ctx.beginPath(); ctx.arc(cx - 72 + state.phase * 144, 46, 5.5, 0, 7); ctx.fill();
    ctx.font = "12px sans-serif"; ctx.fillStyle = "#cfc4a4";
    const nextText = phaseName(state) === "Night" ? "Survive until dawn" : phaseName(state) === "Dusk" ? "Night is coming — build!" : "Gather · craft · build";
    ctx.fillText(nextText, cx, 68);
  }

  function drawMinimap(state) {
    const w = 168, h = 124, x = VIEW_W - w - 16, y = 14;
    ctx.fillStyle = "rgba(16,18,22,0.72)";
    roundRect(x - 5, y - 5, w + 10, h + 10, 8); ctx.fill();
    ctx.drawImage(terrain, 0, 0, WORLD_W, WORLD_H, x, y, w, h);
    const mx = (wx) => x + (wx / WORLD_W) * w, my = (wy) => y + (wy / WORLD_H) * h;
    for (const s of state.structures) {
      ctx.fillStyle = s.kind === "campfire" ? "#ff9a3c" : "#d8c49a";
      ctx.fillRect(mx(s.x) - 2, my(s.y) - 2, 4, 4);
    }
    for (const wolf of state.wolves) {
      ctx.fillStyle = "#e04a3a";
      ctx.beginPath(); ctx.arc(mx(wolf.x), my(wolf.y), 3, 0, 7); ctx.fill();
    }
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(mx(state.player.x), my(state.player.y), 3.6, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 1;
    ctx.strokeRect(mx(camera.x), my(camera.y), (VIEW_W / WORLD_W) * w, (VIEW_H / WORLD_H) * h);
  }

  function drawHotbar(state) {
    const keys = Object.keys(ITEMS);
    const slot = 62, gap = 8;
    const totalW = keys.length * slot + (keys.length - 1) * gap;
    let x = VIEW_W / 2 - totalW / 2;
    const y = VIEW_H - slot - 14;
    keys.forEach((k, i) => {
      ctx.fillStyle = "rgba(20,22,26,0.82)";
      roundRect(x, y, slot, slot, 8); ctx.fill();
      ctx.strokeStyle = "rgba(243,234,210,0.35)"; ctx.lineWidth = 1.6;
      roundRect(x, y, slot, slot, 8); ctx.stroke();
      drawItemIcon(ITEMS[k].icon, x + slot / 2, y + 26, 1.25);
      ctx.fillStyle = "#f3ead2"; ctx.font = "bold 15px sans-serif"; ctx.textAlign = "right";
      ctx.fillText(String(state.inv[k]), x + slot - 7, y + slot - 7);
      ctx.textAlign = "left"; ctx.font = "10px sans-serif"; ctx.fillStyle = "#cfc4a4";
      ctx.fillText(ITEMS[k].name, x + 6, y + 13);
      x += slot + gap;
    });
    // tools row
    const tools = [["axe", "AXE"], ["spear", "SPEAR"], ["torch", "TORCH"]];
    let tx = VIEW_W / 2 - totalW / 2;
    const ty = y - 34;
    for (const [id, label] of tools) {
      ctx.fillStyle = state.tools[id] ? "rgba(122,74,110,0.9)" : "rgba(20,22,26,0.6)";
      roundRect(tx, ty, 84, 26, 6); ctx.fill();
      ctx.fillStyle = state.tools[id] ? "#ffe9a8" : "#8a8f96";
      ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(label, tx + 42, ty + 17);
      tx += 92;
    }
    ctx.fillStyle = "#f3ead2"; ctx.font = "12px sans-serif"; ctx.textAlign = "left";
    ctx.fillText("F eat · E gather · Click attack · C craft", tx + 6, ty + 17);
  }

  function drawCraftPanel(state, ui) {
    const w = 272, x = VIEW_W - w - 16, y = 152;
    ctx.fillStyle = "rgba(18,20,24,0.88)";
    roundRect(x, y, w, RECIPES.length * 52 + 44, 10); ctx.fill();
    ctx.strokeStyle = "rgba(243,234,210,0.3)"; ctx.lineWidth = 1.6;
    roundRect(x, y, w, RECIPES.length * 52 + 44, 10); ctx.stroke();
    ctx.fillStyle = "#ffe9a8"; ctx.font = "bold 15px sans-serif"; ctx.textAlign = "left";
    ctx.fillText("CRAFT  (keys 1-6 or click)", x + 14, y + 24);
    RECIPES.forEach((r, i) => {
      const ry = y + 36 + i * 52;
      const st = recipeState(state, r);
      const hover = ui && ui.hoverRecipe === i;
      ctx.fillStyle = hover ? "rgba(255,233,168,0.16)" : "rgba(255,255,255,0.05)";
      roundRect(x + 8, ry, w - 16, 46, 7); ctx.fill();
      ctx.fillStyle = st === "ready" ? "#f3ead2" : st === "owned" ? "#9fd48a" : "#9aa0a8";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText((i + 1) + ". " + r.name, x + 16, ry + 19);
      ctx.font = "11.5px sans-serif"; ctx.fillStyle = "#cfc4a4";
      ctx.fillText(r.blurb, x + 16, ry + 36);
      const costText = Object.entries(r.cost).map(([k, v]) => v + " " + k).join(" + ");
      ctx.textAlign = "right";
      ctx.fillStyle = st === "owned" ? "#9fd48a" : st === "needfire" ? "#e08a3c" : st === "ready" ? "#ffe9a8" : "#e07a6a";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText(st === "owned" ? "OWNED" : st === "needfire" ? "NEED FIRE" : costText, x + w - 16, ry + 19);
      ctx.textAlign = "left";
    });
  }

  function drawTitle(state, ui) {
    ctx.fillStyle = "rgba(10,12,20,0.55)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const cx = VIEW_W / 2;
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "bold 64px Georgia, serif";
    ctx.fillText("EMBERWILD", cx, 210);
    ctx.font = "20px Georgia, serif"; ctx.fillStyle = "#f3ead2";
    ctx.fillText("— Last Light —", cx, 244);
    ctx.font = "16.5px sans-serif"; ctx.fillStyle = "#e6dcc0";
    const lines = [
      "Gather by day. Build before dusk. Keep the fire alive through the night.",
      "Wolves hunt in the dark — walls, spears and firelight are your answer.",
      "",
      "WASD / arrows — move        Mouse — aim        Click / Space — attack",
      "E — gather & feed fire        F — eat        1–6 / click — craft & build",
      "Shift — sprint        C — craft panel        P — pause        M — mute",
      "",
      "Chop trees, mine rocks, pick berries. Craft an axe, a spear, a campfire.",
      "Cook meat, raise walls, and survive as many nights as you can.",
    ];
    lines.forEach((l, i) => ctx.fillText(l, cx, 300 + i * 26));
    const pulse = 0.75 + Math.sin(state.time * 3) * 0.25;
    ctx.fillStyle = "rgba(255,233,168," + pulse + ")";
    ctx.font = "bold 21px sans-serif";
    ctx.fillText("Press Enter or click to begin", cx, 580);
  }

  function drawPause(state) {
    ctx.fillStyle = "rgba(10,12,20,0.6)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = "#ffe9a8"; ctx.font = "bold 40px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText("Paused", VIEW_W / 2, 330);
    ctx.font = "16px sans-serif"; ctx.fillStyle = "#f3ead2";
    ctx.fillText("Day " + state.day + " · " + phaseName(state) + " · nights survived: " + state.stats.nights, VIEW_W / 2, 372);
    ctx.fillText("Press P to resume · R to restart", VIEW_W / 2, 404);
  }

  function drawGameOver(state) {
    ctx.fillStyle = "rgba(12,6,8,0.68)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const cx = VIEW_W / 2;
    ctx.textAlign = "center";
    ctx.fillStyle = "#e07a6a"; ctx.font = "bold 52px Georgia, serif";
    ctx.fillText("The light went out", cx, 250);
    ctx.font = "18px sans-serif"; ctx.fillStyle = "#f3ead2";
    ctx.fillText("You fell to " + (state.deathCause || "the wild") + " on day " + state.day + ".", cx, 296);
    const s = state.stats;
    const rows = [
      ["Nights survived", s.nights], ["Resources gathered", s.gathered],
      ["Things crafted", s.crafted], ["Structures built", s.built],
      ["Creatures slain", s.kills], ["Meals eaten", s.eaten],
    ];
    ctx.font = "16px sans-serif";
    rows.forEach(([k, v], i) => {
      ctx.textAlign = "right"; ctx.fillStyle = "#cfc4a4"; ctx.fillText(k, cx - 14, 350 + i * 28);
      ctx.textAlign = "left"; ctx.fillStyle = "#ffe9a8"; ctx.fillText(String(v), cx + 14, 350 + i * 28);
    });
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffe9a8"; ctx.font = "bold 20px sans-serif";
    ctx.fillText("Press R to try again", cx, 560);
  }

  return { draw, camera, craftPanelBox: () => ({ x: VIEW_W - 272 - 16, y: 152, w: 272, rowH: 52, top: 36 }) };
}

export { lerp };
