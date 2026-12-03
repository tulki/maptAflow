import { afterEach, describe, expect, it, vi } from 'vitest';
import { deliverCopy } from './copies';
import { saveCopyThenWipe, type CopyOutcome } from './wipe';

afterEach(() => vi.unstubAllGlobals());

describe('saveCopyThenWipe', () => {
  /** A fake `deliver` that builds the copy unless the person cancelled first. */
  const steps = (outcome: CopyOutcome, downloadedOk = false) => {
    const log: string[] = [];
    return {
      log,
      steps: {
        makeCopy: async () => {
          log.push('copy');
          return new Blob(['x']);
        },
        deliver: async (makeCopy: () => Promise<Blob>) => {
          log.push('offer');
          if (outcome !== 'cancelled') await makeCopy();
          log.push(outcome);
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
      expect(log).toEqual(['offer', 'copy', outcome, 'wipe']);
    }
  });

  it('after a plain download wipes only when the person says the file is there', async () => {
    const yes = steps('downloaded', true);
    expect(await saveCopyThenWipe(yes.steps)).toBe('wiped');
    expect(yes.log).toEqual(['offer', 'copy', 'downloaded', 'ask', 'wipe']);
    const no = steps('downloaded', false);
    expect(await saveCopyThenWipe(no.steps)).toBe('kept');
    expect(no.log).toEqual(['offer', 'copy', 'downloaded', 'ask']);
  });

  it('keeps everything when the copy was cancelled', async () => {
    const { log, steps: s } = steps('cancelled');
    expect(await saveCopyThenWipe(s)).toBe('kept');
    expect(log).toEqual(['offer', 'cancelled']);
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
  const notAllowed = () => Object.assign(new Error('no'), { name: 'NotAllowedError' });
  const blob = new Blob(['mapta'], { type: 'application/vnd.mapta+zip' });

  /** A `makeCopy` that records when it runs. */
  const maker = (log: string[] = []) =>
    vi.fn(async () => {
      log.push('copy');
      return blob;
    });

  function stubDownload() {
    const click = vi.fn();
    vi.stubGlobal('document', { createElement: () => ({ click }) });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
    return click;
  }

  it('opens the save dialog before building the copy, then writes it: saved', async () => {
    const log: string[] = [];
    const written: Blob[] = [];
    const picker = vi.fn(async () => {
      log.push('picker');
      return {
        createWritable: async () => ({
          write: async (b: Blob) => {
            log.push('write');
            written.push(b);
          },
          close: async () => {
            log.push('close');
          },
        }),
      };
    });
    vi.stubGlobal('showSaveFilePicker', picker);
    const makeCopy = maker(log);
    expect(await deliverCopy(makeCopy, 'mapta-2026-12-03.mapta')).toBe('saved');
    expect(log).toEqual(['picker', 'copy', 'write', 'close']);
    expect(picker).toHaveBeenCalledWith(
      expect.objectContaining({ suggestedName: 'mapta-2026-12-03.mapta' }),
    );
    expect(written).toEqual([blob]);
  });

  it('a closed save dialog is cancelled before any copy is built, with no download', async () => {
    const click = stubDownload();
    vi.stubGlobal('showSaveFilePicker', () => Promise.reject(abort()));
    const makeCopy = maker();
    expect(await deliverCopy(makeCopy, 'f.mapta')).toBe('cancelled');
    expect(makeCopy).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it('a closed share sheet is cancelled, with no download', async () => {
    const click = stubDownload();
    vi.stubGlobal('navigator', { canShare: () => true, share: () => Promise.reject(abort()) });
    expect(await deliverCopy(maker(), 'f.mapta')).toBe('cancelled');
    expect(click).not.toHaveBeenCalled();
  });

  it('a refused save dialog or a failed write tries the next way, building the copy once', async () => {
    const click = stubDownload();
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('showSaveFilePicker', () => Promise.reject(notAllowed()));
    const first = maker();
    expect(await deliverCopy(first, 'f.mapta')).toBe('downloaded');
    expect(first).toHaveBeenCalledTimes(1);

    vi.stubGlobal('showSaveFilePicker', async () => ({
      createWritable: async () => ({
        write: () => Promise.reject(new Error('QuotaExceededError')),
        close: async () => {},
      }),
    }));
    const second = maker();
    expect(await deliverCopy(second, 'f.mapta')).toBe('downloaded');
    expect(second).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(2);
  });

  it('a failure while building the copy rejects, even after a file was picked', async () => {
    const click = stubDownload();
    vi.stubGlobal('showSaveFilePicker', async () => ({
      createWritable: async () => ({ write: async () => {}, close: async () => {} }),
    }));
    await expect(deliverCopy(() => Promise.reject(new Error('zip')), 'f.mapta')).rejects.toThrow(
      'zip',
    );
    expect(click).not.toHaveBeenCalled();
  });

  it('shares where the share sheet takes files: shared', async () => {
    const share = vi.fn(async () => {});
    vi.stubGlobal('navigator', { canShare: () => true, share });
    expect(await deliverCopy(maker(), 'f.mapta')).toBe('shared');
    expect(share).toHaveBeenCalled();
  });

  it('a share refused with NotAllowedError, or no share at all, is a download', async () => {
    const click = stubDownload();
    vi.stubGlobal('navigator', { canShare: () => true, share: () => Promise.reject(notAllowed()) });
    expect(await deliverCopy(maker(), 'f.mapta')).toBe('downloaded');
    vi.stubGlobal('navigator', {});
    expect(await deliverCopy(maker(), 'f.mapta')).toBe('downloaded');
    expect(click).toHaveBeenCalledTimes(2);
  });
});
