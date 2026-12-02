// Keyboard and mouse. Keyboard alone plays the whole game; the mouse only adds
// the optional "look at that car" camera focus.

export function createInput(canvas) {
  const held = new Set();
  const tapped = new Set();
  const drive = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  const listeners = [];

  const key = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

  addEventListener('keydown', (e) => {
    const k = key(e);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) e.preventDefault();
    if (!held.has(k)) tapped.add(k);
    held.add(k);
    for (const fn of listeners) fn(k);
  });
  addEventListener('keyup', (e) => held.delete(key(e)));
  addEventListener('blur', () => held.clear());

  function sample() {
    const left = held.has('ArrowLeft') || held.has('a');
    const right = held.has('ArrowRight') || held.has('d');
    drive.steer = (right ? 1 : 0) - (left ? 1 : 0);
    drive.throttle = held.has('ArrowUp') || held.has('w') ? 1 : 0;
    drive.brake = held.has('ArrowDown') || held.has('s') ? 1 : 0;
    drive.handbrake = held.has(' ');
    return drive;
  }

  function consumeTap(k) {
    if (tapped.has(k)) {
      tapped.delete(k);
      return true;
    }
    return false;
  }

  function anyTap() {
    const first = tapped.size ? tapped.values().next().value : null;
    tapped.clear();
    return first;
  }

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    for (const fn of listeners) fn('pointer', { x, y });
  });

  return { sample, consumeTap, anyTap, held, onKey: (fn) => listeners.push(fn), drive };
}
