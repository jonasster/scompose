import { readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { readFontFile } from '@scompose/fonts/node';
import { DEFAULT_BRAND, parseBrand, type OrgBrand } from '@scompose/schema';
import { config, repoRoot, UPLOAD_LIMITS } from './config';
import type { Db } from './db';
import type { Deps, PackageAssets, RuntimeConfig } from './env';
import type { StorageAdapter } from './storage';

export const nodeAssets: PackageAssets = {
  async player() {
    try {
      const [js, css] = await Promise.all([
        fs.readFile(path.join(config.playerDist, 'player.js'), 'utf8'),
        fs.readFile(path.join(config.playerDist, 'player.css'), 'utf8'),
      ]);
      return { js, css };
    } catch {
      return null;
    }
  },
  font: readFontFile,
};

/** Accounts made before the move to PBKDF2 have Argon2 hashes; they are re-hashed on their next sign-in. */
async function verifyArgon2(hash: string, password: string) {
  if (!hash.startsWith('$argon2')) return false;
  const { verify } = await import('@node-rs/argon2');
  return verify(hash, password);
}

let brand: OrgBrand | null = null;

/** The brand from BRAND_FILE, read once. A broken file stops the server with a message saying what is wrong. */
export function nodeBrand(): OrgBrand {
  if (!brand) {
    if (!config.brandFile) brand = DEFAULT_BRAND;
    else {
      const file = path.resolve(repoRoot, config.brandFile);
      try {
        brand = parseBrand(JSON.parse(readFileSync(file, 'utf8')));
      } catch (err) {
        throw new Error(`BRAND_FILE ${file}: ${(err as Error).message}`);
      }
    }
  }
  return brand;
}

export const nodeRuntimeConfig = (overrides: Partial<RuntimeConfig> = {}): RuntimeConfig => ({
  cookieSecure: config.cookieSecure,
  allowedOrigins: config.allowedOrigins,
  sessionDays: config.sessionDays,
  sourceUrl: config.sourceUrl,
  hubUrl: config.hubUrl,
  noindex: config.noindex,
  brand: nodeBrand(),
  ...UPLOAD_LIMITS,
  verifyLegacyPassword: verifyArgon2,
  ...overrides,
});

export const nodeDeps = (db: Db, storage: StorageAdapter, overrides: Partial<RuntimeConfig> = {}): Deps => ({
  db,
  storage,
  assets: nodeAssets,
  config: nodeRuntimeConfig(overrides),
});
