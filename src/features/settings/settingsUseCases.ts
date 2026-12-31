import type { Db } from '@/data/db';
import { getSettings, updateSettings } from '@/data/settings';
import { inTransaction } from '@/data/transaction';
import type { ThemeChoice } from '@/domain/types';

/** R25 */
export function setAppLock(db: Db, on: boolean): Promise<void> {
  return inTransaction(db, async () => {
    await updateSettings(db, { ...(await getSettings(db)), appLock: on });
  });
}

export function setTheme(db: Db, theme: ThemeChoice): Promise<void> {
  return inTransaction(db, async () => {
    await updateSettings(db, { ...(await getSettings(db)), theme });
  });
}
