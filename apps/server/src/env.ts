import type { OrgBrand } from '@scompose/schema';
import type { Db } from './db';
import type { StorageAdapter } from './storage';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'author';
}

/** Files every SCORM export needs: the player bundle and the course fonts. */
export interface PackageAssets {
  player(): Promise<{ js: string; css: string } | null>;
  /** a font file from one of the @fontsource packages */
  font(pkg: string, file: string): Promise<Uint8Array>;
}

export interface RuntimeConfig {
  cookieSecure: boolean;
  /** extra origins allowed to make cookie-authenticated writes (the Vite dev server) */
  allowedOrigins: string[];
  sessionDays: number;
  /** largest file sent in one request; bigger files go in parts */
  singleUploadBytes: number;
  maxUploadBytes: number;
  /** public link to the source code, shown on the landing page (SOURCE_URL); null hides the links */
  sourceUrl?: string | null;
  /** the Toodls page this copy belongs to (HUB_URL); null hides the "Part of Toodls" link */
  hubUrl?: string | null;
  /** ask search engines not to list this copy (NOINDEX) */
  noindex?: boolean;
  /** the organisation's brand colours (BRAND_FILE on Node, BRAND on Workers); the neutral default when missing */
  brand?: OrgBrand;
  /** verifies password hashes from before the move to PBKDF2 (Node only) */
  verifyLegacyPassword?: (hash: string, password: string) => Promise<boolean>;
}

/** Everything a request handler needs, set by the Node or Worker entry point. */
export interface Deps {
  db: Db;
  storage: StorageAdapter;
  assets: PackageAssets;
  config: RuntimeConfig;
}

export type AppEnv = {
  Variables: Deps & { user: SessionUser | null };
};
