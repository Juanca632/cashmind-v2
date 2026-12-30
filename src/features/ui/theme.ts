/** The design in numbers and colors: see `docs/design.md`. Screens never write a color themselves. */

export const LIGHT = {
  background: '#F3F4F6',
  card: '#FFFFFF',
  text: '#111318',
  textMuted: '#5F6673',
  line: '#E4E7EB',
  fieldLine: '#8A929E',
  /** Filled buttons; `onPrimary` reads on top of it. */
  primary: '#065F52',
  onPrimary: '#FFFFFF',
  /** The empty part of a progress bar, and the outline of a secondary button. */
  track: '#D3E3DE',
  /** A group of options, and the chosen one, which stands out from it. */
  segments: '#E4E7EB',
  segmentOn: '#FFFFFF',
  // Each tint is the soft background on which its color reads.
  expense: '#9A3412',
  expenseTint: '#FDEBDD',
  income: '#1D4ED8',
  incomeTint: '#DBE7FE',
  savings: '#065F46',
  savingsTint: '#D9F2E6',
  budget: '#854D0E',
  budgetTint: '#FBF0D0',
  danger: '#C92A2A',
  dangerTint: '#FCE8E6',
  toast: '#1A1F22',
  onToast: '#FFFFFF',
};

export type Colors = typeof LIGHT;

export const DARK: Colors = {
  background: '#0E1113',
  card: '#1A1F22',
  text: '#F1F3F5',
  textMuted: '#9AA3AE',
  line: '#2A3135',
  fieldLine: '#6B7580',
  primary: '#5FD4BC',
  onPrimary: '#06231E',
  track: '#24443D',
  segments: '#1A1F22',
  segmentOn: '#2F383D',
  expense: '#FDBA8C',
  expenseTint: '#3A2418',
  income: '#93B4FD',
  incomeTint: '#15223F',
  savings: '#6EE7B7',
  savingsTint: '#11342A',
  budget: '#F2C65C',
  budgetTint: '#362A10',
  danger: '#FF8A80',
  dangerTint: '#3D1C1A',
  toast: '#F1F3F5',
  onToast: '#111318',
};

/** The same in both themes: white text reads on all of them. */
export const FIXED = {
  hero: 'linear-gradient(145deg, #065F52 0%, #08705E 60%, #0A7A66 100%)',
  heroOver: 'linear-gradient(145deg, #8F1D16 0%, #B42318 60%, #C4320A 100%)',
  onHero: '#FFFFFF',
  onHeroMuted: '#DFF7EF',
  heroPill: 'rgba(0, 0, 0, 0.2)',
  dangerFill: '#C92A2A',
  scrim: 'rgba(0, 0, 0, 0.45)',
};

/** What a tinted icon or note is about. */
export type Tint = 'expense' | 'income' | 'savings' | 'budget' | 'danger';

/** Each weight of Manrope is its own family: use these instead of `fontWeight`. */
export const FONT = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semiBold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
};

export const RADIUS = { hero: 28, sheet: 28, card: 20, field: 16, full: 999 };

/** The smallest side of anything that can be tapped. */
export const TOUCH = 48;

/** Side margin of every screen, and the gap between its blocks. */
export const SPACE = { screen: 16, block: 12, section: 20 };

export const HERO_SHADOW = '0 6px 24px rgba(6, 50, 44, 0.18)';
