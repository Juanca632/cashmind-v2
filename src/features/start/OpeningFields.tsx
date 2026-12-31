import { useState } from 'react';

import { centsToInput, formatEuros, parseEurosOrZero } from '@/domain/money';
import { openingTotal, type OpeningErrors, type Openings } from '@/domain/start';
import type { Pocket } from '@/domain/types';

import { DestructiveButton, SecondaryButton, TextField } from '../shared/formControls';
import { without } from '../shared/without';
import { AppText } from '../ui/AppText';
import { Card, SectionTitle } from '../ui/Card';
import { useMarkDirty } from '../ui/sheetGuard';
import { themed } from '../ui/ThemeProvider';

interface Row {
  key: number;
  /** `null` = a pocket that will be created. */
  pocket: Pocket | null;
  name: string;
  amount: string;
}

/** `null` when no error is left. */
function leftOf(errors: OpeningErrors): OpeningErrors | null {
  const wrong = errors.account || errors.pockets.some((pocket) => pocket.name || pocket.amount);
  return wrong ? errors : null;
}

/** What is typed in the fields, and what it means. */
export function useOpenings(
  accountCents: number | null,
  pockets: { pocket: Pocket; amountCents: number }[],
) {
  const [account, setAccount] = useState(accountCents === null ? '' : centsToInput(accountCents));
  const [rows, setRows] = useState<Row[]>(() =>
    pockets.map(({ pocket, amountCents }, key) => ({
      key,
      pocket,
      name: pocket.name,
      amount: centsToInput(amountCents),
    })),
  );
  const [nextKey, setNextKey] = useState(pockets.length);
  const [errors, setErrors] = useState<OpeningErrors | null>(null);

  const openings: Openings = {
    accountCents: parseEurosOrZero(account),
    pockets: rows.map(({ pocket, name, amount }) => ({
      pocketId: pocket?.id ?? null,
      name,
      amountCents: parseEurosOrZero(amount),
    })),
  };
  return {
    openings,
    account,
    setAccount(text: string) {
      setAccount(text);
      setErrors(errors && leftOf(without(errors, 'account')));
    },
    rows,
    errors,
    setErrors,
    addRow() {
      setRows([...rows, { key: nextKey, pocket: null, name: '', amount: '' }]);
      setNextKey(nextKey + 1);
    },
    changeRow(key: number, change: Partial<Pick<Row, 'name' | 'amount'>>) {
      setRows(rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
      const index = rows.findIndex((row) => row.key === key);
      const field = change.name === undefined ? 'amount' : 'name';
      const pockets = errors?.pockets.map((wrong, i) =>
        i === index ? without(wrong, field) : wrong,
      );
      setErrors(errors && pockets ? leftOf({ ...errors, pockets }) : null);
    },
    removeRow(key: number) {
      setRows(rows.filter((row) => row.key !== key));
      // They go by position, and the next pockets have just moved.
      setErrors(null);
    },
  };
}

interface Props {
  fields: ReturnType<typeof useOpenings>;
  /** Why the amount of a pocket cannot be saved, by pocket. */
  problems?: ReadonlyMap<number, string>;
}

const AMOUNT_ERROR = 'Enter an amount, 0 or more, with at most 2 decimals.';
const NAME_ERRORS = {
  required: 'Enter a name.',
  taken: 'You already have an open pocket with this name.',
};

/** R18: what I had in the account and in each savings pocket. */
export function OpeningFields({ fields, problems }: Props) {
  const { openings, account, setAccount, rows, errors, addRow, changeRow, removeRow } = fields;
  const styles = useStyles();
  const markDirty = useMarkDirty();
  return (
    <>
      <TextField
        label="In your account, without your savings (€)"
        accessibilityLabel="Account"
        value={account}
        onChangeText={setAccount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        error={errors?.account && AMOUNT_ERROR}
      />
      <SectionTitle title="Savings you already had" />
      {rows.length === 0 ? (
        <AppText color="textMuted">Add a pocket for each place where you keep savings.</AppText>
      ) : null}
      {rows.map(({ key, pocket, name, amount }, index) => {
        const wrong = errors?.pockets[index];
        const amountError = wrong?.amount
          ? AMOUNT_ERROR
          : pocket
            ? problems?.get(pocket.id)
            : undefined;
        const amountField = {
          value: amount,
          onChangeText: (text: string) => changeRow(key, { amount: text }),
          keyboardType: 'decimal-pad',
          placeholder: '0.00',
          error: amountError,
        } as const;
        if (pocket) {
          const closed = pocket.closedAt !== null;
          return (
            <TextField
              key={key}
              label={closed ? `In ${name} (€), closed` : `In ${name} (€)`}
              accessibilityLabel={name}
              editable={!closed}
              {...amountField}
            />
          );
        }
        return (
          <Card key={key}>
            <TextField
              label="Pocket"
              accessibilityLabel={`Name of pocket ${index + 1}`}
              value={name}
              onChangeText={(text) => changeRow(key, { name: text })}
              placeholder="Livret A, Travel…"
              autoFocus
              error={wrong?.name && NAME_ERRORS[wrong.name]}
            />
            <TextField
              label="It had (€)"
              accessibilityLabel={`Amount of pocket ${index + 1}`}
              {...amountField}
            />
            <DestructiveButton
              title="Remove pocket"
              onPress={() => {
                markDirty();
                removeRow(key);
              }}
            />
          </Card>
        );
      })}
      <SecondaryButton
        title="Add savings pocket"
        onPress={() => {
          markDirty();
          addRow();
        }}
      />
      <AppText variant="heading" style={styles.total}>
        Total: {formatEuros(openingTotal(openings))}
      </AppText>
    </>
  );
}

const useStyles = themed(() => ({ total: { textAlign: 'center' } }));
