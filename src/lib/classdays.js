import { supabase } from './db';

const need = () => {
  if (!supabase) throw new Error('Attendance needs the online version');
};

// All class days of one batch (or every batch), newest first.
export async function loadClassDays(batchId) {
  need();
  let q = supabase.from('class_days').select('id,batch_id,held_on,held,absent,note').order('held_on', { ascending: false }).limit(1000);
  if (batchId) q = q.eq('batch_id', batchId);
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

// One row per batch per date: saving again just replaces it.
export async function saveClassDay({ batch_id, held_on, held, absent }) {
  need();
  const { data, error } = await supabase
    .from('class_days')
    .upsert({ batch_id, held_on, held, absent: held ? absent : [], updated_at: new Date().toISOString() }, { onConflict: 'batch_id,held_on' })
    .select('id,batch_id,held_on,held,absent,note')
    .single();
  if (error) throw error;
  return data;
}

export async function clearClassDay(batchId, heldOn) {
  need();
  const { error } = await supabase.from('class_days').delete().eq('batch_id', batchId).eq('held_on', heldOn);
  if (error) throw error;
}

// Month-end attendance to the parents who are connected on Telegram (one batch, or everyone when batchId is omitted).
export async function sendAttendanceTelegram(month, batchId) {
  need();
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/attendance', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify({ month, batch_id: batchId || null }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Could not send. Try again.');
  return j;
}

// Everything, for backups.
export async function loadAllClassDays() {
  need();
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('class_days').select('*').order('id', { ascending: true }).range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

// Puts attendance days from a backup back. Only days not already recorded are added.
export async function restoreClassDays(rows) {
  need();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) throw error || new Error('Not signed in');
  for (let i = 0; i < rows.length; i += 100) {
    const r = await supabase.from('class_days').upsert(rows.slice(i, i + 100).map((x) => ({ ...x, owner_id: data.user.id })), { onConflict: 'batch_id,held_on', ignoreDuplicates: true });
    if (r.error) throw r.error;
  }
}

// One student's report card to their parents on Telegram.
export async function sendReportCardTelegram(studentId, month) {
  need();
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/reportcard', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify({ student_id: studentId, month }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Could not send. Try again.');
  return j;
}

// Class days since `since` (YYYY-MM-DD) for every batch: enough to see what is marked today.
export async function loadRecentDays(since) {
  need();
  const { data, error } = await supabase.from('class_days').select('batch_id,held_on,held').gte('held_on', since).limit(500);
  if (error) throw error;
  return data;
}
