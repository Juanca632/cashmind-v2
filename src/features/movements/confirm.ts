import { Alert } from 'react-native';

interface Question {
  title: string;
  message: string;
  /** The button that accepts, e.g. "Delete". */
  action: string;
  destructive?: boolean;
}

/** Android's native dialog. Resolves to `false` if it is closed in any other way. */
export function confirm({ title, message, action, destructive }: Question): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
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
