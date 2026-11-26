import type { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { DEFAULT_BRAND_LOCK, type BrandLock } from '@scomposer/schema';
import { requireAdmin, requireUser } from '../auth';
import { appSettings, type Db } from '../db';
import type { AppEnv } from '../env';
import { readJson } from '../http';

const BrandBody = z.object({ locked: z.boolean(), allowLight: z.boolean() });

export async function readBrandLock(db: Db): Promise<BrandLock> {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, 'brand'));
  if (!row) return DEFAULT_BRAND_LOCK;
  const parsed = BrandBody.safeParse(JSON.parse(row.value));
  return parsed.success ? parsed.data : DEFAULT_BRAND_LOCK;
}

export function settingsRoutes(app: Hono<AppEnv>) {
  app.get('/api/settings/brand', requireUser, async (c) => c.json(await readBrandLock(c.var.db)));

  app.put('/api/settings/brand', requireAdmin, async (c) => {
    const body = BrandBody.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'Invalid settings' }, 400);
    const value = JSON.stringify(body.data);
    await c.var.db.insert(appSettings).values({ key: 'brand', value }).onConflictDoUpdate({ target: appSettings.key, set: { value } });
    return c.json(body.data);
  });
}
