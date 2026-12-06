// A receipt number that is the same everywhere and needs no counter: the day paid plus 4 characters of the payment's id.
// e.g. BV-261206-A3F9. Payments that have not synced yet have no id to build it from, so they get none.
export function receiptNo(payment) {
  const id = String(payment?.id || '');
  if (!id || id.startsWith('pending-')) return '';
  const day = String(payment.paid_on || '').replace(/-/g, '').slice(2, 8);
  const tail = id.replace(/[^0-9a-f]/gi, '').slice(0, 4).toUpperCase();
  return day.length === 6 && tail.length === 4 ? `BV-${day}-${tail}` : '';
}
