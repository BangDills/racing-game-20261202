// Hand-in for Dusk Ridge (make.fun, best-racing-game-20261202-2000).
// Node 22, standard library only: check the entry, copy it to the output
// directory, and write the dossier the judge reads.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The checks here mirror the scorer's gate, so a local run fails the same way
// the submission would instead of silently shipping a broken entry.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const SHOT_MAX = 262144;
const problems: string[] = [];
const fail = (why: string): void => {
  problems.push(why);
};

if (!existsSync(join(here, 'game/index.html'))) fail('game/index.html is missing');
if (statSync(join(here, 'game/index.html')).size > 1048576) fail('game/index.html is over 1 MiB');

const shotsDir = join(here, 'screenshots');
const shots = existsSync(shotsDir)
  ? readdirSync(shotsDir)
      .filter((n) => !n.startsWith('.'))
      .sort()
  : [];
if (shots.length < 3 || shots.length > 4) fail(`screenshots/ holds ${shots.length} images, needs 3 or 4`);
for (const name of shots) {
  const path = join(shotsDir, name);
  const size = statSync(path).size;
  if (!/^[A-Za-z0-9._-]{1,128}$/.test(name)) fail(`screenshots/${name}: name not allowed by the gate`);
  if (size > SHOT_MAX) fail(`screenshots/${name}: ${size} bytes, over ${SHOT_MAX}`);
  const head = readFileSync(path).subarray(0, 8);
  const png = head[0] === 0x89 && head.subarray(1, 4).toString() === 'PNG';
  const jpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  if (!png && !jpeg) fail(`screenshots/${name}: not a PNG or JPEG`);
}

if (problems.length) {
  for (const p of problems) console.error(`entry: ${p}`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: SHOT_MAX },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

let dossier: Uint8Array | null = null;
try {
  dossier = buildDossier(outDir, caps);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`entry: dossier refused (${err.limit ?? 'rule'}): ${err.message}`);
  process.exit(1);
}
if (!dossier) process.exit(1);
writeFileSync(join(outDir, 'dossier.json'), dossier);

if (dossier.byteLength > DOSSIER_MAX_BYTES) {
  console.error(`entry: dossier.json is ${dossier.byteLength} bytes, over ${DOSSIER_MAX_BYTES}`);
  process.exit(1);
}

const sources = readdirSync(join(here, 'game/src')).length;
console.log(
  `ok: dusk-ridge -> ${outDir} (${sources} modules, ${shots.length} screenshots, dossier ${dossier.byteLength} bytes)`,
);
