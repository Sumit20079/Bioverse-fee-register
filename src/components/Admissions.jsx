import Avatar from './Avatar';
import { useMemo, useState } from 'react';
import SettingsBtn from './SettingsBtn';
import { Icon } from './Icons';
import { ago, copyText, counsellingPending, FORM_URL, formShareText, shareForm, mainParent, resultText, scholarshipPending, STATUS_LABEL } from '../lib/admissions';
import { telLink, waLink } from '../lib/format';
import { useHoldMenu } from '../lib/useHoldMenu';
import { usePullRefresh } from '../lib/usePullRefresh';
import { activeFilterCount } from './AdmissionFilterSheet';

const FILTERS = [
  ['all', 'All'],
  ['new', 'New'],
  ['counselled', 'Counselled'],
  ['enrolled', 'Enrolled'],
  ['dropped', 'Dropped'],
];


// One compact row: the link, with Copy, Share and the spreadsheet download beside it.
function FormLink({ flash, onCsv, canCsv }) {
  const copy = async () => flash((await copyText(FORM_URL)) ? 'Link copied' : 'Couldn’t copy. Press and hold the link to copy it.');
  const share = async () => {
    const r = await shareForm();
    // no share sheet on this device (e.g. a laptop): open WhatsApp with the message ready instead
    if (r === 'unsupported') window.open(`https://wa.me/?text=${encodeURIComponent(formShareText())}`, '_blank', 'noopener');
  };
  return (
    <div className="card form-link compact">
      <a className="copy url" href={FORM_URL} target="_blank" rel="noreferrer" aria-label="Admission form link">
        {FORM_URL.replace(/^https?:\/\//, '')}
      </a>
      <div className="adm-call">
        <button type="button" className="sbtn" onClick={copy}>
          <Icon.Copy /> Copy
        </button>
        <button type="button" className="sbtn primary" onClick={share}>
          <Icon.Share /> Share
        </button>
        {canCsv && (
          <button type="button" className="sbtn" onClick={onCsv} aria-label="Download all applications as a spreadsheet">
            <Icon.Download /> CSV
          </button>
        )}
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="stack pad adm-list" aria-busy="true" aria-label="Loading applications">
      {[0, 1, 2].map((i) => (
        <div key={i} className="card adm-card skel" style={{ '--i': i }}>
          <i className="l1" />
          <i className="l2" />
          <i className="l3" />
        </div>
      ))}
    </div>
  );
}

export default function Admissions({ apps, error, dups, onCsv, onRetry, onBack, onOpen, onMenu, onFilters, filters, onBulk, flash, detail, activeId }) {
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const { cls, loc, follow, sort } = filters;
  const hold = useHoldMenu((a) => !selecting && onMenu?.(a.id));
  const { pull, busy } = usePullRefresh(async () => {
    await onRetry();
    flash('Up to date');
  }, !selecting);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  const counts = useMemo(() => {
    const c = { all: 0, new: 0, counselled: 0, enrolled: 0, dropped: 0 };
    for (const a of apps || []) {
      c.all += 1;
      c[a.status] += 1;
    }
    return c;
  }, [apps]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = (apps || []).filter(
      (a) =>
        (filter === 'all' || a.status === filter) &&
        (!cls || a.class === cls) &&
        (!loc || a.batch_location === loc) &&
        (!follow || (follow === 'coun' ? counsellingPending(a) : scholarshipPending(a))) &&
        (!needle || `${a.student_name} ${a.school} ${a.admission_id}`.toLowerCase().includes(needle)),
    );
    if (sort === 'pct') list = [...list].sort((x, y) => (y.result_percent == null ? -1 : Number(y.result_percent)) - (x.result_percent == null ? -1 : Number(x.result_percent)));
    return list;
  }, [apps, filter, q, cls, loc, sort, follow]);

  // Only ever act on people who are on screen.
  const chosen = rows.filter((a) => picked.has(a.id));
  const allPicked = rows.length > 0 && chosen.length === rows.length;
  const stop = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  const toggle = (id) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const nFilters = activeFilterCount(filters);

  return (
    <>
      <div className={'ptr' + (busy ? ' busy' : '')} style={{ height: pull }} aria-hidden={pull === 0}>
        {pull > 0 && <span>{busy ? 'Refreshing…' : pull >= 61 ? 'Release to refresh' : 'Pull to refresh'}</span>}
      </div>
      <header className="head">
        <div className="back">
          <button className="iconbtn" aria-label="Back" onClick={onBack}>
            <Icon.Left />
          </button>
          <div>
            <div className="kicker">Fee register</div>
            <h1>Admissions</h1>
          </div>
        </div>
        <SettingsBtn />
      </header>

      <div style={{ padding: '0 20px' }}>
        <FormLink flash={flash} onCsv={onCsv} canCsv={apps && apps.length > 0} />
      </div>

      {error && (
        <div className="card empty" style={{ marginInline: 20, marginTop: 12 }}>
          <p>{error}</p>
          <button className="sbtn primary" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}
      {!apps && !error && (offline ? (
        <div className="card empty" style={{ marginInline: 20, marginTop: 12 }}>
          <p>You’re offline. Admissions need internet, so they’ll load when you’re back online.</p>
          <button className="sbtn primary" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : (
        <Skeleton />
      ))}

      {apps && (
        <>
          <div className="chips">
            {FILTERS.map(([k, label]) => (
              <button key={k} className={'chip' + (filter === k ? ' on' : '')} aria-pressed={filter === k} onClick={() => setFilter(k)}>
                {label} {counts[k]}
              </button>
            ))}
          </div>

          <div className="adm-searchrow">
            <label className="searchbar">
              <Icon.Search width={20} height={20} />
              <input type="search" aria-label="Search applicants" placeholder="Search name, school or ID" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <button type="button" className={'filterbtn' + (nFilters ? ' on' : '')} onClick={onFilters} aria-label={nFilters ? `Filters, ${nFilters} active` : 'Filters'}>
              <Icon.Filter />
              {nFilters > 0 && <span className="fbadge">{nFilters}</span>}
            </button>
          </div>

          <div className="adm-sub">
            <span className="muted">
              {rows.length} applicant{rows.length === 1 ? '' : 's'}
            </span>
            {rows.length > 0 && (
              <button className={'chip' + (selecting ? ' on' : '')} aria-pressed={selecting} onClick={() => (selecting ? stop() : setSelecting(true))}>
                {selecting ? 'Done' : 'Select'}
              </button>
            )}
          </div>

          <div className={detail !== undefined ? 'adm-split' : undefined}>
          <div className="stack pad adm-list">
            {rows.map((a) => {
              const mp = mainParent(a);
              const call = telLink(mp.phone);
              const wa = waLink(mp.phone, `Hello, this is Bio-Verse regarding ${a.student_name}'s admission (${a.admission_id}).`);
              const info = (
                <>
                  <span className="adm-top">
                    <Avatar name={a.student_name} size={36} />
                    <b className="adm-name">{a.student_name}</b>
                    <span className={`adm-status ${a.status}`}>{STATUS_LABEL[a.status]}</span>
                  </span>
                  <span className="adm-line">
                    Class {a.class}{a.semester ? ` · Sem ${a.semester}` : ''} · {a.board} · {a.school}
                  </span>
                  <span className="adm-meta">
                    {a.batch_location} · {ago(a.created_at)} · {resultText(a)}
                  </span>
                  {(a.wants_counselling || a.wants_scholarship || dups.has(a.id)) && (
                    <span className="adm-tags">
                      {a.wants_counselling && (a.counselling_done ? <span className="adm-tag done">Counselling done</span> : <span className="adm-tag coun">Wants counselling</span>)}
                      {a.wants_scholarship && (a.scholarship_done ? <span className="adm-tag done">Scholarship test done</span> : <span className="adm-tag schol">Scholarship test</span>)}
                      {dups.has(a.id) && <span className="adm-tag dup">Possible duplicate</span>}
                    </span>
                  )}
                </>
              );
              if (selecting) {
                return (
                  <label key={a.id} className={'card adm-card adm-pick' + (picked.has(a.id) ? ' picked' : '')}>
                    <input type="checkbox" checked={picked.has(a.id)} onChange={() => toggle(a.id)} aria-label={`Select ${a.student_name}`} />
                    <span className="adm-open">{info}</span>
                  </label>
                );
              }
              return (
                <div key={a.id} className={'card adm-card' + (activeId === a.id ? ' active' : '')} {...hold(a)}>
                  <button className="adm-open" onClick={() => onOpen(a.id)}>
                    {info}
                  </button>
                  <div className="adm-actions">
                    <a className="sbtn" href={call || undefined} aria-label={`Call ${mp.role.toLowerCase()}`}>
                      <Icon.Phone /> Call
                    </a>
                    <a className="sbtn" href={wa || undefined} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${mp.role.toLowerCase()}`}>
                      <Icon.Chat /> WhatsApp
                    </a>
                    <button type="button" className="sbtn more" aria-label={`More actions for ${a.student_name}`} onClick={() => onMenu?.(a.id)}>
                      <Icon.Dots />
                    </button>
                  </div>
                </div>
              );
            })}
            {rows.length === 0 && (
              <div className="card empty" style={{ margin: 0 }}>
                <span className="empty-ic" aria-hidden="true">{apps.length === 0 ? <Icon.Form /> : <Icon.Search />}</span>
                <p>{apps.length === 0 ? 'No applications yet. When someone fills in the admission form, it shows up here.' : 'No applicants match these filters.'}</p>
              </div>
            )}
          </div>
          {detail !== undefined && (
            <aside className="adm-pane" aria-label="Applicant details">
              {detail || (
                <div className="card empty" style={{ margin: 0 }}>
                  <span className="empty-ic" aria-hidden="true"><Icon.Form /></span>
                  <p>Pick an applicant on the left to see their details here.</p>
                </div>
              )}
            </aside>
          )}
          </div>
        </>
      )}

      {selecting && (
        <div className="selbar two" role="region" aria-label="Selection actions">
          <div className="selrow">
            <span className="count" aria-live="polite">
              {chosen.length} selected
            </span>
            <button className="sbtn" onClick={() => setPicked(allPicked ? new Set() : new Set(rows.map((a) => a.id)))}>
              {allPicked ? 'None' : 'All'}
            </button>
          </div>
          <div className="selrow acts">
            <button className="sbtn" disabled={chosen.length === 0} onClick={() => onBulk('counselled', chosen.map((a) => a.id), stop)}>
              Counselled
            </button>
            <button className="sbtn" disabled={chosen.length === 0} onClick={() => onBulk('dropped', chosen.map((a) => a.id), stop)}>
              Dropped
            </button>
            <button className="sbtn del" disabled={chosen.length === 0} onClick={() => onBulk('delete', chosen.map((a) => a.id), stop)}>
              Delete
            </button>
          </div>
        </div>
      )}
    </>
  );
}
