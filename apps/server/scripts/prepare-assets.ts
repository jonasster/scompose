/**
 * Copies what SCORM exports need into the editor build, so the Worker can read them as static
 * assets: the player bundle and every font file, under apps/editor/dist/_pkg/.
 * Run after `pnpm build` (the root `deploy:cf` script does both).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { allFontFiles } from '@scomposer/fonts';
import { fontPath } from '@scomposer/fonts/node';
import { config } from '../src/config';

const out = path.join(config.editorDist, '_pkg');

async function main() {
  await fs.access(path.join(config.editorDist, 'index.html')).catch(() => {
    throw new Error('Editor build missing. Run "pnpm build" first.');
  });
  await fs.rm(out, { recursive: true, force: true });
  await fs.mkdir(path.join(out, 'fonts'), { recursive: true });
  for (const f of ['player.js', 'player.css']) await fs.copyFile(path.join(config.playerDist, f), path.join(out, f));
  const fonts = allFontFiles();
  for (const f of fonts) await fs.copyFile(fontPath(f.pkg, f.file), path.join(out, 'fonts', f.file));
  console.log(`Prepared player bundle and ${fonts.length} font files in ${path.relative(process.cwd(), out)}`);
}

await main();
