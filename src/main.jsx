import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { loadLook, applyLook } from './lib/look';

applyLook(loadLook());

// A parent's link (/?p=<token>) opens the read-only portal, with no login and no app behind it.
const portalToken = new URLSearchParams(window.location.search).get('p');
const root = createRoot(document.getElementById('root'));
if (/^[0-9a-f]{32}$/.test(portalToken || '')) {
  import('./Portal').then(({ default: Portal }) => root.render(<Portal token={portalToken} />));
} else {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
