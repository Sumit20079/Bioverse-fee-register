import { describe, expect, it } from 'vitest';
import { toEnglish } from '../src/lib/assistant/lang';
import { recordsIntent, runRecords } from '../src/lib/assistant/records';
import { answer } from '../src/lib/assistant/engine';
import { systemPrompt } from '../api/assistant.js';

const today = '2026-12-03';
const b = { id: 'b1', name: 'Class 12 Bio' };
const data = {
  batches: [b], allBatches: [b], students: [{ id: 's1', name: 'Soumya Pal', batch_id: 'b1', joined_month: '2026-01', active: true, phone: '', parent_phone: '' }, { id: 's2', name: 'Arnab Das', batch_id: 'b1', joined_month: '2026-01', active: true }],
  payments: [], months: {},
};
const apps = [
  { id: 'a1', student_name: 'Meera Ghosh', class: '11', status: 'new', created_at: '2026-12-03T02:00:00Z' },
  { id: 'a2', student_name: 'Tanay Dey', class: '12', status: 'enrolled', created_at: '2026-12-01T10:00:00Z' },
];
const ctx = { data, today, apps, exams: [], marks: [] };

describe('Banglish and Hinglish become plain English', () => {
  it('translates the common words', () => {
    expect(toEnglish('Kotogulo application unapproved pore ache?')).toBe('how many application new');
    expect(toEnglish('ke ke ei mash e taka dey ni')).toMatch(/who.*this month.*money.*not paid/);
    expect(toEnglish('Addmission er application er?')).toBe('admission application');
    expect(toEnglish('Number ta jante chai?')).toBe('marks');
    expect(toEnglish('phone number koto')).toMatch(/phone number/);
  });
  it('the screenshot questions now get real answers', () => {
    const p = recordsIntent(toEnglish('Kotogulo application unapproved pore ache?'), { today });
    expect(p).toMatchObject({ intent: 'apps_count', status: 'new' });
    expect(runRecords(p, ctx).text).toMatch(/^1 new application/);
    const t = recordsIntent(toEnglish('Addmission er application er?'), { today });
    expect(runRecords(t, ctx).text).toMatch(/^2 applications/);
  });
  it('fee questions in Banglish reach the fee engine', () => {
    const r = answer(toEnglish('ke ke ei mash e taka dey ni'), { data, today, month: '2026-12' });
    expect(r?.text).toMatch(/not paid/);
  });
  it('the AI prompt carries examples', () => {
    expect(systemPrompt({ today, batches: [b] })).toMatch(/dey ni/);
  });
});
