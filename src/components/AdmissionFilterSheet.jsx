import Sheet from './Sheet';

export const CLASSES = ['5', '6', '7', '8', '9', '10', '11', '12', 'Dropper', '11+NEET', '12+NEET'];
export const LOCATIONS = ['Habra', 'Jaguli', 'Haringhata', 'Gobardanga', 'Nahata'];
export const NO_ADM_FILTERS = { cls: '', loc: '', follow: '', sort: 'new' };
export const activeFilterCount = (f) => (f.cls ? 1 : 0) + (f.loc ? 1 : 0) + (f.follow ? 1 : 0) + (f.sort !== 'new' ? 1 : 0);

function Group({ label, value, options, onPick }) {
  return (
    <div>
      <div className="lbl" style={{ margin: '4px 0 8px' }}>
        {label}
      </div>
      <div className="adm-seg" role="group" aria-label={label}>
        {options.map(([k, text]) => (
          <button key={k || 'any'} type="button" className={'chip' + (value === k ? ' on' : '')} aria-pressed={value === k} onClick={() => onPick(k)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

// Class, batch location, follow-up and sort for the Admissions list, one tap each.
export default function AdmissionFilterSheet({ value, followCounts, shown, onChange, onClear, onClose }) {
  return (
    <Sheet title="Filters" subtitle={`${shown} applicant${shown === 1 ? '' : 's'} match`} onClose={onClose}>
      <Group label="Class" value={value.cls} options={[['', 'Any'], ...CLASSES.map((c) => [c, c])]} onPick={(cls) => onChange({ cls })} />
      <Group label="Batch location" value={value.loc} options={[['', 'Any'], ...LOCATIONS.map((c) => [c, c])]} onPick={(loc) => onChange({ loc })} />
      <Group
        label="Follow-up"
        value={value.follow}
        options={[
          ['', 'Any'],
          ['coun', `Counselling due ${followCounts.coun}`],
          ['schol', `Test due ${followCounts.schol}`],
        ]}
        onPick={(follow) => onChange({ follow })}
      />
      <Group
        label="Sort by"
        value={value.sort}
        options={[
          ['new', 'Newest first'],
          ['pct', 'Highest result'],
        ]}
        onPick={(sort) => onChange({ sort })}
      />
      <button type="button" className="btn" onClick={onClose}>
        Show {shown}
      </button>
      {activeFilterCount(value) > 0 && (
        <button type="button" className="btn secondary" onClick={onClear}>
          Clear filters
        </button>
      )}
    </Sheet>
  );
}
