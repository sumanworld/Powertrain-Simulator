import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

// The anatomy explorer is its own page (?anatomy), loaded on demand so the
// simulator does not pay for it and the two 3D scenes never run together.
const AnatomyPage = lazy(() => import('./anatomy/AnatomyPage'));
const isAnatomy = new URLSearchParams(window.location.search).has('anatomy');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isAnatomy ? (
      <Suspense fallback={<div className="anat-loading">Loading the anatomy explorer…</div>}>
        <AnatomyPage />
      </Suspense>
    ) : (
      <App />
    )}
  </React.StrictMode>
);
