/** "Сохранить копию" / "Загрузить копию" shared by the Goals and Data screens. */
import type { App } from '../app';
import { shareOrDownload } from '../app/copies';
import { MaptaFormatError } from '../format/mapta';
import { strings } from './strings';

export async function saveCopy(app: App): Promise<void> {
  const blob = await app.copies.saveCopy();
  await shareOrDownload(blob, app.copies.copyFileName());
}

/** Opens a file picker and merges the chosen copy. Returns an error text, if any. */
export function pickAndLoadCopy(app: App): Promise<string | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.mapta,application/zip,application/vnd.mapta+zip';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(undefined);
      try {
        await app.copies.loadCopy(new Uint8Array(await file.arrayBuffer()));
        resolve(undefined);
      } catch (error) {
        resolve(
          error instanceof MaptaFormatError ? strings.data.badFile : (error as Error).message,
        );
      }
    };
    input.click();
  });
}
