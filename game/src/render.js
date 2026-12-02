// Everything you see: dusk-desert ground, the circuit ribbon with kerbs and
// barriers, the start gantry, the grandstand, the cars, and the grit they
// throw. Camera follows the player and rotates so the car points up the screen.

import { PALETTE, TRACK_WIDTH, VIEW } from './config.js';
import { drawCar } from './car.js';

const W = VIEW.width;
const H = VIEW.height;

function hash2(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createEffects() {
  return {
    skids: [],
    dust: [],
    sparks: [],
    skid(x, y, angle, strength) {
      const last = this.skids[this.skids.length - 1];
      if (last && Math.hypot(last.x - x, last.y - y) < 1.4) return;
      this.skids.push({ x, y, angle, a: 0.16 + strength * 0.3 });
      if (this.skids.length > 900) this.skids.shift();
    },
    puff(x, y, proj, speed) {
      const n = Math.min(3, 1 + (speed / 30) | 0);
      for (let k = 0; k < n; k++) {
        const a = proj ? proj.tx * 0.2 + (k - 1) * 0.5 : 0;
        this.dust.push({
          x: x + (k - 1) * 1.2,
          y: y + (k - 1) * 1.2,
          vx: -Math.cos(a) * 8 + (k - 1) * 3,
          vy: -Math.sin(a) * 8 + (k - 1) * 3,
          life: 0,
          max: 0.55 + (k % 3) * 0.12,
          size: 1.6 + (k % 3) * 0.7,
        });
      }
      if (this.dust.length > 500) this.dust.splice(0, 120);
    },
    spark(x, y, proj, vn) {
      for (let k = 0; k < 4; k++) {
        this.sparks.push({
          x,
          y,
          vx: proj.nx * (8 + k * 4) * Math.sign(proj.lat) + proj.tx * vn * 0.3,
          vy: proj.ny * (8 + k * 4) * Math.sign(proj.lat) + proj.ty * vn * 0.3,
          life: 0,
          max: 0.3,
        });
      }
      if (this.sparks.length > 300) this.sparks.splice(0, 80);
    },
    update(dt) {
      for (const p of this.dust) {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.size += dt * 5;
      }
      this.dust = this.dust.filter((p) => p.life < p.max);
      for (const p of this.sparks) {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.9;
        p.vy *= 0.9;
      }
      this.sparks = this.sparks.filter((p) => p.life < p.max);
      for (const s of this.skids) s.a *= 0.9993;
      this.skids = this.skids.filter((s) => s.a > 0.012);
    },
  };
}

export function createCamera() {
  return { x: 0, y: 0, angle: 0, zoom: 6, shakeX: 0, shakeY: 0, shake: 0, lead: 0 };
}

export function snapCamera(cam, car, zoom) {
  cam.x = car.x;
  cam.y = car.y;
  cam.angle = car.heading;
  cam.zoom = zoom || 6;
  cam.shake = 0;
  cam.shakeX = 0;
  cam.shakeY = 0;
}

export function updateCamera(cam, car, dt, opts = {}) {
  const speed = Math.hypot(car.vx, car.vy);
  const lead = Math.min(26, speed * 0.42);
  const tx = car.x + Math.cos(car.heading) * lead;
  const ty = car.y + Math.sin(car.heading) * lead;
  const k = 1 - Math.exp(-7 * dt);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  let da = car.heading - cam.angle;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  cam.angle += da * (1 - Math.exp(-6 * dt));
  const targetZoom = opts.zoom || 7.2 - Math.min(1.15, speed / 58);
  cam.zoom += (targetZoom - cam.zoom) * (1 - Math.exp(-2.5 * dt));
  cam.shake = Math.max(car.scrape * 0.9, cam.shake - dt * 2);
  const t = opts.time || 0;
  cam.shakeX = Math.sin(t * 61) * cam.shake * 5;
  cam.shakeY = Math.cos(t * 47) * cam.shake * 4;
}

function worldTransform(ctx, cam) {
  ctx.translate(W / 2 + cam.shakeX, H / 2 + cam.shakeY);
  ctx.rotate(-Math.PI / 2 - cam.angle);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
}

function pathFrom(ctx, pts, closed = true) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  if (closed) ctx.closePath();
}

function drawGround(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#241532');
  g.addColorStop(0.42, '#4d2939');
  g.addColorStop(1, '#7f4738');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const sun = ctx.createRadialGradient(W * 0.5, -60, 40, W * 0.5, -60, 880);
  sun.addColorStop(0, 'rgba(255,178,100,0.30)');
  sun.addColorStop(0.55, 'rgba(255,150,90,0.08)');
  sun.addColorStop(1, 'rgba(255,150,90,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);
}

function drawSand(ctx, cam) {
  ctx.save();
  worldTransform(ctx, cam);
  const cell = 34;
  const cx = Math.round(cam.x / cell);
  const cy = Math.round(cam.y / cell);
  const span = Math.ceil(46 / cam.zoom) + 2;
  for (let ix = cx - span; ix <= cx + span; ix++) {
    for (let iy = cy - span; iy <= cy + span; iy++) {
      const r = hash2(ix, iy);
      const x = ix * cell + hash2(ix + 11, iy) * cell;
      const y = iy * cell + hash2(ix, iy + 7) * cell;
      if (r > 0.5) {
        ctx.fillStyle = r > 0.84 ? 'rgba(236,186,126,0.34)' : 'rgba(146,84,52,0.34)';
        ctx.beginPath();
        ctx.ellipse(x, y, 2 + r * 12, 1.4 + r * 5, r * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (r < 0.07) {
        ctx.strokeStyle = 'rgba(122,72,46,0.55)';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(x - 6, y);
        ctx.lineTo(x + 6, y + 3);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawTrackSurface(ctx, cam, track) {
  const S = track.samples;
  ctx.save();
  worldTransform(ctx, cam);

  // gravel run-off
  pathFrom(ctx, S);
  ctx.strokeStyle = PALETTE.runoff;
  ctx.lineWidth = (track.half + track.runoff) * 2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // asphalt
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = track.half * 2;
  ctx.stroke();

  // faint surface variation: darker seam down the middle of the road
  pathFrom(ctx, S);
  ctx.strokeStyle = 'rgba(90, 74, 108, 0.25)';
  ctx.lineWidth = track.half * 2 - 6;
  ctx.stroke();

  // edge lines
  for (const edge of ['left', 'right']) {
    pathFrom(ctx, S.map((s) => s[edge]));
    ctx.strokeStyle = 'rgba(247,239,226,0.55)';
    ctx.lineWidth = 0.42;
    ctx.stroke();
  }

  // kerbs: alternating stripes only where the track actually bends
  for (const edge of ['left', 'right']) {
    for (let i = 0; i < S.length; i++) {
      const a = S[i];
      if (!a.kerb) continue;
      const b = S[(i + 1) % S.length];
      const onCorner = a.kerb && (b.kerb || S[(i - 1 + S.length) % S.length].kerb);
      if (!onCorner) continue;
      const pa = a[edge];
      const pb = b[edge];
      const nx = edge === 'left' ? -a.ty : a.ty;
      const ny = edge === 'left' ? a.tx : -a.tx;
      const off = edge === 'left' ? -2.1 : 2.1;
      ctx.strokeStyle = (i >> 1) % 2 ? PALETTE.kerbB : PALETTE.kerbA;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(pa.x + nx * off, pa.y + ny * off);
      ctx.lineTo(pb.x + nx * off, pb.y + ny * off);
      ctx.stroke();
    }
  }

  // teal barrier rail both sides of the run-off
  for (const edge of ['left', 'right']) {
    pathFrom(
      ctx,
      S.map((s) => {
        const nx = edge === 'left' ? -s.ty : s.ty;
        const ny = edge === 'left' ? s.tx : -s.tx;
        return {
          x: s.x + nx * (track.half + track.runoff + 0.8),
          y: s.y + ny * (track.half + track.runoff + 0.8),
        };
      })
    );
    ctx.strokeStyle = PALETTE.barrierDark;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.barrier;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
  ctx.restore();
}

// The main grandstand: a roofed band along the start straight with a crowd in
// it. It is what turns a strip of asphalt into a circuit.
function drawStands(ctx, cam, track) {
  const lat = track.half + track.runoff + 13;
  const near = [];
  const far = [];
  for (let s = -180; s <= 160; s += 7) {
    const f = track.frameAt(s);
    near.push({ x: f.x - f.ty * (lat - 8), y: f.y + f.tx * (lat - 8), f });
    far.push({ x: f.x - f.ty * (lat + 8), y: f.y + f.tx * (lat + 8), f });
  }
  ctx.save();
  worldTransform(ctx, cam);
  ctx.beginPath();
  ctx.moveTo(near[0].x, near[0].y);
  for (const p of near) ctx.lineTo(p.x, p.y);
  for (let i = far.length - 1; i >= 0; i--) ctx.lineTo(far[i].x, far[i].y);
  ctx.closePath();
  ctx.fillStyle = '#2b1f38';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,194,75,0.35)';
  ctx.lineWidth = 0.5;
  ctx.stroke();

  // roof ribs
  ctx.strokeStyle = 'rgba(12,8,20,0.55)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < near.length; i += 2) {
    ctx.beginPath();
    ctx.moveTo(near[i].x, near[i].y);
    ctx.lineTo(far[i].x, far[i].y);
    ctx.stroke();
  }

  // front wall
  pathFrom(ctx, near, false);
  ctx.strokeStyle = '#55406a';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // the crowd, sitting on the tiers
  const crowd = ['#e8c98f', '#c98a72', '#d9d2c4', '#8fb3ae', '#a48fbe', '#9dbb8a', '#d98a9e'];
  for (let i = 0; i < near.length; i++) {
    const a = near[i];
    const f = a.f;
    for (let row = 0; row < 4; row++) {
      const rr = hash2(i * 7 + row, 31);
      if (rr < 0.2) continue;
      const d = 2.6 + row * 3.4;
      ctx.fillStyle = crowd[Math.floor(rr * crowd.length)];
      ctx.beginPath();
      ctx.arc(a.x - f.ty * d, a.y + f.tx * d, 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Tyre walls on the outside of every real corner, plus distance boards into
// the big stops. Computed once from the geometry, so both are always trackside.
function propsFor(track) {
  if (track._props) return track._props;
  const S = track.samples;
  const props = [];
  for (let i = 0; i < S.length; i += 2) {
    const s = S[i];
    if (Math.abs(s.curv) < 0.011) continue;
    if (i % 18 !== 0) continue;
    const side = Math.sign(s.curv);
    const lat = -side * (track.half + track.runoff - 1.2);
    props.push({
      t: 'tyres',
      x: s.x - s.ty * lat,
      y: s.y + s.tx * lat,
      a: Math.atan2(s.ty, s.tx),
    });
  }
  for (const [at, text] of [[560, '100'], [1330, '80'], [2210, '60'], [2960, '40']]) {
    const f = track.frameAt(at);
    const side = Math.sign(f.curv) || 1;
    const lat = -side * (track.half + track.runoff + 4.2);
    props.push({
      t: 'board',
      x: f.x - f.ty * lat,
      y: f.y + f.tx * lat,
      a: Math.atan2(f.ty, f.tx),
      text,
    });
  }
  track._props = props;
  return props;
}

function drawProps(ctx, cam, track) {
  const props = propsFor(track);
  ctx.save();
  worldTransform(ctx, cam);
  for (const p of props) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    if (p.t === 'tyres') {
      for (let k = -2; k <= 2; k++) {
        ctx.fillStyle = '#191120';
        ctx.beginPath();
        ctx.arc(k * 1.5, 0, 1.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = k % 2 ? '#f3e7d2' : '#e0453f';
        ctx.beginPath();
        ctx.arc(k * 1.5, 0, 0.62, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#f7efe2';
      ctx.fillRect(-1.6, -1.1, 3.2, 2.2);
      ctx.fillStyle = '#c8322f';
      ctx.font = 'bold 1.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.text, 0, 0.05);
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawPylons(ctx, cam, track) {
  const S = track.samples;
  const spots = [0.06, 0.28, 0.5, 0.72, 0.9].map((f, i) => ({ s: S[Math.floor(S.length * f)], i }));
  ctx.save();
  worldTransform(ctx, cam);
  for (const { s, i } of spots) {
    const side = i % 2 ? 1 : -1;
    const x = s.x - s.ty * side * (track.half + track.runoff + 7);
    const y = s.y + s.tx * side * (track.half + track.runoff + 7);
    const g = ctx.createRadialGradient(x, y, 0, x, y, 70);
    g.addColorStop(0, 'rgba(255, 214, 150, 0.45)');
    g.addColorStop(0.4, 'rgba(255, 168, 96, 0.16)');
    g.addColorStop(1, 'rgba(255, 168, 96, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,16,34,0.85)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y - 3);
    ctx.stroke();
    ctx.fillStyle = '#1c1428';
    ctx.beginPath();
    ctx.arc(x, y, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe6b8';
    ctx.beginPath();
    ctx.arc(x, y, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStartLine(ctx, track) {
  const f = track.frameAt(0);
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(Math.atan2(f.ty, f.tx));
  const cols = 12;
  const rows = 3;
  const cell = (track.half * 2) / cols;
  ctx.fillStyle = '#f4eee2';
  ctx.fillRect(-cell * rows - 0.45, -track.half, 0.45, track.half * 2);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#f4eee2' : '#1b1424';
      ctx.fillRect(-cell * r, -track.half + c * cell, cell, cell);
    }
  }
  // painted start wording behind the line
  ctx.fillStyle = 'rgba(247,239,226,0.22)';
  ctx.font = 'bold 4.6px system-ui, sans-serif';
  ctx.letterSpacing = '0.6px';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DUSK RIDGE', -15, 0);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // gantry over the line: posts, beam, and the start lights
  const post = track.half + 2.4;
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(Math.atan2(f.ty, f.tx));
  ctx.fillStyle = '#181123';
  ctx.fillRect(-1.4, -post - 1.6, 2.8, 2.2);
  ctx.fillRect(-1.4, post - 0.6, 2.8, 2.2);
  ctx.fillStyle = PALETTE.barrier;
  ctx.fillRect(-1.1, -post - 1.4, 0.8, 1.8);
  ctx.fillRect(-1.1, post - 0.4, 0.8, 1.8);
  ctx.fillStyle = '#241a30';
  ctx.fillRect(-0.9, -post - 0.6, 1.8, post * 2 + 1.2);
  ctx.strokeStyle = 'rgba(255,194,75,0.85)';
  ctx.lineWidth = 0.28;
  ctx.strokeRect(-0.9, -post - 0.6, 1.8, post * 2 + 1.2);
  for (let k = -1; k <= 1; k++) {
    ctx.fillStyle = '#3a2b46';
    ctx.beginPath();
    ctx.arc(0, k * 2.6, 0.95, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawScenery(ctx, cam) {
  const rocks = [
    { x: -980, y: -520, r: 150 },
    { x: 1180, y: 40, r: 170 },
    { x: 420, y: 720, r: 190 },
    { x: -420, y: -620, r: 160 },
  ];
  ctx.save();
  worldTransform(ctx, cam);
  for (const rock of rocks) {
    for (let layer = 0; layer < 3; layer++) {
      const rr = rock.r * (1 - layer * 0.16);
      ctx.fillStyle = ['#5d3a3e', '#6d4543', '#7d5249'][layer];
      ctx.beginPath();
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        const rad = rr * (0.7 + hash2(rock.x + k, rock.y + layer) * 0.5);
        const px = rock.x + Math.cos(a) * rad;
        const py = rock.y + Math.sin(a) * rad * 0.7;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSkids(ctx, cam, fx) {
  ctx.save();
  worldTransform(ctx, cam);
  ctx.lineCap = 'round';
  for (const s of fx.skids) {
    ctx.strokeStyle = `rgba(18,12,24,${s.a})`;
    ctx.lineWidth = 0.42;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x + Math.cos(s.angle) * 1.1, s.y + Math.sin(s.angle) * 1.1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, cam, fx) {
  ctx.save();
  worldTransform(ctx, cam);
  for (const p of fx.dust) {
    const t = p.life / p.max;
    ctx.fillStyle = `rgba(214,160,106,${0.42 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of fx.sparks) {
    const t = 1 - p.life / p.max;
    ctx.strokeStyle = `rgba(255,${180 + t * 60},120,${t})`;
    ctx.lineWidth = 0.28;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayerTag(ctx, cam, car) {
  // screen space: the tag must sit above the car however the camera is turned
  const a = -Math.PI / 2 - cam.angle;
  const dx = car.x - cam.x;
  const dy = car.y - cam.y;
  const sx = W / 2 + (dx * Math.cos(a) - dy * Math.sin(a)) * cam.zoom;
  const sy = H / 2 + (dx * Math.sin(a) + dy * Math.cos(a)) * cam.zoom;
  const y = sy - 34;
  ctx.save();
  ctx.fillStyle = PALETTE.amber;
  ctx.strokeStyle = 'rgba(20,12,30,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx, y + 14);
  ctx.lineTo(sx - 8, y);
  ctx.lineTo(sx + 8, y);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function drawSpeedStreaks(ctx, speed) {
  if (speed < 34) return;
  const t = Math.min(1, (speed - 34) / 26);
  const n = 26;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const a = hash2(i * 7, Math.floor(speed)) * Math.PI * 2;
    const r0 = 150 + hash2(i, 3) * 260;
    const len = 24 + t * 190 * (0.4 + hash2(i, 9));
    const x = W / 2 + Math.cos(a) * r0;
    const y = H / 2 + Math.sin(a) * r0 * 0.62;
    ctx.strokeStyle = `rgba(255,236,205,${0.05 + t * 0.16})`;
    ctx.lineWidth = 1 + t * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVignette(ctx) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, 'rgba(10,6,16,0)');
  g.addColorStop(1, 'rgba(10,6,16,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

export function render(ctx, world, cam, opts = {}) {
  const { track, cars, fx, player } = world;
  drawGround(ctx);
  drawSand(ctx, cam);
  drawScenery(ctx, cam);
  drawStands(ctx, cam, track);
  drawTrackSurface(ctx, cam, track);
  drawProps(ctx, cam, track);
  drawPylons(ctx, cam, track);
  drawSkids(ctx, cam, fx);

  ctx.save();
  worldTransform(ctx, cam);
  drawStartLine(ctx, track);
  ctx.restore();

  ctx.save();
  worldTransform(ctx, cam);
  for (const car of cars) drawCar(ctx, car, 1);
  ctx.restore();

  drawParticles(ctx, cam, fx);
  if (player) drawPlayerTag(ctx, cam, player);
  drawSpeedStreaks(ctx, Math.hypot(player.vx, player.vy));
  drawVignette(ctx);
  if (opts.overlay) opts.overlay(ctx);
}

// Top-down circuit diagram, reused by the HUD minimap and the map view.
export function drawTrackMap(ctx, track, x, y, w, h, opts = {}) {
  const S = track.samples;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const s of S) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.y > maxY) maxY = s.y;
  }
  const pad = 10;
  const scale = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxY - minY));
  const ox = x + (w - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = y + (h - (maxY - minY) * scale) / 2 - minY * scale;
  const px = (p) => ox + p.x * scale;
  const py = (p) => oy + p.y * scale;

  ctx.save();
  ctx.lineJoin = 'round';
  pathFromMap(ctx, S, px, py);
  ctx.strokeStyle = opts.trackColor || 'rgba(255, 214, 150, 0.22)';
  ctx.lineWidth = Math.max(2.5, TRACK_WIDTH * scale);
  ctx.stroke();
  ctx.strokeStyle = opts.lineColor || 'rgba(255, 232, 200, 0.85)';
  ctx.lineWidth = Math.max(1, TRACK_WIDTH * scale * 0.28);
  ctx.stroke();

  const f = track.frameAt(0);
  const ang = Math.atan2(f.ty, f.tx);
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  ctx.beginPath();
  ctx.moveTo(px(f) - s * 6, py(f) + c * 6);
  ctx.lineTo(px(f) + s * 6, py(f) - c * 6);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffe6c2';
  ctx.stroke();

  for (const car of opts.cars || []) {
    const isP = car.player;
    ctx.fillStyle = isP ? PALETTE.player : car.spec.livery;
    ctx.beginPath();
    ctx.arc(px(car), py(car), isP ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fill();
    if (isP) {
      ctx.strokeStyle = '#1b1424';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function pathFromMap(ctx, S, px, py) {
  ctx.beginPath();
  ctx.moveTo(px(S[0]), py(S[0]));
  for (let i = 1; i < S.length; i++) ctx.lineTo(px(S[i]), py(S[i]));
  ctx.closePath();
}
