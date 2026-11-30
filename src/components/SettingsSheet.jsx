import { Icon } from './Icons';
import { useEffect, useRef, useState } from 'react';
import { loadSettings, saveBackupSettings } from '../lib/telegram';
import { lastBackupText } from '../lib/backupInfo';
import Sheet from './Sheet';

export default function SettingsSheet({ onClose, onAppearance, onLock, lockCfg, onAbout, onBackup, onRestore, onTrash, trashCount, isDemo, isGuest, onExitDemo, onSignOut, net, onSyncNow, onReminders, onAnnounce, onMessages, unread, onClaims, claims, onBackupNow }) {
  const [armed, setArmed] = useState(false);
  const saveTimer = useRef(null);
  const bref = useRef({ backup_telegram: true, backup_keep_days: 30 });
  const [lastBackup, setLastBackup] = useState(null);
  const [bset, setBset] = useState({ backup_telegram: true, backup_keep_days: 30 });
  const refreshBackup = () => loadSettings().then((s) => {
    setLastBackup(s.last_backup || null);
    bref.current = { backup_telegram: s.backup_telegram !== false, backup_keep_days: s.backup_keep_days || 30 };
    setBset(bref.current);
  }).catch(() => {});
  const changeBackup = async (patch) => {
    const prev = bref.current;
    const next = { ...prev, ...patch };
    bref.current = next;
    setBset(next);
    try {
      await saveBackupSettings(next);
    } catch {
      bref.current = prev;
      setBset(prev);
    }
  };
  useEffect(() => {
    if (!isDemo && !isGuest) refreshBackup();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const backupSub = lastBackupText(lastBackup);
  const Row = ({ icon: Ico, title, sub, onClick, danger }) => (
    <button className={'setrow' + (danger ? ' danger' : '')} onClick={onClick}>
      <Ico />
      <span>
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      <Icon.Right />
    </button>
  );
  return (
    <Sheet title="Settings" onClose={onClose}>
      <div className="setgroup">
        <h3>General</h3>
        <Row icon={Icon.Palette} title="Appearance" sub="Colours, dark mode, outlines" onClick={onAppearance} />
        <Row icon={Icon.Lock} title="App lock" sub={lockCfg ? 'On · asks for a PIN' : 'Off · ask for a PIN when the app opens'} onClick={onLock} />
      </div>
      {!isDemo && (
        <div className="setgroup">
          <h3>Telegram</h3>
          <Row icon={Icon.Chat} title="Telegram reminders" sub="Automatic fee reminders for parents" onClick={onReminders} />
          <Row icon={Icon.Chat} title="Announcement" sub="One message to connected parents or a batch" onClick={onAnnounce} />
          <Row icon={Icon.Chat} title="Payment claims" sub={claims ? `${claims} to check` : 'Parents who say they have paid'} onClick={onClaims} />
          <Row icon={Icon.Chat} title="Parent messages" sub={unread ? `${unread} unread` : 'What parents type to the bot'} onClick={onMessages} />
          <Row icon={Icon.Download} title="Nightly backup" sub={backupSub} onClick={async () => { await onBackupNow?.(); refreshBackup(); }} />
          <div className="backup-opts">
            <div className="switchrow">
              <div>
                <b>Send to my Telegram</b>
                <small>{bset.backup_telegram ? 'On: each night\u2019s file goes to your chat' : 'Off: only the private Supabase copy is kept'}</small>
              </div>
              <button type="button" role="switch" aria-checked={bset.backup_telegram} aria-label="Send the backup file to my Telegram" className={'switch' + (bset.backup_telegram ? ' on' : '')} onClick={() => changeBackup({ backup_telegram: !bset.backup_telegram })}>
                <span className="knob" />
              </button>
            </div>
            <div className="keepslider">
              <div className="ks-top">
                <span>Keep nightly copies for</span>
                <b>{bset.backup_keep_days} {bset.backup_keep_days === 1 ? 'day' : 'days'}</b>
              </div>
              <input
                type="range" min="1" max="60" step="1" value={bset.backup_keep_days}
                aria-label="Days of backups to keep"
                style={{ '--pct': `${((bset.backup_keep_days - 1) / 59) * 100}%` }}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  bref.current = { ...bref.current, backup_keep_days: v };
                  setBset(bref.current);
                  clearTimeout(saveTimer.current);
                  saveTimer.current = setTimeout(() => changeBackup({ backup_keep_days: v }), 450);
                }}
              />
              <div className="ks-scale"><span>1</span><span>15</span><span>30</span><span>45</span><span>60</span></div>
            </div>
            <p className="hint">The copy kept in Supabase is private to you. Telegram files stay in your chat until you delete them.</p>
          </div>
        </div>
      )}
      <div className="setgroup">
        <h3>Your data</h3>
        {net && (
          <Row
            icon={Icon.Sync}
            title="Sync now"
            sub={
              !net.online
                ? `Offline${net.pending ? ` · ${net.pending} change${net.pending === 1 ? '' : 's'} saved on this device` : ''}`
                : net.pending
                  ? `${net.pending} change${net.pending === 1 ? '' : 's'} waiting to send`
                  : net.syncedAt
                    ? `Up to date · synced ${new Date(net.syncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                    : 'Up to date'
            }
            onClick={onSyncNow}
          />
        )}
        <Row icon={Icon.Download} title="Download backup" sub="Saves everything to a file" onClick={onBackup} />
        <Row icon={Icon.Upload} title="Restore from backup" sub="Adds back anything missing" onClick={onRestore} />
        <Row icon={Icon.Trash} title="Recently deleted" sub={trashCount > 0 ? `${trashCount} item${trashCount === 1 ? '' : 's'} you can bring back` : 'Nothing here'} onClick={onTrash} />
      </div>
      <div className="setgroup">
        <h3>About</h3>
        <Row icon={Icon.Info} title="About Fee Register" sub={`Version ${__APP_VERSION__} · help and tips`} onClick={onAbout} />
      </div>
      {isGuest && (
        <div className="setgroup">
          <h3>Demo</h3>
          <Row
            icon={Icon.Out}
            title={armed ? 'Tap again to erase and exit' : 'Exit demo'}
            sub={armed ? 'Removes everything you added in the demo' : 'Go back to the sign-in page'}
            onClick={() => (armed ? onExitDemo() : setArmed(true))}
            danger
          />
        </div>
      )}
      {!isDemo && (
        <div className="setgroup">
          <h3>Account</h3>
          <Row icon={Icon.Out} title="Sign out" onClick={onSignOut} danger />
        </div>
      )}
    </Sheet>
  );
}
