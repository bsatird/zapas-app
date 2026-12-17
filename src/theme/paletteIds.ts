// Ids of the colour palettes the user picks from in «Профіль» (docs/07-palettes.md). No React
// Native here: src/db and src/backup check a stored id against this list. Names live in
// src/i18n/uk.ts (uk.palettes); colours in ./index.ts.

export const PALETTE_IDS = ['mint', 'sea', 'clay', 'graphite', 'forest', 'violet'] as const;
export type PaletteId = (typeof PALETTE_IDS)[number];

/** The palette of a new install, of the splash screen (app.json) and of anything unknown. */
export const DEFAULT_PALETTE: PaletteId = 'mint';

export const isPaletteId = (value: unknown): value is PaletteId => PALETTE_IDS.includes(value as PaletteId);
