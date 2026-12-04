// Attendance maths and the parent message. Only absentees are recorded: on a day the class was held,
// anyone not listed as absent was present. Shared with the server, so imports end in .js.
import { monthLabel } from './dates.js';

const BN_MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const EN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const monthOf = (iso) => String(iso).slice(0, 7);
const dayNo = (iso) => Number(String(iso).slice(8, 10));
const monIdx = (iso) => Number(String(iso).slice(5, 7)) - 1;
export const shortDay = (iso, lang = 'en') => `${dayNo(iso)} ${lang === 'bn' ? BN_MONTHS[monIdx(iso)] : EN_SHORT[monIdx(iso)]}`;

// One student, one month. `days` = class_days rows (any batch; only the student's batch counts).
export function studentMonth(days, student, month) {
  const from = String(student.joined_month || '').slice(0, 7);
  const held = days.filter((d) => d.batch_id === student.batch_id && d.held !== false && monthOf(d.held_on) === month && (!from || monthOf(d.held_on) >= from));
  const gone = held.filter((d) => (d.absent || []).includes(student.id)).map((d) => d.held_on).sort();
  const present = held.length - gone.length;
  return { month, held: held.length, present, absent: gone.length, pct: held.length ? Math.round((present / held.length) * 1000) / 10 : null, absentDates: gone };
}

// The months in which this student's batch held classes, newest first.
export function studentMonths(days, student, limit = 6) {
  const set = new Set(days.filter((d) => d.batch_id === student.batch_id && d.held !== false).map((d) => monthOf(d.held_on)));
  return [...set].sort().reverse().slice(0, limit).map((m) => studentMonth(days, student, m));
}

// Everyone in a batch for one month (only students who had classes to attend).
export function batchMonth(days, students, month) {
  return students
    .filter((s) => s.active !== false)
    .map((s) => ({ student: s, stat: studentMonth(days, s, month) }))
    .filter((r) => r.stat.held > 0);
}

const unit = (n, lang) => (lang === 'bn' ? `${n} দিন` : `${n} day${n === 1 ? '' : 's'}`);

// The message a parent gets at the end of the month (English or Bengali).
export function attendanceMessage(lang, { name, month, stat }) {
  const bn = lang === 'bn';
  const m = bn ? `${BN_MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}` : monthLabel(month);
  const L = [bn ? `${name}-এর উপস্থিতি · ${m}` : `Attendance for ${name} · ${m}`];
  L.push(bn ? `মোট ক্লাস হয়েছে: ${unit(stat.held, lang)}` : `Classes held: ${stat.held}`);
  L.push(bn ? `উপস্থিত: ${unit(stat.present, lang)} · অনুপস্থিত: ${unit(stat.absent, lang)}` : `Present: ${unit(stat.present, lang)} · Absent: ${unit(stat.absent, lang)}`);
  L.push(bn ? `উপস্থিতির হার: ${stat.pct}%` : `Attendance: ${stat.pct}%`);
  if (stat.absent) L.push((bn ? 'অনুপস্থিত ছিল: ' : 'Absent on: ') + stat.absentDates.map((d) => shortDay(d, lang)).join(', '));
  else L.push(bn ? 'একদিনও অনুপস্থিত ছিল না। দারুণ! 🎉' : 'No absences this month. Well done! 🎉');
  return L.join('\n');
}
