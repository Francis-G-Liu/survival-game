// Emberwild: Last Light — game loop, screens, and wiring between systems.
import { createGameState } from "./world.js";
import { stepGame, emptyInput } from "./simulation.js";
import { craft, eatFood, recipeState } from "./crafting.js";
import { RECIPES } from "./config.js";
import { createInput } from "./input.js";
import { createRenderer } from "./render.js";
import { createAudio } from "./audio.js";
import { stageShot } from "./shots.js";

const canvas = document.getElementById("game");
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const shotName = params.get("shot");

let state;
let ui = { screen: "title", hoverRecipe: -1 };
let lastTime = performance.now();
let birdTimer = 4;

if (shotName) {
  const seed = Number(params.get("seed") || 7);
  state = stageShot(shotName, seed);
  ui.screen = "play";
  renderer.draw(state, ui);
  requestAnimationFrame(() => {
    renderer.draw(state, ui);
    window.__shotReady = true;
  });
} else {
  state = createGameState(20261130);
  requestAnimationFrame(frame);
}

function restart() {
  state = createGameState(20261130 + Math.floor(Math.random() * 100000));
  ui.screen = "play";
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  input.poll(renderer.camera, state.player);
  handleUi(dt);
  if (ui.screen === "play" && !state.over) {
    stepGame(state, input, dt);
    playEvents();
    const fireNear = state.structures.some((s) => s.kind === "campfire" && s.fuel > 0 && Math.hypot(s.x - state.player.x, s.y - state.player.y) < 240);
    audio.setAmbience(state.weather.rain, fireNear);
    birdTimer -= dt;
    if (birdTimer <= 0) {
      birdTimer = 3 + Math.random() * 6;
      if (state.phase < 0.5) audio.play("bird");
    }
  } else if (state.over) {
    stepGame(state, emptyInput(), dt);
    playEvents();
  }
  renderer.draw(state, ui);
  input.consumeFrame();
}

function playEvents() {
  for (const e of state.events) audio.play(e);
  state.events.length = 0;
}

function handleUi(dt) {
  if (input.anyPressed) audio.unlock();
  if (ui.screen === "title") {
    if (input.anyPressed) ui.screen = "play";
    return;
  }
  if (state.over) {
    if (input.restartPressed || input.clicked) restart();
    return;
  }
  if (state.placing && input.pausePressed) { state.placing = null; return; }
  if (input.pausePressed) {
    ui.screen = ui.screen === "pause" ? "play" : "pause";
    return;
  }
  if (ui.screen === "pause") {
    if (input.restartPressed) restart();
    return;
  }
  if (input.craftPressed) state.craftOpen = !state.craftOpen;
  if (input.eatPressed) eatFood(state);
  updateCraftHover();
  if (input.recipePressed >= 0) tryRecipe(input.recipePressed);
  if (input.clicked && ui.hoverRecipe >= 0) {
    tryRecipe(ui.hoverRecipe);
    input.attackPressed = false;
  }
  if (state.placing) {
    if (input.clicked) {
      const wx = input.mouseX + renderer.camera.x, wy = input.mouseY + renderer.camera.y;
      craft(state, state.placing, wx, wy);
      state.placing = null;
      input.attackPressed = false;
    }
  }
}

window.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "m") audio.toggleMute();
});

function updateCraftHover() {
  ui.hoverRecipe = -1;
  if (!state.craftOpen) return;
  const box = renderer.craftPanelBox();
  if (input.mouseX >= box.x && input.mouseX <= box.x + box.w) {
    const rel = input.mouseY - box.y - box.top;
    const idx = Math.floor(rel / box.rowH);
    if (idx >= 0 && idx < RECIPES.length) ui.hoverRecipe = idx;
  }
}

function tryRecipe(index) {
  const recipe = RECIPES[index];
  if (!recipe) return;
  if (recipe.kind === "build") {
    if (recipeState(state, recipe) !== "ready") { craft(state, recipe.id); return; }
    state.placing = recipe.id;
    state.message = "Click where the " + recipe.name + " should stand.";
    state.messageT = 3;
  } else {
    craft(state, recipe.id);
  }
}

export { state };
