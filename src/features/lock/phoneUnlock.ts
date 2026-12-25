/** The phone's own unlock: fingerprint, face, or its PIN, pattern or password (R25). */
import {
  authenticateAsync,
  cancelAuthenticate,
  getEnrolledLevelAsync,
  SecurityLevel,
} from 'expo-local-authentication';

export type UnlockAnswer = 'passed' | 'cancelled' | 'too_many' | 'no_unlock' | 'failed';

/** What to say about an answer. Nothing if I cancelled. */
export const UNLOCK_PROBLEMS: Partial<Record<UnlockAnswer, string>> = {
  too_many: 'Too many attempts. Try again in a moment.',
  failed: 'It did not work. Please try again.',
};

/**
 * Whether the phone has an unlock, a PIN alone included. `true` if the phone cannot say: an error
 * must not open the app.
 */
export async function hasPhoneUnlock(): Promise<boolean> {
  try {
    return (await getEnrolledLevelAsync()) !== SecurityLevel.NONE;
  } catch {
    return true;
  }
}

/** Shows the phone's question. Never throws. */
export async function askForUnlock(): Promise<UnlockAnswer> {
  try {
    const result = await authenticateAsync({ promptMessage: 'Unlock CashMind' });
    if (result.success) return 'passed';
    switch (result.error) {
      case 'user_cancel':
      case 'system_cancel':
      case 'app_cancel':
        return 'cancelled';
      case 'lockout':
        return 'too_many';
      default:
        return (await hasPhoneUnlock()) ? 'failed' : 'no_unlock';
    }
  } catch {
    return 'failed';
  }
}

/** Forgets a question that was never answered, so that the phone accepts another one. */
export async function dropQuestion(): Promise<void> {
  try {
    await cancelAuthenticate();
  } catch {
    // Only Android has it, and only Android needs it.
  }
}
