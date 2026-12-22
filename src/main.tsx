import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import './index.css';
import './theme.css';

// The anatomy explorer (?anatomy) and the analysis lab (?lab) are their own pages, loaded on demand so
// the simulator does not pay for them and the two 3D scenes never run together.
const AnatomyPage = lazy(() => import('./anatomy/AnatomyPage'));
const LabPage = lazy(() => import('./lab/LabPage'));
const query = new URLSearchParams(window.location.search);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {query.has('lab') ? (
      <Suspense fallback={<div className="page-loading">Loading the analysis lab…</div>}>
        <LabPage />
      </Suspense>
    ) : query.has('anatomy') ? (
      <Suspense fallback={<div className="page-loading">Loading the anatomy explorer…</div>}>
        <AnatomyPage />
      </Suspense>
    ) : (
      <App />
    )}
  </React.StrictMode>
);
