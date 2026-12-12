// Nightly backup of everything in the fee register.
//  - Vercel's timer calls this with the cron secret (see vercel.json).
//  - The app's "Back up now" button calls it with the teacher's login.
// Each backup is saved in the private Supabase "backups" bucket (the last 30 days are kept) and sent to the
// teacher's Telegram chat as a file. If anything fails, the teacher gets a message saying so.
import { all, config, db, istNow, ok, ownerFromToken, sendTelegram } from './_lib.js';
import { KEEP_DAYS, backupName, buildBackup, expiredNames, marksheetCaption, marksheetFileName, marksheetHeader, marksheetsToSend, summaryLine } from './_backup.js';

const storage = (path, init = {}) => {
  const { supaUrl, serviceKey } = config();
  return fetch(`${supaUrl}/storage/v1/${path}`, { ...init, headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, ...(init.headers || {}) } });
};

async function sendFile(chatId, name, content, caption, type = 'application/json') {
  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append('disable_notification', 'true');
  form.append('caption', caption);
  form.append('document', new Blob([content], { type }), name);
  const r = await fetch(`https://api.telegram.org/bot${config().botToken}/sendDocument`, { method: 'POST', body: form });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`Telegram: ${j.description || r.status}`);
}

// Several files as one album (Telegram needs 2–10 documents); a single file goes as a plain document.
async function sendAlbum(chatId, files) {
  if (files.length === 1) return sendFile(chatId, files[0].name, files[0].buf, files[0].caption, files[0].type);
  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append('disable_notification', 'true');
  form.append('media', JSON.stringify(files.map((f, i) => ({ type: 'document', media: `attach://f${i}`, caption: f.caption }))));
  files.forEach((f, i) => form.append(`f${i}`, new Blob([f.buf], { type: f.type }), f.name));
  const r = await fetch(`https://api.telegram.org/bot${config().botToken}/sendMediaGroup`, { method: 'POST', body: form });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`Telegram: ${j.description || r.status}`);
}

export async function backupOwner(owner, { date }) {
  const [batches, students, payments, applications, exams, exam_marks, class_days] = await Promise.all(['batches', 'students', 'payments', 'applications', 'exams', 'exam_marks', 'class_days'].map((t) => all(t, owner)));
  const backup = buildBackup({ batches, students, payments, applications, exams, exam_marks, class_days });
  const json = JSON.stringify(backup);
  const name = backupName(date);
  const line = summaryLine(backup);
  const result = { saved: false, sent: false, line };
  const problems = [];

  const [cfg] = await db('GET', `reminder_settings?select=teacher_chat_id,backup_telegram,backup_keep_days,marksheets_sent&owner_id=eq.${owner}`);
  const keep = Number(cfg?.backup_keep_days) >= 1 ? Number(cfg.backup_keep_days) : KEEP_DAYS;
  const up = await storage(`object/backups/${owner}/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-upsert': 'true' }, body: json });
  if (up.ok) result.saved = true;
  else problems.push(`Supabase ${up.status}: ${(await up.text()).slice(0, 120)}`);

  if (result.saved) {
    try {
      const ls = await storage(`object/list/backups`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prefix: `${owner}/`, limit: 500, sortBy: { column: 'name', order: 'asc' } }) });
      const old = expiredNames(((await ls.json()) || []).map((f) => f.name), date, keep);
      if (old.length) await storage('object/backups', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prefixes: old.map((n) => `${owner}/${n}`) }) });
      result.deletedOld = old.length;
    } catch (e) {
      problems.push(`Clean-up: ${e.message}`);
    }
  }

  if (cfg?.teacher_chat_id && cfg.backup_telegram !== false) {
    try {
      await sendFile(cfg.teacher_chat_id, name, json, `🗄 Backup ${date}\n${line}\nKeep this file. Restore it from Settings → Restore from backup.`);
      result.sent = true;
    } catch (e) {
      problems.push(e.message);
    }
    // Admission marksheet photos/PDFs: each file goes to Telegram once (a few per night, so a long list catches up over several nights).
    try {
      const { batch, left } = marksheetsToSend(applications, cfg.marksheets_sent);
      const sentNow = [];
      const files = [];
      for (const a of batch) {
        try {
          const r = await storage(`object/marksheets/${a.marksheet_path}`);
          if (!r.ok) throw new Error(`file not found (${r.status})`);
          const buf = await r.arrayBuffer();
          if (buf.byteLength > 20 * 1024 * 1024) {
            problems.push(`Marksheet ${a.admission_id} is too big for Telegram`);
            sentNow.push(a.marksheet_path); // a file that can never be sent is not retried every night
            continue;
          }
          files.push({ path: a.marksheet_path, name: marksheetFileName(a), buf, caption: marksheetCaption(a), type: r.headers.get('content-type') || 'application/octet-stream' });
        } catch (e) {
          problems.push(`Marksheet ${a.admission_id}: ${e.message}`);
        }
      }
      if (files.length) {
        try {
          await sendTelegram(cfg.teacher_chat_id, marksheetHeader(files.length, date, left));
          await sendAlbum(cfg.teacher_chat_id, files);
          sentNow.push(...files.map((f) => f.path));
        } catch (e) {
          problems.push(`Marksheets: ${e.message}`); // nothing marked as sent, so tomorrow retries
        }
      }
      if (sentNow.length) await db('PATCH', `reminder_settings?owner_id=eq.${owner}`, { marksheets_sent: [...new Set([...(cfg.marksheets_sent || []), ...sentNow])] });
      result.marksheetsSent = sentNow.length;
      result.marksheetsLeft = left;
    } catch (e) {
      problems.push(`Marksheets: ${e.message}`);
    }
    if (problems.length) await sendTelegram(cfg.teacher_chat_id, `⚠️ Tonight's backup had a problem:\n${problems.join('\n')}\n\nOpen the app → Settings → Download backup to save one by hand.`);
  }
  if (problems.length) result.problems = problems;
  // Remember how it went so Settings can show "Last backup". Best effort: a missing column or row must never fail the backup.
  await db('PATCH', `reminder_settings?owner_id=eq.${owner}`, {
    last_backup: { at: new Date().toISOString(), name, bytes: Buffer.byteLength(json), line, saved: result.saved, sent: result.sent, telegram: Boolean(cfg?.teacher_chat_id), telegram_off: cfg?.backup_telegram === false, marks_sent: result.marksheetsSent || 0, marks_left: result.marksheetsLeft || 0, problems: problems.length },
  }).catch(() => {});
  return result;
}

export default async function handler(req, res) {
  const cfg = config();
  if (!cfg.supaUrl || !cfg.serviceKey || !cfg.botToken) return ok(res, { error: 'Not set up yet (missing environment variables)' }, 500);
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const { date } = istNow();
  try {
    if (cfg.cronSecret && bearer === cfg.cronSecret) {
      const owners = [...new Set((await db('GET', 'batches?select=owner_id')).map((r) => r.owner_id))];
      const out = [];
      for (const o of owners) {
        try {
          out.push(await backupOwner(o, { date }));
        } catch (e) {
          out.push({ error: String(e.message || e) });
          const [c] = await db('GET', `reminder_settings?select=teacher_chat_id&owner_id=eq.${o}`).catch(() => []);
          if (c?.teacher_chat_id) await sendTelegram(c.teacher_chat_id, `⚠️ Tonight's backup failed: ${String(e.message || e).slice(0, 150)}\n\nOpen the app → Settings → Download backup to save one by hand.`).catch(() => {});
        }
      }
      return ok(res, { ok: true, results: out });
    }
    const owner = bearer ? await ownerFromToken(bearer) : null;
    if (!owner) return ok(res, { error: 'Not allowed' }, 401);
    return ok(res, { ok: true, ...(await backupOwner(owner, { date })) });
  } catch (e) {
    return ok(res, { error: String(e.message || e) }, 500);
  }
}
