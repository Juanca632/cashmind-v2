import { usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

/**
 * Runs one action at a time, prevents leaving while it runs, and calls `onDone` only if it
 * returned true. An error shows an alert and keeps the form open.
 */
export function useFormAction(onDone: () => void): {
  busy: boolean;
  run: (action: () => Promise<boolean>) => void;
} {
  const [phase, setPhase] = useState<'editing' | 'busy' | 'done'>('editing');
  // State only updates on the next render; the ref also stops a very fast second tap.
  const running = useRef(false);

  // Leaving in the middle of a save would show the previous screen without the change.
  usePreventRemove(phase === 'busy', () => {});
  // Closing waits for the render that allows leaving again.
  useEffect(() => {
    if (phase === 'done') onDone();
  }, [phase, onDone]);

  async function runAction(action: () => Promise<boolean>) {
    if (running.current) return;
    running.current = true;
    setPhase('busy');
    let completed = false;
    try {
      completed = await action();
    } catch {
      Alert.alert('Something went wrong', 'Nothing was changed. Please try again.');
    }
    if (!completed) running.current = false;
    setPhase(completed ? 'done' : 'editing');
  }

  return { busy: phase !== 'editing', run: (action) => void runAction(action) };
}
