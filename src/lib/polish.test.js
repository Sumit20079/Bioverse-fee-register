import { describe, expect, it } from 'vitest';
import { classExpected, cleanSchedule, lastAbsent, scheduleLabel } from './attendance.js';
import { matchesAll, withinOne, wordMatches } from './search.js';

describe('timetable', () => {
  it('cleans and labels a schedule', () => {
    expect(cleanSchedule({ days: [5, 1, 1, 9], time: '17:00' })).toEqual({ days: [1, 5], time: '17:00' });
    expect(cleanSchedule({ days: [] })).toBe(null);
    expect(scheduleLabel({ days: [1, 3], time: '17:30' })).toBe('Mon Wed · 5:30 PM');
    expect(scheduleLabel(null)).toBe('');
  });
  it('uses the timetable when set', () => {
    const b = { id: 'b', schedule: { days: [1] } }; // Monday
    expect(classExpected(b, '2026-12-07', [])).toBe(true); // Mon
    expect(classExpected(b, '2026-12-08', [])).toBe(false);
  });
  it('falls back to the same weekday in the last two weeks', () => {
    const b = { id: 'b' };
    const days = [{ batch_id: 'b', held_on: '2026-11-30', held: true }];
    expect(classExpected(b, '2026-12-07', days)).toBe(true);
    expect(classExpected(b, '2026-12-08', days)).toBe(false);
    expect(classExpected(b, '2026-12-07', [{ batch_id: 'b', held_on: '2026-11-30', held: false }])).toBe(false);
  });
  it('finds the last held class for same-as-last', () => {
    const days = [
      { held_on: '2026-12-05', held: false, absent: [] },
      { held_on: '2026-12-03', held: true, absent: ['x', 'y'] },
      { held_on: '2026-12-07', held: true, absent: ['z'] },
    ];
    expect(lastAbsent(days, '2026-12-07')).toEqual({ date: '2026-12-03', absent: ['x', 'y'] });
    expect(lastAbsent([], '2026-12-07')).toBe(null);
  });
});

describe('smarter search', () => {
  it('forgives one typo in longer words only', () => {
    expect(withinOne('sumeet', 'sumit')).toBe(false);
    expect(withinOne('sumit', 'sumet')).toBe(true);
    expect(withinOne('riyaa', 'riya')).toBe(true);
    expect(withinOne('riay', 'riya')).toBe(true);
    expect(wordMatches('riy', 'Riya Das', true)).toBe(true); // plain part-of-word
    expect(wordMatches('xya', 'Riya Das', true)).toBe(false); // too short for typo
    expect(wordMatches('rivya', 'Riya Das', true)).toBe(true);
    expect(matchesAll('riya das', 'Riya Das · Class 11')).toBe(true);
    expect(matchesAll('riya sen', 'Riya Das', false)).toBe(false);
  });
});
