import React from 'react';

interface HeaderProps {
  page?: 'sim' | 'anatomy';
}

export const Header: React.FC<HeaderProps> = ({ page = 'sim' }) => {
  return (
    <header>
      <div className="mark" aria-hidden="true">
        963
      </div>
      <div className="title">
        <h1>
          Actros <span>/ {page === 'anatomy' ? 'Powertrain Anatomy' : 'Powertrain Lab'}</span>
        </h1>
        <div className="subtitle">Mercedes-Benz · series 963 · OM 471 reference configuration</div>
      </div>
      <nav className="page-switch" aria-label="Pages">
        <a href="./" aria-current={page === 'sim' ? 'page' : undefined}>
          Simulator
        </a>
        <a href="?anatomy" aria-current={page === 'anatomy' ? 'page' : undefined}>
          Anatomy explorer
        </a>
      </nav>
    </header>
  );
};
