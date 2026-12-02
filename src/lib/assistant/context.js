// A small numbers-only summary the AI may use. It never contains student names or phone numbers.
import { monthView } from '../calc';
import { periodOf, summarise } from '../collections';
import { monthLabel } from '../dates';

export function aiContext(data, month, today) {
  const v = monthView(data, month);
  const day = summarise(data, periodOf('day', today), 'all');
  const mon = summarise(data, periodOf('month', `${today.slice(0, 7)}-01`), 'all');
  return {
    today,
    month: monthLabel(month),
    batches: v.batches.map((b) => ({ name: b.batch.name, fee: b.batch.fee, students: b.total, paid: b.paidCount, due: b.dueCount, collected: b.collected, pending: b.pending })),
    totals: { collected: v.collected, pending: v.pending, paid: v.paidCount, due: v.dueCount },
    receivedToday: day.total,
    receivedThisCalendarMonth: mon.total,
  };
}
