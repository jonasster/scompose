// Empties a test data folder before a test server starts.
// Default: e2e/.data. Pass another folder (relative to the repo root) as the first argument.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.resolve(root, process.argv[2] ?? 'e2e/.data');
if (!dir.startsWith(root + path.sep)) throw new Error(`refusing to empty a folder outside the repo: ${dir}`);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
