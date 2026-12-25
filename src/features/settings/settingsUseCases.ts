import type { Db } from '@/data/db';
import { getSettings, updateSettings } from '@/data/settings';
import { inTransaction } from '@/data/transaction';

/** R25 */
export function setAppLock(db: Db, on: boolean): Promise<void> {
  return inTransaction(db, async () => {
    await updateSettings(db, { ...(await getSettings(db)), appLock: on });
  });
}
