import { authenticateAsync, getEnrolledLevelAsync } from 'expo-local-authentication';

import { askForUnlock, hasPhoneUnlock } from './phoneUnlock';

jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  authenticateAsync: jest.fn(),
  getEnrolledLevelAsync: jest.fn(),
}));
const authenticate = jest.mocked(authenticateAsync);
const level = jest.mocked(getEnrolledLevelAsync);

beforeEach(() => {
  authenticate.mockReset();
  level.mockReset().mockResolvedValue(1);
});

describe('hasPhoneUnlock', () => {
  it.each([
    [0, false],
    // A PIN without a fingerprint also counts.
    [1, true],
    [2, true],
    [3, true],
  ])('level %d: %s', async (value, has) => {
    level.mockResolvedValue(value);
    expect(await hasPhoneUnlock()).toBe(has);
  });

  it('an error does not mean that there is none', async () => {
    level.mockRejectedValue(new Error('no answer'));
    expect(await hasPhoneUnlock()).toBe(true);
  });
});

describe('askForUnlock', () => {
  it('FR-004: accepts the PIN of the phone too', async () => {
    authenticate.mockResolvedValue({ success: true });
    expect(await askForUnlock()).toBe('passed');
    expect(authenticate.mock.calls[0][0]?.disableDeviceFallback).toBeFalsy();
  });

  it.each([
    ['user_cancel', 'cancelled'],
    ['system_cancel', 'cancelled'],
    ['app_cancel', 'cancelled'],
    ['lockout', 'too_many'],
    ['authentication_failed', 'failed'],
    ['unknown', 'failed'],
  ] as const)('%s: %s', async (error, answer) => {
    authenticate.mockResolvedValue({ success: false, error });
    expect(await askForUnlock()).toBe(answer);
  });

  it('the unlock of the phone was removed meanwhile', async () => {
    authenticate.mockResolvedValue({ success: false, error: 'not_enrolled' });
    level.mockResolvedValue(0);
    expect(await askForUnlock()).toBe('no_unlock');
  });

  it('never throws', async () => {
    authenticate.mockRejectedValue(new Error('no activity'));
    expect(await askForUnlock()).toBe('failed');
  });
});
