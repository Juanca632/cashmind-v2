/** For a link to something that is not there any more: it says so, and how to leave. */
import { router } from 'expo-router';

import { FormScreen } from './formControls';
import { Button } from '../ui/Button';
import { Empty } from '../ui/Card';
import { ScrollScreen } from '../ui/Screen';
import { closeSheet } from '../ui/Sheet';

interface Props {
  title: string;
  /** What may have happened. */
  detail: string;
}

export function MissingScreen(props: Props) {
  return (
    <ScrollScreen>
      <Empty icon="alert" {...props}>
        <Button title="See my pockets" onPress={() => router.dismissTo('/pockets')} />
      </Empty>
    </ScrollScreen>
  );
}

export function MissingSheet(props: Props) {
  return (
    <FormScreen title="Not found">
      <Empty icon="alert" {...props}>
        <Button title="Go back" onPress={closeSheet} />
      </Empty>
    </FormScreen>
  );
}
