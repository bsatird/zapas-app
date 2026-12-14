// The phone side of a backup: a file through the share sheet out, the document picker in.
// Both work in Expo Go (checked against the SDK 58 documentation).
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { BackupFiles } from '../profile/model';

export const backupFiles: BackupFiles = {
  async share(name, text) {
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    await file.write(text);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
  },

  async pick() {
    const picked = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
    if (picked.canceled) return null;
    const copy = new File(picked.assets[0].uri);
    const text = await copy.text();
    copy.delete();
    return text;
  },
};
