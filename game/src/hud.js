// The interface: position, lap, speed, lap timing, the start lights, the
// minimap and the results sheet. Everything sits in the corners so the road in
// the middle of the frame stays clear.

import { PALETTE, VIEW, LAPS } from './config.js';
import { drawTrackMap } from './render.js';

const W = VIEW.width;
const H = VIEW.height;
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const SANS = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export function formatTime(t) {
  if (t == null || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

export function formatGap(t) {
  if (t == null || !isFinite(t)) return '';
  return `+${t.toFixed(2)}`;
}

function panel(ctx, x, y, w, h, accent = true) {
  ctx.fillStyle = PALETTE.hudBg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  if (accent) {
    ctx.strokeStyle = 'rgba(255,194,75,0.28)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function label(ctx, text, x, y, size = 11, color = 'rgba(255,214,160,0.72)') {
  ctx.fillStyle = color;
  ctx.font = `600 ${size}px ${SANS}`;
  ctx.letterSpacing = '1.6px';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
  ctx.letterSpacing = '0px';
}

function lights(ctx, race) {
  const lit = race.lights || 0;
  const green = race.green;
  const n = 4;
  const gap = 44;
  const x0 = W / 2 - ((n - 1) * gap) / 2;
  const y = 58;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const on = green || i < lit;
    const col = green ? PALETTE.green : PALETTE.red;
    ctx.beginPath();
    ctx.arc(x0 + i * gap, y, 15, 0, Math.PI * 2);
    ctx.fillStyle = on ? col : 'rgba(28,20,38,0.85)';
    ctx.fill();
    if (on) {
      ctx.shadowColor = col;
      ctx.shadowBlur = 26;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.strokeStyle = 'rgba(255,230,200,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (lit > 0 && !green) {
    ctx.font = `700 13px ${SANS}`;
    ctx.letterSpacing = '3px';
    ctx.fillStyle = 'rgba(255,214,160,0.9)';
    ctx.textAlign = 'center';
    ctx.fillText('HOLD THE LINE', W / 2, 100);
    ctx.letterSpacing = '0px';
  }
  if (green) {
    ctx.font = `800 22px ${SANS}`;
    ctx.letterSpacing = '5px';
    ctx.fillStyle = PALETTE.green;
    ctx.textAlign = 'center';
    ctx.fillText('GO', W / 2, 104);
    ctx.letterSpacing = '0px';
  }
  ctx.restore();
}

export function drawHud(ctx, race) {
  const p = race.player;
  const cars = race.field;
  const place = cars.filter((c) => c.prog > p.prog).length + 1;

  // position + lap
  panel(ctx, 24, 22, 196, 104);
  label(ctx, 'POSITION', 40, 46, 11);
  ctx.fillStyle = '#fff3e0';
  ctx.font = `800 42px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.fillText(String(place), 40, 88);
  ctx.fillStyle = 'rgba(255,214,160,0.7)';
  ctx.font = `700 22px ${SANS}`;
  ctx.fillText(`/${cars.length}`, 40 + ctx.measureText(String(place)).width + 6, 88);

  label(ctx, 'LAP', 150, 46, 11);
  ctx.fillStyle = '#fff3e0';
  ctx.font = `800 26px ${SANS}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.min(p.lap, LAPS)}`, 200, 76);
  ctx.font = `700 18px ${SANS}`;
  ctx.fillStyle = 'rgba(255,214,160,0.7)';
  ctx.fillText(`/${LAPS}`, 200, 96);

  // speed
  panel(ctx, 24, H - 150, 236, 126);
  const kmh = Math.round(Math.abs(p.vf) * 3.6);
  ctx.textAlign = 'left';
  ctx.fillStyle = p.offTrack ? '#ffb08a' : '#fff3e0';
  ctx.font = `800 62px ${SANS}`;
  ctx.fillText(String(kmh), 40, H - 78);
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `800 14px ${SANS}`;
  ctx.letterSpacing = '2px';
  ctx.fillText('KM/H', 42, H - 58);
  ctx.letterSpacing = '0px';

  // speed bar + gear-ish
  const frac = Math.min(1, kmh / 230);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(40, H - 48, 200, 7);
  const g = ctx.createLinearGradient(40, 0, 240, 0);
  g.addColorStop(0, PALETTE.kerbA);
  g.addColorStop(1, PALETTE.amber);
  ctx.fillStyle = g;
  ctx.fillRect(40, H - 48, 200 * frac, 7);

  // gear
  const gear = Math.abs(p.vf) < 0.6 ? 'N' : String(Math.min(6, 1 + Math.floor(kmh / 42)));
  ctx.fillStyle = 'rgba(255,243,224,0.9)';
  ctx.font = `800 20px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(gear, 236, H - 88);

  // timing
  const tw = 372;
  panel(ctx, W / 2 - tw / 2, H - 104, tw, 80);
  const rows = [
    ['LAP TIME', formatTime(race.lapTime)],
    ['BEST', formatTime(race.best)],
    ['LAST', formatTime(race.last)],
  ];
  rows.forEach(([k, v], i) => {
    const x = W / 2 - tw / 2 + 18 + i * (tw / 3);
    label(ctx, k, x, H - 80, 10);
    ctx.fillStyle = i === 0 ? '#fff3e0' : 'rgba(255,243,224,0.82)';
    ctx.font = `700 21px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(v, x, H - 52);
  });
  if (race.delta != null) {
    const d = race.delta;
    ctx.fillStyle = d < 0 ? PALETTE.green : PALETTE.kerbA;
    ctx.font = `700 14px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${d < 0 ? '' : '+'}${d.toFixed(2)}`, W / 2 + tw / 2 - 18, H - 52);
  }

  // minimap
  panel(ctx, W - 292, 22, 268, 172);
  label(ctx, 'DUSK RIDGE', W - 276, 44, 11);
  drawTrackMap(ctx, race.track, W - 286, 52, 250, 132, { cars, trackColor: 'rgba(255,214,150,0.16)' });

  // controls hint
  ctx.fillStyle = 'rgba(255,230,200,0.45)';
  ctx.font = `600 12px ${SANS}`;
  ctx.textAlign = 'right';
  ctx.letterSpacing = '1px';
  ctx.fillText('R RESTART   ·   P PAUSE   ·   M MAP', W - 26, H - 18);
  ctx.letterSpacing = '0px';

  if (race.phase === 'lights' || race.green) lights(ctx, race);

  if (race.message) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, race.messageT * 2);
    ctx.textAlign = 'center';
    ctx.font = `800 34px ${SANS}`;
    ctx.letterSpacing = '4px';
    ctx.fillStyle = '#fff3e0';
    ctx.fillText(race.message, W / 2, 160);
    ctx.letterSpacing = '0px';
    ctx.restore();
  }

  if (race.phase === 'paused') {
    ctx.fillStyle = 'rgba(12,7,20,0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3e0';
    ctx.font = `800 46px ${SANS}`;
    ctx.letterSpacing = '6px';
    ctx.fillText('PAUSED', W / 2, H / 2 - 6);
    ctx.letterSpacing = '0px';
    ctx.font = `600 16px ${SANS}`;
    ctx.fillStyle = 'rgba(255,214,160,0.8)';
    ctx.fillText('press P to rejoin', W / 2, H / 2 + 34);
  }

  if (race.phase === 'finished') results(ctx, race);
}

function results(ctx, race) {
  const w = 520;
  const rowH = 34;
  const h = 150 + rowH * race.field.length;
  const x = race.panelSide === 'left' ? 40 : W / 2 - w / 2;
  const y = H / 2 - h / 2 + 10;
  ctx.fillStyle = 'rgba(14,9,22,0.9)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,194,75,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `800 13px ${SANS}`;
  ctx.letterSpacing = '4px';
  ctx.fillText('RACE COMPLETE', x + 26, y + 38);
  ctx.letterSpacing = '0px';

  const p = race.player;
  ctx.fillStyle = '#fff3e0';
  ctx.font = `800 26px ${SANS}`;
  ctx.fillText(`P${p.place}  ${p.place === 1 ? 'WINNER' : 'FINISHED'}`, x + 26, y + 72);

  ctx.textAlign = 'right';
  ctx.font = `700 18px ${MONO}`;
  ctx.fillStyle = 'rgba(255,243,224,0.85)';
  ctx.fillText(`BEST ${formatTime(p.best)}`, x + w - 26, y + 72);

  const sorted = race.field.slice().sort((a, b) => a.place - b.place);
  sorted.forEach((car, i) => {
    const ry = y + 100 + i * rowH;
    if (car.player) {
      ctx.fillStyle = 'rgba(255,210,63,0.16)';
      ctx.fillRect(x + 14, ry - 22, w - 28, rowH - 6);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = car.player ? PALETTE.player : 'rgba(255,243,224,0.72)';
    ctx.font = `700 16px ${MONO}`;
    ctx.fillText(`${car.place}.`, x + 26, ry);
    ctx.fillStyle = car.spec.livery;
    ctx.fillRect(x + 54, ry - 10, 5, 12);
    ctx.fillStyle = car.player ? '#fff3e0' : 'rgba(255,243,224,0.82)';
    ctx.font = `600 15px ${SANS}`;
    ctx.fillText(car.spec.name, x + 70, ry);
    ctx.textAlign = 'right';
    ctx.font = `600 15px ${MONO}`;
    ctx.fillStyle = 'rgba(255,243,224,0.7)';
    ctx.fillText(car.place === 1 ? formatTime(car.finishTime) : formatGap(car.gap), x + w - 26, ry);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,214,160,0.75)';
  ctx.font = `600 13px ${SANS}`;
  ctx.letterSpacing = '2px';
  ctx.fillText('PRESS R TO RACE AGAIN', W / 2, y + h - 16);
  ctx.letterSpacing = '0px';
}
