// input.js — keyboard and mouse, translated into pilot intent.
// Arrows (or mouse drag) pitch and roll, A/D rudder, Shift/Ctrl throttle,
// G gear, F flaps, B drop crate, C camera, Space brake, P pause, M mute.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { down: false, x: 0, y: 0, dragX: 0, dragY: 0, wheel: 0, clicked: null };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (!keys.has(key)) pressed.add(key);
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const p = toCanvas(event);
    mouse.down = true;
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.dragX = 0;
    mouse.dragY = 0;
    mouse.clicked = p;
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toCanvas(event);
    if (mouse.down) {
      mouse.dragX = (p.x - mouse.x) / 220;
      mouse.dragY = (p.y - mouse.y) / 220;
    }
    mouse.x = p.x;
    mouse.y = p.y;
  });
  const release = () => {
    mouse.down = false;
    mouse.dragX = 0;
    mouse.dragY = 0;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointerleave', release);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    mouse.wheel += event.deltaY < 0 ? 0.08 : -0.08;
  }, { passive: false });

  const held = (...names) => names.some((n) => keys.has(n));

  return {
    mouse,
    // Continuous flight intent for this frame.
    flightIntent() {
      let pitch = 0;
      let roll = 0;
      if (held('arrowup')) pitch += 1; // pull: nose up
      if (held('arrowdown')) pitch -= 1;
      if (held('arrowright')) roll += 1;
      if (held('arrowleft')) roll -= 1;
      if (mouse.down && Math.abs(mouse.dragX) + Math.abs(mouse.dragY) > 0.04) {
        roll += Math.max(-1, Math.min(1, mouse.dragX * 1.6));
        pitch += Math.max(-1, Math.min(1, -mouse.dragY * 1.6));
      }
      let throttleDelta = 0;
      if (held('shift')) throttleDelta += 0.55;
      if (held('control')) throttleDelta -= 0.55;
      if (held('=', '+')) throttleDelta += 0.4;
      if (held('-', '_')) throttleDelta -= 0.4;
      return {
        pitch: Math.max(-1, Math.min(1, pitch)),
        roll: Math.max(-1, Math.min(1, roll)),
        yaw: (held('d') ? 1 : 0) - (held('a') ? 1 : 0),
        throttleDelta,
        brake: held(' '),
      };
    },
    // One-shot key presses since last frame.
    consumePressed() {
      const out = new Set(pressed);
      pressed.clear();
      return out;
    },
    consumeClick() {
      const click = mouse.clicked;
      mouse.clicked = null;
      return click;
    },
    consumeWheel() {
      const wheel = mouse.wheel;
      mouse.wheel = 0;
      return wheel;
    },
  };
}
