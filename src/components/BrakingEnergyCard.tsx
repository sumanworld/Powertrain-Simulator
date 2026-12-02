import React from 'react';
import { EnergySinks } from '../sim/physics';

interface BrakingEnergyCardProps {
  power: EnergySinks;
  energy: EnergySinks;
  speedKmh: number;
  engineBrakeStage: number;
  retarderStage: number;
  serviceBrake: number;
  onEngineBrake: (stage: number) => void;
  onRetarder: (stage: number) => void;
  onScenario: (name: string) => void;
  onReset: () => void;
}

const SINKS: { key: keyof EnergySinks; label: string; color: string; wearFree: boolean; note: string }[] = [
  { key: 'engineBrake', label: 'Engine brake', color: '#62d8ee', wearFree: true, note: 'Engine absorbs energy through the driveline (up to 3 stages).' },
  { key: 'retarder', label: 'Retarder', color: '#b8a0ff', wearFree: true, note: 'Rotor churns oil on the gearbox output; heat goes to the cooling system. Fades at low speed.' },
  { key: 'engineDrag', label: 'Engine drag', color: '#7fa6bd', wearFree: true, note: 'Friction and pumping of an unfuelled engine on overrun.' },
  { key: 'road', label: 'Rolling, air and driveline', color: '#63dfb0', wearFree: true, note: 'Tyre rolling resistance, air drag and gear losses.' },
  { key: 'service', label: 'Service brakes', color: '#ff8a6a', wearFree: false, note: 'Friction brakes at the wheels: pads and discs wear and heat up.' }
];

const n = (v: number, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });

export const BrakingEnergyCard: React.FC<BrakingEnergyCardProps> = ({
  power,
  energy,
  speedKmh,
  engineBrakeStage,
  retarderStage,
  serviceBrake,
  onEngineBrake,
  onRetarder,
  onScenario,
  onReset
}) => {
  const absorbed = SINKS.reduce((a, s) => a + Math.max(0, energy[s.key]), 0);
  const livePower = SINKS.reduce((a, s) => a + Math.max(0, power[s.key]), 0);
  const wearFree = SINKS.filter((s) => s.wearFree).reduce((a, s) => a + Math.max(0, energy[s.key]), 0);
  const gravityIn = Math.max(0, -energy.grade);
  const gravityNow = Math.max(0, -power.grade);
  const maxBar = Math.max(100, ...SINKS.map((s) => Math.max(0, power[s.key])), gravityNow);

  return (
    <section className="card braking-card" aria-label="Where the braking energy goes">
      <div className="lab-heading">
        <div>
          <p className="eyebrow">Energy balance · engine brake, retarder, service brakes</p>
          <h3>Where the braking energy goes</h3>
        </div>
        <div className="cw-actions">
          <button onClick={() => onScenario('braking')}>80 km/h · flat</button>
          <button onClick={() => onScenario('descent')}>40 t · 5% descent</button>
          <button onClick={onReset}>Reset totals</button>
        </div>
      </div>

      <div className="be-grid">
        <div>
          <div className="be-controls">
            <div>
              <label className="cw-label">Engine brake</label>
              <div className="pair">
                {[0, 1, 2, 3].map((s) => (
                  <button key={s} aria-pressed={engineBrakeStage === s} onClick={() => onEngineBrake(s)}>
                    {s === 0 ? 'Off' : s}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="cw-label">Retarder</label>
              <div className="pair">
                {[0, 1, 2, 3, 4, 5].map((s) => (
                  <button key={s} aria-pressed={retarderStage === s} onClick={() => onRetarder(s)}>
                    {s === 0 ? 'Off' : s}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <label className="cw-label">Power absorbed right now · {n(speedKmh)} km/h</label>
          <div className="be-bars">
            {SINKS.map((s) => {
              const p = Math.max(0, power[s.key]);
              return (
                <div key={s.key} className="be-row" title={s.note}>
                  <span>{s.label}</span>
                  <div className="be-track">
                    <i style={{ width: `${(p / maxBar) * 100}%`, background: s.color }} />
                  </div>
                  <b>{n(p)} kW</b>
                </div>
              );
            })}
            <div className="be-row be-gravity" title="On a descent gravity feeds energy into the truck that the brakes must take out.">
              <span>Gravity feeding in</span>
              <div className="be-track">
                <i style={{ width: `${(gravityNow / maxBar) * 100}%` }} />
              </div>
              <b>{n(gravityNow)} kW</b>
            </div>
          </div>
          <p className="small">
            Total absorbed now {n(livePower)} kW{serviceBrake > 0.02 ? ` · service brake pedal ${n(serviceBrake * 100)}%` : ''}.
          </p>
        </div>

        <div>
          <label className="cw-label">Energy absorbed since the scenario started</label>
          <div className="be-stack" role="img" aria-label="Share of absorbed energy by sink">
            {SINKS.map((s) => {
              const e = Math.max(0, energy[s.key]);
              const pct = absorbed > 0 ? (e / absorbed) * 100 : 0;
              return pct > 0.5 ? <i key={s.key} style={{ width: `${pct}%`, background: s.color }} title={`${s.label}: ${n(e)} kJ`} /> : null;
            })}
          </div>
          <dl className="be-list">
            {SINKS.map((s) => (
              <React.Fragment key={s.key}>
                <dt>
                  <i style={{ background: s.color }} />
                  {s.label}
                </dt>
                <dd>
                  {n(Math.max(0, energy[s.key]) / 1000, 2)} MJ
                  <small> · {absorbed > 0 ? n((Math.max(0, energy[s.key]) / absorbed) * 100) : 0}%</small>
                </dd>
              </React.Fragment>
            ))}
            <dt>Gravity fed in</dt>
            <dd>{n(gravityIn / 1000, 2)} MJ</dd>
          </dl>
          <div className="be-kpi">
            <strong>{absorbed > 0 ? n((wearFree / absorbed) * 100) : '–'}%</strong>
            <span>absorbed without friction-brake wear</span>
          </div>
        </div>
      </div>

      <p className="explain">
        Slowing a 40 t truck from 80 km/h releases about 10 MJ, and a long descent keeps adding more. Friction brakes can take that for
        a short stop, but on a long hill they overheat and fade. That is why heavy trucks use wear-free brakes: the three-stage engine brake
        makes the engine absorb energy, and the secondary retarder on the gearbox output turns it into heat in oil that the engine cooling
        system carries away. Try the 5% descent with no brakes, then with engine brake 3 and retarder 5.
      </p>
      <p className="small">
        Energy balance from the simulator: every kilojoule leaving the truck is assigned to one sink, so the totals match the change in
        kinetic energy. Brake powers follow the app’s stage settings and are illustrative, not measured Actros figures.
      </p>
    </section>
  );
};
