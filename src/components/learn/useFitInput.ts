// A typed word longer than its field scrolls inside it on iOS. The web makes it smaller (./useFitInput.web.ts).
import type { TextInput } from 'react-native';

export function useFitInput(_text: string): React.Ref<React.ComponentRef<typeof TextInput>> | undefined {
  return undefined;
}
