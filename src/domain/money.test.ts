/**
 * @jest-environment node
 */
import { countFrame, centsToInput, formatEuros, parseEuros, parseEurosOrZero } from './money';

// Small seeded generator (mulberry32) so a failing property run can be reproduced.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MINUS = '\u2212';

describe('parseEuros', () => {
  it('R1: a comma or a dot is the decimal separator: 12,50 and 12.50 are 1,250 cents', () => {
    expect(parseEuros('12,50')).toBe(1250);
    expect(parseEuros('12.50')).toBe(1250);
  });

  it('R1: a whole number of euros: 12 is 1,200 cents; 1970 is 197,000 cents', () => {
    expect(parseEuros('12')).toBe(1200);
    expect(parseEuros('1970')).toBe(197000);
  });

  it('R1: one decimal is tenths: 0,5 and 12.5', () => {
    expect(parseEuros('0,5')).toBe(50);
    expect(parseEuros('12.5')).toBe(1250);
  });

  it('R1: 5 cents: 0,05 and 0.05 are 5 cents', () => {
    expect(parseEuros('0,05')).toBe(5);
    expect(parseEuros('0.05')).toBe(5);
  });

  it('R1: no floating point error: 0,29 is 29 cents and 1.15 is 115 cents', () => {
    expect(parseEuros('0,29')).toBe(29);
    expect(parseEuros('1.15')).toBe(115);
    expect(parseEuros('4,35')).toBe(435);
  });

  it('R1: spaces around the amount are ignored', () => {
    expect(parseEuros('  12,50 ')).toBe(1250);
    expect(parseEuros(' 30 ')).toBe(3000);
  });

  it('R1: millions without separators', () => {
    expect(parseEuros('1000000')).toBe(100000000);
    expect(parseEuros('1234567,89')).toBe(123456789);
  });

  it('R1: the largest amount whose cents are a safe integer is accepted', () => {
    expect(parseEuros('90071992547409,91')).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('R1: more than a safe integer of cents is null', () => {
    expect(parseEuros('90071992547409,92')).toBeNull();
    expect(parseEuros('99999999999999999')).toBeNull();
    expect(parseEuros('1' + '0'.repeat(40))).toBeNull();
  });

  it('R1: an empty text or only spaces is null', () => {
    expect(parseEuros('')).toBeNull();
    expect(parseEuros('   ')).toBeNull();
  });

  it('R1: zero is null: 0, 0,00 and 0.0', () => {
    expect(parseEuros('0')).toBeNull();
    expect(parseEuros('0,00')).toBeNull();
    expect(parseEuros('0.0')).toBeNull();
  });

  it('R1: negative amounts are null', () => {
    expect(parseEuros('-5')).toBeNull();
    expect(parseEuros('-0,50')).toBeNull();
    expect(parseEuros(`${MINUS}5`)).toBeNull();
  });

  it('R1: three decimals are null, so 1,970 is not 1970 euros', () => {
    expect(parseEuros('1,970')).toBeNull();
    expect(parseEuros('1.970')).toBeNull();
    expect(parseEuros('12,345')).toBeNull();
    expect(parseEuros('0,001')).toBeNull();
  });

  it('R1: two separators are null', () => {
    expect(parseEuros('1,234.56')).toBeNull();
    expect(parseEuros('1.234,56')).toBeNull();
    expect(parseEuros('1,2,3')).toBeNull();
    expect(parseEuros('1..5')).toBeNull();
  });

  it('R1: letters and symbols are null', () => {
    expect(parseEuros('abc')).toBeNull();
    expect(parseEuros('12a')).toBeNull();
    expect(parseEuros('12 €')).toBeNull();
    expect(parseEuros('€12')).toBeNull();
    expect(parseEuros(',')).toBeNull();
  });

  it('R1: scientific notation is null: 1e3', () => {
    expect(parseEuros('1e3')).toBeNull();
    expect(parseEuros('1E3')).toBeNull();
  });

  it('R1: a space inside the amount is null', () => {
    expect(parseEuros('1 000')).toBeNull();
  });

  // Decided on 2026-12-19: the missing side counts as zero, because the meaning is clear.
  it('a trailing separator, 12. and 12, , is read as a whole number', () => {
    expect(parseEuros('12.')).toBe(1200);
    expect(parseEuros('12,')).toBe(1200);
  });

  it('a leading separator, .5 and ,5, is read as tenths of a euro', () => {
    expect(parseEuros('.5')).toBe(50);
    expect(parseEuros(',5')).toBe(50);
  });
});

describe('formatEuros', () => {
  it('R1: 197000 cents show as 1,970 €', () => {
    expect(formatEuros(197000)).toBe('1,970 €');
  });

  it('R1: balance 0 € shows as 0 €, without decimals', () => {
    expect(formatEuros(0)).toBe('0 €');
  });

  it('R1: salary 2,000 € shows as 2,000 €', () => {
    expect(formatEuros(200000)).toBe('2,000 €');
  });

  it('R1: expense 30 € shows as 30 €', () => {
    expect(formatEuros(3000)).toBe('30 €');
  });

  it('contract: decimals appear only when not a whole number of euros: 1250 is 12.50 €', () => {
    expect(formatEuros(1250)).toBe('12.50 €');
    expect(formatEuros(1005)).toBe('10.05 €');
    expect(formatEuros(197050)).toBe('1,970.50 €');
  });

  it('contract: 5 cents show as 0.05 €', () => {
    expect(formatEuros(5)).toBe('0.05 €');
  });

  it('contract: thousands separator is a comma, also for millions', () => {
    expect(formatEuros(99900)).toBe('999 €');
    expect(formatEuros(100000)).toBe('1,000 €');
    expect(formatEuros(100000000)).toBe('1,000,000 €');
    expect(formatEuros(123456789)).toBe('1,234,567.89 €');
  });

  it('contract: negative amounts start with the minus sign U+2212: -1000 is −10 €', () => {
    expect(formatEuros(-1000)).toBe(`${MINUS}10 €`);
    expect(formatEuros(-5)).toBe(`${MINUS}0.05 €`);
    expect(formatEuros(-197050)).toBe(`${MINUS}1,970.50 €`);
    expect(formatEuros(-100000000)).toBe(`${MINUS}1,000,000 €`);
  });

  it('contract: the space before € is a normal space (U+0020)', () => {
    expect(formatEuros(1250)).toMatch(/^[0-9.,]+ €$/);
    expect(formatEuros(1250).charCodeAt(formatEuros(1250).length - 2)).toBe(0x20);
  });

  it('R27: with sign, 3500 cents show as +35 €', () => {
    expect(formatEuros(3500, { sign: true })).toBe('+35 €');
  });

  it('R27: with sign, a negative amount keeps the minus sign: −35 €', () => {
    expect(formatEuros(-3500, { sign: true })).toBe(`${MINUS}35 €`);
  });

  it('contract: with sign, 0 has no sign', () => {
    expect(formatEuros(0, { sign: true })).toBe('0 €');
  });

  it('contract: with sign, decimals and thousands still show: +1,970.50 €', () => {
    expect(formatEuros(197050, { sign: true })).toBe('+1,970.50 €');
  });

  it('contract: without the sign option a positive amount has no plus', () => {
    expect(formatEuros(3500, {})).toBe('35 €');
    expect(formatEuros(3500, { sign: false })).toBe('35 €');
  });
});

describe('round trip', () => {
  it('property: formatting a positive amount, removing the thousands commas and the euro sign, then parsing gives the same cents', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rand = mulberry32(seed);
      for (let i = 0; i < 20; i++) {
        // Mix of magnitudes: cents, euros, thousands, millions, very large.
        const digits = 1 + Math.floor(rand() * 13);
        const cents = 1 + Math.floor(rand() * 10 ** digits);
        const text = formatEuros(cents).replace(/,/g, '').replace(' €', '');
        const parsed = parseEuros(text);
        if (parsed !== cents) {
          throw new Error(
            `seed ${seed}: cents ${cents} formatted/stripped as "${text}" parsed as ${parsed}`,
          );
        }
      }
    }
  });

  it('R1: round trip on the rule example: 197000 → 1970 → 197000', () => {
    expect(parseEuros(formatEuros(197000).replace(/,/g, '').replace(' €', ''))).toBe(197000);
  });
});

describe('centsToInput', () => {
  it.each([
    [1250, '12.50'],
    [3000, '30'],
    [5, '0.05'],
    [123456789, '1234567.89'],
  ])('%i cents → %s, and back', (cents, text) => {
    expect(centsToInput(cents)).toBe(text);
    expect(parseEuros(text)).toBe(cents);
  });
});

describe('parseEurosOrZero', () => {
  it('R18: 0 is an amount, however it is written', () => {
    for (const text of ['0', '0.00', '0,0', ' 0 ', '00']) expect(parseEurosOrZero(text)).toBe(0);
  });

  it('a text without digits is not an amount', () => {
    for (const text of ['', ' ', '.', ',']) expect(parseEurosOrZero(text)).toBeNull();
  });

  it('reads and refuses the rest like parseEuros', () => {
    expect(parseEurosOrZero('12,50')).toBe(1250);
    for (const text of ['-5', '1,970', '12.345', 'abc', '99999999999999999']) {
      expect(parseEurosOrZero(text)).toBeNull();
      expect(parseEuros(text)).toBeNull();
    }
  });
});

describe('countFrame', () => {
  it('goes in whole euros, also below zero, and ends in the exact amount', () => {
    expect(countFrame(10000, -10000, 0)).toBe(10000);
    expect(countFrame(10000, -10000, 0.5)).toBe(-7500);
    expect(countFrame(10000, -10050, 1)).toBe(-10050);
  });
});
