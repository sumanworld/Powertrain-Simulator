import React, { useState } from 'react';
import { GLOSSARY, MODEL_LIMITS } from '../data/glossary';

const GROUPS = ['All', 'Gearbox', 'Clutch', 'Control', 'Braking', 'Engine & driveline'] as const;

export const GlossaryCard: React.FC = () => {
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('All');
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const items = GLOSSARY.filter(
    (g) => (group === 'All' || g.group === group) && (!query || g.term.toLowerCase().includes(query) || g.meaning.toLowerCase().includes(query))
  );

  return (
    <details className="sources glossary-card" id="glossary">
      <summary>Glossary and model limits · {GLOSSARY.length} terms</summary>
      <div className="source-body">
        <div className="gl-tools">
          <input type="search" placeholder="Search terms…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search glossary" />
          <div className="cw-actions">
            {GROUPS.map((g) => (
              <button key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>
                {g}
              </button>
            ))}
          </div>
        </div>
        <dl className="gl-list">
          {items.map((g) => (
            <div key={g.term}>
              <dt>{g.term}</dt>
              <dd>
                {g.meaning}
                {g.where && <small> · See: {g.where}</small>}
              </dd>
            </div>
          ))}
          {items.length === 0 && <p className="small">No matching terms.</p>}
        </dl>
        <h3>What the simulator models</h3>
        <ul className="gl-limits">
          {MODEL_LIMITS.map((m) => (
            <li key={m.item} data-status={m.status}>
              <b>{m.status}</b> {m.item}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
};
