// Opponents. Each one chases a point on the racing line, brakes for the corner
// it can already see, and now and then makes a small human mistake, which is
// what keeps the pack together.

import { PHYSICS } from './config.js';

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export function aiControls(car, world, dt) {
  const track = world.track;
  const ai = car.ai;
  const speed = Math.abs(car.vf);
  const prog = car.prog;

  // mistake timers: a short lift, or running a touch wide for a moment
  ai.mistakeIn -= dt;
  if (ai.mistakeIn <= 0) {
    ai.mistakeIn = 8 + world.rng.range(0, 14);
    if (world.rng.next() < 0.55) ai.lift = world.rng.range(0.25, 0.7);
    else ai.wide = world.rng.range(-2.2, 2.2);
  }
  if (ai.lift > 0) ai.lift = Math.max(0, ai.lift - dt);
  if (ai.wide !== 0) ai.wide *= Math.exp(-1.6 * dt);

  const look = 13 + speed * 0.52;
  const f = track.frameAt(prog + look);
  const off = f.line * ai.bias + ai.wide;
  const tx = f.x - f.ty * off;
  const ty = f.y + f.tx * off;

  const desired = Math.atan2(ty - car.y, tx - car.x);
  const err = wrapAngle(desired - car.heading);
  const steer = Math.max(-1, Math.min(1, err * 2.1));

  // Brake for the tightest point the car can still slow down for.
  let allowed = 1e9;
  const horizon = 26 + speed * 2.3;
  for (let d = 8; d < horizon; d += 7) {
    const g = track.frameAt(prog + d);
    const r = 1 / Math.max(0.0008, Math.abs(g.curv));
    const vmax = Math.sqrt(PHYSICS.latAccel * r * ai.skill * 0.82);
    const reach = Math.sqrt(vmax * vmax + 2 * car.spec.brake * 0.82 * d);
    if (reach < allowed) allowed = reach;
  }

  let throttle = 0;
  let brake = 0;
  if (speed > allowed * 1.02) brake = 1;
  else if (speed > allowed * 0.93) {
    throttle = 0.25;
  } else {
    throttle = 1;
  }
  if (ai.lift > 0) throttle *= 0.2;
  if (car.offTrack) throttle *= 0.75;

  // a little wobble so the field breathes instead of running on rails
  const wobble = Math.sin((car.prog + car.index * 90) * 0.013) * 0.05;
  return {
    throttle,
    brake,
    steer: Math.max(-1, Math.min(1, steer + wobble)),
    handbrake: false,
  };
}
