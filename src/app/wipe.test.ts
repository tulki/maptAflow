import { afterEach, describe, expect, it, vi } from 'vitest';
import { deliverCopy } from './copies';
import { saveCopyThenWipe, type CopyOutcome } from './wipe';

afterEach(() => vi.unstubAllGlobals());

describe('saveCopyThenWipe', () => {
  const steps = (outcome: CopyOutcome, downloadedOk = false) => {
    const log: string[] = [];
    return {
      log,
      steps: {
        makeCopy: async () => {
          log.push('copy');
          return new Blob(['x']);
        },
        deliver: async () => {
          log.push(`deliver:${outcome}`);
          return outcome;
        },
        confirmDownloaded: async () => {
          log.push('ask');
          return downloadedOk;
        },
        wipe: async () => {
          log.push('wipe');
        },
      },
    };
  };

  it('wipes after the copy was saved to a file or shared, without asking', async () => {
    for (const outcome of ['saved', 'shared'] as const) {
      const { log, steps: s } = steps(outcome);
      expect(await saveCopyThenWipe(s)).toBe('wiped');
      expect(log).toEqual(['copy', `deliver:${outcome}`, 'wipe']);
    }
  });

  it('after a plain download wipes only when the person says the file is there', async () => {
    const yes = steps('downloaded', true);
    expect(await saveCopyThenWipe(yes.steps)).toBe('wiped');
    expect(yes.log).toEqual(['copy', 'deliver:downloaded', 'ask', 'wipe']);
    const no = steps('downloaded', false);
    expect(await saveCopyThenWipe(no.steps)).toBe('kept');
    expect(no.log).toEqual(['copy', 'deliver:downloaded', 'ask']);
  });

  it('keeps everything when the copy was cancelled', async () => {
    const { log, steps: s } = steps('cancelled');
    expect(await saveCopyThenWipe(s)).toBe('kept');
    expect(log).toEqual(['copy', 'deliver:cancelled']);
  });

  it('keeps everything when making or offering the copy fails', async () => {
    const wipe = vi.fn(async () => {});
    const failMake = {
      ...steps('saved').steps,
      wipe,
      makeCopy: () => Promise.reject(new Error('x')),
    };
    await expect(saveCopyThenWipe(failMake)).rejects.toThrow('x');
    const failDeliver = {
      ...steps('saved').steps,
      wipe,
      deliver: () => Promise.reject(new Error('y')),
    };
    await expect(saveCopyThenWipe(failDeliver)).rejects.toThrow('y');
    expect(wipe).not.toHaveBeenCalled();
  });
});

describe('deliverCopy', () => {
  const abort = () => Object.assign(new Error('closed'), { name: 'AbortError' });
  const blob = new Blob(['mapta'], { type: 'application/vnd.mapta+zip' });

  function stubDownload() {
    const click = vi.fn();
    vi.stubGlobal('document', { createElement: () => ({ click }) });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
    return click;
  }

  it('writes to the picked file: saved', async () => {
    const written: Blob[] = [];
    const close = vi.fn(async () => {});
    const picker = vi.fn(async () => ({
      createWritable: async () => ({ write: async (b: Blob) => void written.push(b), close }),
    }));
    vi.stubGlobal('showSaveFilePicker', picker);
    expect(await deliverCopy(blob, 'mapta-2026-12-03.mapta')).toBe('saved');
    expect(picker).toHaveBeenCalledWith(
      expect.objectContaining({ suggestedName: 'mapta-2026-12-03.mapta' }),
    );
    expect(written).toEqual([blob]);
    expect(close).toHaveBeenCalled();
  });

  it('a closed save dialog or share sheet is cancelled, with no download', async () => {
    const click = stubDownload();
    vi.stubGlobal('showSaveFilePicker', () => Promise.reject(abort()));
    expect(await deliverCopy(blob, 'f.mapta')).toBe('cancelled');
    vi.stubGlobal('showSaveFilePicker', undefined);
    vi.stubGlobal('navigator', { canShare: () => true, share: () => Promise.reject(abort()) });
    expect(await deliverCopy(blob, 'f.mapta')).toBe('cancelled');
    expect(click).not.toHaveBeenCalled();
  });

  it('a write that fails half-way is not saved: it tries the next way', async () => {
    const click = stubDownload();
    vi.stubGlobal('showSaveFilePicker', async () => ({
      createWritable: async () => ({
        write: () => Promise.reject(new Error('QuotaExceededError')),
        close: async () => {},
      }),
    }));
    vi.stubGlobal('navigator', {});
    expect(await deliverCopy(blob, 'f.mapta')).toBe('downloaded');
    expect(click).toHaveBeenCalled();
  });

  it('shares where the share sheet takes files: shared', async () => {
    const share = vi.fn(async () => {});
    vi.stubGlobal('navigator', { canShare: () => true, share });
    expect(await deliverCopy(blob, 'f.mapta')).toBe('shared');
    expect(share).toHaveBeenCalled();
  });

  it('falls back to a download when sharing is refused or missing', async () => {
    const click = stubDownload();
    vi.stubGlobal('navigator', {
      canShare: () => true,
      share: () => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })),
    });
    expect(await deliverCopy(blob, 'f.mapta')).toBe('downloaded');
    vi.stubGlobal('navigator', {});
    expect(await deliverCopy(blob, 'f.mapta')).toBe('downloaded');
    expect(click).toHaveBeenCalledTimes(2);
  });
});
