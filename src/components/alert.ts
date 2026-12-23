// Questions and messages above everything: the system alert of iOS. On the web Alert.alert does
// nothing, so ./alert.web.ts draws its own (docs/18-pwa.md).
import { Alert } from 'react-native';

import type { AlertButton } from './alertState';

export function showAlert(title: string, message: string, buttons: readonly AlertButton[]): void {
  Alert.alert(title, message, [...buttons]);
}
