import React from 'react';

interface HeaderProps {
  page?: 'sim' | 'lab' | 'anatomy';
}

const PAGES = [
  { id: 'sim', href: './', name: 'Simulator' },
  { id: 'lab', href: '?lab', name: 'Analysis lab' },
  { id: 'anatomy', href: '?anatomy', name: 'Anatomy' }
] as const;

export const Header: React.FC<HeaderProps> = ({ page = 'sim' }) => (
  <header className="site-head">
    <h1>
      Powertrain Lab <span>Actros 963</span>
    </h1>
    <nav className="page-switch" aria-label="Pages">
      {PAGES.map((p) => (
        <a key={p.id} href={p.href} aria-current={page === p.id ? 'page' : undefined}>
          {p.name}
        </a>
      ))}
    </nav>
  </header>
);
