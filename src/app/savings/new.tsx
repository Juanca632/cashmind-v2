import { PocketForm } from '@/features/savings/PocketForm';
import { closeSheet } from '@/features/ui/Sheet';

export default function NewPocket() {
  return <PocketForm onDone={closeSheet} />;
}
