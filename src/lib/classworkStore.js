// The singleton used by the app: class work saved on this device (IndexedDB) and sent to Supabase when reachable.
import { supabase } from './db';
import { createClasswork } from './classwork';
import { idbDel, idbGet, idbSet } from './idb';

const KEY = 'classwork-v1';
const newId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-0000-0000-000000000000`.slice(0, 36));
const ok = ({ data, error }) => {
  if (error) throw error;
  return data;
};
// getSession reads the saved login on the device (getUser would call the server, which fails offline)
const ownerId = async () => {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Not signed in');
  return data.session.user.id;
};

const remote = {
  async fetchDays(batchId) {
    let q = supabase.from('class_days').select('id,batch_id,held_on,held,absent,note').order('held_on', { ascending: false }).limit(1000);
    if (batchId) q = q.eq('batch_id', batchId);
    return ok(await q);
  },
  async fetchRecent(since) {
    return ok(await supabase.from('class_days').select('id,batch_id,held_on,held,absent,note').gte('held_on', since).limit(500));
  },
  async fetchExams(batchId) {
    return ok(await supabase.from('exams').select('*').eq('batch_id', batchId).order('held_on', { ascending: false }).order('created_at', { ascending: false }));
  },
  async fetchMarks(examIds) {
    if (!examIds.length) return [];
    return ok(await supabase.from('exam_marks').select('exam_id,student_id,score,absent').in('exam_id', examIds));
  },
  async saveClassDay({ batch_id, held_on, held, absent }) {
    ok(await supabase.from('class_days').upsert({ batch_id, held_on, held, absent: held ? absent : [], updated_at: new Date().toISOString() }, { onConflict: 'batch_id,held_on' }));
  },
  async clearClassDay(batchId, heldOn) {
    ok(await supabase.from('class_days').delete().eq('batch_id', batchId).eq('held_on', heldOn));
  },
  async createExam(e) {
    ok(await supabase.from('exams').upsert({ id: e.id, batch_id: e.batch_id, name: e.name, total: e.total, held_on: e.held_on }, { onConflict: 'id' }));
  },
  async deleteExam(id) {
    ok(await supabase.from('exams').delete().eq('id', id));
  },
  async saveMarks(examId, rows, clearIds) {
    if (rows.length) {
      const owner = await ownerId();
      ok(await supabase.from('exam_marks').upsert(rows.map((r) => ({ owner_id: owner, exam_id: examId, student_id: r.student_id, score: r.absent ? null : r.score, absent: !!r.absent })), { onConflict: 'exam_id,student_id' }));
    }
    if (clearIds.length) ok(await supabase.from('exam_marks').delete().eq('exam_id', examId).in('student_id', clearIds));
  },
};

export const classwork = supabase
  ? createClasswork({ remote, uid: newId, store: { get: () => idbGet(KEY), set: (v) => idbSet(KEY, v) } })
  : null;

if (classwork && typeof window !== 'undefined') {
  window.addEventListener('online', () => classwork.flush().catch(() => {}));
  classwork.flush().catch(() => {}); // anything left over from last time
}
// Before anything is sent to parents, make sure the server has the latest attendance and marks.
export async function syncedFirst() {
  if (!classwork) return;
  await classwork.flush().catch(() => {});
  if (classwork.snapshot().pending) throw new Error('Your latest attendance or marks have not synced yet (no signal?). Try again when you are online.');
}
export const wipeClasswork = () => (classwork ? classwork.wipe() : idbDel(KEY));

// Once a day-ish, while online: keep attendance, tests and marks on this device so they open with no signal.
let warmed = false;
export async function warmClasswork(batchIds) {
  if (!classwork || warmed || !navigator.onLine) return;
  warmed = true;
  try {
    await classwork.classDays();
    for (const id of batchIds) {
      const exams = await classwork.exams(id);
      await classwork.marksFor(exams.map((e) => e.id));
    }
  } catch {
    warmed = false; // try again next time
  }
}
