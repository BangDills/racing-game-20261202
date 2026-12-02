# racing-game-20261202

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/BangDills/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/BangDills/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Dusk Ridge** — a top-down circuit racer for desktop Chrome. Six hand-drawn
cars, three laps, one hairpin that punishes a late brake. Everything is code:
the track is a closed spline, the cars are polygons, the engine note is two
oscillators. No build step, no network, no images.

## Play

```sh
node serve.ts --port 8080
```

Open <http://localhost:8080>.

| Key | Action |
| --- | --- |
| `W` / `↑` | throttle |
| `S` / `↓` | brake, then reverse |
| `A` `D` / `←` `→` | steer |
| `Space` | handbrake — breaks grip, starts a drift |
| `R` | restart |
| `P` | pause |
| `M` | full circuit map |

Enter starts the lights. The field is three laps; the HUD keeps position, lap,
speed, current and best lap.

## Driving notes

Grip is finite and it scales with speed, so braking early for the hairpin and
the S-bends is worth more than a late lunge: run wide and you are in gravel,
which is slow. Sitting in another car's wake on the main straight trims drag.
The six cars differ in top speed, grip and silhouette — the long-nose prototypes
give up cornering for the straight, the short buggies do the opposite.

## Layout

```
game/index.html          canvas + module entry
game/src/config.js       track control points, car specs, physics constants
game/src/track.js        spline, edges, racing line, lap/progress maths
game/src/car.js          car state and silhouettes
game/src/physics.js      fixed-step integration, grip, gravel, barriers
game/src/ai.js           lookahead, braking points, per-car mistakes
game/src/render.js       camera, ground, circuit, kerbs, props, effects
game/src/hud.js          position, lap, speed, timing, minimap, results
game/src/shots.js        deterministic screenshot scenes
game/src/audio.js        generated engine tone
main.ts                  hand-in: checks, copies, writes dossier.json
```

Screenshots are real headless-Chrome renders: `?shot=grid|battle|finish|map`
with a fixed seed. `node main.ts` with `MAKEFUN_OUTPUT_DIR` set builds the
output directory and `dossier.json` locally.
