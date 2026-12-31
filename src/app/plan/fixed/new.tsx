import { FixedCostForm } from '@/features/plan/FixedCostForm';
import { closeSheet } from '@/features/ui/Sheet';

export default function NewFixedCost() {
  return <FixedCostForm onDone={closeSheet} />;
}
