import { describe, expect, it } from 'vitest';
import { applyOp, createClasswork, emptyBase } from '../src/lib/classwork.js';

function setup() {
  const server = { days: [], exams: [], marks: [] };
  const calls = [];
  let up = true;
  const down = () => { if (!up) throw new Error('Failed to fetch'); };
  const remote = {
    fetchDays: async () => { down(); return structuredClone(server.days); },
    fetchRecent: async () => { down(); return structuredClone(server.days); },
    fetchExams: async () => { down(); return structuredClone(server.exams); },
    fetchMarks: async () => { down(); return structuredClone(server.marks); },
    saveClassDay: async (r) => { down(); calls.push(['day', r.held_on]); server.days = [{ id: 'srv', ...r }, ...server.days.filter((d) => d.held_on !== r.held_on)]; },
    clearClassDay: async (b, d) => { down(); calls.push(['clear', d]); server.days = server.days.filter((x) => x.held_on !== d); },
    createExam: async (e) => { down(); calls.push(['exam', e.id]); server.exams.push(e); },
    deleteExam: async () => { down(); },
    saveMarks: async (id, rows) => { down(); calls.push(['marks', rows.length]); server.marks.push(...rows.map((r) => ({ exam_id: id, ...r }))); },
  };
  let kept = null;
  const cw = createClasswork({ remote, store: { get: async () => kept, set: async (v) => { kept = structuredClone(v); } }, online: () => up, uid: () => 'x1', now: () => '2026-12-08T00:00:00Z' });
  return { cw, server, calls, setUp: (v) => { up = v; }, kept: () => kept, again: () => createClasswork({ remote, store: { get: async () => kept, set: async () => {} }, online: () => up, uid: () => 'x2' }) };
}

describe('class work offline', () => {
  it('applies changes in order, purely', () => {
    const b = emptyBase();
    applyOp(b, { m: 'saveClassDay', args: [{ batch_id: 'b', held_on: '2026-12-01', held: true, absent: ['s1'] }] });
    applyOp(b, { m: 'saveClassDay', args: [{ batch_id: 'b', held_on: '2026-12-01', held: false, absent: ['s1'] }] });
    expect(b.days).toHaveLength(1);
    expect(b.days[0]).toMatchObject({ held: false, absent: [] });
    applyOp(b, { m: 'clearClassDay', args: ['b', '2026-12-01'] });
    expect(b.days).toHaveLength(0);
  });
  it('saves attendance with no signal, shows it at once, and sends it later', async () => {
    const t = setup();
    t.setUp(false);
    await t.cw.saveClassDay({ batch_id: 'b', held_on: '2026-12-08', held: true, absent: ['s1'] });
    expect(t.cw.snapshot().pending).toBe(1);
    expect(await t.cw.classDays('b')).toEqual([expect.objectContaining({ held_on: '2026-12-08', absent: ['s1'] })]);
    expect(t.calls).toHaveLength(0);
    t.setUp(true);
    await t.cw.flush();
    expect(t.cw.snapshot().pending).toBe(0);
    expect(t.calls).toEqual([['day', '2026-12-08']]);
    expect((await t.cw.classDays('b'))[0].absent).toEqual(['s1']);
  });
  it('keeps unsent changes after the app is closed and reopened', async () => {
    const t = setup();
    t.setUp(false);
    await t.cw.saveClassDay({ batch_id: 'b', held_on: '2026-12-08', held: true, absent: [] });
    const reopened = t.again();
    expect((await reopened.classDays('b'))).toHaveLength(1);
    expect(reopened.snapshot().pending).toBe(1);
  });
  it('a test made offline gets marks in the right order', async () => {
    const t = setup();
    t.setUp(false);
    const e = await t.cw.createExam('b', { name: ' UT 1 ', total: '50', held_on: '2026-12-08' });
    expect(e).toMatchObject({ id: 'x1', name: 'UT 1', total: 50 });
    await t.cw.saveMarks('x1', [{ student_id: 's1', score: 40, absent: false }], []);
    expect((await t.cw.marksFor(['x1']))[0].score).toBe(40);
    t.setUp(true);
    await t.cw.flush();
    expect(t.calls.map((c) => c[0])).toEqual(['exam', 'marks']);
  });
  it('shows server changes when online, with unsent edits still on top', async () => {
    const t = setup();
    t.server.days = [{ id: 'a', batch_id: 'b', held_on: '2026-12-01', held: true, absent: [] }];
    expect(await t.cw.classDays('b')).toHaveLength(1);
    t.setUp(false);
    await t.cw.clearClassDay('b', '2026-12-01');
    expect(await t.cw.classDays('b')).toHaveLength(0);
  });
});
