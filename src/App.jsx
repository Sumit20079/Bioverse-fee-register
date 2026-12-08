import { SkelScreen } from './components/Skeleton';
import YearlyReport from './components/YearlyReport';
import { cloneElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { backend, exitGuest, isDemo, isGuest, rememberSignedIn, signOutSafe, supabase, sync, wasSignedIn } from './lib/db';
import SyncPill from './components/SyncPill';
import { classwork, warmClasswork } from './lib/classworkStore';
import RemindersSheet from './components/RemindersSheet';
import AnnounceSheet from './components/AnnounceSheet';
import MessagesSheet from './components/MessagesSheet';
import ClaimsSheet from './components/ClaimsSheet';
import AssistantSheet from './components/AssistantSheet';
import ExamsSheet from './components/ExamsSheet';
import AttendanceSheet from './components/AttendanceSheet';
import Admissions from './components/Admissions';
import AdmissionStats from './components/AdmissionStats';
import StatFilterSheet from './components/StatFilterSheet';
import StatList from './components/StatList';
import PaidList from './components/PaidList';
import ApplicationSheet from './components/ApplicationSheet';
import ApplicationEdit from './components/ApplicationEdit';
import EnrollSheet from './components/EnrollSheet';
import { NO_FILTERS, STAT_FILTERS, STATUS_LABEL, counsellingPending, scholarshipPending, filterApplications, statApps, loadAllApplications, loadApplications, loadDeletedApplications, restoreApplications, applicationsCsvRows, newApplicantCount, possibleDuplicates, purgeApplication, restoreApplication, studentFromApplication, updateApplication } from './lib/admissions';
import { loadAllExams, restoreExams } from './lib/exams';
import { loadAllClassDays, restoreClassDays } from './lib/classdays';
import { backupNow, claimedStudents, finishClaim, loadLinked, sendReceipt, unreadCount } from './lib/telegram';
import { currentMonth, longDateLabel, monthLabel, monthsBetween, todayISO } from './lib/dates';
import { dueList, feeOn, monthView, staleSettled, withBatchMove, withFeeChange } from './lib/calc';
import { download, receiptContact, receiptText, toCsv, waLink } from './lib/format';
import Login from './components/Login';
import Overview from './components/Overview';
import AttendancePick from './components/AttendancePick';
import Batches from './components/Batches';
import BatchDetail from './components/BatchDetail';
import Due from './components/Due';
import Search from './components/Search';
import Collected from './components/Collected';
import StudentHistory from './components/StudentHistory';
import Report from './components/Report';
import PaymentSheet from './components/PaymentSheet';
import StudentSheet from './components/StudentSheet';
import BatchSheet from './components/BatchSheet';
import ImportSheet from './components/ImportSheet';
import BulkDeleteSheet from './components/BulkDeleteSheet';
import Trash from './components/Trash';
import StudentMenu from './components/StudentMenu';
import BatchMenu from './components/BatchMenu';
import PromoteSheet from './components/PromoteSheet';
import ApplicationMenu from './components/ApplicationMenu';
import AdmissionFilterSheet, { NO_ADM_FILTERS } from './components/AdmissionFilterSheet';
import BulkDeleteApps from './components/BulkDeleteApps';
import RestoreSheet from './components/RestoreSheet';
import MoveSheet from './components/MoveSheet';
import Leaving from './components/Leaving';
import ConfirmHost from './components/ConfirmHost';
import { useWide } from './lib/useWide';
import LockScreen from './components/LockScreen';
import LockSheet from './components/LockSheet';
import { clearLock, loadLock } from './lib/lock';
import { useSwipeTabs } from './lib/useSwipeTabs';
import AboutSheet from './components/AboutSheet';
import SettingsSheet from './components/SettingsSheet';
import { SettingsContext } from './components/SettingsBtn';
import AppearanceSheet from './components/AppearanceSheet';
import { loadLook, applyLook, saveLook, watchSystem } from './lib/look';
import { Icon } from './components/Icons';

// The newest deleted_at among everything in Recently deleted.
const newestInBin = (trash) =>
  [...trash.batches, ...trash.students].reduce((a, t) => (!a || Date.parse(t.deleted_at) > Date.parse(a) ? t.deleted_at : a), null);

// A tiny tick on phones that support it.
const buzz = () => {
  try {
    navigator.vibrate?.(10);
  } catch {
    /* not supported */
  }
};

const TAB_ORDER = ['overview', 'batches', 'search', 'collected', 'due'];

export default function App() {
  // undefined = still checking the saved login
  const [session, setSession] = useState(isDemo ? { demo: true } : undefined);

  useEffect(() => {
    if (isDemo) return undefined;
    // Offline, the saved login can't be refreshed, so a device that was signed in keeps working on its own copy.
    const gotSession = (s) => {
      if (s) rememberSignedIn(true);
      setSession(s || (wasSignedIn() && !navigator.onLine ? { offline: true } : null));
    };
    supabase.auth.getSession().then(({ data }) => gotSession(data.session), () => setSession(wasSignedIn() ? { offline: true } : null));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => gotSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <SkelScreen />;
  if (!session) return <Login />;
  return <Register />;
}

function Register() {
  // optional PIN lock (per device): lockCfg is the saved setting, locked is whether the PIN screen is up
  const [lockCfg, setLockCfg] = useState(loadLock);
  const [locked, setLocked] = useState(() => !!loadLock());
  const hiddenAt = useRef(0);
  useEffect(() => {
    const onVis = () => {
      const cfg = loadLock();
      if (!cfg) return;
      if (document.hidden) {
        hiddenAt.current = Date.now();
        if (cfg.delay === 0) setLocked(true);
      } else if (hiddenAt.current && Date.now() - hiddenAt.current >= cfg.delay * 60000) {
        setLocked(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [net, setNet] = useState(() => (sync ? sync.snapshot() : null));
  // students with a parent connected on Telegram (online only; empty in demo or before the tables exist)
  const [tgLinked, setTgLinked] = useState(() => new Map());
  const [claimed, setClaimed] = useState(() => new Set());
  const refreshLinked = useCallback(() => {
    if (isDemo || !navigator.onLine) return;
    loadLinked().then((r) => setTgLinked(r.linked)).catch(() => {});
    claimedStudents().then(setClaimed);
  }, []);
  useEffect(() => (sync ? sync.subscribe(setNet) : undefined), []);
  // attendance and tests have their own offline queue; show it in the same pill
  const [cw, setCw] = useState(() => classwork?.snapshot() || { pending: 0, syncing: false, error: '' });
  useEffect(() => (classwork ? classwork.subscribe(setCw) : undefined), []);

  const [tab, setTab] = useState('overview');
  const [batchId, setBatchId] = useState(null);
  const [batchFilter, setBatchFilter] = useState('all');
  const [admFilters, setAdmFilters] = useState(NO_ADM_FILTERS);
  const openBatch = (id, filter = 'all') => {
    setBatchFilter(filter);
    setBatchId(id);
  };
  // Admissions: a screen opened from the Tools list on Overview. Applications are loaded only when it opens.
  const [adm, setAdm] = useState(false);
  const [statFilters, setStatFilters] = useState(NO_FILTERS);
  const [apps, setApps] = useState(null);
  const [appsError, setAppsError] = useState('');
  const [newApps, setNewApps] = useState(0);
  const [delApps, setDelApps] = useState([]);
  const refreshDelApps = useCallback(() => loadDeletedApplications().then(setDelApps), []);
  const [month, setMonth] = useState(currentMonth());
  const [sheet, setSheet] = useState(null);
  const wide = useWide();
  // The + button steps aside while scrolling down and returns on scrolling up, so it never covers what is underneath.
  const [fabAway, setFabAway] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setFabAway(y > last && y > 80);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const [unread, setUnread] = useState(0);
  const [unreadTick, setUnreadTick] = useState(0);
  useEffect(() => {
    if (isDemo || !navigator.onLine || sheet?.type !== 'settings') return;
    unreadCount().then(setUnread);
  }, [sheet?.type, unreadTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const [look, setLook] = useState(loadLook);
  const lookRef = useRef(look);
  lookRef.current = look;
  useEffect(() => watchSystem(() => lookRef.current), []);
  // Android/browser Back steps back one level at a time: a sub-page (Appearance...) -> Settings -> closed, a batch ->
  // its tab, another tab -> Overview; only Back on a clean Overview leaves the app.
  // Browsers (Chrome on Android) skip history entries that were added without a fresh tap, and an app can't tell. So
  // the app only ever adds ONE entry, at the tap that leaves the clean Overview. Each Back that still leaves the app
  // "deep" steps one level in the app and then returns to that entry with history.forward(), which has no such limit.
  const nav = useRef({});
  nav.current = { sheet, batchId, tab, adm };
  const deep = tab !== 'overview' || !!batchId || !!sheet || adm;
  const pushed = useRef(false);
  const skipPop = useRef(0);
  useEffect(() => {
    if (deep && !pushed.current) {
      pushed.current = true;
      history.pushState({ fee: 1 }, '');
    } else if (!deep && pushed.current) {
      pushed.current = false; // back at Overview from inside the app: drop the unused entry
      skipPop.current += 1;
      history.go(-1);
    }
  });
  useEffect(() => {
    const onPop = () => {
      if (skipPop.current) {
        skipPop.current -= 1;
        return;
      }
      if (!pushed.current) return;
      const n = nav.current;
      let stillDeep = true;
      if (n.sheet) {
        setSheet(n.sheet.back ? n.sheet.back : n.sheet.from === 'settings' ? { type: 'settings' } : null);
        stillDeep = !!n.sheet.back || n.sheet.from === 'settings' || n.tab !== 'overview' || !!n.batchId || n.adm;
      } else if (n.adm) {
        setAdm(false);
        stillDeep = n.tab !== 'overview';
      } else if (n.batchId) {
        setBatchId(null);
        stillDeep = n.tab !== 'overview';
      } else {
        setTab('overview');
        stillDeep = false;
      }
      if (stillDeep) {
        skipPop.current += 1;
        history.forward(); // we are on the entry below ours: step back up onto it
      } else {
        pushed.current = false;
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(refreshLinked, [refreshLinked, tab, sheet?.type]);

  // swipe between the five main tabs on a phone
  const [appEl, setAppEl] = useState(null);
  const pageRef = useRef(null);
  const [swipeDir, setSwipeDir] = useState(null);
  const tabIndex = TAB_ORDER.indexOf(tab);
  const onPhone = typeof matchMedia === 'function' && !matchMedia('(min-width: 900px)').matches;
  const goSwipe = useCallback((next, dir) => {
    buzz();
    setSwipeDir(dir > 0 ? 'right' : 'left');
    setTab(TAB_ORDER[next]);
    setBatchId(null);
  }, []);
  useSwipeTabs({ area: appEl, pageRef, enabled: onPhone && tabIndex >= 0 && !batchId && !adm && !sheet && !locked, index: tabIndex, count: TAB_ORDER.length, onGo: goSwipe });
  const changeLook = (l) => {
    setLook(l);
    applyLook(l);
    saveLook(l);
  };
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  // `action` is an optional { label, href } link or { label, onClick } button shown inside the toast
  // (e.g. send a receipt, or undo a delete).
  const flash = useCallback((msg, action) => {
    setToast({ msg, action });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), action ? 8000 : 2600);
  }, []);

  // A sheet opening takes over the bottom of the screen, so an old toast shouldn't cover it.
  useEffect(() => {
    if (sheet) setToast(null);
  }, [sheet]);

  const reload = useCallback(async () => {
    try {
      setData(await backend.load());
      setLoadError('');
    } catch (e) {
      setLoadError(e.message || String(e));
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Run a write, refresh, and report. Returns true when it worked.
  // Writes run one at a time, in order, so a quick second tap can't be overwritten by the
  // refresh from the first. A failed write reloads from the server, undoing any instant change.
  const queue = useRef(Promise.resolve());
  const act = useCallback(
    (fn, okMsg) => {
      const run = queue.current.then(async () => {
        try {
          await fn();
          await reload();
          if (okMsg) flash(okMsg);
          return true;
        } catch (e) {
          flash('Could not save: ' + (e.message || e));
          await reload();
          return false;
        }
      });
      queue.current = run;
      return run;
    },
    [reload, flash],
  );

  // Pick up changes made on other devices when this one is switched back to (and every minute
  // while open). It waits behind any pending save, and a failed refresh is ignored quietly
  // so a weak connection never replaces the screen with an error.
  useEffect(() => {
    let last = Date.now();
    const refresh = (force) => {
      if (document.visibilityState !== 'visible') return;
      if (!force && Date.now() - last < 5000) return;
      last = Date.now();
      queue.current = queue.current.then(async () => {
        try {
          setData(await backend.load());
        } catch {
          /* ignore */
        }
      });
    };
    const onShow = () => refresh(false);
    const timer = setInterval(() => refresh(true), 60000);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('focus', onShow);
    };
  }, []);

  // The moment the signal comes back, send what is waiting and refresh.
  useEffect(() => {
    if (!sync) return undefined;
    const back = () => {
      queue.current = queue.current.then(reload);
    };
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, [reload]);

  // A change the server refused while syncing is reported once.
  useEffect(() => {
    if (net?.error) {
      flash(net.error);
      sync.clearError();
    }
  }, [net?.error, flash]);

  useEffect(() => {
    if (cw.error) {
      flash(cw.error);
      classwork.clearError();
    }
  }, [cw.error, flash]);
  // keep attendance and tests on the device so they open with no signal
  useEffect(() => {
    if (data && classwork && !isDemo) warmClasswork(data.batches.map((b) => b.id));
  }, [data]);

  // Moves students to another batch from a month on (used by Move and by year-end Promote), with Undo.
  const doMove = (moving, dest, fromMonth, promote) => {
    const rows = moving.map((s) => ({ id: s.id, ...withBatchMove(s, dest.id, fromMonth, currentMonth()) }));
    const undoRows = moving.map((s) => ({ id: s.id, batch_id: s.batch_id, batch_history: s.batch_history ?? null }));
    close();
    let kept = true;
    act(async () => {
      kept = await backend.moveStudents(rows);
    }).then((ok) => {
      if (ok) {
        flash(
          `${promote ? 'Promoted' : 'Moved'} ${rows.length} student${rows.length === 1 ? '' : 's'} to ${dest.name}${fromMonth > currentMonth() ? ` from ${monthLabel(fromMonth)}` : ''}${kept ? '' : ' (history not saved: run add-move-history.sql in Supabase)'}`,
          { label: 'Undo', onClick: () => act(() => backend.moveStudents(undoRows), 'Moved back') },
        );
      }
    });
  };

  const syncNow = () => act(async () => {}).then(() => flash(sync.snapshot().pending ? 'Still offline: changes are saved on this device' : 'Up to date'));

  // Show a payment change on screen straight away; the server catches up behind it.
  const showPayment = useCallback((p) => {
    setData((d) => {
      if (p.id) return { ...d, payments: d.payments.map((x) => (x.id === p.id ? { ...x, ...p } : x)) };
      return { ...d, payments: [...d.payments, { ...p, id: `pending-${Date.now()}` }] };
    });
  }, []);
  const hidePayments = useCallback((ids) => {
    setData((d) => ({ ...d, payments: d.payments.filter((x) => !ids.includes(x.id)) }));
  }, []);

  const view = useMemo(() => (data ? monthView(data, month) : null), [data, month]);
  const dues = useMemo(() => (data ? dueList(data, month) : []), [data, month]);

  // Several applicants at once (Admissions → Select). Status changes skip anyone already enrolled.
  const bulkApps = async (kind, ids, done) => {
    if (kind === 'delete') return setSheet({ type: 'adelmany', ids, done });
    const targets = (apps || []).filter((a) => ids.includes(a.id) && a.status !== 'enrolled' && a.status !== kind);
    for (const a of targets) if (!(await patchApp(a.id, { status: kind }))) return;
    const skipped = ids.length - targets.length;
    flash(`${targets.length} marked as ${STATUS_LABEL[kind].toLowerCase()}${skipped ? `. ${skipped} skipped (already ${kind === 'counselled' ? 'counselled or' : ''} enrolled)` : ''}`);
    done?.();
  };

  const loadApps = useCallback(async () => {
    if (isDemo) return;
    try {
      setApps(await loadApplications());
      setAppsError('');
    } catch {
      setAppsError(navigator.onLine ? 'Couldn’t load applications. Check that supabase/add-admissions.sql has been run in Supabase.' : 'Admissions needs internet. Try again when you are back online.');
    }
  }, []);
  useEffect(() => {
    if (adm) loadApps();
  }, [adm, loadApps]);
  useEffect(() => {
    if (!isDemo) refreshDelApps();
  }, [isDemo, refreshDelApps]);
  // The red number on the Overview row: refreshed when you come back to Overview or switch back to the app.
  useEffect(() => {
    if (apps) setNewApps(apps.filter((a) => a.status === 'new').length);
  }, [apps]);
  useEffect(() => {
    if (isDemo || adm) return undefined;
    const refresh = () => document.visibilityState === 'visible' && newApplicantCount().then(setNewApps);
    refresh();
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [adm, tab, sheet?.type]);
  const dups = useMemo(() => (apps ? possibleDuplicates(apps, data?.students || []) : new Set()), [apps, data]);
  // A change shows at once; if the server refuses it, the old value comes back.
  const patchApp = async (id, patch, okMsg) => {
    const before = apps;
    setApps((list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    try {
      await updateApplication(id, patch);
      if (okMsg) flash(okMsg);
      return true;
    } catch (e) {
      setApps(before);
      flash('Could not save: ' + (e.message || e));
      return false;
    }
  };

  // Undo for deleted applications: take them out of the bin again.
  const undoApps = async (ids) => {
    try {
      await Promise.all(ids.map((id) => restoreApplication(id)));
      await loadApps();
      refreshDelApps();
      flash(ids.length === 1 ? 'Application restored' : `${ids.length} applications restored`);
    } catch (e) {
      flash('Could not undo: ' + (e.message || e));
    }
  };

  if (loadError) {
    return (
      <div className="center">
        <div className="stack" style={{ maxWidth: 360 }}>
          <h2>Could not load your data</h2>
          <p className="muted">{loadError}</p>
          <p className="muted">If this is a new Supabase project, check that supabase/schema.sql has been run.</p>
          <button className="btn" onClick={reload}>Try again</button>
        </div>
      </div>
    );
  }
  if (!data) return <SkelScreen />;

  const close = () => setSheet(null);
  // sheets opened from Settings go back to Settings when closed
  const closeBack = () => (sheet?.back ? setSheet(sheet.back) : sheet?.from === 'settings' ? setSheet({ type: 'settings' }) : setSheet(null));
  const closeAfter = (promise) => promise.then((ok) => {
    if (ok) close();
    return ok;
  });

  const goTab = (t) => {
    setSwipeDir(null);
    setTab(t);
    setBatchId(null);
    setAdm(false);
  };
  const detail = batchId ? view.batches.find((b) => b.batch.id === batchId) : null;

  const openPay = (student, forMonth, fromHistory = false) =>
    setSheet({ type: 'pay', studentId: student.id, month: forMonth, fromHistory });
  // Closing a payment opened from a student's history goes back to that history.
  const closePay = () => (sheet?.fromHistory ? setSheet({ type: 'history', studentId: sheet.studentId }) : sheet?.back ? setSheet(sheet.back) : close());
  const receiptAction = (student, batch, p, balance = 0) => {
    const c = receiptContact(student);
    if (!c) return undefined;
    const href = waLink(
      c.phone,
      receiptText({ name: student.name, amount: p.amount, monthLabel: monthLabel(p.month), batchName: batch.name, paidOn: longDateLabel(p.paid_on), balance, to: c.to }),
    );
    return href ? { label: `Send receipt to ${c.role.toLowerCase()}`, href } : undefined;
  };
  // After a delete: say so, with an Undo that brings it straight back.
  const undoable = (ok, msg, restore) => {
    if (ok) flash(msg, { label: 'Undo', onClick: () => act(restore, 'Restored') });
    return ok;
  };
  const backup = async () => {
    try {
      const dump = await backend.backup();
      // Applications live only on the server, so they are left out (with a note) when there is no connection.
      let applications = null;
      try {
        if (navigator.onLine !== false) applications = await loadAllApplications();
      } catch {}
      let testData = null;
      try {
        if (navigator.onLine !== false) testData = await loadAllExams();
      } catch {}
      try {
        if (navigator.onLine !== false) testData = { ...(testData || {}), class_days: await loadAllClassDays() };
      } catch {}
      const out = { app: 'bioverse-fee-register', version: 3, exported_at: new Date().toISOString(), ...dump, ...(applications ? { applications } : {}), ...(testData || {}) };
      download(`fee-register-backup-${todayISO()}.json`, JSON.stringify(out, null, 2), 'application/json');
      const base = `${dump.students.length} students, ${dump.payments.length} payments`;
      flash(applications ? `Backup saved: ${base}, ${applications.length} applications${testData ? `, ${testData.exams.length} tests` : ''}` : `Backup saved: ${base}. Applications and tests were left out (needs internet)`);
    } catch (e) {
      flash('Backup failed: ' + (e.message || e));
    }
  };
  const newBatch = () => setSheet({ type: 'batch' });
  const addStudent = (defaultBatchId) => {
    if (!data.batches.length) return setSheet({ type: 'batch' });
    setSheet({ type: 'student', defaultBatchId });
  };

  const wideAdm = wide && adm;
  const inlineApp = wideAdm && sheet?.type === 'application';
  let body;
  let fabEl = null;
  if (adm === 'stats' && tab === 'overview') {
    body = (
      <AdmissionStats
        apps={apps}
        error={appsError}
        filters={statFilters}
        onFilter={(k) => setSheet({ type: 'statfilter', key: k })}
        onClear={() => setStatFilters(NO_FILTERS)}
        onDrill={(d) => setSheet({ type: 'statlist', ...d })}
        onRetry={loadApps}
        onBack={() => setAdm(false)}
      />
    );
  } else if (adm && tab === 'overview') {
    body = <Admissions apps={apps} error={appsError} dups={dups} onCsv={() => { download(`admissions-${todayISO()}.csv`, toCsv(applicationsCsvRows(apps))); flash(`Saved ${apps.length} applications as a spreadsheet file`); }} onRetry={loadApps} onBack={() => setAdm(false)} onOpen={(id) => setSheet({ type: 'application', id })} onMenu={(id) => setSheet({ type: 'amenu', id })} onFilters={() => setSheet({ type: 'admfilters' })} filters={admFilters} onBulk={bulkApps} flash={flash} detail={wideAdm ? null : undefined} activeId={inlineApp ? sheet.id : null} />;
  } else if (tab === 'search') {
    body = (
      <Search
        students={data.students}
        batches={data.batches}
        dues={dues}
        onOpen={(s) => setSheet({ type: 'history', studentId: s.id })}
        onOpenBatch={(id) => { setSwipeDir(null); setTab('batches'); openBatch(id); }}
      />
    );
  } else if (tab === 'collected') {
    body = <Collected data={data} onOpen={(student, m) => openPay(student, m)} />;
  } else if (tab === 'due') {
    body = <Due list={dues} batches={data.batches} month={month} setMonth={setMonth} onPay={openPay} tg={tgLinked} claimed={claimed} />;
  } else if (detail) {
    body = (
      <BatchDetail
        v={detail}
        initialFilter={batchFilter}
        month={month}
        setMonth={setMonth}
        onBack={() => setBatchId(null)}
        onPay={openPay}
        onEditStudent={(student) => setSheet({ type: 'student', student })}
        onEditBatch={() => setSheet({ type: 'batch', batch: detail.batch })}
        onPromote={() => setSheet({ type: 'promote', batch: detail.batch })}
        onTests={isDemo ? undefined : () => setSheet({ type: 'exams', batchId: detail.batch.id })}
        onAttendance={isDemo ? undefined : () => setSheet({ type: 'attendance', batchId: detail.batch.id })}
        onAddStudent={() => addStudent(detail.batch.id)}
        onDeleteMany={(ids, done) => setSheet({ type: 'bulkdelete', ids, done })}
        onMoveMany={(ids, done) => setSheet({ type: 'move', ids, done })}
        onStudentMenu={(student, selectThis) => setSheet({ type: 'smenu', student, selectThis })}
      />
    );
  } else if (tab === 'batches') {
    body = (
      <Batches
        view={view}
        onOpenBatch={openBatch}
        onEditBatch={(batch) => setSheet({ type: 'batch', batch })}
        onBatchMenu={(batch) => setSheet({ type: 'bmenu', batch })}
        onNewBatch={newBatch}
      />
    );
  } else {
    body = (
      <>
        <Overview
          view={view}
          month={month}
          setMonth={setMonth}
          isDemo={isDemo}
          onOpenBatch={openBatch}
          onNewBatch={newBatch}
          onImport={() => setSheet({ type: 'import' })}
          onReport={() => setSheet({ type: 'report' })}
          onBackup={backup}
          onRestoreFile={() => setSheet({ type: 'restore' })}
          onAdmissions={() => setAdm(true)}
          onAttendance={() => (data.batches.length === 1 ? setSheet({ type: 'attendance', batchId: data.batches[0].id }) : setSheet({ type: 'attendance-pick' }))}
          onAdmissionStats={() => setAdm('stats')}
          onPaid={() => setSheet({ type: 'paidlist' })}
          onBatchMenu={(batch) => setSheet({ type: 'bmenu', batch })}
          onDue={() => goTab('due')}
          today={todayISO()}
          idle={!sheet}
          onMarkToday={(batchId) => setSheet({ type: 'attendance', batchId })}
          newApps={newApps}
          onTrash={() => setSheet({ type: 'trash' })}
          onAppearance={() => setSheet({ type: 'appearance' })}
          trashCount={data.trash.batches.length + data.trash.students.length + delApps.length}
          onSignOut={signOutSafe}
        />
      </>
    );
    if (view.batches.length > 0)
      fabEl = (
        <div className={'fabwrap' + (fabAway ? ' away' : '')}>
          <button className="fab" aria-label="Add student" onClick={() => addStudent()}>
            <Icon.Plus width={24} height={24} strokeWidth={2} />
          </button>
        </div>
      );
  }

  // Sheets
  let sheetEl = null;
  if (sheet?.type === 'pay') {
    const student = data.students.find((s) => s.id === sheet.studentId);
    const batch = student && data.batches.find((b) => b.id === student.batch_id);
    if (student && batch) {
      const byMonth = new Map();
      for (const p of data.payments) {
        if (p.student_id !== student.id) continue;
        if (!byMonth.has(p.month)) byMonth.set(p.month, []);
        byMonth.get(p.month).push(p);
      }
      const options = new Set(monthsBetween(student.joined_month, currentMonth()));
      options.add(sheet.month);
      byMonth.forEach((_p, m) => options.add(m));
      sheetEl = (
        <PaymentSheet
          student={student}
          batch={batch}
          batches={data.allBatches || data.batches}
          month={sheet.month}
          monthOptions={[...options].sort()}
          paymentsByMonth={byMonth}
          onClose={closePay}
          onSave={(p) => {
            buzz();
            showPayment(p);
            closePay();
            const before = byMonth.get(p.month) || [];
            const after = p.id ? before.map((x) => (x.id === p.id ? { ...x, ...p } : x)) : [...before, p];
            // editing an earlier instalment can leave the others flagged "settled" although the month is now short
            const stale = p.id ? staleSettled(before, after, feeOn(student, data.allBatches || data.batches, p.month)).filter((x) => x.id !== p.id) : [];
            for (const x of stale) {
              showPayment({ ...x, settled: false });
              act(() => backend.savePayment({ ...x, settled: false }));
            }
            const others = before.filter((x) => x.id !== p.id).reduce((t, x) => t + x.amount, 0);
            const balance = p.settled ? 0 : Math.max(0, feeOn(student, data.allBatches || data.batches, p.month) - others - p.amount);
            act(() => backend.savePayment(p)).then((ok) => {
              if (ok) flash('Payment saved', receiptAction(student, batch, p, balance));
              if (ok && !isDemo && sheet.claimId) finishClaim(sheet.claimId).then(refreshLinked).catch(() => {});
              if (ok && !isDemo && p.amount > 0) sendReceipt({ student_id: student.id, amount: p.amount, month: p.month, balance, batch: batch.name, paid_on: longDateLabel(p.paid_on) });
            });
            return Promise.resolve(true);
          }}
          onRemove={(ids, m) => {
            const before = byMonth.get(m) || [];
            const all = before.every((x) => ids.includes(x.id));
            const after = before.filter((x) => !ids.includes(x.id));
            const stale = staleSettled(before, after, feeOn(student, data.allBatches || data.batches, m));
            hidePayments(ids);
            for (const x of stale) showPayment({ ...x, settled: false });
            closePay();
            for (const x of stale) act(() => backend.savePayment({ ...x, settled: false }));
            act(() => backend.removePayments(ids), all ? 'Marked as unpaid' : 'Payment removed');
            return Promise.resolve(true);
          }}
        />
      );
    }
  } else if (sheet?.type === 'paidlist') {
    sheetEl = <PaidList title={`Paid · ${monthLabel(month)}`} view={view} onClose={close} onOpen={(s) => setSheet({ type: 'history', studentId: s.id, back: sheet })} />;
  } else if (sheet?.type === 'history') {
    const student = data.students.find((s) => s.id === sheet.studentId);
    const batch = student && data.batches.find((b) => b.id === student.batch_id);
    if (student && batch) {
      sheetEl = (
        <StudentHistory
          student={student}
          batch={batch}
          batches={data.allBatches || data.batches}
          payments={data.payments.filter((p) => p.student_id === student.id)}
          tg={isDemo || !student.tg_token ? null : { count: tgLinked.get(student.id) || 0 }}
          onPay={(s, m) => openPay(s, m, true)}
          onEdit={(s) => setSheet({ type: 'student', student: s })}
          onClose={closeBack}
          flash={flash}
          onRefresh={reload}
        />
      );
    }
  } else if (sheet?.type === 'student') {
    sheetEl = (
      <StudentSheet
        student={sheet.student}
        batches={data.batches}
        defaultBatchId={sheet.defaultBatchId}
        month={month}
        paymentCount={sheet.student ? data.payments.filter((p) => p.student_id === sheet.student.id).length : 0}
        onClose={close}
        onSave={(s) => {
          const cur = sheet.student;
          if (s.id && cur && s.batch_id !== cur.batch_id) {
            // changing the batch is a move: keep the old months where they were
            const row = { id: s.id, ...withBatchMove(cur, s.batch_id, s.move_from || currentMonth(), currentMonth()) };
            return closeAfter(
              act(async () => {
                await backend.saveStudent({ ...s, batch_id: cur.batch_id });
                await backend.moveStudents([row]);
              }, 'Student updated'),
            );
          }
          return closeAfter(act(() => backend.saveStudent(s), s.id ? 'Student updated' : 'Student added'));
        }}
        onDelete={(id) =>
          closeAfter(act(() => backend.deleteStudent(id))).then((ok) =>
            undoable(ok, 'Student deleted', () => backend.restoreStudents([id])),
          )
        }
        onHistory={(s) => setSheet({ type: 'history', studentId: s.id })}
      />
    );
  } else if (sheet?.type === 'statlist' && apps) {
    const list = statApps(filterApplications(apps, statFilters), { k: sheet.k, status: sheet.status });
    const filterText = Object.entries(STAT_FILTERS)
      .filter(([k]) => statFilters[k].length)
      .map(([k, f]) => `${f.label}: ${statFilters[k].join(', ')}`)
      .join(' · ');
    sheetEl = (
      <StatList
        title={`${sheet.label}${sheet.month ? ' · ' + sheet.month : ''}`}
        subtitle={`${list.length} applicant${list.length === 1 ? '' : 's'}${filterText ? ' · ' + filterText : ''}`}
        apps={list}
        onOpen={(id) => setSheet({ type: 'application', id, back: sheet })}
        onClose={close}
      />
    );
  } else if (sheet?.type === 'admfilters') {
    const f = admFilters;
    const matching = (apps || []).filter((a) => (!f.cls || a.class === f.cls) && (!f.loc || a.batch_location === f.loc) && (!f.follow || (f.follow === 'coun' ? counsellingPending(a) : scholarshipPending(a))));
    sheetEl = (
      <AdmissionFilterSheet
        value={f}
        shown={matching.length}
        followCounts={{ coun: (apps || []).filter(counsellingPending).length, schol: (apps || []).filter(scholarshipPending).length }}
        onChange={(patch) => setAdmFilters((x) => ({ ...x, ...patch }))}
        onClear={() => setAdmFilters(NO_ADM_FILTERS)}
        onClose={close}
      />
    );
  } else if (sheet?.type === 'adelmany') {
    const list = (apps || []).filter((a) => sheet.ids.includes(a.id));
    sheetEl = (
      <BulkDeleteApps
        apps={list}
        onClose={close}
        onConfirm={async () => {
          for (const a of list) if (!(await patchApp(a.id, { deleted_at: new Date().toISOString() }))) return;
          setApps((cur) => cur.filter((x) => !sheet.ids.includes(x.id)));
          refreshDelApps();
          flash(`${list.length} application${list.length === 1 ? '' : 's'} deleted`, { label: 'Undo', onClick: () => undoApps(list.map((x) => x.id)) });
          sheet.done?.();
          close();
        }}
      />
    );
  } else if (sheet?.type === 'amenu') {
    const a = apps?.find((x) => x.id === sheet.id);
    sheetEl = a ? (
      <ApplicationMenu
        app={a}
        onClose={close}
        onOpen={() => setSheet({ type: 'application', id: a.id })}
        onEnroll={() => setSheet({ type: 'enroll', id: a.id })}
        onEdit={() => setSheet({ type: 'appedit', id: a.id })}
        onDelete={() => setSheet({ type: 'application', id: a.id, confirm: true })}
        onStatus={async (st) => {
          if (await patchApp(a.id, { status: st })) {
            close();
            flash(`Marked as ${STATUS_LABEL[st].toLowerCase()}`);
          }
        }}
        onFollow={async (patch) => {
          if (await patchApp(a.id, patch)) {
            close();
            flash('Saved');
          }
        }}
      />
    ) : null;
  } else if (sheet?.type === 'application') {
    const a = apps?.find((x) => x.id === sheet.id);
    sheetEl = a ? (
      <ApplicationSheet
        app={a}
        dup={dups.has(a.id)}
        startConfirm={sheet.confirm}
        inline={inlineApp}
        onClose={closeBack}
        onStatus={(st) => patchApp(a.id, { status: st })}
        onNote={(t) => patchApp(a.id, { notes: t })}
        onFollow={(patch) => patchApp(a.id, patch)}
        onDelete={async () => {
          const ok = await patchApp(a.id, { deleted_at: new Date().toISOString() });
          if (ok) {
            setApps((list) => list.filter((x) => x.id !== a.id));
            closeBack();
            flash('Application deleted', { label: 'Undo', onClick: () => undoApps([a.id]) });
            refreshDelApps();
          }
          return ok;
        }}
        onEdit={() => setSheet({ type: 'appedit', id: a.id, back: sheet.back })}
        onEnroll={() => setSheet({ type: 'enroll', id: a.id, back: sheet.back })}
        flash={flash}
      />
    ) : null;
  } else if (sheet?.type === 'enroll') {
    const a = apps?.find((x) => x.id === sheet.id);
    sheetEl = a ? (
      <EnrollSheet
        app={a}
        batches={data.batches}
        month={currentMonth()}
        dup={dups.has(a.id)}
        onBack={() => setSheet({ type: 'application', id: a.id })}
        onClose={() => setSheet({ type: 'application', id: a.id })}
        onConfirm={async (batchId) => {
          const batch = data.batches.find((b) => b.id === batchId);
          if (!batch) return false;
          // the student first, then the application is marked Enrolled. The student has the application's id,
          // so if the second step fails, pressing Enroll again fixes it without adding a second student.
          const added = await act(() => backend.saveStudent(studentFromApplication(a, batchId, currentMonth())));
          if (!added) return false;
          const marked = await patchApp(a.id, { status: 'enrolled', student_id: a.id });
          if (!marked) {
            flash('Student added, but could not mark the application as enrolled. Press Enroll again.');
            return false;
          }
          flash(`${a.student_name} added to ${batch.name}`);
          setSheet({ type: 'application', id: a.id });
          return true;
        }}
      />
    ) : null;
  } else if (sheet?.type === 'appedit') {
    const a = apps?.find((x) => x.id === sheet.id);
    sheetEl = a ? (
      <ApplicationEdit
        app={a}
        onClose={() => setSheet({ type: 'application', id: a.id, back: sheet.back })}
        onSave={async (patch) => {
          const ok = await patchApp(a.id, patch, 'Details saved');
          if (ok) {
            loadApps(); // the percentage is worked out by the database
            setSheet({ type: 'application', id: a.id, back: sheet.back });
          }
          return ok;
        }}
      />
    ) : null;
  } else if (sheet?.type === 'batch') {
    sheetEl = (
      <BatchSheet
        batch={sheet.batch}
        studentCount={sheet.batch ? data.students.filter((s) => s.batch_id === sheet.batch.id).length : 0}
        paymentCount={
          sheet.batch
            ? (() => {
                const ids = new Set(data.students.filter((s) => s.batch_id === sheet.batch.id).map((s) => s.id));
                return data.payments.filter((p) => ids.has(p.student_id)).length;
              })()
            : 0
        }
        startConfirm={sheet.confirm}
        onClose={close}
        onSave={(b) => {
          // a changed fee on an existing batch is recorded from the chosen month, so earlier months keep theirs
          const old = b.id && data.batches.find((x) => x.id === b.id);
          const row = old && b.fee !== old.fee ? { ...b, ...withFeeChange(old, b.fee, b.from || currentMonth()) } : { ...b, fee: old ? old.fee : b.fee };
          return closeAfter(act(() => backend.saveBatch(row), b.id ? 'Batch updated' : 'Batch created'));
        }}
        onDelete={(id) =>
          closeAfter(act(() => backend.deleteBatch(id))).then((ok) => {
            if (ok && batchId === id) setBatchId(null);
            return undoable(ok, 'Batch deleted', () => backend.restoreBatch(id));
          })
        }
      />
    );
  } else if (sheet?.type === 'bmenu') {
    const b = sheet.batch;
    sheetEl = (
      <BatchMenu
        batch={b}
        students={data.students.filter((x) => x.batch_id === b.id).length}
        onClose={close}
        onOpen={() => {
          close();
          openBatch(b.id);
        }}
        onAdd={() => addStudent(b.id)}
        onEdit={() => setSheet({ type: 'batch', batch: b })}
        onPromote={() => setSheet({ type: 'promote', batch: b })}
        onDelete={() => setSheet({ type: 'batch', batch: b, confirm: true })}
      />
    );
  } else if (sheet?.type === 'smenu' && detail) {
    const st = sheet.student;
    sheetEl = (
      <StudentMenu
        student={st}
        batchName={detail.batch.name}
        onClose={close}
        onEdit={() => setSheet({ type: 'student', student: st })}
        onMove={() => setSheet({ type: 'move', ids: [st.id] })}
        onHistory={() => setSheet({ type: 'history', studentId: st.id })}
        onSelect={() => {
          close();
          sheet.selectThis?.();
        }}
        onDelete={() => setSheet({ type: 'bulkdelete', ids: [st.id] })}
      />
    );
  } else if (sheet?.type === 'statfilter' && apps) {
    const k = sheet.key;
    const f = STAT_FILTERS[k];
    const counts = {};
    // the number next to each option = how many applicants it would match with the OTHER filters applied
    const others = apps.filter((a) => Object.entries(STAT_FILTERS).every(([kk, ff]) => kk === k || !statFilters[kk].length || statFilters[kk].includes(ff.get(a))));
    for (const a of others) counts[f.get(a)] = (counts[f.get(a)] || 0) + 1;
    sheetEl = (
      <StatFilterSheet
        filterKey={k}
        selected={statFilters[k]}
        counts={counts}
        onToggle={(o) => setStatFilters((p) => ({ ...p, [k]: p[k].includes(o) ? p[k].filter((x) => x !== o) : [...p[k], o] }))}
        onClearOne={() => setStatFilters((p) => ({ ...p, [k]: [] }))}
        onClose={close}
      />
    );
  } else if (sheet?.type === 'bulkdelete') {
    const gone = new Set(sheet.ids);
    sheetEl = (
      <BulkDeleteSheet
        students={data.students.filter((s) => gone.has(s.id))}
        paymentCount={data.payments.filter((p) => gone.has(p.student_id)).length}
        onClose={close}
        onConfirm={() => {
          // remove them from the screen at once; the server catches up behind
          setData((d) => ({
            ...d,
            students: d.students.filter((s) => !gone.has(s.id)),
            payments: d.payments.filter((p) => !gone.has(p.student_id)),
          }));
          close();
          sheet.done?.();
          const ids = [...gone];
          act(() => backend.deleteStudents(ids)).then((ok) =>
            undoable(ok, `${ids.length} student${ids.length === 1 ? '' : 's'} deleted`, () => backend.restoreStudents(ids)),
          );
        }}
      />
    );
  } else if (sheet?.type === 'move' && detail) {
    const mv = new Set(sheet.ids);
    const from = detail.batch;
    sheetEl = (
      <MoveSheet
        students={data.students.filter((s) => mv.has(s.id))}
        from={from}
        batches={data.batches}
        onClose={close}
        month={month}
        onConfirm={(dest, fromMonth) => {
          sheet.done?.();
          doMove(data.students.filter((s) => mv.has(s.id)), dest, fromMonth);
        }}
      />
    );
  } else if (sheet?.type === 'promote') {
    sheetEl = <PromoteSheet from={sheet.batch} students={data.students} batches={data.batches} onClose={close} onConfirm={(moving, dest, fromMonth) => doMove(moving, dest, fromMonth, true)} />;
  } else if (sheet?.type === 'restore') {
    sheetEl = (
      <RestoreSheet
        loadCurrent={async () => {
          const cur = await backend.backup();
          try {
            if (navigator.onLine !== false) cur.applications = await loadAllApplications();
          } catch {}
          try {
            if (navigator.onLine !== false) Object.assign(cur, await loadAllExams());
          } catch {}
          try {
            if (navigator.onLine !== false) cur.class_days = await loadAllClassDays();
          } catch {}
          return cur;
        }}
        onClose={closeBack}
        onRestore={(plan) =>
          closeAfter(
            act(
              async () => {
                await backend.restore(plan);
                await restoreApplications(plan.applications || []);
                if (plan.exams?.length || plan.marks?.length) await restoreExams(plan.exams, plan.marks);
                if (plan.classDays?.length) await restoreClassDays(plan.classDays);
                if (plan.applications?.length) loadApps();
              },
              [
                plan.students.length && `${plan.students.length} student${plan.students.length === 1 ? '' : 's'}`,
                plan.payments.length && `${plan.payments.length} payment${plan.payments.length === 1 ? '' : 's'}`,
                plan.applications?.length && `${plan.applications.length} application${plan.applications.length === 1 ? '' : 's'}`,
                plan.exams?.length && `${plan.exams.length} test${plan.exams.length === 1 ? '' : 's'}`,
                plan.marks?.length && `${plan.marks.length} mark${plan.marks.length === 1 ? '' : 's'}`,
              ].filter(Boolean).join(', ').replace(/^/, 'Restored ') ,
            ),
          )
        }
      />
    );
  } else if (sheet?.type === 'assistant') {
    sheetEl = (
      <AssistantSheet
        data={data}
        onClose={close}
        onOpenStudent={(student, m) => setSheet({ type: 'pay', studentId: student.id, month: m, back: { type: 'assistant' } })}
        onOpenApp={async (id) => {
          if (!apps?.some((a) => a.id === id)) await loadApps();
          setSheet({ type: 'application', id, back: { type: 'assistant' } });
        }}
      />
    );
  } else if (sheet?.type === 'settings') {
    sheetEl = (
      <SettingsSheet
        onClose={close}
        onAppearance={() => setSheet({ type: 'appearance', from: 'settings' })}
        onAbout={() => setSheet({ type: 'about', from: 'settings' })}
        lockCfg={lockCfg}
        onLock={() => setSheet({ type: 'lock', from: 'settings' })}
        onBackup={backup}
        onRestore={() => setSheet({ type: 'restore', from: 'settings' })}
        onTrash={() => setSheet({ type: 'trash', from: 'settings' })}
        trashCount={data.trash.batches.length + data.trash.students.length + delApps.length}
        isDemo={isDemo}
        isGuest={isGuest}
        onExitDemo={exitGuest}
        onSignOut={signOutSafe}
        net={isDemo ? null : net}
        onSyncNow={syncNow}
        onReminders={() => setSheet({ type: 'reminders', from: 'settings' })}
        onAnnounce={() => setSheet({ type: 'announce', from: 'settings' })}
        onMessages={() => setSheet({ type: 'messages', from: 'settings' })}
        onClaims={() => setSheet({ type: 'claims', from: 'settings' })}
        onBackupNow={async () => {
          flash('Backing up…');
          try {
            const r = await backupNow();
            flash(r.problems?.length ? `Backup problem: ${r.problems[0]}` : r.sent ? `Backed up and sent to Telegram (${r.line})` : r.saved ? `Backed up (${r.line}). Not sent to Telegram: no chat connected` : 'Backup did not save');
          } catch (e) {
            flash(`Backup failed: ${e.message || e}`);
          }
        }}
        claims={claimed.size}
        unread={unread}
      />
    );
  } else if (sheet?.type === 'lock') {
    sheetEl = <LockSheet cfg={lockCfg} onChanged={() => setLockCfg(loadLock())} onClose={closeBack} />;
  } else if (sheet?.type === 'about') {
    sheetEl = <AboutSheet onClose={closeBack} />;
  } else if (sheet?.type === 'exams') {
    const batch = data.batches.find((b) => b.id === sheet.batchId);
    sheetEl = batch ? <ExamsSheet onClose={close} batch={batch} students={data.students} flash={flash} /> : null;
  } else if (sheet?.type === 'attendance-pick') {
    sheetEl = <AttendancePick onClose={close} batches={data.batches} students={data.students} onPick={(batchId) => setSheet({ type: 'attendance', batchId })} />;
  } else if (sheet?.type === 'attendance') {
    const batch = data.batches.find((b) => b.id === sheet.batchId);
    sheetEl = batch ? <AttendanceSheet onClose={close} batch={batch} students={data.students} today={todayISO()} flash={flash} /> : null;
  } else if (sheet?.type === 'claims') {
    sheetEl = (
      <ClaimsSheet
        onClose={() => { closeBack(); refreshLinked(); }}
        students={data.students}
        flash={flash}
        onRecord={(c, month) => setSheet({ type: 'pay', studentId: c.student_id, month: month || currentMonth(), claimId: c.id })}
      />
    );
  } else if (sheet?.type === 'announce') {
    sheetEl = <AnnounceSheet onClose={closeBack} batches={data.batches} students={data.students} flash={flash} />;
  } else if (sheet?.type === 'messages') {
    sheetEl = <MessagesSheet onClose={() => { closeBack(); setUnreadTick((n) => n + 1); }} students={data.students} flash={flash} />;
  } else if (sheet?.type === 'reminders') {
    sheetEl = <RemindersSheet onClose={closeBack} onChanged={refreshLinked} flash={flash} />;
  } else if (sheet?.type === 'appearance') {
    sheetEl = <AppearanceSheet look={look} onChange={changeLook} onClose={closeBack} />;
  } else if (sheet?.type === 'trash') {
    sheetEl = (
      <Trash
        trash={data.trash}
        apps={delApps}
        onRestoreApp={async (id) => {
          try {
            await restoreApplication(id);
            flash('Application restored');
            refreshDelApps();
            if (apps) loadApps();
            else newApplicantCount().then(setNewApps);
          } catch (e) {
            flash('Could not restore: ' + (e.message || e));
          }
        }}
        onPurgeApp={async (a) => {
          try {
            await purgeApplication(a);
            flash('Deleted forever');
            refreshDelApps();
          } catch (e) {
            flash('Could not delete: ' + (e.message || e));
          }
        }}
        onClose={closeBack}
        onRestoreStudent={(id) => act(() => backend.restoreStudents([id]), 'Student restored')}
        onRestoreBatch={(id) => act(() => backend.restoreBatch(id), 'Batch restored')}
        onPurgeStudent={(id) => act(() => backend.purgeStudents([id]), 'Deleted forever')}
        onPurgeBatch={(id) => act(() => backend.purgeBatch(id), 'Deleted forever')}
        onRestoreAll={async () => {
          flash('Restoring…');
          const hasBin = data.trash.batches.length + data.trash.students.length > 0;
          if (hasBin) act(() => backend.restoreTrash(newestInBin(data.trash)), 'Everything restored');
          if (delApps.length) {
            try {
              await Promise.all(delApps.map((a) => restoreApplication(a.id)));
              if (!hasBin) flash('Everything restored');
              refreshDelApps();
              if (apps) loadApps();
              else newApplicantCount().then(setNewApps);
            } catch (e) {
              flash('Could not restore applications: ' + (e.message || e));
              refreshDelApps();
            }
          }
        }}
        onPurgeAll={async () => {
          // empty the list on screen at once; the server catches up behind
          const hasBin = data.trash.batches.length + data.trash.students.length > 0;
          const upTo = newestInBin(data.trash);
          const gone = delApps;
          setData((d) => ({ ...d, trash: { batches: [], students: [] } }));
          setDelApps([]);
          flash('Emptying…');
          if (hasBin) act(() => backend.purgeTrash(upTo), 'Recently deleted emptied');
          if (gone.length) {
            try {
              await Promise.all(gone.map((a) => purgeApplication(a)));
              if (!hasBin) flash('Recently deleted emptied');
            } catch (e) {
              flash('Could not delete some applications: ' + (e.message || e));
              refreshDelApps();
            }
          }
        }}
      />
    );
  } else if (sheet?.type === 'import') {
    sheetEl = (
      <ImportSheet
        batches={data.batches}
        students={data.students}
        defaultBatchId={batchId}
        onClose={close}
        onImport={(list) => closeAfter(act(() => backend.addStudents(list), `${list.length} students added`))}
      />
    );
  }

  if (inlineApp && body) body = cloneElement(body, { detail: sheetEl });

  return (
    <div className={'app' + (onPhone && tabIndex >= 0 && !batchId && !adm ? ' swipeable' : '')} ref={setAppEl}>
      {locked && lockCfg && (
        <LockScreen
          onUnlock={() => {
            hiddenAt.current = 0;
            setLocked(false);
          }}
          onForgot={() => {
            clearLock();
            setLockCfg(null);
            setLocked(false);
            if (!isDemo) signOutSafe();
          }}
        />
      )}
      {!isDemo && <SyncPill net={net && { ...net, online: net.online && cw.online !== false, pending: net.pending + cw.pending, syncing: net.syncing || cw.syncing }} />}
      <div className={'screen' + (swipeDir ? ` from-${swipeDir}` : '')} key={`${tab}-${batchId || ''}-${adm ? 'adm' : ''}`} ref={pageRef}>
        <SettingsContext.Provider value={() => setSheet({ type: 'settings' })}>{body}</SettingsContext.Provider>
      </div>
      {fabEl}
      {!sheet && (
        <div className={'fabwrap chatwrap' + (fabEl ? ' up' : '') + (fabAway ? ' away' : '')}>
          <button className="fab chat" aria-label="Ask the assistant" onClick={() => setSheet({ type: 'assistant' })}>
            <Icon.Chat width={22} height={22} strokeWidth={2} />
          </button>
        </div>
      )}

      <nav className="nav" aria-label="Main">
        <span className="nav-ind" style={{ '--i': tab === 'search' ? 2 : tab === 'collected' ? 3 : tab === 'due' ? 4 : tab === 'batches' || batchId ? 1 : 0 }} aria-hidden="true" />
        <button className={tab === 'overview' && !batchId ? 'on' : ''} onClick={() => goTab('overview')}>
          <Icon.Home width={22} height={22} /> Overview
        </button>
        <button className={tab === 'batches' || (batchId && tab !== 'due' && tab !== 'search' && tab !== 'collected') ? 'on' : ''} onClick={() => goTab('batches')}>
          <Icon.List width={22} height={22} /> Batches
        </button>
        <button className={tab === 'search' ? 'on' : ''} onClick={() => goTab('search')}>
          <Icon.Search width={22} height={22} /> Search
        </button>
        <button className={tab === 'collected' ? 'on' : ''} onClick={() => goTab('collected')}>
          <Icon.Rupee width={22} height={22} /> Collected
        </button>
        <button className={tab === 'due' ? 'on' : ''} onClick={() => goTab('due')}>
          <Icon.Clock width={22} height={22} /> Due
          {dues.length > 0 && <span className="badge" aria-label={`${dues.length} students due`}>{dues.length > 99 ? '99+' : dues.length}</span>}
        </button>
      </nav>

      <Leaving>{inlineApp ? null : sheetEl}</Leaving>
      <ConfirmHost />
      {sheet?.type === 'yearly' && <YearlyReport data={data} today={todayISO()} onClose={close} onSwitch={() => setSheet({ type: 'report' })} />}
      {sheet?.type === 'report' && (
        <Report
          onSwitch={() => setSheet({ type: 'yearly' })}
          view={view}
          data={data}
          today={todayISO()}
          month={month}
          onClose={close}
          onOpenBatch={(id, f) => {
            close();
            openBatch(id, f);
          }}
        />
      )}
      <Leaving ms={200}>
        {toast && (
          <div className="toast" role="status">
            <span>{toast.msg}</span>
            {toast.action?.href && (
              <a href={toast.action.href} target="_blank" rel="noreferrer" onClick={() => setToast(null)}>
                {toast.action.label}
              </a>
            )}
            {toast.action?.onClick && (
              <button
                onClick={() => {
                  setToast(null);
                  toast.action.onClick();
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </Leaving>
    </div>
  );
}
