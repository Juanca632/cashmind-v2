import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb } from '@/data/useDb';
import { validateOpenings, validateStartDate } from '@/domain/start';
import type { IsoDate } from '@/domain/types';

import {
  DateField,
  FormScreen,
  NotSaved,
  PrimaryButton,
  SecondaryButton,
} from '../shared/formControls';
import { formatDate, today, toLocalDate } from '../shared/today';
import { SetupStep } from '../shared/SetupStep';
import { useFormAction } from '../shared/useFormAction';
import { AppText } from '../ui/AppText';
import { IconTile } from '../ui/Card';
import { confirm } from '../ui/Dialog';
import { haptics } from '../ui/haptics';
import { themed } from '../ui/ThemeProvider';
import { showToast } from '../ui/Toast';
import { OpeningFields, useOpenings } from './OpeningFields';
import { useBegin } from './StartProvider';
import { loadSetup, saveStart, startFromZero, type SetupData } from './startUseCases';

/** R18: the first run. It shows instead of any other screen until there is a start date. */
export function SetupScreen() {
  const db = useDb();
  const [data, setData] = useState<SetupData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [keep, setKeep] = useState(false);

  // Not `useLoaded`: the router sends no focus event to a screen that it opens by redirecting the
  // first route (SDK 58).
  useEffect(() => {
    let active = true;
    loadSetup(db).then(
      (loaded) => active && setData(loaded),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [db]);

  // Shown by the error screen of Expo Router.
  if (error) throw error;
  if (!data) return null;
  if (data.hasData && !keep) {
    return (
      <ExistingData
        onDeleted={async () => setData(await loadSetup(db))}
        onKeep={() => setKeep(true)}
      />
    );
  }
  return <SetupForm data={data} />;
}

/** FR-013: what was recorded before the setup, usually test data. */
function ExistingData({
  onDeleted,
  onKeep,
}: {
  onDeleted: () => Promise<unknown>;
  onKeep: () => void;
}) {
  const db = useDb();
  // The screen changes when the data is gone, so the action never asks to close it.
  const { busy, run } = useFormAction(() => {});

  async function deleteAll(): Promise<boolean> {
    const accepted = await confirm({
      title: 'Delete everything?',
      message:
        'Your movements, pockets, fixed costs and savings % are deleted. This cannot be undone.',
      action: 'Delete everything',
      destructive: true,
    });
    if (accepted) {
      await startFromZero(db);
      haptics.deleted();
      showToast('Everything is deleted. You start from zero.');
      await onDeleted();
    }
    return false;
  }

  return (
    <FirstScreen>
      <IconTile icon="box" tint="income" />
      <AppText variant="title" accessibilityRole="header">
        You already have data
      </AppText>
      <AppText color="textMuted">
        To use the app with your real money, start from zero. If what you recorded is real, keep it.
      </AppText>
      <SecondaryButton title="Start from zero" disabled={busy} onPress={() => run(deleteAll)} />
      <SecondaryButton title="Keep my data" disabled={busy} onPress={onKeep} />
    </FirstScreen>
  );
}

function SetupForm({ data }: { data: SetupData }) {
  const db = useDb();
  const begin = useBegin();
  const [startDate, setStartDate] = useState<IsoDate | null>(null);
  const [wrongDate, setWrongDate] = useState<ReturnType<typeof validateStartDate>>(null);
  const fields = useOpenings(
    null,
    data.pockets.map((pocket) => ({ pocket, amountCents: 0 })),
  );
  const { busy, run } = useFormAction(() => begin(startDate!));

  async function save(): Promise<boolean> {
    const dateProblem = validateStartDate(startDate, today(), data.firstDate);
    const found = validateOpenings(fields.openings, data.pockets);
    setWrongDate(dateProblem);
    fields.setErrors(found);
    if (dateProblem || found || startDate === null) return false;
    await saveStart(db, startDate, fields.openings);
    haptics.saved();
    showToast('Your money is saved. Now, your plan.');
    return true;
  }

  const dateErrors = {
    required: 'Choose a date.',
    future: 'The date cannot be in the future.',
    after_first: `It cannot be later than your first movement, ${data.firstDate && formatDate(data.firstDate)}.`,
  };

  return (
    <FirstScreen>
      <SetupStep step={1} />
      <AppText variant="title" accessibilityRole="header">
        Start with your real money
      </AppText>
      <AppText color="textMuted">
        Choose the day before your last salary, and enter what you had that day before any movement.
        You will record everything since then.
      </AppText>
      <DateField
        label="Start date"
        value={startDate}
        onChange={(date) => {
          setStartDate(date);
          setWrongDate(null);
        }}
        maximumDate={data.firstDate ? toLocalDate(data.firstDate) : new Date()}
        error={wrongDate ? dateErrors[wrongDate] : undefined}
      />
      <OpeningFields fields={fields} />
      {wrongDate || fields.errors ? <NotSaved /> : null}
      <PrimaryButton title="Save and set up my plan" disabled={busy} onPress={() => run(save)} />
    </FirstScreen>
  );
}

/** There is no header here, so the content has to stay out of the clock of the phone. */
function FirstScreen({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const { top } = useSafeAreaInsets();
  return (
    <>
      <FormScreen>
        <View style={{ height: top }} />
        {children}
      </FormScreen>
      <View pointerEvents="none" style={[styles.top, { height: top }]} />
    </>
  );
}

const useStyles = themed((colors) => ({
  top: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.background },
}));
