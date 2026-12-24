// Lantern Vale: The Sunken Bell — make.fun entry builder.
//
// Running `node main.ts` assembles the submission bundle: the playable
// game under game/ and the staged screenshots under screenshots/ are
// copied beside this file into the output directory, then the kit's
// buildDossier describes exactly what was handed in. The output folder
// comes from MAKEFUN_OUTPUT_DIR when set and falls back to /output,
// which is where the bounty scorer looks for the bundle.

import { cpSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The two payloads that make up the entry: a self-contained browser game
// (no build step, no network references) and four staged screenshots.
const payloadDirs = ['game', 'screenshots'];

mkdirSync(outputDir, { recursive: true });

for (const dir of payloadDirs) {
  const source = join(repoRoot, dir);
  if (!existsSync(source)) {
    throw new Error(`missing payload directory: ${source}`);
  }
  cpSync(source, join(outputDir, dir), { recursive: true });
}

// Caps mirror the bounty rules: generous room for a hand-written game,
// four screenshots of at most 256 KiB each, and a bounded dossier text.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});

writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`Lantern Vale bundle written to ${outputDir}`);
