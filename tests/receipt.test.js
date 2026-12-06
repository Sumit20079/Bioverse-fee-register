import { describe, expect, it } from 'vitest';
import { receiptNo } from '../src/lib/receipt';

describe('receipt number', () => {
  it('is the day paid plus 4 characters of the id', () => {
    expect(receiptNo({ id: 'a3f9c1d2-1111-4222-8333-444455556666', paid_on: '2026-12-06' })).toBe('BV-261206-A3F9');
  });
  it('stays the same every time and differs between payments', () => {
    const a = { id: 'a3f9c1d2-1111-4222-8333-444455556666', paid_on: '2026-12-06' };
    expect(receiptNo(a)).toBe(receiptNo({ ...a }));
    expect(receiptNo({ ...a, id: 'b7e20000-1111-4222-8333-444455556666' })).not.toBe(receiptNo(a));
  });
  it('gives none to a payment that has not synced yet or has no date', () => {
    expect(receiptNo({ id: 'pending-123', paid_on: '2026-12-06' })).toBe('');
    expect(receiptNo({ id: 'a3f9c1d2-1111', paid_on: '' })).toBe('');
    expect(receiptNo(null)).toBe('');
  });
});
