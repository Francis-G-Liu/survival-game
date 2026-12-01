// Keyboard and mouse input, translated into one input snapshot per frame.
export function createInput(canvas) {
  const input = {
    left: false, right: false, up: false, down: false, sprint: false,
    aiming: false, aimAngle: null, interactPressed: false, attackPressed: false,
    mouseX: 0, mouseY: 0, mouseDown: false, clicked: false,
    craftPressed: false, eatPressed: false, pausePressed: false, restartPressed: false,
    recipePressed: -1, selectPressed: -1, placePressed: false, anyPressed: false,
  };
  const keys = {};
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    input.anyPressed = true;
    if (k === "e") input.interactPressed = true;
    if (k === " " || k === "j") { input.attackPressed = true; e.preventDefault(); }
    if (k === "c") input.craftPressed = true;
    if (k === "f") input.eatPressed = true;
    if (k === "p" || k === "escape") input.pausePressed = true;
    if (k === "r") input.restartPressed = true;
    if (k >= "1" && k <= "6") input.recipePressed = Number(k) - 1;
    if (k === "b") input.placePressed = true;
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  });
  window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
  canvas.addEventListener("mousemove", (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
    input.aiming = true;
  });
  canvas.addEventListener("mousedown", (e) => {
    input.mouseDown = true; input.clicked = true; input.anyPressed = true;
    if (e.button === 0) input.attackPressed = true;
  });
  window.addEventListener("mouseup", () => { input.mouseDown = false; });
  input.poll = function poll(camera, player) {
    input.left = !!(keys["a"] || keys["arrowleft"]);
    input.right = !!(keys["d"] || keys["arrowright"]);
    input.up = !!(keys["w"] || keys["arrowup"]);
    input.down = !!(keys["s"] || keys["arrowdown"]);
    input.sprint = !!keys["shift"];
    if (input.aiming && player) {
      input.aimAngle = Math.atan2(input.mouseY - (player.y - camera.y), input.mouseX - (player.x - camera.x));
    }
  };
  input.consumeFrame = function consumeFrame() {
    input.interactPressed = false; input.attackPressed = false;
    input.craftPressed = false; input.eatPressed = false;
    input.pausePressed = false; input.restartPressed = false;
    input.recipePressed = -1; input.selectPressed = -1;
    input.placePressed = false; input.clicked = false; input.anyPressed = false;
  };
  return input;
}
