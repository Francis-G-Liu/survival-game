// Emberwild: Last Light — tuning constants for the whole game.
export const WORLD_W = 2600;
export const WORLD_H = 1900;
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const DAY_LENGTH = 150; // seconds per full day-night cycle
export const DAY_FRACTION = 0.6; // share of the cycle that is daylight
export const PLAYER_SPEED = 215;
export const SPRINT_SPEED = 320;
export const INTERACT_RANGE = 64;
export const ATTACK_RANGE = 78;
export const FIRE_LIGHT_RADIUS = 230;
export const TORCH_LIGHT_RADIUS = 150;
export const TILE = 50;

export const ITEMS = {
  wood:   { name: "Wood",   color: "#b07a3f", icon: "log" },
  stone:  { name: "Stone",  color: "#9aa3ad", icon: "stone" },
  berry:  { name: "Berry",  color: "#c2456e", icon: "berry" },
  fiber:  { name: "Fiber",  color: "#7fae56", icon: "fiber" },
  meat:   { name: "Meat",   color: "#c45a4a", icon: "meat" },
  cooked: { name: "Cooked", color: "#e08a3c", icon: "cooked" },
};

export const RECIPES = [
  { id: "axe",      name: "Stone Axe",  cost: { wood: 3, stone: 2 }, kind: "tool",   blurb: "Chop trees twice as fast" },
  { id: "spear",    name: "Spear",      cost: { wood: 4, stone: 2 }, kind: "tool",   blurb: "Fight wolves and hunt" },
  { id: "campfire", name: "Campfire",   cost: { wood: 5, stone: 3 }, kind: "build",  blurb: "Light, warmth, cooking" },
  { id: "wall",     name: "Wood Wall",  cost: { wood: 2 },            kind: "build",  blurb: "Blocks wolves" },
  { id: "torch",    name: "Torch",      cost: { wood: 2, fiber: 1 },  kind: "tool",   blurb: "Carry light at night" },
  { id: "cook",     name: "Cook Meat",  cost: { meat: 1 },            kind: "cook",   blurb: "At a lit campfire" },
];
