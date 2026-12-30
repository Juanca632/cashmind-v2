/**
 * @jest-environment node
 */
import { CATEGORIES } from '@/domain/types';

import type { Db } from './db';
import { MIGRATIONS, migrate } from './migrations';
import { createMigratedDb, createNodeDb } from './testing/nodeDb';

const TABLES = [
  'cycles',
  'fixed_expenses',
  'fixed_payments',
  'movements',
  'plan_versions',
  'pockets',
  'settings',
];

async function userVersion(db: Db): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

/** Inserts a movement with valid defaults; `overrides` replaces columns. */
function insertMovementRow(db: Db, overrides: Record<string, string | number | null> = {}) {
  const row = {
    date: '2026-12-05',
    kind: 'expense',
    amount_cents: 3000,
    category: 'eating_out',
    ...overrides,
  };
  const columns = Object.keys(row);
  return db.runAsync(
    `INSERT INTO movements (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    ...Object.values(row),
  );
}

describe('migrate', () => {
  it('creates every table and sets user_version to the latest migration', async () => {
    const db = await createMigratedDb();

    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    expect(tables.map((t) => t.name)).toEqual(TABLES);
    expect(await userVersion(db)).toBe(MIGRATIONS.length);
  });

  it('does nothing when the database is already up to date', async () => {
    const db = await createMigratedDb();
    await migrate(db);

    expect(await userVersion(db)).toBe(MIGRATIONS.length);
    const pockets = await db.getAllAsync('SELECT * FROM pockets');
    expect(pockets).toHaveLength(1);
  });

  it('stops on a database it does not know, such as the one of CashMind v1, without touching it', async () => {
    const db = createNodeDb();
    const version = MIGRATIONS.length + 1;
    await db.execAsync(`CREATE TABLE entry (id INTEGER); PRAGMA user_version = ${version}`);

    await expect(migrate(db)).rejects.toThrow(/Unknown database version/);
    expect(await userVersion(db)).toBe(version);
    expect(await db.getAllAsync('SELECT name FROM sqlite_master')).toEqual([{ name: 'entry' }]);
  });

  it('migration 2 keeps the data of F1 and F2, and takes the payment day from the next date', async () => {
    const db = createNodeDb();
    await migrate(db, MIGRATIONS.slice(0, 1));
    await insertMovementRow(db);
    await insertMovementRow(db, { kind: 'salary', amount_cents: 200000, category: null });
    await db.execAsync(`
      INSERT INTO cycles (salary_movement_id, start_date, savings_percent, goal_cents,
                          fixed_reserved_cents, savings_done)
      VALUES (2, '2026-12-05', 20, 40000, 0, 0);
      INSERT INTO fixed_expenses (name, amount_cents, frequency, next_date, category, active)
      VALUES ('Rent', 70000, 'monthly', '2027-01-31', 'housing', 1),
             ('Gym', 3000, 'every_4_weeks', '2027-01-05', 'health', 0);`);
    const tables = ['movements', 'cycles', 'fixed_expenses', 'pockets', 'settings'];
    const read = () => Promise.all(tables.map((t) => db.getAllAsync<object>(`SELECT * FROM ${t}`)));
    const before = await read();

    await migrate(db, MIGRATIONS.slice(0, 2));

    const [movements, cycles, fixedExpenses, ...rest] = before;
    expect(await read()).toEqual([
      movements.map((m) => ({ ...m, fixed_payment_id: null })),
      cycles,
      fixedExpenses.map((f, i) => ({ ...f, payment_day: [31, 5][i] })),
      ...rest,
    ]);
    expect(await db.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
  });

  it('migration 3 keeps every movement, and none of them pays a budget', async () => {
    const db = createNodeDb();
    await migrate(db, MIGRATIONS.slice(0, 2));
    await insertMovementRow(db);
    await insertMovementRow(db, { kind: 'salary', amount_cents: 200000, category: null });
    const read = () => db.getAllAsync<object>('SELECT * FROM movements');
    const before = await read();

    await migrate(db);

    expect(before).toHaveLength(2);
    expect(await read()).toEqual(before.map((m) => ({ ...m, budget_id: null })));
  });

  it('rolls back a failing migration, leaving the version untouched', async () => {
    const db = createNodeDb();
    const broken = [...MIGRATIONS, { version: MIGRATIONS.length + 1, sql: 'CREATE TABLE oops (' }];

    await expect(migrate(db, broken)).rejects.toThrow();
    // The valid migrations still applied, the broken one did not.
    expect(await userVersion(db)).toBe(MIGRATIONS.length);
  });
});

describe('migration 1: seed data', () => {
  it('creates the single "Fixed costs" pocket (R10)', async () => {
    const db = await createMigratedDb();

    const pockets = await db.getAllAsync<{ name: string; type: string }>(
      'SELECT name, type FROM pockets',
    );
    expect(pockets).toEqual([{ name: 'Fixed costs', type: 'fixed' }]);
  });

  it('rejects a second fixed pocket', async () => {
    const db = await createMigratedDb();

    await expect(
      db.runAsync(
        "INSERT INTO pockets (name, type, created_at) VALUES ('Other fixed', 'fixed', '2026-12-14T10:00:00.000Z')",
      ),
    ).rejects.toThrow(/UNIQUE/);
  });

  it('creates the single settings row with the app lock off', async () => {
    const db = await createMigratedDb();

    expect(await db.getAllAsync('SELECT * FROM settings')).toEqual([
      { id: 1, start_date: null, app_lock: 0, theme: 'auto' },
    ]);
    await expect(db.runAsync('INSERT INTO settings (id) VALUES (2)')).rejects.toThrow(/CHECK/);
  });
});

describe('migration 4: the date of a budget (R16)', () => {
  it('keeps the pockets that already existed, without a date', async () => {
    const db = createNodeDb();
    await migrate(db, MIGRATIONS.slice(0, 3));
    await db.runAsync(
      "INSERT INTO pockets (name, type, created_at) VALUES ('Gift', 'budget', '2026-12-27T10:00:00.000Z')",
    );
    await migrate(db);

    expect(await db.getAllAsync('SELECT name, due_date FROM pockets')).toEqual([
      { name: 'Fixed costs', due_date: null },
      { name: 'Gift', due_date: null },
    ]);
  });
});

describe('migration 1: constraints', () => {
  it('accepts a valid expense', async () => {
    const db = await createMigratedDb();
    await expect(insertMovementRow(db)).resolves.toMatchObject({ changes: 1 });
  });

  it.each([
    ['a decimal amount (money is integer cents)', { amount_cents: 30.5 }],
    ['an amount given as text', { amount_cents: '30 €' }],
    ['a zero amount', { amount_cents: 0 }],
    ['a negative amount', { amount_cents: -3000 }],
    ['an unknown kind', { kind: 'gift' }],
    ['an unknown category', { category: 'travel' }],
    ['an expense without a category (R22)', { category: null }],
    ['a salary with a category (R22)', { kind: 'salary', category: 'housing' }],
    ['a date that is not YYYY-MM-DD', { date: '05/12/2026' }],
    ['a pocket that does not exist', { from_pocket_id: 999 }],
  ])('rejects a movement with %s', async (_, overrides) => {
    const db = await createMigratedDb();
    await expect(insertMovementRow(db, overrides)).rejects.toThrow();
  });

  it('accepts a refund with a category (R14)', async () => {
    const db = await createMigratedDb();
    await expect(insertMovementRow(db, { kind: 'refund' })).resolves.toMatchObject({ changes: 1 });
  });

  it.each([
    ['above 100', 101],
    ['below 0', -1],
    ['a decimal', 20.5],
  ])('rejects a savings percent %s', async (_, percent) => {
    const db = await createMigratedDb();
    await expect(
      db.runAsync(
        'INSERT INTO plan_versions (savings_percent, created_at) VALUES (?, ?)',
        percent,
        '2026-12-14T10:00:00.000Z',
      ),
    ).rejects.toThrow();
  });

  it.each(CATEGORIES)('accepts the domain category "%s"', async (category) => {
    const db = await createMigratedDb();
    await expect(insertMovementRow(db, { category })).resolves.toMatchObject({ changes: 1 });
  });
});
