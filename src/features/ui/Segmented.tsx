import { View } from 'react-native';

import { AppText } from './AppText';
import { haptics } from './haptics';
import { themed } from './ThemeProvider';
import { Touchable } from './Touchable';

interface Props<T extends string> {
  /** What is being chosen, for screen readers. */
  label: string;
  options: readonly T[];
  labels: Record<T, string>;
  selected: T;
  onSelect: (option: T) => void;
}

/** Two to four short options, all in sight. */
export function Segmented<T extends string>({
  label,
  options,
  labels,
  selected,
  onSelect,
}: Props<T>) {
  const styles = useStyles();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.group}>
      {options.map((option) => {
        const checked = option === selected;
        return (
          <Touchable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked }}
            style={[styles.option, checked && styles.checked]}
            onPress={() => {
              if (checked) return;
              haptics.chosen();
              onSelect(option);
            }}
          >
            <AppText
              variant="label"
              color={checked ? 'primary' : 'textMuted'}
              style={styles.centred}
            >
              {labels[option]}
            </AppText>
          </Touchable>
        );
      })}
    </View>
  );
}

const useStyles = themed((colors) => ({
  group: {
    flexDirection: 'row',
    // With large text, an option goes to the next line instead of breaking its word.
    flexWrap: 'wrap',
    gap: 4,
    padding: 4,
    borderRadius: 16,
    backgroundColor: colors.segments,
  },
  option: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: 12,
  },
  checked: { backgroundColor: colors.segmentOn },
  centred: { textAlign: 'center' },
}));
