// Grey shimmer placeholders shown while data loads (instead of the word "Loading…").
export function Skel({ w = '100%', h = 14, r, style }) {
  return <i className="skel" aria-hidden="true" style={{ width: w, height: h, borderRadius: r, ...style }} />;
}

export function SkelRows({ n = 4, label = 'Loading' }) {
  return (
    <div className="skel-list" role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: n }, (_, i) => (
        <div className="skel-row" key={i}>
          <Skel w={40} h={40} r={20} style={{ flex: 'none' }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Skel w={`${55 + ((i * 17) % 30)}%`} />
            <Skel w="35%" h={10} />
          </div>
        </div>
      ))}
    </div>
  );
}

// Whole-app placeholder: header, big card and a few rows, shaped like the Overview screen.
export function SkelScreen() {
  return (
    <div className="skel-screen" role="status" aria-busy="true" aria-label="Loading">
      <Skel w="40%" h={22} />
      <Skel h={150} r={20} />
      <div className="skel-row"><Skel h={44} r={22} /><Skel h={44} r={22} /><Skel h={44} r={22} /></div>
      <SkelRows n={5} />
    </div>
  );
}
