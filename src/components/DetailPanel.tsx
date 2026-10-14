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
      <div>
        <div className="index">{info.n}</div>
        <h2>{info.title}</h2>
        <p>{info.p}</p>
      </div>

      <div>
        <div className="facts">
          {info.facts.map(([f1, f2], idx) => (
            <div className="fact" key={idx}>
              <strong>{f1}</strong>
              <span>{f2}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="note">
        {stage ? (
          <>
            <b>{stage[0]}</b>
            <br />
            {stage[1]}
          </>
        ) : (
          info.note
        )}
      </div>

      <ol className="steps">
        {info.steps.map((step, idx) => (
          <li key={idx} data-n={`0${idx + 1}`}>
            {step}
          </li>
        ))}
      </ol>
    </aside>
  );
};
