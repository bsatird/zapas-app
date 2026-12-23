// The browser side of a backup (./files.ts is the phone's): a file through the share menu out, or a
// download where the browser cannot share files; a file field in (docs/18-pwa.md).
import type { BackupFiles } from '../profile/model';
import { copyMarks } from './marks.web';

/** false: the learner closed the menu. Throws where the menu cannot take the file. */
async function shareFile(file: File): Promise<boolean> {
  try {
    await navigator.share({ files: [file] });
    return true;
  } catch (error) {
    if ((error as Error).name === 'AbortError') return false;
    throw error;
  }
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari reads the file a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const backupFiles: BackupFiles = {
  async share(name, text) {
    const file = new File([text], name, { type: 'application/json' });
    let saved: boolean | undefined;
    if (navigator.canShare?.({ files: [file] })) {
      saved = await shareFile(file).catch(() => undefined);
    }
    if (saved === false) return;
    if (saved === undefined) download(file);
    copyMarks.copied(new Date());
  },

  // click() must come at once: the browser opens the choice only in answer to a touch.
  pick() {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.style.display = 'none';
      input.onchange = () => {
        const file = input.files?.[0];
        input.remove();
        if (file) file.text().then(resolve, reject);
        else resolve(null);
      };
      input.oncancel = () => {
        input.remove();
        resolve(null);
      };
      document.body.appendChild(input);
      input.click();
    });
  },
};
