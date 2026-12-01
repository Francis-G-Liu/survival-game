// Deterministic screenshot scenes: real game state, staged through the real
// simulation rules, then painted by the real renderer.
import { createGameState, spawnWolf } from "./world.js";
import { stepGame, emptyInput } from "./simulation.js";
import { craft, placeStructure } from "./crafting.js";
import { WORLD_W, WORLD_H } from "./config.js";

function grantStarterKit(state) {
  state.inv.wood = 14; state.inv.stone = 9; state.inv.berry = 6;
  state.inv.fiber = 3; state.inv.meat = 1; state.inv.cooked = 2;
  craft(state, "axe");
  craft(state, "spear");
  craft(state, "torch");
  state.inv.wood = 11; state.inv.stone = 6; state.inv.berry = 5; state.inv.cooked = 2;
}

function buildCamp(state, cx, cy) {
  placeStructure(state, "campfire", cx + 34, cy + 6);
  const fire = state.structures[state.structures.length - 1];
  fire.fuel = 120;
  placeStructure(state, "wall", cx - 92, cy - 70);
  placeStructure(state, "wall", cx - 40, cy - 96);
  placeStructure(state, "wall", cx + 30, cy - 96);
  placeStructure(state, "wall", cx + 96, cy - 66);
  placeStructure(state, "wall", cx + 110, cy + 30);
  placeStructure(state, "wall", cx - 110, cy + 34);
  state.stats.built = 7;
}

function runSteps(state, seconds, script) {
  const input = emptyInput();
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    if (script) script(state, input, i);
    stepGame(state, input, 1 / 60);
    input.interactPressed = false; input.attackPressed = false;
  }
}

export function stageShot(name, seed) {
  const state = createGameState(seed);
  const cx = WORLD_W / 2, cy = WORLD_H / 2;
  state.player.x = cx; state.player.y = cy;
  if (name === "cover") {
    grantStarterKit(state);
    buildCamp(state, cx, cy);
    state.player.x = cx - 16; state.player.y = cy + 22;
    state.player.angle = 0.5;
    state.player.hp = 86; state.player.hunger = 64; state.player.warmth = 88;
    state.phase = 0.575; // dusk: firelight against the coming dark
    state.day = 2;
    spawnWolf(state); spawnWolf(state); spawnWolf(state);
    const spots = [[cx + 268, cy - 120], [cx + 300, cy + 60], [cx - 290, cy - 40]];
    state.wolves.forEach((w, i) => { w.x = spots[i][0]; w.y = spots[i][1]; });
    state.message = "Dusk falls. The wolves circle the firelight.";
    state.messageT = 4;
    runSteps(state, 0.4);
    state.phase = 0.575;
    state.messageT = 4;
  } else if (name === "day") {
    state.inv.wood = 6; state.inv.stone = 4; state.inv.berry = 4; state.inv.fiber = 2;
    state.phase = 0.22;
    state.player.hp = 100; state.player.hunger = 78;
    state.player.x = cx - 60; state.player.y = cy - 10;
    state.player.angle = Math.atan2(-50, -60);
    // Gather for real through the rules: walk to the starter tree and chop it.
    runSteps(state, 2.2, (s, input, i) => {
      input.left = s.player.x > cx - 96;
      input.up = s.player.y > cy - 44;
      input.aiming = false;
      if (i % 22 === 0) input.interactPressed = true;
    });
    state.phase = 0.22;
    state.player.x = cx - 88; state.player.y = cy - 34;
    state.player.angle = Math.atan2(-26, -32);
    state.player.swing = 0.55;
    state.floaters.length = 0;
    state.floaters.push({ x: cx - 118, y: cy - 96, text: "+3 wood", color: "#e8c48a", t: 0.15 });
    state.message = "Gather wood and stone, then craft (1-6).";
    state.messageT = 4;
  } else if (name === "night") {
    grantStarterKit(state);
    buildCamp(state, cx, cy);
    state.structures[2].hp = 9; // one wall is being chewed through
    state.player.x = cx - 26; state.player.y = cy + 28;
    state.player.angle = -1.05;
    state.player.hp = 71; state.player.hunger = 52; state.player.warmth = 76;
    state.phase = 0.76; // deep night
    state.day = 3;
    state.nightSpawned = true;
    for (let i = 0; i < 5; i++) spawnWolf(state);
    const spots = [[cx + 34, cy - 138], [cx + 218, cy - 46], [cx + 240, cy + 110], [cx - 235, cy + 74], [cx - 168, cy - 152]];
    state.wolves.forEach((w, i) => { w.x = spots[i][0]; w.y = spots[i][1]; });
    state.wolves[0].hp = 3; state.wolves[0].hurtT = 0.8;
    state.player.swing = 0.55;
    state.message = "Wolves at the walls! Hold the firelight.";
    state.messageT = 4;
    runSteps(state, 0.35);
    state.phase = 0.76;
    state.player.swing = 0.55;
    state.messageT = 4;
  } else if (name === "dawn") {
    grantStarterKit(state);
    state.phase = 0.045; // first light
    state.day = 3;
    state.stats.nights = 2;
    state.weather.rain = 0.55; state.weather.target = 0.55;
    state.player.x = cx - 620; state.player.y = cy - 420;
    state.player.angle = 0.8;
    state.player.hp = 92; state.player.hunger = 58; state.player.warmth = 70;
    placeStructure(state, "campfire", cx - 560, cy - 470);
    state.structures[state.structures.length - 1].fuel = 70;
    placeStructure(state, "wall", cx - 660, cy - 470);
    state.message = "Dawn of day 3. Rain over the meadow — forage on.";
    state.messageT = 4;
    runSteps(state, 0.5, (s, input) => { input.right = true; input.down = true; });
    state.phase = 0.045;
    state.weather.rain = 0.55;
    state.messageT = 4;
  }
  if (name !== "day") state.floaters.length = 0;
  state.events.length = 0;
  return state;
}
