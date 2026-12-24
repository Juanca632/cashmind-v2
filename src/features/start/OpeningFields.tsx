import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { centsToInput, formatEuros, parseEurosOrZero } from '@/domain/money';
import { openingTotal, type OpeningErrors, type Openings } from '@/domain/start';
import type { Pocket } from '@/domain/types';

import { colors } from '../colors';
import { DestructiveButton, SecondaryButton, TextField } from '../shared/formControls';

interface Row {
  key: number;
  /** `null` = a pocket that will be created. */
  pocket: Pocket | null;
  name: string;
  amount: string;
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
    setAccount,
    rows,
    errors,
    setErrors,
    addRow() {
      setRows([...rows, { key: nextKey, pocket: null, name: '', amount: '' }]);
      setNextKey(nextKey + 1);
    },
    changeRow(key: number, change: Partial<Pick<Row, 'name' | 'amount'>>) {
      setRows(rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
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
  return (
    <>
      <TextField
        label="In your account, without your savings (€)"
        accessibilityLabel="Account"
        large
        value={account}
        onChangeText={setAccount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        error={errors?.account && AMOUNT_ERROR}
      />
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
          <View key={key} style={styles.pocket}>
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
            <DestructiveButton title="Remove pocket" onPress={() => removeRow(key)} />
          </View>
        );
      })}
      <SecondaryButton title="Add savings pocket" onPress={addRow} />
      <Text style={styles.total}>Total: {formatEuros(openingTotal(openings))}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  pocket: {
    gap: 12,
    padding: 16,
    paddingBottom: 0,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  total: { fontSize: 20, fontWeight: '600', textAlign: 'center', color: colors.text },
});
