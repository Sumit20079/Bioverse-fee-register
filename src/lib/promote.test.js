import { describe, expect, it } from 'vitest';
import { nextName, suggestNext } from './promote.js';

describe('promotion helpers', () => {
  it('raises the class number', () => {
    expect(nextName('Class 11 Bio · Morning')).toBe('Class 12 Bio · Morning');
    expect(nextName('Class 9')).toBe('Class 10');
    expect(nextName('NEET Dropper')).toBe('NEET Dropper');
  });
  it('finds the matching next batch', () => {
    const bs = [{ id: 'a', name: 'Class 11 Bio' }, { id: 'b', name: 'class 12 bio' }, { id: 'c', name: 'Class 12 Chem' }];
    expect(suggestNext(bs[0], bs)?.id).toBe('b');
    expect(suggestNext({ id: 'z', name: 'NEET' }, bs)).toBe(null);
  });
});
