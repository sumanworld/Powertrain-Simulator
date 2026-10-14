import React from 'react';

export const Footer: React.FC = () => {
  return (
    <div className="foot">
      <span>
        ACTROS 963 / POWERTRAIN LAB ·{' '}
        <a href="./index.html" download="index.html">
          Download page HTML (keep JS/CSS folders alongside)
        </a>
      </span>
      <span>Verified catalogue anchors · simplified mechanical and thermal simulation</span>
    </div>
  );
};
