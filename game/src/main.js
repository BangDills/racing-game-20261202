// Entry point: builds the world once, owns the fixed-step loop and the race
// state machine (title -> lights -> race -> results), and routes frames to the
// renderer and the HUD.

import { CAR_SPECS, LAPS, STEP, VIEW } from './config.js';
import { makeRng } from './rng.js';
import { buildTrack } from './track.js';
import { createCarState } from './car.js';
import { stepCar, resolveContacts, updateSlipstream } from './physics.js';
import { aiControls } from './ai.js';
import { createInput } from './input.js';
import { createEffects, createCamera, snapCamera, updateCamera, render, drawTrackMap } from './render.js';
import { drawHud } from './hud.js';
import { setupShot, placeAt, settleResults } from './shots.js';
import { createAudio } from './audio.js';

const PLAYER = 0;
const GRID_SLOT = [1, 2, 0, 3, 4, 5]; // car index -> slot; the player lines up P3

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 7) || 7;

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();

const ZERO = { throttle: 0, brake: 0, steer: 0, handbrake: false };

function createWorld(worldSeed) {
  const rng = makeRng(worldSeed);
  const track = buildTrack();
  const fx = createEffects();
  const cars = CAR_SPECS.map((spec, i) => {
    const car = createCarState(spec, i, i === PLAYER);
    car.rng = makeRng(worldSeed + i * 7919 + 13);
    car.ai.skill = 0.94 + (i % 4) * 0.017;
    car.ai.bias = 0.72 + (i % 3) * 0.12;
    return car;
  });

  const world = {
    seed: worldSeed,
    rng,
    track,
    cars,
    fx,
    player: cars[PLAYER],
    time: 0,
    autopilot: false,
    race: {
      phase: 'title',
      countdown: 0,
      clock: 0,
      lapTime: 0,
      best: null,
      last: null,
      delta: null,
      message: '',
      messageT: 0,
      lights: 0,
      green: false,
      field: cars,
      track,
      player: cars[PLAYER],
    },
  };
  world.step = (dt) => stepWorld(world, dt);
  resetGrid(world);
  return world;
}

function resetGrid(world) {
  const track = world.track;
  world.cars.forEach((car) => {
    const slot = GRID_SLOT.indexOf(car.index);
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const prog = -(17 + row * 15);
    const f = track.frameAt(prog);
    placeAt(world, car, prog, 0, 0);
    car.x = f.x - f.ty * (col ? 4.1 : -4.1);
    car.y = f.y + f.tx * (col ? 4.1 : -4.1);
    car.heading = Math.atan2(f.ty, f.tx);
    car.vx = 0;
    car.vy = 0;
    car.vf = 0;
    car.vl = 0;
    car.prog = prog;
    car.lastS = f.s;
    car.s = f.s;
    car.i = track.indexAt(f.s);
    car.lap = 1;
    car.lapStart = 0;
    car.best = null;
    car.last = null;
    car.finished = false;
    car.finishTime = 0;
    car.gap = null;
    car.scrape = 0;
    car.powerMul = 1;
    car.ai.mistakeIn = 5 + (car.index % 5) * 2.3;
    car.ai.lift = 0;
    car.ai.wide = 0;
  });
  Object.assign(world.race, {
    phase: 'title',
    countdown: 0,
    clock: 0,
    lapTime: 0,
    best: null,
    last: null,
    delta: null,
    message: '',
    messageT: 0,
    lights: 0,
    green: false,
  });
}

function setMessage(world, text, seconds = 2.4) {
  world.race.message = text;
  world.race.messageT = seconds;
}

function controlsFor(world, car, dt) {
  const race = world.race;
  if (race.phase === 'lights' || race.phase === 'title') return ZERO;
  if (car.finished) return { throttle: 0, brake: 0.6, steer: 0, handbrake: false };
  if (car.player && !world.autopilot) {
    const d = input.sample();
    return { throttle: d.throttle, brake: d.brake, steer: d.steer, handbrake: d.handbrake };
  }
  return aiControls(car, world, dt);
}

function stepWorld(world, dt) {
  const race = world.race;
  world.time += dt;
  if (race.phase === 'title' || race.phase === 'paused') return;

  if (race.phase === 'lights') {
    race.countdown += dt;
    race.lights = Math.max(0, Math.min(3, Math.floor((race.countdown - 0.3) / 0.78) + 1));
    if (race.countdown >= 2.9) {
      race.phase = 'race';
      race.green = true;
      race.greenT = 1.1;
      race.clock = 0;
      for (const car of world.cars) car.lapStart = 0;
    }
  } else {
    race.clock += dt;
    if (race.greenT > 0) {
      race.greenT -= dt;
      if (race.greenT <= 0) race.green = false;
    }
  }
  if (race.messageT > 0) race.messageT -= dt;
  if (race.messageT <= 0) race.message = '';

  // keep the field honest: cars that fall behind get a whisker more power
  const leaderProg = Math.max(...world.cars.map((c) => c.prog));
  for (const car of world.cars) {
    if (car.player) continue;
    const deficit = Math.max(0, leaderProg - car.prog);
    car.powerMul = 0.985 + Math.min(1, deficit / 900) * 0.038;
  }

  updateSlipstream(world.cars);
  for (const car of world.cars) {
    const ctl = controlsFor(world, car, dt);
    car.throttle = ctl.throttle;
    car.brake = ctl.brake;
    stepCar(car, ctl, world, dt);
  }
  resolveContacts(world.cars);
  for (const car of world.cars) advance(world, car);
  rank(world);

  if (race.phase === 'race' && world.player.finished) {
    race.phase = 'finished';
    settleResults(world);
  }
}

function advance(world, car) {
  const L = world.track.length;
  const s = car.s;
  let ds = s - car.lastS;
  if (ds > L / 2) ds -= L;
  else if (ds < -L / 2) ds += L;
  car.lastS = s;
  const before = car.prog;
  car.prog += ds;

  const lapBefore = Math.floor(before / L);
  const lapNow = Math.floor(car.prog / L);
  if (lapNow > lapBefore) {
    if (lapNow >= 1 && !car.finished) {
      const t = world.race.clock - (car.lapStart || 0);
      if (car.player) {
        car.last = t;
        if (car.best == null || t < car.best) car.best = t;
        world.race.last = car.last;
        world.race.best = car.best;
        world.race.delta = car.last - car.best;
        world.race.lapTime = 0;
        if (lapNow === LAPS - 1) setMessage(world, 'FINAL LAP', 2.6);
      }
      if (lapNow >= LAPS) afterFinish(world, car);
      car.lapStart = world.race.clock;
    } else if (lapNow === 0) {
      car.lapStart = world.race.clock;
    }
  }
  car.lap = Math.max(1, Math.min(LAPS, 1 + Math.floor(car.prog / L)));
  if (car.player && !car.finished) world.race.lapTime = world.race.clock - (car.lapStart || 0);
}

function afterFinish(world, car) {
  if (car.finished) return;
  car.finished = true;
  car.finishTime = world.race.clock;
  car.prog = Math.max(car.prog, LAPS * world.track.length);
  if (car.player) world.race.lapTime = car.last ?? 0;
}

function rank(world) {
  const sorted = world.cars.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.prog - a.prog;
  });
  sorted.forEach((c, i) => {
    c.place = i + 1;
    world.race.field = sorted;
  });
}

function drawMapScreen(world) {
  ctx.fillStyle = '#150e28';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const g = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, 60, VIEW.width / 2, VIEW.height / 2, 700);
  g.addColorStop(0, 'rgba(120,70,90,0.5)');
  g.addColorStop(1, 'rgba(20,12,32,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffc24b';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.letterSpacing = '5px';
  ctx.fillText('DUSK RIDGE CIRCUIT', 54, 64);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = 'rgba(255,243,224,0.6)';
  ctx.font = '600 13px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(`${(world.track.length / 1000).toFixed(2)} KM   ·   9 TURNS   ·   3 LAPS   ·   SEED ${world.seed}`, 54, 88);

  drawTrackMap(ctx, world.track, 40, 110, VIEW.width - 80, VIEW.height - 190, {
    cars: world.race.field,
    trackColor: 'rgba(255,214,150,0.14)',
  });

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,243,224,0.45)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.letterSpacing = '1.5px';
  ctx.fillText('S1  START-FINISH STRAIGHT', 54, VIEW.height - 48);
  ctx.fillText('S2  HAIRPIN', 420, VIEW.height - 48);
  ctx.fillText('S3  S-BENDS', 640, VIEW.height - 48);
  ctx.fillText('M  RETURN TO TRACK', VIEW.width - 260, VIEW.height - 48);
  ctx.letterSpacing = '0px';
}

let world = createWorld(seed);
const cam = createCamera();
snapCamera(cam, world.player, 6);

if (shotName) {
  const cfg = setupShot(world, shotName) || {};
  world.shotMode = true;
  world.race.panelSide = shotName === 'finish' ? 'left' : 'center';
  if (cfg.map) {
    drawMapScreen(world);
  } else {
    snapCamera(cam, world.player, cfg.zoom || 5.6);
    if (cfg.focusOffset) {
      cam.x += Math.cos(world.player.heading) * cfg.focusOffset;
      cam.y += Math.sin(world.player.heading) * cfg.focusOffset;
    }
    render(ctx, world, cam, { time: world.time });
    drawHud(ctx, world.race);
  }
  window.__shotReady = true;
  document.documentElement.dataset.shot = shotName;
} else {
  startLive();
}

function startLive() {
  let last = performance.now();
  let acc = 0;
  let paused = false;

  input.onKey((k) => {
    audio.start();
    const race = world.race;
    if (race.phase === 'title' && (k === 'Enter' || k === ' ' || k === 'ArrowUp' || k === 'w')) {
      race.phase = 'lights';
      race.countdown = 0;
      race.lights = 0;
      race.green = false;
    }
    if (k === 'r') {
      world = createWorld(seed);
      snapCamera(cam, world.player, 5.6);
      paused = false;
    }
    if (k === 'p' && race.phase !== 'title') {
      if (world.race.phase === 'paused') {
        world.race.phase = world.prevPhase || 'race';
        paused = false;
      } else {
        world.prevPhase = world.race.phase;
        world.race.phase = 'paused';
        paused = true;
      }
    }
    if (k === 'm') world.mapMode = !world.mapMode;
  });

  function frame(now) {
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 8) {
        world.step(STEP);
        acc -= STEP;
        steps++;
      }
      if (steps === 8) acc = 0;
    }
    world.fx.update(dt);
    if (world.player) {
      updateCamera(cam, world.player, dt, { time: world.time });
      audio.update(world.player.vf, world.player.throttle, Math.abs(world.player.vl));
    }
    if (world.mapMode) {
      drawMapScreen(world);
    } else {
      render(ctx, world, cam, { time: world.time });
      if (world.race.phase === 'title') drawTitle(world);
      else drawHud(ctx, world.race);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function drawTitle(world) {
  ctx.fillStyle = 'rgba(12,7,20,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffc24b';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.letterSpacing = '8px';
  ctx.fillText('MAKEFUN CIRCUIT SERIES', VIEW.width / 2, 214);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = '#fff3e0';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.letterSpacing = '6px';
  ctx.fillText('DUSK RIDGE', VIEW.width / 2, 300);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = 'rgba(255,243,224,0.75)';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('3 laps · 6 cars · one hairpin that decides it', VIEW.width / 2, 340);
  ctx.fillStyle = '#fff3e0';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.letterSpacing = '3px';
  ctx.globalAlpha = 0.6 + 0.4 * Math.sin(world.time * 3);
  ctx.fillText('PRESS ENTER TO GRID UP', VIEW.width / 2, 430);
  ctx.globalAlpha = 1;
  ctx.letterSpacing = '0px';

  ctx.fillStyle = 'rgba(255,230,200,0.5)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('W/↑ throttle   S/↓ brake   A/D steer   SPACE handbrake   R restart   P pause', VIEW.width / 2, 620);
}

window.__world = world;
