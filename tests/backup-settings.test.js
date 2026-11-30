import { describe, expect, it } from 'vitest';
import { expiredNames } from '../api/_backup.js';

const names = ['2026-11-01', '2026-11-20', '2026-11-25', '2026-11-30'].map((d) => `fee-register-backup-${d}.json`);
describe('keep days', () => {
  it('7 days keeps only the last week', () => {
    expect(expiredNames(names, '2026-11-30', 7)).toEqual(names.slice(0, 2));
  });
  it('60 days keeps everything here', () => {
    expect(expiredNames(names, '2026-11-30', 60)).toEqual([]);
  });
  it('1 day keeps just today and yesterday', () => {
    expect(expiredNames(names, '2026-11-30', 1)).toEqual(names.slice(0, 3));
  });
  it('30 days and 14 days', () => {
    expect(expiredNames(names, '2026-11-30', 30)).toEqual([]);
    expect(expiredNames(names, '2026-11-30', 14)).toEqual([names[0]]);
  });
});
