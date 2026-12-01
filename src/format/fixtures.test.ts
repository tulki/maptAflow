import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validate } from '../core/rules';
import { MaptaFormatError, readFolder, type FolderFiles } from './mapta';

const ROOT = join(__dirname, 'fixtures');

/** All files under `dir`, keyed by their path relative to it. */
export function loadFolder(dir: string, prefix = ''): FolderFiles {
  const files: FolderFiles = {};
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) Object.assign(files, loadFolder(full, `${prefix}${name}/`));
    else files[`${prefix}${name}`] = new Uint8Array(readFileSync(full));
  }
  return files;
}

const cases = (kind: 'valid' | 'invalid') => readdirSync(join(ROOT, kind));

describe('fixtures/valid', () => {
  it.each(cases('valid'))('%s reads without issues or violations', (name) => {
    const result = readFolder(loadFolder(join(ROOT, 'valid', name)));
    expect(result.issues).toEqual([]);
    expect(result.readOnly).toBe(false);
    expect(validate(result.snapshot)).toEqual([]);
    expect(result.snapshot.issues).toEqual([]);
  });
});

interface Expected {
  error?: string;
  issues?: Record<string, number>;
  violations?: string[];
}

describe('fixtures/invalid', () => {
  it.each(cases('invalid'))('%s is reported', (name) => {
    const files = loadFolder(join(ROOT, 'invalid', name));
    const expected = JSON.parse(new TextDecoder().decode(files['expected.json'])) as Expected;
    delete files['expected.json'];
    if (expected.error) {
      expect(() => readFolder(files)).toThrow(MaptaFormatError);
      return;
    }
    const result = readFolder(files);
    if (expected.issues) {
      const counts: Record<string, number> = {};
      for (const issue of result.issues) counts[issue.file] = (counts[issue.file] ?? 0) + 1;
      expect(counts).toEqual(expected.issues);
    }
    if (expected.violations) {
      expect(result.issues).toEqual([]);
      expect(
        validate(result.snapshot)
          .map((v) => v.code)
          .sort(),
      ).toEqual([...expected.violations].sort());
    }
  });
});
