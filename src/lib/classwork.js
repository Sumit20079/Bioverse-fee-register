// Offline layer for attendance and tests ("class work"). Same idea as the fee register's offline mode:
// what the server last said is kept on this device (`base`), every change is also queued (`outbox`) and shown
// straight away, and the queue is sent whenever the server can be reached, in order.
//
// view = base + outbox, so the screens always show the teacher's own unsent changes, even after a refresh.

const clone = (x) => (x == null ? x : structuredClone(x));
const dayKey = (d) => `${d.batch_id}|${d.held_on}`;
const markKey = (m) => `${m.exam_id}|${m.student_id}`;

export const emptyBase = () => ({ days: [], exams: [], marks: [], loaded: { days: [], exams: [] } });

// Applies one queued change to a copy of the data. Pure, so it is easy to test.
export function applyOp(base, op) {
  const b = base;
  const a = op.args;
  switch (op.m) {
    case 'saveClassDay': {
      const { batch_id, held_on, held, absent } = a[0];
      const old = b.days.find((d) => dayKey(d) === `${batch_id}|${held_on}`);
      const row = { id: old?.id || `local-${batch_id}-${held_on}`, batch_id, held_on, held, absent: held ? [...absent] : [], note: old?.note ?? null };
      b.days = [row, ...b.days.filter((d) => dayKey(d) !== dayKey(row))].sort((x, y) => y.held_on.localeCompare(x.held_on));
      return row;
    }
    case 'clearClassDay':
      b.days = b.days.filter((d) => dayKey(d) !== `${a[0]}|${a[1]}`);
      return null;
    case 'createExam': {
      const row = { ...a[0] };
      b.exams = [row, ...b.exams.filter((e) => e.id !== row.id)];
      return row;
    }
    case 'deleteExam':
      b.exams = b.exams.filter((e) => e.id !== a[0]);
      b.marks = b.marks.filter((m) => m.exam_id !== a[0]);
      return null;
    case 'saveMarks': {
      const [examId, rows, clearIds] = a;
      const gone = new Set(clearIds);
      const keep = new Map(b.marks.filter((m) => !(m.exam_id === examId && gone.has(m.student_id))).map((m) => [markKey(m), m]));
      for (const r of rows) keep.set(markKey({ exam_id: examId, student_id: r.student_id }), { exam_id: examId, student_id: r.student_id, score: r.absent ? null : r.score, absent: !!r.absent });
      b.marks = [...keep.values()];
      return null;
    }
    default:
      return null;
  }
}

export const isNetworkError = (e) => {
  const msg = `${e?.message || e || ''} ${e?.details || ''}`;
  return /failed to fetch|fetch failed|network|load failed|timed out|timeout|offline|econn|enotfound/i.test(msg) || e?.status === 0;
};

// remote: the server calls ({fetchDays, fetchExams, fetchMarks, <ops>}); store: {get(), set(v)}.
export function createClasswork({ remote, store, online = () => (typeof navigator === 'undefined' ? true : navigator.onLine), now = () => new Date().toISOString(), uid }) {
  let state = { base: emptyBase(), outbox: [] };
  let syncing = false;
  let lastError = '';
  let reachable = true;
  const listeners = new Set();
  let readyP = null;

  const view = () => {
    const v = clone(state.base);
    for (const op of state.outbox) applyOp(v, op);
    return v;
  };
  const snapshot = () => ({ pending: state.outbox.length, syncing, error: lastError, online: online() && reachable });
  const notify = () => listeners.forEach((f) => f(snapshot()));
  const persist = async () => {
    try {
      await store.set(clone(state));
    } catch {
      /* no storage: online-only */
    }
  };
  const ready = () =>
    (readyP ||= (async () => {
      try {
        const saved = await store.get();
        if (saved) state = { base: { ...emptyBase(), ...saved.base }, outbox: saved.outbox || [] };
      } catch {
        /* nothing saved */
      }
      notify();
    })());

  async function flush() {
    await ready();
    if (syncing || !state.outbox.length || !online()) return;
    syncing = true;
    notify();
    try {
      while (state.outbox.length) {
        const op = state.outbox[0];
        try {
          await remote[op.m](...op.args);
          reachable = true;
        } catch (e) {
          if (isNetworkError(e)) {
            reachable = false;
            break; // no signal: keep it and try later
          }
          lastError = `A change could not be saved: ${e.message || e}`;
        }
        applyOp(state.base, op); // the server has it (or refused it): either way it is no longer waiting
        state.outbox.shift();
        await persist();
      }
    } finally {
      syncing = false;
      notify();
    }
  }

  // Try the server; on no-signal fall back to the device copy. `fresh(data)` stores what the server said.
  async function read(fetchRemote, fresh, pick) {
    await ready();
    if (online()) {
      await flush().catch(() => {});
      try {
        const data = await fetchRemote();
        fresh(data);
        await persist();
        return pick(view());
      } catch (e) {
        if (!isNetworkError(e)) throw e;
      }
    }
    return pick(view());
  }

  async function write(m, args) {
    await ready();
    const op = { m, args: clone(args) };
    const v = view();
    const result = clone(applyOp(v, op));
    state.outbox.push(op);
    await persist();
    notify();
    flush().catch(() => {});
    return result;
  }

  return {
    ready,
    flush,
    snapshot,
    subscribe(f) {
      listeners.add(f);
      ready().then(() => f(snapshot()));
      return () => listeners.delete(f);
    },
    clearError() {
      lastError = '';
      notify();
    },
    async wipe() {
      state = { base: emptyBase(), outbox: [] };
      await persist();
      notify();
    },

    // class days: one batch, or all
    classDays: (batchId) =>
      read(
        () => remote.fetchDays(batchId),
        (rows) => {
          const keep = batchId ? state.base.days.filter((d) => d.batch_id !== batchId) : [];
          state.base.days = [...keep, ...rows].sort((x, y) => y.held_on.localeCompare(x.held_on));
          if (!batchId) state.base.loaded.days = ['*'];
          else state.base.loaded.days = [...new Set([...(state.base.loaded.days || []), batchId])];
        },
        (v) => (batchId ? v.days.filter((d) => d.batch_id === batchId) : v.days),
      ),
    recentDays: (since) =>
      read(
        () => remote.fetchRecent(since),
        () => {}, // partial rows: do not overwrite the full copy
        (v) => v.days.filter((d) => d.held_on >= since),
      ),
    saveClassDay: (row) => write('saveClassDay', [row]),
    clearClassDay: (batchId, date) => write('clearClassDay', [batchId, date]),

    exams: (batchId) =>
      read(
        () => remote.fetchExams(batchId),
        (rows) => {
          state.base.exams = [...state.base.exams.filter((e) => e.batch_id !== batchId), ...rows];
        },
        (v) => v.exams.filter((e) => e.batch_id === batchId).sort((x, y) => String(y.held_on).localeCompare(String(x.held_on)) || String(y.created_at).localeCompare(String(x.created_at))),
      ),
    marksFor: (examIds) =>
      read(
        () => remote.fetchMarks(examIds),
        (rows) => {
          const ids = new Set(examIds);
          state.base.marks = [...state.base.marks.filter((m) => !ids.has(m.exam_id)), ...rows];
        },
        (v) => v.marks.filter((m) => examIds.includes(m.exam_id)),
      ),
    createExam: (batchId, { name, total, held_on }) => write('createExam', [{ id: uid(), batch_id: batchId, name: name.trim(), total: Number(total), held_on, created_at: now() }]),
    deleteExam: (id) => write('deleteExam', [id]),
    saveMarks: (examId, rows, clearIds) => write('saveMarks', [examId, rows, clearIds]),
  };
}
