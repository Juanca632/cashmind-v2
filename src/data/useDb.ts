import { useSQLiteContext } from 'expo-sqlite';

import type { Db } from './db';

/** The app database, for screens. Screen tests replace this hook with a test database. */
export function useDb(): Db {
  return useSQLiteContext();
}
