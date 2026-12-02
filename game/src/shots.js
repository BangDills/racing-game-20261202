// Deterministic screenshot scenes. Each one builds the same world, advances it
// with the fixed timestep, then freezes: no wall-clock, no unseeded randomness,
// so ?shot=battle&seed=7 is the same frame every time.

import { LAPS, STEP } from './config.js';

export const SHOTS = ['grid', 'battle', 'finish', 'map'];

export function setupShot(world, name) {
  const track = world.track;
  const p = world.player;

  if (name === 'grid') {
    // Just after the lights go out: the field is still in formation but rolling.
    world.race.countdown = 2.9;
    world.race.clock = 0;
    world.race.phase = 'lights';
    world.autopilot = true;
    run(world, 0.5);
    return { zoom: 7.2 };
  }

  if (name === 'battle') {
    // Mid-race on the long right-hand sweep: player third, two cars just
    // ahead, the pack close behind.
    const at = sNear(track, 790, 175);
    const order = [1, 3, 0, 4, 2, 5];
    const offsets = [30, 16, 0, -15, -31, -160];
    order.forEach((carIndex, i) => {
      const car = world.cars[carIndex];
      placeAt(world, car, at + offsets[i] + track.length, i % 2 ? 3.4 : -3.4, 49 - Math.abs(offsets[i]) * 0.03);
    });
    world.race.phase = 'race';
    world.autopilot = true;
    world.race.clock = 74.2;
    world.race.lapTime = 21.6;
    world.race.best = 41.9;
    world.race.last = 42.35;
    run(world, 0.7);
    return { zoom: 6.5 };
  }

  if (name === 'finish') {
    // Race the whole thing on autopilot, then stop a beat after the player
    // crosses the line for the last time.
    world.race.phase = 'race';
    world.race.countdown = 2.9;
    world.autopilot = true;
    let guard = 0;
    while (!p.finished && guard < 320 / STEP) {
      run(world, STEP);
      guard++;
    }
    // let the rest of the pack cross too, so the sheet has real times
    run(world, 0.35);
    world.race.phase = 'finished';
    settleResults(world);
    return { zoom: 6.4, focusOffset: -26 };
  }

  if (name === 'map') {
    world.race.phase = 'race';
    run(world, 0.2);
    return { map: true };
  }

  return {};
}

// Advance the simulation by `seconds` in fixed steps.
export function run(world, seconds) {
  const steps = Math.max(1, Math.round(seconds / STEP));
  for (let i = 0; i < steps; i++) world.step(STEP);
}

export function sNear(track, x, y) {
  const proj = track.project(x, y);
  return proj.s;
}

export function placeAt(world, car, prog, lat, speed) {
  const L = world.track.length;
  const f = world.track.frameAt(prog);
  car.x = f.x - f.ty * lat;
  car.y = f.y + f.tx * lat;
  car.heading = Math.atan2(f.ty, f.tx);
  car.vx = Math.cos(car.heading) * speed;
  car.vy = Math.sin(car.heading) * speed;
  car.vf = speed;
  car.vl = 0;
  car.prog = prog;
  car.s = f.s;
  car.lastS = f.s;
  car.i = world.track.indexAt(f.s);
  car.lap = Math.max(1, Math.min(LAPS, 1 + Math.floor(car.prog / L)));
}

// Order the field and give every car a gap, as a real results sheet would.
export function settleResults(world) {
  const cars = world.cars.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.prog - a.prog;
  });
  const winner = cars[0];
  const base = winner.finishTime || 0;
  cars.forEach((car, i) => {
    car.place = i + 1;
    if (!car.finished) {
      // still running: a projected gap from its distance behind the winner
      car.finishTime = base + Math.max(0.15, (winner.prog - car.prog) / 48);
      car.finished = true;
    }
    car.gap = car.place === 1 ? null : Math.max(0, car.finishTime - base);
  });
  world.race.field = cars;
  world.player.place = cars.findIndex((c) => c.player) + 1;
}
