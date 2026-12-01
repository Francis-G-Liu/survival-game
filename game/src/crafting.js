// Crafting and building: recipes, placement, cooking and eating.
import { RECIPES } from "./config.js";
import { addMessage, addFloater, burst, nearestFire } from "./world.js";

export function canAfford(state, recipe) {
  for (const k of Object.keys(recipe.cost)) if (state.inv[k] < recipe.cost[k]) return false;
  return true;
}

export function recipeState(state, recipe) {
  if (recipe.kind === "tool" && state.tools[recipe.id]) return "owned";
  if (recipe.id === "cook") {
    const f = nearestFire(state, state.player.x, state.player.y);
    if (!f || f.dist > 90) return "needfire";
  }
  return canAfford(state, recipe) ? "ready" : "poor";
}

export function craft(state, recipeId, placeX, placeY) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return false;
  const st = recipeState(state, recipe);
  if (st === "owned") { addMessage(state, "You already have the " + recipe.name + "."); return false; }
  if (st === "needfire") { addMessage(state, "Cooking needs a lit campfire nearby."); return false; }
  if (st === "poor") { addMessage(state, "Not enough materials for " + recipe.name + "."); return false; }
  for (const k of Object.keys(recipe.cost)) state.inv[k] -= recipe.cost[k];
  state.stats.crafted++;
  if (recipe.kind === "tool") {
    state.tools[recipe.id] = true;
    addMessage(state, "Crafted: " + recipe.name + "!");
    addFloater(state, state.player.x, state.player.y - 34, recipe.name + "!", "#ffe9a8");
    state.events.push("craft");
  } else if (recipe.kind === "cook") {
    state.inv.cooked++;
    addMessage(state, "Cooked meat ready. Press F to eat.");
    addFloater(state, state.player.x, state.player.y - 34, "+1 Cooked", "#ffb066");
    state.events.push("cook");
  } else if (recipe.kind === "build") {
    const x = placeX !== undefined ? placeX : state.player.x + Math.cos(state.player.angle) * 46;
    const y = placeY !== undefined ? placeY : state.player.y + Math.sin(state.player.angle) * 46;
    placeStructure(state, recipe.id, x, y);
    state.events.push("build");
  }
  return true;
}

export function placeStructure(state, kind, x, y) {
  if (kind === "campfire") {
    state.structures.push({ kind, x, y, fuel: 90, flameT: 0 });
    addMessage(state, "Campfire lit! Feed it wood with E. Wolves fear the light.");
  } else if (kind === "wall") {
    state.structures.push({ kind, x, y, hp: 24, maxHp: 24, shake: 0 });
    addMessage(state, "Wall built. Wolves must chew through it.");
  }
  state.stats.built++;
  burst(state, x, y, "#d8c49a", 8, 60);
}

export function eatFood(state) {
  const p = state.player;
  if (state.inv.cooked > 0) {
    state.inv.cooked--;
    p.hunger = Math.min(100, p.hunger + 42);
    p.hp = Math.min(100, p.hp + 10);
    addFloater(state, p.x, p.y - 34, "+42 food", "#ffb066");
  } else if (state.inv.berry > 0) {
    state.inv.berry--;
    p.hunger = Math.min(100, p.hunger + 14);
    addFloater(state, p.x, p.y - 34, "+14 food", "#ff9db8");
  } else if (state.inv.meat > 0) {
    state.inv.meat--;
    p.hunger = Math.min(100, p.hunger + 18);
    p.hp = Math.max(1, p.hp - 4);
    addFloater(state, p.x, p.y - 34, "Raw meat... +18", "#c9a0a0");
  } else {
    addMessage(state, "No food. Gather berries or hunt rabbits.");
    return false;
  }
  state.stats.eaten++;
  state.events.push("eat");
  return true;
}

export function feedFire(state, fire) {
  if (state.inv.wood <= 0) { addMessage(state, "No wood to feed the fire."); return false; }
  state.inv.wood--;
  fire.fuel = Math.min(140, fire.fuel + 35);
  addFloater(state, fire.x, fire.y - 30, "+fuel", "#ffb066");
  burst(state, fire.x, fire.y, "#ff9a3c", 10, 70);
  state.events.push("fire");
  return true;
}
