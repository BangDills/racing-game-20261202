// Car state and the silhouettes the renderer stamps onto the track. Six
// machines, three body shapes, six liveries: you can tell them apart at 20 px.

export function createCarState(spec, index, player = false) {
  return {
    index,
    spec,
    player,
    x: 0,
    y: 0,
    heading: 0,
    vx: 0,
    vy: 0,
    vf: 0,
    vl: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    i: 0,
    s: 0,
    prog: 0,
    lap: 1,
    lapStart: 0,
    lapTime: 0,
    best: null,
    last: null,
    splits: [],
    offTrack: false,
    scrape: 0,
    finished: false,
    finishTime: 0,
    place: 1,
    ai: { skill: 1, bias: 1, lift: 0, wide: 0, mistakeIn: 6 },
    slipstream: 0,
  };
}

// Outline in car-local units, nose pointing +x. body: 0 prototype, 1 GT, 2 buggy.
function outline(body, l, w) {
  const h = w / 2;
  if (body === 0) {
    return [
      [l * 0.5, 0],
      [l * 0.34, h * 0.72],
      [l * 0.12, h * 0.95],
      [l * 0.02, h],
      [-l * 0.3, h * 0.92],
      [-l * 0.44, h * 0.62],
      [-l * 0.47, h * 0.3],
      [-l * 0.47, -h * 0.3],
      [-l * 0.44, -h * 0.62],
      [-l * 0.3, -h * 0.92],
      [l * 0.02, -h],
      [l * 0.12, -h * 0.95],
      [l * 0.34, -h * 0.72],
    ];
  }
  if (body === 1) {
    return [
      [l * 0.46, h * 0.3],
      [l * 0.5, h * 0.62],
      [l * 0.2, h * 0.95],
      [-l * 0.12, h],
      [-l * 0.4, h * 0.98],
      [-l * 0.46, h * 0.7],
      [-l * 0.46, -h * 0.7],
      [-l * 0.4, -h * 0.98],
      [-l * 0.12, -h],
      [l * 0.2, -h * 0.95],
      [l * 0.5, -h * 0.62],
      [l * 0.46, -h * 0.3],
    ];
  }
  return [
    [l * 0.48, 0],
    [l * 0.3, h * 0.85],
    [l * 0.05, h],
    [-l * 0.32, h * 0.98],
    [-l * 0.45, h * 0.55],
    [-l * 0.45, -h * 0.55],
    [-l * 0.32, -h * 0.98],
    [l * 0.05, -h],
    [l * 0.3, -h * 0.85],
  ];
}

function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

// `scale` is screen pixels per world unit, so the car keeps its real footprint.
export function drawCar(ctx, car, scale) {
  const spec = car.spec;
  const l = spec.length;
  const w = spec.width;
  const h = w / 2;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  ctx.scale(scale, scale);

  // contact shadow
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#120b1c';
  ctx.beginPath();
  ctx.ellipse(-0.25, 0.35, l * 0.52, h * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // wheels
  ctx.fillStyle = '#120c1c';
  const wheel = (x, side, angle) => {
    ctx.save();
    ctx.translate(x, side * (h * 0.98));
    ctx.rotate(angle);
    ctx.fillRect(-0.5, -0.26, 1.0, 0.52);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-0.5, -0.26, 1.0, 0.16);
    ctx.fillStyle = '#120c1c';
    ctx.restore();
  };
  wheel(l * 0.27, 1, car.steer * 0.42);
  wheel(l * 0.27, -1, car.steer * 0.42);
  wheel(-l * 0.3, 1, 0);
  wheel(-l * 0.3, -1, 0);

  // rear wing for the wide cars
  if (spec.body === 1) {
    ctx.fillStyle = spec.trim;
    ctx.fillRect(-l * 0.54, -h * 1.02, 0.55, h * 2.04);
    ctx.fillStyle = spec.livery;
    ctx.fillRect(-l * 0.53, -h * 0.96, 0.16, h * 1.92);
  }

  const body = outline(spec.body, l, w);
  poly(ctx, body);
  ctx.fillStyle = spec.livery;
  ctx.fill();
  ctx.lineWidth = 0.12;
  ctx.strokeStyle = '#0d0816';
  ctx.stroke();

  // livery stripe down the spine: each car reads as its own machine
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 0.22;
  ctx.beginPath();
  ctx.moveTo(l * 0.34, 0);
  ctx.lineTo(-l * 0.4, 0);
  ctx.stroke();

  // nose shadow band and side strakes give the shape a front
  ctx.fillStyle = spec.trim;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(l * 0.5, 0);
  ctx.lineTo(l * 0.22, h * 0.9);
  ctx.lineTo(l * 0.18, -h * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // cockpit
  ctx.fillStyle = '#16101f';
  ctx.beginPath();
  ctx.ellipse(-l * 0.02, 0, l * 0.2, h * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(180, 220, 255, 0.5)';
  ctx.beginPath();
  ctx.ellipse(l * 0.0, -h * 0.1, l * 0.13, h * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();

  // engine deck + number plaque
  ctx.fillStyle = spec.trim;
  ctx.fillRect(-l * 0.36, -h * 0.62, l * 0.16, h * 1.24);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-l * 0.13, -h * 0.24, l * 0.1, h * 0.48);

  ctx.restore();
}
