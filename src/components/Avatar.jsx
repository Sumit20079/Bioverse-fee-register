// A small round badge with the person's initials. The colour comes from the name, so the same person always looks the same.
const initials = (name = '') => {
  const w = String(name).trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '?';
  return (w.length === 1 ? w[0].slice(0, 2) : w[0][0] + w[w.length - 1][0]).toUpperCase();
};
const hue = (name = '') => {
  let h = 0;
  for (const c of String(name).toLowerCase()) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
};

export default function Avatar({ name, size = 40 }) {
  return (
    <span className="avatar" aria-hidden="true" style={{ '--h': hue(name), '--s': `${size}px` }}>
      {initials(name)}
    </span>
  );
}
