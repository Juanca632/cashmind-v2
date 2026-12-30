import { act, renderHook } from '@testing-library/react-native';

import { countFrame, useCount } from './useCount';

// Reanimated, which this file imports, needs its native side.
jest.mock('../ui/motion', () => ({ MOTION: { count: 450 } }));
let mockStill = false;
jest.mock('../ui/reducedMotion', () => ({ useReducedMotion: () => mockStill }));

beforeEach(() => {
  mockStill = false;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const count = (cents: number) =>
  renderHook((props: { cents: number }) => useCount(props.cents), { initialProps: { cents } });

describe('the count of "can spend"', () => {
  it('shows the first amount at once', async () => {
    const { result } = await count(69000);
    expect(result.current).toBe(69000);
    await wait(1000);
    expect(result.current).toBe(69000);
  });

  it('goes to a new amount in whole euros, and ends in the exact one', async () => {
    const { result, rerender } = await count(69000);
    await rerender({ cents: 60050 });
    await wait(100);
    expect(result.current).toBeLessThan(69000);
    expect(result.current).toBeGreaterThan(60050);
    expect(result.current % 100).toBe(0);
    await wait(450);
    expect(result.current).toBe(60050);
  });

  it('goes on from what is on the screen if the amount changes again', async () => {
    const { result, rerender } = await count(0);
    await rerender({ cents: 100000 });
    await wait(100);
    const middle = result.current;
    await rerender({ cents: 200000 });
    expect(result.current).toBe(middle);
    await wait(500);
    expect(result.current).toBe(200000);
  });

  it('does not count with the animations removed', async () => {
    mockStill = true;
    const { result, rerender } = await count(69000);
    await rerender({ cents: 60050 });
    expect(result.current).toBe(60050);
  });

  it('also goes below zero', () => {
    expect(countFrame(10000, -10000, 0)).toBe(10000);
    expect(countFrame(10000, -10000, 0.5)).toBe(-7500);
    expect(countFrame(10000, -10050, 1)).toBe(-10050);
  });
});
