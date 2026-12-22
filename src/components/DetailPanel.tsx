import React from 'react';
import { INFO_DATA, STAGE_INFO } from '../data/info';

interface DetailPanelProps {
  view: string;
  selectedStage: string;
}

export const DetailPanel: React.FC<DetailPanelProps> = ({ view, selectedStage }) => {
  const info = INFO_DATA[view] || INFO_DATA.overview;
  const stage = selectedStage && STAGE_INFO[selectedStage];

  return (
    <aside className="detail" id="detail" aria-label="Selected component explanation">
      <h2>{info.title}</h2>
      {stage && (
        <div className="note" role="status">
          <b>{stage[0]}</b>
          <br />
          {stage[1]}
        </div>
      )}
      <p>{info.p}</p>
      <dl className="facts">
        {info.facts.map(([value, label, color]) => (
          <div className="fact" key={label}>
            <dt>
              {color && <i aria-hidden="true" style={{ '--c': color } as React.CSSProperties} />}
              {label}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <details>
        <summary>How it works</summary>
        <ol>
          {info.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p>{info.note}</p>
      </details>
    </aside>
  );
};
