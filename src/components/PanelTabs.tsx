import React, { useRef } from 'react';

export interface PanelTab {
  id: string;
  name: string;
  content: () => React.ReactNode;
}

/** Shows one detail panel at a time under the simulator. */
export const PanelTabs: React.FC<{ tabs: PanelTab[]; current: string; onSelect: (id: string) => void }> = ({ tabs, current, onSelect }) => {
  const list = useRef<HTMLDivElement>(null);
  const on = tabs.find((t) => t.id === current) ?? tabs[0];
  const key = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const i = (tabs.indexOf(on) + step + tabs.length) % tabs.length;
    onSelect(tabs[i].id);
    (list.current?.children[i] as HTMLElement | undefined)?.focus();
  };
  return (
    <section className="panels" aria-label="Details">
      <div className="panel-tabs" role="tablist" aria-label="Details" ref={list} onKeyDown={key}>
        {tabs.map((t) => (
          <button key={t.id} id={`tab-${t.id}`} role="tab" aria-selected={t === on} aria-controls="panel-body" tabIndex={t === on ? 0 : -1} onClick={() => onSelect(t.id)}>
            {t.name}
          </button>
        ))}
      </div>
      <div id="panel-body" role="tabpanel" aria-labelledby={`tab-${on.id}`}>
        {on.content()}
      </div>
    </section>
  );
};
