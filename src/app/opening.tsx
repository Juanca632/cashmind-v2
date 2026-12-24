import { router } from 'expo-router';

import { OpeningScreen } from '@/features/start/OpeningScreen';

/** Back to the list that opened it; to the first screen when the form is the first one. */
const closeForm = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function Opening() {
  return <OpeningScreen onDone={closeForm} />;
}
