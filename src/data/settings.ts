import type { Settings } from '@/domain/types';

import type { Db } from './db';

type Row = Omit<Settings, 'appLock'> & { appLock: number };

/** The single settings row, created by migration 1. */
export async function getSettings(db: Db): Promise<Settings> {
  const row = await db.getFirstAsync<Row>(
    'SELECT start_date AS startDate, app_lock AS appLock, theme FROM settings WHERE id = 1',
  );
  if (!row) throw new Error('The settings row is missing: was the database migrated?');
  return { startDate: row.startDate, appLock: row.appLock === 1, theme: row.theme };
}

export async function updateSettings(db: Db, settings: Settings): Promise<void> {
  await db.runAsync(
    'UPDATE settings SET start_date = ?, app_lock = ?, theme = ? WHERE id = 1',
    settings.startDate,
    settings.appLock ? 1 : 0,
    settings.theme,
  );
}
