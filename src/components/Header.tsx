import React from 'react';

export const Header: React.FC = () => {
  return (
    <header>
      <div className="mark" aria-hidden="true">
        963
      </div>
      <div className="title">
        <h1>
          Actros <span>/ Powertrain Lab</span>
        </h1>
        <div className="subtitle">Mercedes-Benz · series 963 · OM 471 reference configuration</div>
      </div>
      <div className="tag">Engine sound · v4</div>
    </header>
  );
};
