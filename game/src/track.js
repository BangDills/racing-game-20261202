// Track geometry: a closed spline centreline, its edges, a racing line, and the
// arc-length bookkeeping that lap timing, positions and the AI all ride on.

import { TRACK_POINTS, TRACK_WIDTH, RUNOFF } from './config.js';

const HALF = TRACK_WIDTH / 2;

function d(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y) || 1e-4;
}

// Centripetal Catmull-Rom: no cusps or self-loops even where control points
// crowd together (the hairpin).
function spline(p0, p1, p2, p3, u) {
  const t0 = 0;
  const t1 = t0 + Math.sqrt(d(p0, p1));
  const t2 = t1 + Math.sqrt(d(p1, p2));
  const t3 = t2 + Math.sqrt(d(p2, p3));
  const t = t1 + (t2 - t1) * u;
  const mix = (a, b, ta, tb) => ({
    x: a.x + ((b.x - a.x) * (t - ta)) / (tb - ta),
    y: a.y + ((b.y - a.y) * (t - ta)) / (tb - ta),
  });
  const A1 = mix(p0, p1, t0, t1);
  const A2 = mix(p1, p2, t1, t2);
  const A3 = mix(p2, p3, t2, t3);
  const B1 = mix(A1, A2, t0, t2);
  const B2 = mix(A2, A3, t1, t3);
  return mix(B1, B2, t1, t2);
}

export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < 30; k++) dense.push(spline(p0, p1, p2, p3, k / 30));
  }

  const spacing = 3;
  const samples = [];
  let acc = 0;
  let carry = 0;
  let s = 0;
  samples.push({ x: dense[0].x, y: dense[0].y, s: 0 });
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    const seg = d(a, b);
    acc += seg;
    while (acc >= spacing) {
      acc -= spacing;
      carry += spacing;
      const t = 1 - acc / seg;
      samples.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s: carry });
    }
  }
  // close the loop exactly on the first sample's arc length
  const length = carry;
  const N = samples.length;

  const at = (i) => samples[((i % N) + N) % N];

  for (let i = 0; i < N; i++) {
    const a = at(i - 1);
    const b = at(i + 1);
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const m = Math.hypot(tx, ty) || 1;
    samples[i].tx = tx / m;
    samples[i].ty = ty / m;
  }

  const curvature = new Array(N);
  for (let i = 0; i < N; i++) {
    const a = at(i - 2);
    const b = at(i + 2);
    const ds = (b.s - a.s + length) % length || 6;
    let da = Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx);
    if (da > Math.PI) da -= Math.PI * 2;
    if (da < -Math.PI) da += Math.PI * 2;
    curvature[i] = da / ds;
  }
  // smooth curvature so kerbs and AI braking zones do not flicker
  const smoothCurv = curvature.slice();
  for (let pass = 0; pass < 3; pass++) {
    const src = smoothCurv.slice();
    for (let i = 0; i < N; i++) {
      const a = src[(i - 1 + N) % N];
      const b = src[(i + 1) % N];
      smoothCurv[i] = (a + 2 * src[i] + b) / 4;
    }
  }
  for (let i = 0; i < N; i++) samples[i].curv = smoothCurv[i];

  // Racing line: pull toward the inside of each corner, then blur so it reads
  // as one flowing line rather than a zig-zag.
  const raw = new Array(N);
  for (let i = 0; i < N; i++) {
    const c = samples[i].curv;
    const t = Math.max(-1, Math.min(1, c / 0.018));
    raw[i] = Math.sign(t) * HALF * 0.52 * Math.abs(t);
  }
  const line = raw.slice();
  for (let pass = 0; pass < 26; pass++) {
    const src = line.slice();
    for (let i = 0; i < N; i++) {
      line[i] = (src[(i - 3 + N) % N] + src[(i + 3) % N] + 2 * src[i]) / 4;
    }
  }
  for (let i = 0; i < N; i++) {
    samples[i].line = line[i];
    samples[i].left = {
      x: samples[i].x - samples[i].ty * HALF,
      y: samples[i].y + samples[i].tx * HALF,
    };
    samples[i].right = {
      x: samples[i].x + samples[i].ty * HALF,
      y: samples[i].y - samples[i].tx * HALF,
    };
    samples[i].kerb = Math.abs(samples[i].curv) > 0.0105;
  }

  const indexAt = (sPos) => {
    const wrapped = ((sPos % length) + length) % length;
    let lo = 0;
    let hi = N - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].s <= wrapped) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  const frameAt = (sPos) => {
    const i = indexAt(sPos);
    const a = samples[i];
    const b = samples[(i + 1) % N];
    const bs = i + 1 < N ? b.s : length;
    const t = Math.max(0, Math.min(1, (sPos - a.s) / Math.max(0.001, bs - a.s)));
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      tx: a.tx + (b.tx - a.tx) * t,
      ty: a.ty + (b.ty - a.ty) * t,
      curv: a.curv + (b.curv - a.curv) * t,
      line: a.line + (b.line - a.line) * t,
      s: sPos,
    };
  };

  // Project a world point onto the centreline. `hint` keeps it O(1) per step;
  // a full scan is the fallback after a teleport or a wreck.
  const project = (x, y, hint = -1) => {
    let best = -1;
    let bestD = Infinity;
    if (hint >= 0) {
      for (let k = -22; k <= 22; k++) {
        const i = ((hint + k) % N + N) % N;
        const dx = samples[i].x - x;
        const dy = samples[i].y - y;
        const dd = dx * dx + dy * dy;
        if (dd < bestD) {
          bestD = dd;
          best = i;
        }
      }
    }
    if (best < 0 || Math.sqrt(bestD) > HALF + RUNOFF + 9) {
      best = 0;
      bestD = Infinity;
      for (let i = 0; i < N; i++) {
        const dx = samples[i].x - x;
        const dy = samples[i].y - y;
        const dd = dx * dx + dy * dy;
        if (dd < bestD) {
          bestD = dd;
          best = i;
        }
      }
    }
    let out = null;
    for (const j of [best - 1, best]) {
      const a = at(j);
      const b = at(j + 1);
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const len2 = ex * ex + ey * ey || 1;
      let t = ((x - a.x) * ex + (y - a.y) * ey) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = a.x + ex * t;
      const py = a.y + ey * t;
      const dx = x - px;
      const dy = y - py;
      const dist = Math.hypot(dx, dy);
      if (!out || dist < Math.abs(out.lat)) {
        const nx = -a.ty;
        const ny = a.tx;
        out = {
          i: ((j % N) + N) % N,
          s: a.s + Math.hypot(ex, ey) * t,
          lat: dx * nx + dy * ny,
          nx,
          ny,
          tx: a.tx,
          ty: a.ty,
        };
      }
    }
    return out;
  };

  return { samples, length, half: HALF, runoff: RUNOFF, frameAt, project, indexAt };
}
