// NEON VOID — make.fun program entry (Node 22, standard library only).
//
// The playable game lives in game/ as plain static files (index.html plus
// ES modules, no build step, no network). This program hands the entry in:
// it mirrors game/ and screenshots/ into the output directory and writes
// dossier.json with the vendored make.fun library so the judge can read a
// summary of the source beside the screenshots.
//
// Local run:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally:
//   node serve.ts   ->  http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirrored from the scorer's gate so a local run fails the same way
// the grader would: at most 4 screenshots of 256 KiB each, a bounded game/.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countFiles(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = countFiles(path);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += statSync(path).size;
    }
  }
  return { files, bytes };
}

function preflight(): string[] {
  const problems: string[] = [];
  const gameDir = join(here, 'game');
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
  const game = countFiles(gameDir);
  if (game.files > caps.game_max_files) problems.push(`game/ has ${game.files} files, over the ${caps.game_max_files} cap`);
  if (game.bytes > caps.game_max_bytes) problems.push(`game/ is ${game.bytes} bytes, over the ${caps.game_max_bytes} cap`);
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => /\.(png|jpe?g)$/i.test(name))
    : [];
  if (shots.length === 0) problems.push('screenshots/ holds no PNG or JPEG');
  if (shots.length > caps.screenshots.max) problems.push(`screenshots/ has ${shots.length} images, over the ${caps.screenshots.max} cap`);
  for (const name of shots) {
    const size = statSync(join(shotsDir, name)).size;
    if (size > caps.screenshots.max_bytes) problems.push(`screenshots/${name} is ${size} bytes, over the ${caps.screenshots.max_bytes} cap`);
  }
  return problems;
}

const problems = preflight();
if (problems.length > 0) {
  for (const problem of problems) console.error(`neon-void: ${problem}`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`neon-void: dossier written to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`neon-void: dossier refused: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
