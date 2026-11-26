import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** Absolute path of a font file inside its @fontsource package. */
export function fontPath(pkg: string, file: string): string {
  return path.join(path.dirname(require.resolve(`${pkg}/package.json`)), 'files', file);
}

/** Reads a font file from node_modules (Node only). */
export const readFontFile = async (pkg: string, file: string) => new Uint8Array(await fs.readFile(fontPath(pkg, file)));
