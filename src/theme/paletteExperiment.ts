// ТИМЧАСОВО, видалити після вибору (гілка theme-experiments): перемикач варіантів палітри.
// The choice is kept in its own small file in the app's documents, not in user.db: no migration,
// and it stays out of backups and «Скинути прогрес». Removing the experiment leaves the file
// behind unread, which is harmless.
import { File, Paths } from 'expo-file-system';

import { PALETTE_IDS, type PaletteId } from './index';
import { paletteChoice } from './useTheme';

/** Shows the palette picker in «Профіль» and reads the saved choice at start. */
export const ENABLE_PALETTE_PICKER = true;

const FILE_NAME = 'palette-experiment.json';

const isPaletteId = (value: unknown): value is PaletteId => PALETTE_IDS.includes(value as PaletteId);

/** Applies the saved palette; a missing or broken file leaves the current one. Never throws. */
export async function restorePalette(): Promise<void> {
  if (!ENABLE_PALETTE_PICKER) return;
  try {
    const file = new File(Paths.document, FILE_NAME);
    if (!file.exists) return;
    const saved: unknown = JSON.parse(await file.text());
    if (isPaletteId(saved)) paletteChoice.setState({ id: saved });
  } catch (error) {
    console.warn(error);
  }
}

/** Switches the palette at once and saves it for the next start. */
export async function choosePalette(id: PaletteId): Promise<void> {
  paletteChoice.setState({ id });
  try {
    const file = new File(Paths.document, FILE_NAME);
    file.create({ overwrite: true });
    await file.write(JSON.stringify(id));
  } catch (error) {
    console.warn(error);
  }
}
