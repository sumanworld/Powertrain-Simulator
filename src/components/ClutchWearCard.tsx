import React from 'react';
import { CLUTCH_THERMAL, ClutchEvent, DutySummary } from '../sim/clutchWear';

interface ClutchWearCardProps {
  tempC: number;
  peakTempC: number;
  slipKw: number;
  live: { kind: string; label: string; energyKJ: number } | null;
  events: ClutchEvent[];
  duty: DutySummary;
  launchGearOverride: 0 | 1 | 2;
  onSetLaunchGear: (g: 0 | 1 | 2) => void;
  scenario: string;
  onScenario: (name: string) => void;
  onClear: () => void;
}

const SCENARIOS: [string, string][] = [
  ['launch', '18 t · flat'],
  ['flat40', '40 t · flat'],
  ['hill', '40 t · 5% hill'],
  ['shunt', '40 t · yard shunting']
];

const n = (v: number, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });

export const ClutchWearCard: React.FC<ClutchWearCardProps> = ({
  tempC,
  peakTempC,
  slipKw,
  live,
  events,
  duty,
  launchGearOverride,
  onSetLaunchGear,
  scenario,
  onScenario,
  onClear
}) => {
  const T = CLUTCH_THERMAL;
  const tMax = 300;
  const pct = (v: number) => Math.max(0, Math.min(100, ((v - T.ambient) / (tMax - T.ambient)) * 100));
  const band = tempC >= T.hot ? 'hot' : tempC >= T.warm ? 'warm' : 'ok';

  // Oldest → newest, left → right
  const shown = events.slice(0, 14).reverse();
  const maxE = Math.max(20, ...shown.map((e) => e.energyKJ));
  const W = 560;
  const H = 170;
  const bw = Math.min(34, (W - 50) / Math.max(1, shown.length) - 6);

  const launches = events.filter((e) => e.kind === 'launch');
  const shiftEvents = events.filter((e) => e.kind === 'shift');
  const avgLaunch = launches.length ? launches.reduce((a, e) => a + e.energyKJ, 0) / launches.length : 0;
  const avgShift = shiftEvents.length ? shiftEvents.reduce((a, e) => a + e.energyKJ, 0) / shiftEvents.length : 0;

  return (
    <section className="card clutch-wear-card" aria-label="Clutch heat and wear drivers">
      <div className="lab-heading">
        <div>
          <p className="eyebrow">Dry clutch · the main wear item</p>
          <h3>Clutch heat and what drives wear</h3>
        </div>
        <div className="cw-actions">
          {SCENARIOS.map(([id, label]) => (
            <button key={id} aria-pressed={scenario === id} onClick={() => onScenario(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="cw-grid">
        {/* Temperature and controls */}
        <div>
          <label className="cw-label">Friction surface temperature (illustrative)</label>
          <div className="cw-temp">
            <strong data-band={band}>{n(tempC)} °C</strong>
            <span>peak {n(peakTempC)} °C</span>
          </div>
          <div className="cw-thermo" aria-hidden="true">
            <i className="cw-zone warm" style={{ left: `${pct(T.warm)}%` }} />
            <i className="cw-zone hot" style={{ left: `${pct(T.hot)}%` }} />
            <b style={{ width: `${pct(tempC)}%` }} data-band={band} />
            <em style={{ left: `${pct(peakTempC)}%` }} />
          </div>
          <div className="ends">
            <span>{T.ambient} °C</span>
            <span>warm</span>
            <span>hot</span>
            <span>{tMax} °C</span>
          </div>

          <div className="cw-live">
            <span>Slip power now</span>
            <strong>{n(slipKw, 1)} kW</strong>
            <span>{live ? `${live.label}: ${n(live.energyKJ, 1)} kJ so far` : 'No slip event in progress'}</span>
          </div>

          <label className="cw-label" htmlFor="launch-gear">
            Start gear
          </label>
          <select id="launch-gear" value={launchGearOverride} onChange={(e) => onSetLaunchGear(Number(e.target.value) as 0 | 1 | 2)}>
            <option value={0}>Automatic (1st if heavy or uphill, else 2nd)</option>
            <option value={1}>Force 1st gear</option>
            <option value={2}>Force 2nd gear</option>
          </select>
          <p className="small">Choose a start gear, then pick a scenario above. Runs stay in the log so you can compare them.</p>
        </div>

        {/* Event energy chart */}
        <div>
          <div className="cw-chart-head">
            <label className="cw-label">Slip energy per event (kJ)</label>
            <button onClick={onClear}>Clear log</button>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="cw-chart" role="img" aria-label="Clutch slip energy per launch and shift">
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line x1="40" x2={W} y1={140 - f * 120} y2={140 - f * 120} stroke="#243747" />
                <text x="34" y={144 - f * 120} textAnchor="end" className="cw-axis">
                  {n(maxE * f)}
                </text>
              </g>
            ))}
            {shown.length === 0 && (
              <text x={W / 2} y="80" textAnchor="middle" className="cw-axis">
                Start a scenario to log launches and shifts
              </text>
            )}
            {shown.map((e, i) => {
              const h = Math.max(1.5, (e.energyKJ / maxE) * 120);
              const x = 48 + i * (bw + 6);
              return (
                <g key={e.id}>
                  <rect x={x} y={140 - h} width={bw} height={h} rx="3" fill={e.kind === 'launch' ? '#ffb665' : '#62d8ee'}>
                    <title>
                      {`${e.label} · ${n(e.energyKJ, 1)} kJ over ${n(e.durationS, 1)} s · ${n(e.massT)} t at ${n(e.gradePct, 1)}% · peak ${n(e.peakTempC)} °C`}
                    </title>
                  </rect>
                  <text x={x + bw / 2} y="155" textAnchor="middle" className="cw-axis">
                    {e.kind === 'launch' ? `S${e.label.slice(-1)}` : e.label.replace('Shift ', '').replace(' → ', '→')}
                  </text>
                  <text x={x + bw / 2} y="167" textAnchor="middle" className="cw-axis">
                    {n(e.massT)}t
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="cw-legend">
            <span><i style={{ background: '#ffb665' }} /> Start from rest (S1 / S2 = start gear)</span>
            <span><i style={{ background: '#62d8ee' }} /> Gear change</span>
            <span>
              Average start {n(avgLaunch, 1)} kJ · average shift {n(avgShift, 1)} kJ
            </span>
          </div>
        </div>

        {/* Duty summary */}
        <div className="cw-duty">
          <label className="cw-label">This drive's duty profile</label>
          <dl>
            <dt>Distance</dt>
            <dd>{n(duty.distanceKm, 2)} km</dd>
            <dt>Average speed</dt>
            <dd>{n(duty.avgSpeedKmh, 1)} km/h</dd>
            <dt>Time below 15 km/h</dt>
            <dd>{n(duty.lowSpeedShare * 100)}%</dd>
            <dt>Starts from rest</dt>
            <dd>
              {duty.launches}
              {duty.distanceKm > 0.05 && <small> · {n(duty.launchesPer100Km)} per 100 km</small>}
            </dd>
            <dt>Gear changes</dt>
            <dd>
              {duty.shifts}
              <small> · {duty.rangeChanges} range</small>
            </dd>
            <dt>Clutch slip energy</dt>
            <dd>
              {n(duty.clutchEnergyKJ)} kJ
              {duty.distanceKm > 0.05 && <small> · {n(duty.clutchEnergyPerKmKJ, 1)} kJ/km</small>}
            </dd>
          </dl>
        </div>
      </div>

      <p className="explain cw-explain">
        Heat from slip is what wears the clutch lining. The automated gearbox matches shaft speeds before it closes the clutch, so a gear change
        adds very little heat. Most of it comes from starting off: a heavier truck, an uphill start or a higher start gear means more slip for
        longer. Stop-start manoeuvring repeats that again and again, with little airflow to cool it, so the temperature keeps climbing. That is
        why owners report clutch life from about 180,000 km in hard use to over 600,000 km on the motorway, and why overheating warnings
        often come shortly before a clutch fails.
      </p>
      <p className="small">
        Temperature uses a single illustrative heat capacity ({T.capacity} kJ/K) and cooling that improves with road speed. It shows trends,
        not real Actros clutch temperatures. Warm and hot bands are visual only.
      </p>
    </section>
  );
};
