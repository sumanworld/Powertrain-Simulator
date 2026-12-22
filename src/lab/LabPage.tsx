import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Header } from '../components/Header';
import { ROUTES, ROUTE_IDS, RouteId } from './models/route';
import { FaultPage, FleetPage, LoggerPage, RepairPage } from './pagesData';
import { ClutchPage, DutyPage, StrategyPage, ThermalPage, TorsionPage } from './pagesTruck';
import { LabContext, RouteChoice } from './ui';
import './lab.css';

interface Sim {
  id: string;
  name: string;
  question: string;
  intro: string;
  Page: React.FC;
}
const GROUPS: { name: string; sims: Sim[] }[] = [
  {
    name: 'Load and wear',
    sims: [
      { id: 'duty', name: 'Duty cycle', question: 'Which part does this route wear?', intro: 'Drive a whole route and see how hard each gearbox part had to work.', Page: DutyPage },
      { id: 'clutch', name: 'Clutch life', question: 'How long will the clutch last?', intro: 'Turn slip energy into temperature, wear and remaining distance.', Page: ClutchPage },
      { id: 'oil', name: 'Oil temperature', question: 'How hot does the gearbox oil get?', intro: 'Follow the oil through a working day at two outside temperatures.', Page: ThermalPage },
      { id: 'torsion', name: 'Shaft vibration', question: 'What does engine torque hide?', intro: 'Shafts twist and spring back, so the gearbox sees more than the engine reports.', Page: TorsionPage }
    ]
  },
  {
    name: 'Data and scoring',
    sims: [
      { id: 'logging', name: 'Sensors and logging', question: 'Can your logger see it?', intro: 'Compare the true signals with what a telematics unit would record.', Page: LoggerPage },
      { id: 'fleet', name: 'Virtual fleet', question: 'Does the score rank trucks correctly?', intro: 'Test a usage score on a fleet whose true clutch wear is known.', Page: FleetPage },
      { id: 'faults', name: 'Fault detection', question: 'Which signal reveals a fault?', intro: 'Add one fault to the gearbox and see which measurement gives it away.', Page: FaultPage }
    ]
  },
  {
    name: 'Decisions',
    sims: [
      { id: 'strategy', name: 'Driving style', question: 'What does gentler driving cost in fuel?', intro: 'Drive one route 27 ways and compare fuel with wear.', Page: StrategyPage },
      { id: 'repair', name: 'Repair cost', question: 'What will repairs cost next year?', intro: 'Turn part ages into a yearly cost for pricing or resale.', Page: RepairPage }
    ]
  }
];
const ALL = GROUPS.flatMap((g) => g.sims);

function fromUrl() {
  const q = new URLSearchParams(window.location.search);
  const route = q.get('route') as RouteId | null;
  return { sim: ALL.find((s) => s.id === q.get('lab')) ?? ALL[0], route: route && ROUTE_IDS.includes(route) ? route : ('hilly' as RouteId) };
}

export default function LabPage() {
  const start = useMemo(fromUrl, []);
  const [sim, setSim] = useState(start.sim);
  const [route, setRoute] = useState<RouteChoice>({ id: start.route, settings: ROUTES[start.route].settings });
  const [k, setK] = useState(5);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = `${sim.name} | Actros Powertrain Lab`;
  }, [sim]);
  useEffect(() => {
    const back = () => setSim(fromUrl().sim);
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  useEffect(() => {
    if (route.id !== 'custom') window.history.replaceState(null, '', `?lab=${sim.id}&route=${route.id}`);
  }, [route.id, sim]);

  const open = (s: Sim) => {
    if (s === sim) return;
    window.history.pushState(null, '', `?lab=${s.id}${route.id === 'custom' ? '' : `&route=${route.id}`}`);
    setSim(s);
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  };

  return (
    <LabContext.Provider value={{ route, setRoute, k, setK }}>
      <Header page="lab" />
      <div className="lab">
        <nav className="lab-nav" aria-label="Simulations">
          {GROUPS.map((g) => (
            <div key={g.name}>
              <h2>{g.name}</h2>
              <ul>
                {g.sims.map((s) => (
                  <li key={s.id}>
                    <a
                      href={`?lab=${s.id}`}
                      aria-current={s === sim ? 'page' : undefined}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                        e.preventDefault();
                        open(s);
                      }}
                    >
                      {s.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <main className="lab-main">
          <h2 className="lab-title" ref={title} tabIndex={-1}>
            {sim.question}
          </h2>
          <p className="lab-intro">{sim.intro}</p>
          <sim.Page key={sim.id} />
        </main>
      </div>
    </LabContext.Provider>
  );
}
