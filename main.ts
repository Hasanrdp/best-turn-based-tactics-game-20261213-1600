// Emberline Tactics — hand-in program.
// Copies game/ and screenshots/ from this repository into the output directory
// and writes dossier.json with the kit's own buildDossier, byte for byte the
// way the sealed scorer rebuilds it. Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The grader mounts the output directory, so empty its contents instead of
// removing the directory itself.
mkdirSync(outputDir, { recursive: true });
for (const entry of readdirSync(outputDir)) {
  rmSync(join(outputDir, entry), { recursive: true, force: true });
}

for (const part of ['game', 'screenshots']) {
  const source = join(repoRoot, part);
  if (!existsSync(source)) throw new Error(`missing ${part}/ in the repository`);
  cpSync(source, join(outputDir, part), { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);

const shots = readdirSync(join(outputDir, 'screenshots')).sort();
console.log(`Emberline Tactics handed in: game/ + ${shots.length} screenshots (${shots.join(', ')})`);
console.log(`dossier.json: ${statSync(join(outputDir, 'dossier.json')).size} bytes`);
