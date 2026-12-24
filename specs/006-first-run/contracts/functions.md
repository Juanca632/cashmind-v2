# Contracts: F6 · First run

## `src/domain/start.ts`

```ts
export interface OpeningPocket {
  /** `null` = a pocket that will be created. */
  pocketId: number | null;
  name: string;
  /** `null` when the typed text is not a valid amount. */
  amountCents: number | null;
}
export interface Openings {
  /** What is outside the savings pockets. */
  accountCents: number | null;
  pockets: readonly OpeningPocket[];
}

export function validateStartDate(
  date: IsoDate | null,
  today: IsoDate,
  firstDate: IsoDate | null,
): 'required' | 'future' | 'after_first' | null;

export interface OpeningPocketErrors {
  name?: 'required' | 'taken';
  amount?: 'invalid';
}
/** `null` when everything can be saved. `pockets` has one entry per pocket, in order. */
export interface OpeningErrors {
  account?: 'invalid';
  pockets: OpeningPocketErrors[];
}
export function validateOpenings(
  openings: Openings,
  existing: readonly Pocket[],
): OpeningErrors | null;

export function openingTotal(openings: Openings): number;
export function openingDraft(
  pocketId: number | null,
  amountCents: number,
  startDate: IsoDate,
): MovementDraft | null;
export function openingEffect(
  before: readonly Movement[],
  after: Openings,
): { effectCents: number; freeEffectCents: number };
export function firstDate(
  movements: readonly Movement[],
  payments: readonly FixedPayment[],
): IsoDate | null;
```

## Changed in `src/domain/`

```ts
// money.ts: like parseEuros, but '0' is an amount.
export function parseEurosOrZero(text: string): number | null;
// movementRules.ts: MovementErrors.date gains 'before_start'.
export function validateMovement(
  fields: MovementFields,
  today: IsoDate,
  startDate?: IsoDate,
): MovementErrors;
// planRules.ts: FixedCostErrors.nextDate gains 'before_start'.
export function validateFixedCost(fields: FixedCostFields, startDate?: IsoDate): FixedCostErrors;
```

## `src/data/reset.ts`

```ts
/** Every row but the "Fixed costs" pocket and the settings. For a use case with a transaction. */
export function deleteEverything(db: Db): Promise<void>;
```

## `src/features/start/startUseCases.ts`

```ts
export function loadSetup(db: Db): Promise<SetupData>; // has data?, the first date, open pockets
export function startFromZero(db: Db): Promise<void>;
export function saveStart(db: Db, startDate: IsoDate, openings: Openings): Promise<void>;

export function loadOpenings(db: Db): Promise<OpeningsData>;
/** The effect on the balances, and why it cannot be saved. */
export function previewOpenings(db: Db, openings: Openings): Promise<OpeningsPreview>;
export function saveOpenings(db: Db, openings: Openings): Promise<void>;
```
