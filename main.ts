// Gobble Dash — the hand-in program for turkey-run-game-01 (Node 22, standard library
// only). The game is plain static files in game/ (index.html plus its ES modules, no
// library and no network request), and this program hands it in: it copies game/ and
// screenshots/ from beside this file into /output and writes /output/dossier.json with
// the vendored make.fun library, so the judge reads the game's own source and the
// screenshots its maker took. Outside the grader's container, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The output directory itself is never removed (the grader mounts it root-owned);
// only its previous contents are cleared, so a second run writes the same bytes.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fail loudly on a missing deliverable instead of writing a partial dossier.
for (const required of ['game', 'game/index.html', 'screenshots']) {
  if (!existsSync(join(here, required))) {
    throw new Error(`missing required ${required} beside main.ts — refusing to write a partial dossier`);
  }
}

mkdirSync(out, { recursive: true });
// Clear stale contents of a previous run, but never the directory itself.
for (const name of readdirSync(out)) {
  rmSync(join(out, name), { recursive: true, force: true });
}
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes;
// the others refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in all, or a path
// under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
