import { useState } from 'react';

import { useDb } from '@/data/useDb';
import type { Pocket } from '@/domain/types';

import { FormScreen, PrimaryButton, TextField } from '../shared/formControls';
import { useFormAction } from '../shared/useFormAction';
import { haptics } from '../ui/haptics';
import { showToast } from '../ui/Toast';
import { changePocketName, createPocket, type NameProblem } from './savingsUseCases';

const ERRORS: Record<NameProblem, string> = {
  required: 'Enter a name.',
  taken: 'You already have an open pocket with this name.',
};

interface Props {
  /** The pocket to rename; without it, the form creates a new one. */
  pocket?: Pocket;
  /** Called after saving. */
  onDone: () => void;
}

export function PocketForm({ pocket, onDone }: Props) {
  const db = useDb();
  const { busy, run } = useFormAction(onDone);
  const [name, setName] = useState(pocket?.name ?? '');
  const [problem, setProblem] = useState<NameProblem | null>(null);

  async function save(): Promise<boolean> {
    const found = pocket
      ? await changePocketName(db, pocket.id, name)
      : await createPocket(db, name);
    setProblem(found);
    if (found) return false;
    haptics.saved();
    const saved = name.trim();
    showToast(pocket ? `Now it is called ${saved}.` : `${saved} created. Now move money to it.`);
    return true;
  }

  return (
    <FormScreen title={pocket ? `Rename ${pocket.name}` : 'New savings pocket'}>
      <TextField
        label="Name"
        value={name}
        onChangeText={(text) => {
          setName(text);
          setProblem(null);
        }}
        placeholder="Livret A, Travel…"
        autoFocus
        error={problem ? ERRORS[problem] : undefined}
      />
      <PrimaryButton
        title={pocket ? 'Save' : 'Create pocket'}
        disabled={busy}
        onPress={() => run(save)}
      />
    </FormScreen>
  );
}
