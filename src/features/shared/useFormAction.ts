import { usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useRef, useState } from 'react';

import { notify } from '../ui/Dialog';
import { useSheetGuard } from '../ui/sheetGuard';

/**
 * Runs one action at a time, prevents leaving while it runs, and calls `onDone` only if it
 * returned true. An error shows a notice and keeps the form open.
 */
export function useFormAction(onDone: () => void): {
  busy: boolean;
  run: (action: () => Promise<boolean>) => void;
} {
  const [phase, setPhase] = useState<'editing' | 'busy' | 'done'>('editing');
  // State only updates on the next render; the ref also stops a very fast second tap.
  const running = useRef(false);
  const guard = useSheetGuard();

  // Leaving in the middle of a save would show the previous screen without the change.
  usePreventRemove(phase === 'busy', () => {});
  // Closing waits for the render that allows leaving again.
  useEffect(() => {
    if (phase === 'done') onDone();
  }, [phase, onDone]);

  async function runAction(action: () => Promise<boolean>) {
    if (running.current) return;
    running.current = true;
    guard?.setBusy(true);
    setPhase('busy');
    let completed = false;
    try {
      completed = await action();
    } catch {
      notify('It was not saved', 'Nothing has changed. Try again.');
    }
    if (!completed) running.current = false;
    guard?.setBusy(false);
    // Nothing is left to save, so the sheet closes without asking.
    if (completed) guard?.setDirty(false);
    setPhase(completed ? 'done' : 'editing');
  }

  return { busy: phase !== 'editing', run: (action) => void runAction(action) };
}
