import { View } from 'react-native';

import { formatEuros } from '@/domain/money';
import type { QuickMove } from '@/domain/savings';

import { AppText } from '../ui/AppText';
import { haptics } from '../ui/haptics';
import { useMarkDirty } from '../ui/sheetGuard';
import { themed } from '../ui/ThemeProvider';
import { Touchable } from '../ui/Touchable';

const TITLES: Record<QuickMove['type'], string> = {
  goal: 'What is left to save: ',
  all: 'Everything: ',
  round: '',
};

interface Props {
  moves: readonly QuickMove[];
  selectedCents: number | null;
  onSelect: (amountCents: number) => void;
}

/** Amounts that I write with one tap. */
export function QuickAmounts({ moves, selectedCents, onSelect }: Props) {
  const styles = useStyles();
  const markDirty = useMarkDirty();
  if (moves.length === 0) return null;
  return (
    <View style={styles.options}>
      {moves.map(({ type, amountCents }) => {
        const selected = amountCents === selectedCents;
        return (
          <Touchable
            key={type + amountCents}
            accessibilityState={{ selected }}
            style={[styles.option, selected && styles.selected]}
            onPress={() => {
              haptics.chosen();
              markDirty();
              onSelect(amountCents);
            }}
          >
            <AppText variant="label" color={selected ? 'onPrimary' : 'text'}>
              {TITLES[type]}
              {formatEuros(amountCents)}
            </AppText>
          </Touchable>
        );
      })}
    </View>
  );
}

const useStyles = themed((colors) => ({
  options: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  option: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 22,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.primary },
}));
