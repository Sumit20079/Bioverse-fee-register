import { describe, expect, it } from 'vitest';
import { lastBackupText } from '../src/lib/backupInfo';

const now = new Date('2026-11-29T12:00:00');
describe('lastBackupText', () => {
  it('says so when there is no backup yet', () => {
    expect(lastBackupText(null, now)).toMatch(/No backup yet/);
  });
  it('shows time, size and where it went', () => {
    const t = lastBackupText({ at: '2026-11-29T08:30:00', bytes: 250000, saved: true, sent: true, telegram: true }, now);
    expect(t).toMatch(/^Last backup today /);
    expect(t).toMatch(/244 KB/);
    expect(t).toMatch(/Supabase ✓ · Telegram ✓/);
  });
  it('says Telegram is off when the teacher turned it off', () => {
    expect(lastBackupText({ at: '2026-11-29T08:30:00', bytes: 2000, saved: true, sent: false, telegram: true, telegram_off: true }, now)).toMatch(/Telegram off/);
  });
  it('flags a Telegram that is not connected, and a failed save', () => {
    expect(lastBackupText({ at: '2026-11-28T08:30:00', bytes: 2000, saved: true, sent: false, telegram: false }, now)).toMatch(/yesterday .*Telegram not connected/);
    expect(lastBackupText({ at: '2026-11-20T08:30:00', bytes: 2000, saved: false, sent: false, telegram: true }, now)).toMatch(/Supabase ✗ · Telegram ✗/);
  });
});
