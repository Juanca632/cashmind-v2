import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useDb } from '@/data/useDb';
import { validateOpenings } from '@/domain/start';

import { colors } from '../colors';
import { useLoaded } from '../cycle/useLoaded';
import { problemText } from '../savings/problemText';
import { confirm } from '../shared/confirm';
import { FormScreen, NotSaved, PrimaryButton } from '../shared/formControls';
import { effectText } from '../shared/preview';
import { formatDate } from '../shared/today';
import { useFormAction } from '../shared/useFormAction';
import { OpeningFields, useOpenings } from './OpeningFields';
import { loadOpenings, previewOpenings, saveOpenings, type OpeningsData } from './startUseCases';

/** FR-008: corrects the opening balances, or adds a pocket that I forgot. */
export function OpeningScreen({ onDone }: { onDone: () => void }) {
  const { data } = useLoaded(loadOpenings);
  return data ? <OpeningForm data={data} onDone={onDone} /> : null;
}

function OpeningForm({ data, onDone }: { data: OpeningsData; onDone: () => void }) {
  const db = useDb();
  const { busy, run } = useFormAction(onDone);
  const fields = useOpenings(data.accountCents, data.pockets);
  const [problems, setProblems] = useState<Map<number, string>>(new Map());

  async function save(): Promise<boolean> {
    const pockets = data.pockets.map(({ pocket }) => pocket);
    const found = validateOpenings(fields.openings, pockets);
    fields.setErrors(found);
    setProblems(new Map());
    if (found) return false;

    const preview = await previewOpenings(db, fields.openings);
    if (preview.problems.size > 0) {
      const names = new Map(pockets.map(({ id, name }) => [id, name]));
      setProblems(
        new Map(
          [...preview.problems].map(([id, problem]) => [id, problemText(problem, null, names)]),
        ),
      );
      return false;
    }
    if (preview.effectCents !== 0 || preview.freeEffectCents !== 0) {
      const accepted = await confirm({
        title: 'Change your opening balances?',
        message: `${effectText({ ...preview, previousCycle: false, deletesCycle: false })} Continue?`,
        action: 'Continue',
      });
      if (!accepted) return false;
    }
    await saveOpenings(db, fields.openings);
    return true;
  }

  return (
    <FormScreen>
      <Text style={styles.text}>
        What you had on {formatDate(data.startDate)}, before the movements of that day. It is not
        income, and it does not count as saved this cycle.
      </Text>
      <OpeningFields fields={fields} problems={problems} />
      {fields.errors || problems.size > 0 ? <NotSaved /> : null}
      <PrimaryButton title="Save" disabled={busy} onPress={() => run(save)} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 16, color: colors.text },
});
