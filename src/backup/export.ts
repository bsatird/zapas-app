// Writes all of the user's data to a backup file and hands it to the device.
import type { UserDataRepo } from '../db/types';
import type { BackupFiles } from '../profile/model';
import { backupFileName, serializeBackup } from './format';

export type ExportDeps = {
  userData: UserDataRepo;
  files: BackupFiles;
  schemaVersion: number;
  contentVersion: string;
  now: () => Date;
};

export async function exportBackup({ userData, files, schemaVersion, contentVersion, now }: ExportDeps) {
  const at = now();
  const text = serializeBackup(await userData.read(), { schemaVersion, contentVersion, exportedAt: at.toISOString() });
  await files.share(backupFileName(at), text);
}
