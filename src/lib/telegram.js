import { supabase } from './db';

export const BOT = import.meta.env.VITE_TELEGRAM_BOT || 'bioverse_manager_bot';
export const tgLink = (student) => (student?.tg_token ? `https://t.me/${BOT}?start=${student.tg_token}` : null);

export const teacherLink = (token) => (token ? `https://t.me/${BOT}?start=${token}` : null);

export const DEFAULT_SETTINGS = { mode: 'manual', day: 28, every_days: 3, message: '', receipts: true, warn_days: 0, summary: false, notify_connect: true, results_auto: false, attendance_auto: true, attendance_alerts: true, attendance_nudge: true };

// Who is connected on Telegram, as Map(student id -> number of chats). Empty when offline or not set up yet.
export async function loadLinked() {
  if (!supabase) return { ready: false, linked: new Map() };
  const { data, error } = await supabase.from('parent_chats').select('student_id');
  if (error) return { ready: false, linked: new Map() };
  const linked = new Map();
  for (const r of data) linked.set(r.student_id, (linked.get(r.student_id) || 0) + 1);
  return { ready: true, linked };
}

export async function loadSettings() {
  const { data, error } = await supabase.from('reminder_settings').select('*').maybeSingle();
  if (error) throw error;
  return { ...DEFAULT_SETTINGS, ...(data || {}), message: data?.message || '' };
}

// Stop sending the teacher's own updates and backups to Telegram. A fresh private link is made, so the old one can't reconnect.
export async function disconnectTeacher() {
  const token = crypto.randomUUID().replace(/-/g, '');
  const { data, error } = await supabase.from('reminder_settings').update({ teacher_chat_id: null, teacher_token: token }).not('owner_id', 'is', null).select('teacher_token').maybeSingle();
  if (error) throw error;
  return data?.teacher_token || token;
}

export async function saveSettings(s) {
  const { data: u } = await supabase.auth.getUser();
  const row = { owner_id: u.user.id, mode: s.mode, day: Number(s.day), every_days: Number(s.every_days), message: s.message.trim() || null, receipts: s.receipts !== false, warn_days: Number(s.warn_days) || 0, summary: !!s.summary, notify_connect: s.notify_connect !== false, attendance_auto: s.attendance_auto !== false, attendance_alerts: s.attendance_alerts !== false, attendance_nudge: s.attendance_nudge !== false, updated_at: new Date().toISOString() };
  const { error } = await supabase.from('reminder_settings').upsert(row, { onConflict: 'owner_id' });
  if (error) throw error;
}

// Backup choices: whether the nightly file goes to Telegram, and how many days Supabase keeps.
export async function saveBackupSettings({ backup_telegram, backup_keep_days }) {
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from('reminder_settings').update({ backup_telegram, backup_keep_days }).eq('owner_id', u.user.id);
  if (error) throw error;
}

// The "Send now" button: the server sends to every connected parent who owes money.
export async function sendNow() {
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/remind', { method: 'POST', headers: { authorization: `Bearer ${data.session?.access_token}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Server said ${r.status}`);
  return j;
}

// "Back up now": the server saves a backup to Supabase and sends it to Telegram, like it does every night.
export async function backupNow() {
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/backup', { method: 'POST', headers: { authorization: `Bearer ${data.session?.access_token}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Server said ${r.status}`);
  return j;
}

// After a payment is saved: tell the connected parent on Telegram. Best effort, never blocks or errors the app.
export async function sendReceipt(payload) {
  try {
    if (!supabase || typeof navigator !== 'undefined' && navigator.onLine === false) return 0;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return 0;
    const r = await fetch('/api/send?kind=receipt', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    return j.sent || 0;
  } catch {
    return 0;
  }
}

async function post(path, body) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Server said ${r.status}`);
  return j;
}
export const sendAnnouncement = (text, batchId) => post('/api/announce', { text, batch_id: batchId || null });
export const sendReply = (m, text) => post('/api/reply', { chat_id: m.chat_id, student_id: m.student_id, text });

export async function loadMessages() {
  const { data, error } = await supabase.from('parent_messages').select('*').order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  return data;
}
export async function markRead(ids) {
  if (!ids.length) return;
  await supabase.from('parent_messages').update({ read: true }).in('id', ids);
}
// Delete messages from the register only. Telegram keeps its own copy on the parent's phone.
export async function deleteMessages(ids) {
  if (!ids.length) return;
  const { error } = await supabase.from('parent_messages').delete().in('id', ids);
  if (error) throw error;
}
export async function unreadCount() {
  if (!supabase) return 0;
  const { count, error } = await supabase.from('parent_messages').select('id', { count: 'exact', head: true }).eq('direction', 'in').eq('read', false);
  return error ? 0 : count || 0;
}

// "I've paid" claims from parents
export async function loadClaims() {
  const { data, error } = await supabase.from('payment_claims').select('*').eq('status', 'open').order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}
export async function claimedStudents() {
  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) return new Set();
  try {
    return new Set((await loadClaims()).map((c) => c.student_id));
  } catch {
    return new Set();
  }
}
export async function proofUrl(path) {
  const { data, error } = await supabase.storage.from('payment-proofs').createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}
export async function finishClaim(id) {
  await supabase.from('payment_claims').update({ status: 'done' }).eq('id', id);
}
