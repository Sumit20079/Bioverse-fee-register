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

// Whole-app placeholder shaped like the Overview: heading, big summary card, then batch cards.
export function SkelScreen() {
  return (
    <div className="skel-screen" role="status" aria-busy="true" aria-label="Loading">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
        <Skel w="28%" h={10} />
        <Skel w="55%" h={26} />
      </div>
      <Skel h={170} r={24} style={{ marginTop: 6 }} />
      <Skel w="30%" h={16} style={{ marginTop: 10 }} />
      {[0, 1, 2].map((i) => (
        <div className="skel-card" key={i}>
          <Skel w="50%" h={16} />
          <Skel w="35%" h={11} />
          <Skel h={8} r={4} />
        </div>
      ))}
    </div>
  );
}
