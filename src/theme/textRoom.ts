import type { typography } from '.';

/** Room for letters that reach out of their line. Only the web needs it (./textRoom.web.ts). */
export function textRoom(
  _variant: keyof typeof typography,
  _numberOfLines: number | undefined,
): { paddingVertical: number; marginVertical: number } | null {
  return null;
}
