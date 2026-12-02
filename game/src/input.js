// Keyboard + mouse input. Tracks keys, the mouse position in logical
// field coordinates, and one-shot presses (start / restart / pause / mute)
// that the main loop drains each frame.

import { FIELD } from './config.js';

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const input = {
    moveX: 0, moveY: 0, aim: -Math.PI / 2, fire: false, dash: false,
    mouseX: FIELD.width / 2, mouseY: FIELD.height / 3, mouseDown: false,
    clicked: false,
  };

  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = rect.left + (rect.width - FIELD.width * scale) / 2;
    const oy = rect.top + (rect.height - FIELD.height * scale) / 2;
    return { x: (clientX - ox) / scale, y: (clientY - oy) / scale };
  }

  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) ev.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (ev) => {
    const pos = toField(ev.clientX, ev.clientY);
    input.mouseX = pos.x; input.mouseY = pos.y;
  });
  canvas.addEventListener('mousedown', (ev) => {
    const pos = toField(ev.clientX, ev.clientY);
    input.mouseX = pos.x; input.mouseY = pos.y;
    input.mouseDown = true; input.clicked = true;
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  function poll(player) {
    input.moveX = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    input.moveY = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    input.aim = Math.atan2(input.mouseY - player.y, input.mouseX - player.x);
    input.fire = input.mouseDown || keys.has(' ');
    input.dash = keys.has('shift');
    return input;
  }

  function takePress(...names) {
    for (const n of names) {
      if (pressed.has(n)) { pressed.delete(n); return true; }
    }
    return false;
  }

  function endFrame() {
    pressed.clear();
    input.clicked = false;
  }

  return { input, poll, takePress, endFrame };
}
