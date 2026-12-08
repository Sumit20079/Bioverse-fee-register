import { supabase } from './db';
import { classwork, syncedFirst } from './classworkStore';

const need = () => {
  if (!supabase) throw new Error('Tests need the online version');
};

export async function loadExams(batchId) {
  need();
  return classwork.exams(batchId);
}

export async function createExam(batchId, form) {
  need();
  return classwork.createExam(batchId, form);
}

export async function deleteExam(id) {
  need();
  return classwork.deleteExam(id);
}

export async function loadMarks(examId) {
  need();
  return classwork.marksFor([examId]);
}

export async function loadMarksFor(examIds) {
  if (!examIds.length) return [];
  return classwork.marksFor(examIds);
}

// rows: [{student_id, score|null, absent}] to keep; clearIds: students whose mark was cleared
export async function saveMarks(examId, rows, clearIds) {
  need();
  return classwork.saveMarks(examId, rows, clearIds);
}

export async function sendResults(examId) {
  await syncedFirst();
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/send?kind=results', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify({ exam_id: examId }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Server said ${r.status}`);
  return j;
}

export async function getResultsAuto() {
  const { data } = await supabase.from('reminder_settings').select('results_auto').maybeSingle();
  return !!data?.results_auto;
}
export async function setResultsAuto(on) {
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from('reminder_settings').upsert({ owner_id: u.user.id, results_auto: on }, { onConflict: 'owner_id' });
  if (error) throw error;
}

// Everything for a backup: all tests and all marks (paged, so a big school never hits the 1000-row limit).
async function allRows(table) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select('*').order('id', { ascending: true }).range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}
export async function loadAllExams() {
  need();
  return { exams: await allRows('exams'), exam_marks: await allRows('exam_marks') };
}

// Puts tests and marks from a backup back. Only missing rows are added; owner becomes the signed-in teacher.
export async function restoreExams(exams, marks) {
  need();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) throw error || new Error('Not signed in');
  const owner_id = data.user.id;
  const put = async (table, rows) => {
    for (let i = 0; i < rows.length; i += 100) {
      const r = await supabase.from(table).upsert(rows.slice(i, i + 100).map((x) => ({ ...x, owner_id })), { onConflict: 'id', ignoreDuplicates: true });
      if (r.error) throw r.error;
    }
  };
  await put('exams', exams || []);
  await put('exam_marks', marks || []);
}
