import { OpeningScreen } from '@/features/start/OpeningScreen';
import { closeSheet } from '@/features/ui/Sheet';

export default function Opening() {
  return <OpeningScreen onDone={closeSheet} />;
}
