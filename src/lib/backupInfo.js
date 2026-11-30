// The "Last backup" line in Settings, from what the server stored after its last run.
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function lastBackupText(lb, now = new Date()) {
  if (!lb?.at) return 'No backup yet. Runs every night. Tap to back up now';
  const d = new Date(lb.at);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  const when = days <= 0 ? `today ${time}` : days === 1 ? `yesterday ${time}` : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${time}`;
  const where = [lb.saved ? 'Supabase ✓' : 'Supabase ✗', lb.sent ? 'Telegram ✓' : lb.telegram_off ? 'Telegram off' : lb.telegram ? 'Telegram ✗' : 'Telegram not connected'].join(' · ');
  const files = lb.marks_sent ? ` · ${lb.marks_sent} marksheet${lb.marks_sent === 1 ? '' : 's'} sent${lb.marks_left ? `, ${lb.marks_left} more tomorrow` : ''}` : lb.marks_left ? ` · ${lb.marks_left} marksheets to send tomorrow` : '';
  return `Last backup ${when} · ${size(lb.bytes || 0)} · ${where}${files}`;
}
