// Fixed-step arcade physics: speed-limited steering (so a corner taken too fast
// pushes you wide), lateral grip that can be broken for a drift, gravel that
// punishes a missed apex, and barriers that scrub speed.

import { PHYSICS, RUNOFF } from './config.js';

const CA = Math.cos;
const SA = Math.sin;

export function stepCar(car, ctl, world, dt) {
  const track = world.track;
  const fx = CA(car.heading);
  const fy = SA(car.heading);
  let vf = car.vx * fx + car.vy * fy;
  let vl = -car.vx * fy + car.vy * fx;

  const proj = track.project(car.x, car.y, car.i);
  car.i = proj.i;
  car.s = proj.s;
  const latAbs = Math.abs(proj.lat);
  car.offTrack = latAbs > track.half;
  const inGravel = latAbs > track.half;
  const speed = Math.abs(vf);

  // steering: rate-limited input, then capped by how much grip the tyres have
  const target = Math.max(-1, Math.min(1, ctl.steer || 0));
  const rate = Math.abs(target) < 0.01 ? PHYSICS.steerReturn : PHYSICS.steerRate;
  car.steer += Math.max(-rate * dt, Math.min(rate * dt, target - car.steer));

  const gripMul = car.spec.grip / 25.5;
  let latAccel = PHYSICS.latAccel * gripMul;
  if (inGravel) latAccel *= PHYSICS.offTrackGrip;
  if (ctl.handbrake) latAccel *= 0.55;
  const rateCap = latAccel / Math.max(7, speed);
  const turn = car.steer * Math.min(2.4, rateCap) * Math.min(1, speed / 5) * (vf < 0 ? -1 : 1);
  car.heading += turn * dt;

  // longitudinal
  let along = 0;
  const top = car.spec.top * (car.powerMul || 1);
  if (ctl.throttle > 0 && !car.finishedLock) {
    const r = Math.max(0, 1 - (vf / top) * (vf / top));
    along += car.spec.accel * ctl.throttle * r;
    if (car.slipstream > 0.5 && vf > 12) along *= 1 + PHYSICS.slipstreamGain * car.slipstream;
  }
  if (ctl.brake > 0) {
    if (vf > 0.8) along -= car.spec.brake * ctl.brake;
    else along -= 9 * ctl.brake; // reverse
  }
  if (inGravel) along -= PHYSICS.gravelDrag + 0.12 * Math.abs(vf);
  else along -= PHYSICS.rollingDrag * vf * Math.abs(vf);
  if (ctl.throttle <= 0 && ctl.brake <= 0) along -= 0.55 * vf;

  vf += along * dt;
  if (vf > top) vf = top;
  if (vf < -14) vf = -14;

  // lateral bleed: grip converts sideways slide back into forward motion
  let grip = PHYSICS.lateralGrip * gripMul;
  if (inGravel) grip *= PHYSICS.offTrackGrip;
  if (ctl.handbrake) grip *= PHYSICS.handbrakeGrip;
  const drift = Math.abs(vl);
  vl *= Math.exp(-grip * dt);
  if (ctl.handbrake && speed > 10) vf -= 2.2 * dt;

  car.vx = fx * vf - fy * vl;
  car.vy = fy * vf + fx * vl;
  car.vf = vf;
  car.vl = vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // barrier: push back inside and scrub the outward component
  const lim = track.half + RUNOFF;
  if (latAbs > lim) {
    const over = latAbs - lim;
    const sgn = proj.lat > 0 ? 1 : -1;
    car.x -= proj.nx * over * sgn;
    car.y -= proj.ny * over * sgn;
    const vn = (car.vx * proj.nx + car.vy * proj.ny) * sgn;
    if (vn > 0) {
      car.vx -= proj.nx * sgn * vn * 1.25;
      car.vy -= proj.ny * sgn * vn * 1.25;
      car.vx *= 0.9;
      car.vy *= 0.9;
      car.scrape = Math.min(1, car.scrape + Math.abs(vn) / 30);
      if (vn > 2) world.fx.spark(car.x, car.y, proj, vn);
    }
    car.vf = car.vx * fx + car.vy * fy;
  }

  // skid marks and dust, emitted from where the tyres actually are
  const rearX = car.x - fx * car.spec.length * 0.3;
  const rearY = car.y - fy * car.spec.length * 0.3;
  if (speed > 6 && (drift > 5.5 || (ctl.handbrake && speed > 14))) {
    world.fx.skid(rearX, rearY, car.heading, Math.min(1, drift / 16));
  }
  if (inGravel && speed > 4) {
    world.fx.puff(car.x, car.y, proj, speed);
  }
  car.scrape = Math.max(0, car.scrape - dt * 2.2);
}

// Simple capsule-ish separation so cars trade paint instead of overlapping.
export function resolveContacts(cars) {
  for (let a = 0; a < cars.length; a++) {
    for (let b = a + 1; b < cars.length; b++) {
      const A = cars[a];
      const B = cars[b];
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const dist = Math.hypot(dx, dy) || 1e-3;
      const min = (A.spec.length + B.spec.length) * 0.42;
      if (dist < min) {
        const nx = dx / dist;
        const ny = dy / dist;
        const push = (min - dist) * 0.5;
        A.x -= nx * push;
        A.y -= ny * push;
        B.x += nx * push;
        B.y += ny * push;
        const rel = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
        if (rel < 0) {
          const imp = rel * 0.55;
          A.vx += nx * imp;
          A.vy += ny * imp;
          B.vx -= nx * imp;
          B.vy -= ny * imp;
        }
        A.scrape = Math.min(1, A.scrape + 0.25);
        B.scrape = Math.min(1, B.scrape + 0.25);
      }
    }
  }
}

// Draft: sitting in the wake of a car ahead trims drag, which is what makes the
// long straight a tactical place instead of a straight line.
export function updateSlipstream(cars) {
  for (const car of cars) {
    car.slipstream = 0;
    const fx = CA(car.heading);
    const fy = SA(car.heading);
    for (const other of cars) {
      if (other === car) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const ahead = dx * fx + dy * fy;
      const side = Math.abs(-dx * fy + dy * fx);
      const gap = Math.hypot(dx, dy);
      if (ahead > 4 && gap < PHYSICS.slipstreamRange && side < 4.2) {
        car.slipstream = Math.max(car.slipstream, 1 - gap / PHYSICS.slipstreamRange);
      }
    }
  }
}
