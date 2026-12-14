// Tidebound Ledger: Harbor Tactics Where the Rising Tide Rewrites the Battlefield — entrypoint: stage game/ + screenshots/ into the output
// directory and write the dossier the scorer recomputes from those files.
import { cpSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const here = import.meta.dirname;

try {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  const dossier = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Tidebound Ledger: Harbor Tactics Where the Rising Tide Rewrites the Battlefield staged to ${out} (dossier.json ${dossier.length} bytes)`);
  // Staging summary: what actually landed in the output directory.
  const gameFiles = readdirSync(join(out, 'game'), { recursive: true })
    .filter((p) => statSync(join(out, 'game', String(p))).isFile());
  const shots = readdirSync(join(out, 'screenshots')).sort();
  console.log(`Summary: ${gameFiles.length} game files copied, ` +
    `screenshots [${shots.join(', ')}], dossier.json ${dossier.length} bytes`);
} catch (err) {
  console.error(`Failed to stage Tidebound Ledger: Harbor Tactics Where the Rising Tide Rewrites the Battlefield: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
