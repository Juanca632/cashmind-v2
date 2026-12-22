import { Alert } from 'react-native';

interface Question {
  title: string;
  message: string;
  /** The button that accepts, e.g. "Delete". */
  action: string;
  /** The button that changes nothing; "Cancel" by default. */
  dismiss?: string;
  destructive?: boolean;
}

/** Android's native dialog. Resolves to `false` if it is closed in any other way. */
export function confirm({
  title,
  message,
  action,
  dismiss = 'Cancel',
  destructive,
}: Question): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: dismiss, style: 'cancel', onPress: () => resolve(false) },
        {
          text: action,
          style: destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
