import React from 'react';

interface TopNavProps {
  currentView: string;
  onSelectView: (view: string) => void;
}

export const TopNav: React.FC<TopNavProps> = ({ currentView, onSelectView }) => {
  const navItems = [
    { id: 'overview', label: 'Full powertrain', dot: null },
    { id: 'engine', label: 'Engine', dot: 'var(--cyan)' },
    { id: 'clutch', label: 'Clutch & slip', dot: '#ffd094' },
    { id: 'transmission', label: 'Transmission', dot: 'var(--orange)' },
    { id: 'drivetrain', label: 'Drivetrain', dot: 'var(--green)' },
    { id: 'exhaust', label: 'Aftertreatment', dot: 'var(--purple)' },
    { id: 'converter', label: 'Torque converter · compare', dot: '#c9a8ff' }
  ];

  return (
    <nav className="topnav" aria-label="Powertrain views">
      {navItems.map((item) => (
        <button
          key={item.id}
          data-view={item.id}
          aria-pressed={currentView === item.id}
          onClick={() => onSelectView(item.id)}
        >
          {item.dot && <i style={{ '--c': item.dot } as React.CSSProperties} />}
          {item.label}
        </button>
      ))}
    </nav>
  );
};
