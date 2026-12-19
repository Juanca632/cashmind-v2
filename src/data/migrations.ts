import type { Db } from './db';

/**
 * Numbered schema migrations. `PRAGMA user_version` stores the last one applied.
 *
 * A migration never changes once it is on `main`: to change the schema, append a new one.
 * The SQL is a frozen literal on purpose (it does not read the constants in `domain/types.ts`),
 * so editing those constants can never rewrite an old migration.
 *
 * Tables are STRICT: SQLite rejects a value of the wrong type (e.g. a decimal amount)
 * instead of silently storing it. Money is integer cents (Constitution I).
 */
export interface Migration {
  version: number;
  sql: string;
}

const DATE = "GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]'";
const CATEGORY =
  "IN ('housing', 'groceries', 'transport', 'eating_out', 'leisure', 'health', 'subscriptions', 'other')";

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE pockets (
        id          INTEGER PRIMARY KEY,
        name        TEXT    NOT NULL CHECK (length(name) > 0),
        type        TEXT    NOT NULL CHECK (type IN ('fixed', 'savings', 'budget')),
        closed_at   TEXT,
        created_at  TEXT    NOT NULL
      ) STRICT;

      -- R10: there is exactly one "fixed" pocket, created here.
      CREATE UNIQUE INDEX pockets_single_fixed ON pockets (type) WHERE type = 'fixed';

      INSERT INTO pockets (name, type, created_at)
      VALUES ('Fixed costs', 'fixed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

      CREATE TABLE fixed_expenses (
        id            INTEGER PRIMARY KEY,
        name          TEXT    NOT NULL CHECK (length(name) > 0),
        amount_cents  INTEGER NOT NULL CHECK (amount_cents > 0),
        frequency     TEXT    NOT NULL CHECK (frequency IN ('monthly', 'every_4_weeks')),
        next_date     TEXT    NOT NULL CHECK (next_date ${DATE}),
        category      TEXT    NOT NULL CHECK (category ${CATEGORY}),
        active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
      ) STRICT;

      -- Money always goes from one place to another; NULL = free balance.
      CREATE TABLE movements (
        id                INTEGER PRIMARY KEY,
        date              TEXT    NOT NULL CHECK (date ${DATE}),
        kind              TEXT    NOT NULL
                          CHECK (kind IN ('expense', 'salary', 'other_income', 'refund', 'transfer', 'opening')),
        amount_cents      INTEGER NOT NULL CHECK (amount_cents > 0),
        from_pocket_id    INTEGER REFERENCES pockets (id),
        to_pocket_id      INTEGER REFERENCES pockets (id),
        category          TEXT    CHECK (category ${CATEGORY}),
        note              TEXT,
        fixed_expense_id  INTEGER REFERENCES fixed_expenses (id),
        -- D2: deleting a cycle deletes the movements it created.
        cycle_id          INTEGER REFERENCES cycles (id) ON DELETE CASCADE,
        -- R22: only expenses and refunds have a category.
        CHECK ((kind IN ('expense', 'refund')) = (category IS NOT NULL))
      ) STRICT;

      CREATE INDEX movements_by_date ON movements (date);
      CREATE INDEX movements_by_cycle ON movements (cycle_id);

      -- A snapshot of the plan the day the salary arrives (R19).
      CREATE TABLE cycles (
        id                    INTEGER PRIMARY KEY,
        -- D2: deleting the salary deletes its cycle.
        salary_movement_id    INTEGER NOT NULL UNIQUE REFERENCES movements (id) ON DELETE CASCADE,
        start_date            TEXT    NOT NULL CHECK (start_date ${DATE}),
        savings_percent       INTEGER NOT NULL CHECK (savings_percent BETWEEN 0 AND 100),
        goal_cents            INTEGER NOT NULL CHECK (goal_cents >= 0),
        fixed_reserved_cents  INTEGER NOT NULL CHECK (fixed_reserved_cents >= 0),
        savings_done          INTEGER NOT NULL DEFAULT 0 CHECK (savings_done IN (0, 1))
      ) STRICT;

      CREATE TABLE plan_versions (
        id               INTEGER PRIMARY KEY,
        savings_percent  INTEGER NOT NULL CHECK (savings_percent BETWEEN 0 AND 100),
        created_at       TEXT    NOT NULL
      ) STRICT;

      -- A single row (id = 1), created here.
      CREATE TABLE settings (
        id          INTEGER PRIMARY KEY CHECK (id = 1),
        start_date  TEXT    CHECK (start_date ${DATE}),
        app_lock    INTEGER NOT NULL DEFAULT 0 CHECK (app_lock IN (0, 1))
      ) STRICT;

      INSERT INTO settings (id) VALUES (1);
    `,
  },
];

/** Applies the pending migrations in order, each in its own transaction. */
export async function migrate(db: Db, migrations: Migration[] = MIGRATIONS): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  const latest = Math.max(0, ...migrations.map((m) => m.version));
  if (current > latest) {
    // Another app's file, or one from a newer version: stop before touching it.
    throw new Error(`Unknown database version ${current}: this app knows up to ${latest}.`);
  }

  const pending = migrations
    .filter((m) => m.version > current)
    .sort((a, b) => a.version - b.version);

  for (const migration of pending) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(migration.sql);
      await db.execAsync(`PRAGMA user_version = ${migration.version}`);
    });
  }
}
