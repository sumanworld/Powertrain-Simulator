// Pages that ask what the data can tell you: logging, fleet scoring, fault detection, repair cost.
import React, { useState } from 'react';
import { Bars, C, Columns, DataTable, LineChart, Scatter, num } from './charts';
import { DEFAULT_FAULT, FAULTS, FAULT_IDS, FEATURES, FEATURE_IDS } from './models/faults';
import { DEFAULT_FLEET, SCORES, SCORE_IDS, ScoreId } from './models/fleet';
import { DEFAULT_LOGGER, KPI_INFO, Kpis } from './models/logger';
import { DEFAULT_REPAIR, PartLife } from './models/repair';
import { Basis, Check, Choice, Figures, Finding, KSlider, Panel, Results, RoutePicker, Slider, useLab } from './ui';
import { useSim } from './useSim';

/* ---------- Sensors and logging ---------- */

const RATES = [1, 2, 5, 10, 20, 50, 100].map((id) => ({ id, name: String(id) }));

export function LoggerPage() {
  const { route, k } = useLab();
  const [o, set] = useState(DEFAULT_LOGGER);
  const upd = (p: Partial<typeof o>) => set({ ...o, ...p });
  const sim = useSim('logger', { route: route.settings, logger: o, k });
  return (
    <>
      <RoutePicker />
      <div className="lab-controls">
        <Choice label="Readings per second (Hz)" value={o.hz} options={RATES} onChange={(hz) => upd({ hz })} />
        <Slider label="Torque reads high by" value={o.torqueBias} min={-10} max={10} unit="%" onChange={(torqueBias) => upd({ torqueBias })} />
        <Slider label="Speed noise" value={o.speedNoise} min={0} max={15} unit="rpm" onChange={(speedNoise) => upd({ speedNoise })} />
        <Slider label="Time lost to gaps" value={o.gaps} min={0} max={40} step={5} unit="%" onChange={(gaps) => upd({ gaps })} />
        <KSlider />
        <Check label="Gearbox input speed is missing, so engine speed is used" value={o.engineSpeedFallback} onChange={(engineSpeedFallback) => upd({ engineSpeedFallback })} />
      </div>
      <Results sim={sim}>
        {(d) => {
          const ids = Object.keys(KPI_INFO) as (keyof Kpis)[];
          const err = (id: keyof Kpis) => (d.truth[id] ? (d.logged[id] / d.truth[id] - 1) * 100 : 0);
          const limit = 5;
          const bad = ids.filter((id) => Math.abs(err(id)) > limit);
          return (
            <>
              <Finding>
                {bad.length === 0 ? (
                  <>
                    With this logger, <b>every measure stays within {limit}%</b> of the true value.
                  </>
                ) : (
                  <>
                    <b>
                      {bad.length} of {ids.length} measures {bad.length === 1 ? 'is' : 'are'} off by more than {limit}%
                    </b>
                    : {bad.map((id) => KPI_INFO[id].name.toLowerCase()).join(', ')}. The other {ids.length - bad.length} stay close.
                  </>
                )}
              </Finding>
              <Panel title="True value against logged value" wide>
                <div className="lab-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Measure</th>
                        <th className="n">True</th>
                        <th className="n">Logged</th>
                        <th className="n">Error</th>
                        <th>Verdict</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ids.map((id) => {
                        const i = KPI_INFO[id];
                        const e = err(id);
                        return (
                          <tr key={id}>
                            <td>
                              {i.name}
                              <small>{i.note}</small>
                            </td>
                            <td className="n">
                              {num(d.truth[id], i.digits)} {i.unit}
                            </td>
                            <td className="n">
                              {num(d.logged[id], i.digits)} {i.unit}
                            </td>
                            <td className="n">
                              {e > 0 ? '+' : ''}
                              {num(e, 1)}%
                            </td>
                            <td>
                              <span className="lab-verdict" data-ok={Math.abs(e) <= limit}>
                                {Math.abs(e) <= limit ? '✓ Usable' : '✕ Unreliable'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Panel>
              <Panel title="One upshift, as the logger sees it" note="The input shaft slows down in a fraction of a second. Slow loggers catch only a few points.">
                <LineChart
                  label="Input speed during an upshift, true and logged"
                  series={[
                    { name: 'True input speed', color: C.a, x: d.window.t, y: d.window.input },
                    { name: 'Logged readings', color: C.b, x: d.window.lt, y: d.window.lInput, kind: 'points' }
                  ]}
                  xLabel="Time, s"
                  yLabel="gearbox input speed, rpm"
                  xFmt={(v) => num(v, 1)}
                  yFmt={(v) => num(v)}
                />
              </Panel>
              <Panel title="How fast do you need to log?" note="Typical error at each rate, with your other settings unchanged. Above 100% is drawn at 100%.">
                <LineChart
                  label="Error of three measures against logging rate"
                  categories={d.byRate.map((r) => String(r.hz))}
                  series={[
                    { name: 'Equivalent output torque', color: C.a, x: d.byRate.map((_, i) => i), y: d.byRate.map((r) => Math.min(100, r.teq)) },
                    { name: 'Clutch slip energy', color: C.b, x: d.byRate.map((_, i) => i), y: d.byRate.map((r) => Math.min(100, r.clutch)) },
                    { name: 'Input slow-down', color: C.c, x: d.byRate.map((_, i) => i), y: d.byRate.map((r) => Math.min(100, r.brakeRate)) }
                  ]}
                  yMin={0}
                  xLabel="Readings per second"
                  yLabel="error, %"
                  yFmt={(v) => `${num(v, v < 10 && v % 1 ? 1 : 0)}%`}
                />
              </Panel>
              <DataTable name="logger-check" head={['measure', 'unit', 'true', 'logged', 'error_pct']} rows={ids.map((id) => [KPI_INFO[id].name, KPI_INFO[id].unit, d.truth[id], d.logged[id], err(id)])} />
            </>
          );
        }}
      </Results>
      <Basis
        text="The simulator drives up to 15 minutes of the route and records every 5 ms. A model of a truck logger then reads that record at your rate, with rounding, noise, gaps and a torque error. Both records go through the same calculations."
        rows={[
          ['True signals', '200 readings per second', 'Simulator'],
          ['Speed rounding', '0.125 rpm', 'Published'],
          ['Slip ignored below', '12 rpm', 'Illustrative'],
          ['Gap length', 'About 5 s each', 'Illustrative']
        ]}
      />
    </>
  );
}

/* ---------- Fleet ---------- */

export function FleetPage() {
  const [o, set] = useState(DEFAULT_FLEET);
  const [score, setScore] = useState<ScoreId>('clutch');
  const upd = (p: Partial<typeof o>) => set({ ...o, ...p });
  const sim = useSim('fleet', o);
  return (
    <>
      <div className="lab-controls">
        <Choice label="Score to test" value={score} options={SCORE_IDS.map((id) => ({ id, name: SCORES[id].name }))} onChange={setScore} />
        <Choice
          label="Trucks do"
          value={o.mixed ? 'mixed' : 'same'}
          options={[
            { id: 'same', name: 'Similar routes' },
            { id: 'mixed', name: 'Very different routes' }
          ]}
          onChange={(v) => upd({ mixed: v === 'mixed' })}
        />
        <Slider label="Trucks" value={o.trucks} min={20} max={400} step={10} onChange={(trucks) => upd({ trucks })} />
        <Slider label="Years observed" value={o.years} min={1} max={10} onChange={(years) => upd({ years })} />
        <Slider label="Error in the measured usage" value={o.error} min={0} max={80} step={5} unit="%" onChange={(error) => upd({ error })} />
        <Slider label="Trucks with missing early history" value={o.missing} min={0} max={100} step={10} unit="%" onChange={(missing) => upd({ missing })} />
        {o.missing > 0 && <Check label="Fill the missing years from later usage" value={o.fill} onChange={(fill) => upd({ fill })} />}
      </div>
      <Results sim={sim}>
        {(d) => {
          const a = d.accuracy[score];
          const xLab = score === 'mileage' ? 'Kilometres driven, thousand' : 'Score, percentile in the fleet';
          const order = d.trucks.map((t) => t.score[score]).sort((x, y) => x - y);
          const pct = (v: number) => (order.indexOf(v) / Math.max(1, order.length - 1)) * 100;
          return (
            <>
              <Finding>
                {SCORES[score].name} names the clutch that fails first in <b>{num(a.mean * 100)} of 100 pairs</b> of trucks. A coin toss gets 50{score === 'mileage' ? '.' : ` and mileage gets ${num(d.accuracy.mileage.mean * 100)}.`}
                {score !== 'mileage' && ` It beats mileage in ${a.beatsMileage > 0.99 ? 'over 99' : num(a.beatsMileage * 100)}% of repeated fleets.`}
              </Finding>
              <Figures
                items={[
                  { label: 'Pairs ranked correctly', value: `${num(a.lo * 100)} to ${num(a.hi * 100)}`, unit: '% in 90% of fleets' },
                  { label: 'Most worn 10% that it finds', value: num(d.topFound[score] * 100), unit: '%' },
                  { label: 'Clutches replaced', value: num(d.events), unit: `of ${o.trucks}` },
                  { label: 'Agreement with true wear', value: num(d.agreement[score], 2), unit: 'of 1' }
                ]}
              />
              <Panel title="Which score finds worn clutches?" note={`Pairs of trucks ranked correctly, averaged over ${d.repeats} simulated fleets. 50% is a coin toss; below that, the score points the wrong way.`}>
                <Bars rows={SCORE_IDS.map((id) => ({ label: SCORES[id].name, note: SCORES[id].blurb, values: [d.accuracy[id].mean * 100] }))} series={[{ name: 'Ranked correctly', color: C.a }]} fmt={(v) => `${num(v)}%`} max={100} highlight={SCORE_IDS.indexOf(score)} />
              </Panel>
              <Panel title="How many trucks do you need?" note="How often clutch energy beats plain mileage, by fleet size. Aim for 90% or more before you trust a comparison.">
                <LineChart
                  label="Chance that clutch energy beats mileage, by number of trucks"
                  categories={d.bySize.map((s) => String(s.trucks))}
                  series={[{ name: 'Beats mileage', color: C.a, x: d.bySize.map((_, i) => i), y: d.bySize.map((s) => s.win * 100) }]}
                  line={{ y: 90, text: '90%' }}
                  yMin={0}
                  yMax={100}
                  xLabel="Trucks in the fleet"
                  yLabel="share of fleets, %"
                  yFmt={(v) => `${num(v)}%`}
                />
              </Panel>
              <Panel title="One simulated fleet" note="A good score puts replaced clutches to the right. Clutch life used is known here only because the fleet is simulated." wide>
                <Scatter
                  label="Score against true clutch life used"
                  groups={[
                    { name: 'Still running', color: C.a },
                    { name: 'Clutch replaced', color: C.b }
                  ]}
                  dots={d.trucks.map((t, i) => {
                    const x = score === 'mileage' ? t.km / 1000 : pct(t.score[score]);
                    return { x, y: Math.min(300, t.used * 100), group: t.failed ? 1 : 0, tip: `Truck ${i + 1}\n${num(t.km / 1000)} thousand km\n${num(t.used * 100)}% of clutch life used` };
                  })}
                  xLabel={xLab}
                  yLabel="clutch life used, % (capped at 300)"
                  yMin={0}
                  xMin={0}
                  xFmt={(v) => num(v)}
                  yFmt={(v) => `${num(v)}%`}
                />
              </Panel>
              <DataTable
                name="virtual-fleet"
                head={['truck', 'duty', 'km', 'clutch_life_used', 'replaced', ...SCORE_IDS.map((s) => `score_${s}`)]}
                rows={d.trucks.map((t, i) => [i + 1, ['highway', 'hilly', 'urban', 'mine'][t.duty], t.km, t.used, t.failed ? 1 : 0, ...SCORE_IDS.map((s) => t.score[s])])}
              />
            </>
          );
        }}
      </Results>
      <Basis
        text="Each truck gets a route type, a driver, a yearly distance and a clutch of random quality. The clutch wears with slip energy, so the true answer is known. Scores see only noisy measurements. The whole fleet is simulated many times to show how much luck is involved. Clutch energy matches how wear is defined here, so treat its lead as the best case."
        rows={[
          ['Clutch and torque load per km, by route and driver', 'From eight simulated trips', 'Simulator'],
          ['Spread between trucks on similar routes', '35%', 'Illustrative'],
          ['Spread in clutch life', 'Weibull, shape 3', 'Illustrative'],
          ['Yearly distance', '45,000 to 120,000 km', 'Illustrative'],
          ['Share of clutches replaced', 'Set near 30% at any length of time', 'Illustrative']
        ]}
      />
    </>
  );
}

/* ---------- Faults ---------- */

export function FaultPage() {
  const [o, set] = useState(DEFAULT_FAULT);
  const f = FAULTS[o.fault];
  const sim = useSim('fault', o);
  const grade = (a: number) => (a >= 0.95 ? 'almost always' : a >= 0.8 ? 'usually' : a >= 0.65 ? 'only sometimes' : 'hardly ever');
  return (
    <>
      <div className="lab-controls">
        <Choice label="Fault" value={o.fault} options={FAULT_IDS.map((id) => ({ id, name: FAULTS[id].name }))} onChange={(fault) => set({ ...o, fault, severity: FAULTS[fault].start })} />
        <Slider label="Severity" value={o.severity} min={0} max={f.max} step={f.step} unit={f.unit} onChange={(severity) => set({ ...o, severity })} help={f.blurb} />
        <Choice label="Readings per second (Hz)" value={o.hz} options={RATES.slice(0, 6)} onChange={(hz) => set({ ...o, hz })} />
      </div>
      <Results sim={sim}>
        {(d) => {
          const top = FEATURE_IDS.reduce((a, b) => (d.perTruck[b] > d.perTruck[a] ? b : a));
          const sel = d.perTruck[d.best] >= d.perTruck[top] - 0.03 ? d.best : top;
          const F = FEATURES[d.best];
          return (
            <>
              <Finding>
                {o.severity === 0 ? (
                  <>With no fault, any separation you see below is chance. Use it as the baseline.</>
                ) : (
                  <>
                    At {o.hz} Hz, one gear change tells a faulty truck from a healthy one <b>{grade(d.perShift[sel])}</b>, and an average over a whole trip does so <b>{grade(d.perTruck[sel])}</b>. The clearest signal is {FEATURES[sel].name.toLowerCase()}.
                  </>
                )}
              </Finding>
              <Panel title="Which signal shows it?" note="How often the signal puts a faulty truck and a healthy one in the right order. 50% is a coin toss. With 10 trucks in each group, chance alone can reach about 65%.">
                <Bars
                  rows={FEATURE_IDS.map((id) => ({ label: FEATURES[id].name, values: [d.perShift[id] * 100, d.perTruck[id] * 100] }))}
                  series={[
                    { name: 'One gear change', color: C.a },
                    { name: 'Trip average', color: C.b }
                  ]}
                  fmt={(v) => `${num(v)}%`}
                  max={100}
                />
              </Panel>
              <Panel title="Does faster logging help?" note={`Using ${F.name.toLowerCase()}, the signal this fault should change.`}>
                <LineChart
                  label="Detection against logging rate"
                  categories={d.byRate.map((r) => String(r.hz))}
                  series={[
                    { name: 'One gear change', color: C.a, x: d.byRate.map((_, i) => i), y: d.byRate.map((r) => r.perShift * 100) },
                    { name: 'Trip average', color: C.b, x: d.byRate.map((_, i) => i), y: d.byRate.map((r) => r.perTruck * 100) }
                  ]}
                  yMin={50}
                  yMax={100}
                  xLabel="Readings per second"
                  yLabel="told apart correctly, %"
                  yFmt={(v) => `${num(v)}%`}
                />
              </Panel>
              <Panel title="The same gear change, healthy and faulty" wide>
                <LineChart
                  label="Input speed during one upshift, healthy and faulty"
                  series={[
                    { name: 'Healthy', color: C.a, x: d.overlay.t, y: d.overlay.healthy },
                    { name: 'Faulty', color: C.b, x: d.overlay.t, y: d.overlay.faulty }
                  ]}
                  xLabel="Time since the change began, s"
                  yLabel="gearbox input speed, rpm"
                  xFmt={(v) => num(v, 1)}
                  yFmt={(v) => num(v)}
                />
              </Panel>
              <Figures
                items={[
                  { label: `${F.name}, healthy`, value: num(d.healthyMean, F.digits), unit: F.unit },
                  { label: `${F.name}, faulty`, value: num(d.faultyMean, F.digits), unit: F.unit },
                  { label: 'Gear changes in the data set', value: num(d.rows.length) },
                  { label: 'Trucks', value: `${d.trucks} + ${d.trucks}` }
                ]}
              />
              <DataTable
                name={`faults-${o.fault}-${o.severity}`}
                head={['truck', 'faulty', 'shift', 'from_gear', 'to_gear', 'shift_time_s', 'slow_down_rpm_s', 'slip_rpm', 'ratio_error_pct']}
                rows={d.rows.map((r) => [r.truck, r.faulty, r.shift, r.from, r.to, r.shiftTime, r.slowRate, r.slip, r.ratioError])}
              />
            </>
          );
        }}
      </Results>
      <Basis
        text="Ten healthy trucks and ten faulty ones drive the same short test route with different loads and drivers. Every healthy part also varies a little, as it does in a real fleet. Signals are read the way a logger would record them. The CSV is labelled, so you can train and test your own detector on it."
        rows={[
          ['Effect of each fault on a gear change', 'Changes the drive model itself', 'Simulator'],
          ['Differences between healthy parts', '4 to 5%', 'Illustrative'],
          ['Speed noise', '2 rpm', 'Illustrative'],
          ['Test route', '2.4 km with 4 stops', 'Illustrative']
        ]}
      />
    </>
  );
}

/* ---------- Repair cost ---------- */

export function RepairPage() {
  const [o, set] = useState(DEFAULT_REPAIR);
  const part = (i: number, p: Partial<PartLife>) => set({ ...o, parts: o.parts.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const sim = useSim('repair', o);
  const cell = (i: number, key: 'lifeKm' | 'ageKm' | 'cost' | 'shape', label: string, scale: number, min: number, step: number) => (
    <input
      type="number"
      aria-label={`${o.parts[i].name}: ${label}`}
      min={min}
      step={step}
      value={o.parts[i][key] / scale}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (e.target.value !== '' && Number.isFinite(v) && v >= min) part(i, { [key]: v * scale });
      }}
    />
  );
  return (
    <>
      <p className="lab-warning">
        <b>These lives and prices are placeholders.</b> Replace them with your own repair records before you use the result to price a truck.
      </p>
      <div className="lab-controls">
        <Slider label="Distance in the next year" value={o.kmPerYear / 1000} min={10} max={200} step={5} unit="thousand km" onChange={(v) => set({ ...o, kmPerYear: v * 1000 })} />
        <div className="lab-table lab-edit">
          <table>
            <thead>
              <tr>
                <th>Part</th>
                <th>On the part now, thousand km</th>
                <th>Typical life, thousand km</th>
                <th>Wear-out shape</th>
                <th>Cost, clutch = 100</th>
              </tr>
            </thead>
            <tbody>
              {o.parts.map((p, i) => (
                <tr key={p.name}>
                  <td>{p.name}</td>
                  <td>{cell(i, 'ageKm', 'distance now, thousand km', 1000, 0, 10)}</td>
                  <td>{cell(i, 'lifeKm', 'typical life, thousand km', 1000, 20, 10)}</td>
                  <td>{cell(i, 'shape', 'wear-out shape', 1, 0.5, 0.5)}</td>
                  <td>{cell(i, 'cost', 'cost', 1, 0, 5)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Results sim={sim}>
        {(d) => {
          const top = d.byPart.reduce((a, b) => (b.cost > a.cost ? b : a));
          return (
            <>
              <Finding>
                Set aside about <b>{num(d.expected)}</b> for the next year, where a clutch job costs 100. The chance of at least one repair is {num(d.anyRepair * 100)}%, and the {top.name.toLowerCase()} makes up most of the cost.
              </Finding>
              <Figures
                items={[
                  { label: 'Average cost', value: num(d.expected) },
                  { label: 'One truck in ten costs more than', value: num(d.p90) },
                  { label: 'Chance of no repair', value: num((1 - d.anyRepair) * 100), unit: '%' }
                ]}
              />
              <Panel title="Chance of repair within a year">
                <Bars rows={d.byPart.map((p) => ({ label: p.name, note: `Adds ${num(p.cost, 1)} to the average cost`, values: [p.chance * 100] }))} series={[{ name: 'Chance', color: C.a }]} fmt={(v) => `${num(v, v < 10 ? 1 : 0)}%`} max={100} />
              </Panel>
              <Panel title="Cost against distance on the clutch" note="The same truck with a newer or older clutch. Use it to judge what a fresh clutch adds to a resale price.">
                <LineChart
                  label="Average yearly cost against distance on the clutch"
                  series={[{ name: 'Average cost', color: C.a, x: d.byClutchAge.map((q) => q.km / 1000), y: d.byClutchAge.map((q) => q.expected) }]}
                  yMin={0}
                  xLabel="Distance on the clutch, thousand km"
                  yLabel="average yearly cost, clutch job = 100"
                  xFmt={(v) => num(v)}
                  yFmt={(v) => num(v, v % 1 ? 1 : 0)}
                  marker={o.parts[0].ageKm <= 1e6 ? { x: o.parts[0].ageKm / 1000, text: 'This truck' } : undefined}
                />
              </Panel>
              <Panel title="Spread of cost, for trucks that need a repair" note="Share of all simulated trucks. The rest cost nothing." wide>
                <Columns label="Share of trucks by yearly repair cost" x={d.hist.map((h, i) => (i === d.hist.length - 1 ? `${h.from}+` : `${h.from} to ${h.from + d.binWidth}`))} y={d.hist.map((h) => h.share * 100)} xLabel="Yearly repair cost, clutch job = 100" fmt={(v) => `${num(v, v < 10 && v % 1 ? 1 : 0)}%`} />
              </Panel>
              <DataTable name="repair-cost" head={['cost_from', 'cost_to', 'share_of_trucks']} rows={d.hist.map((h) => [h.from, h.from + d.binWidth, h.share])} />
            </>
          );
        }}
      </Results>
      <Basis
        text="20,000 copies of this truck drive for one more year. Each part fails at random according to its age and typical life, and a failed part is replaced with a new one. Typical life is the distance by which 63% of parts have failed. A shape of 1 means failures are random; 3 or more means parts wear out at a similar age."
        rows={[
          ['Typical life of each part', 'You enter it', 'Illustrative'],
          ['Cost of each repair', 'You enter it, varies by 20%', 'Illustrative'],
          ['Number of simulated trucks', '20,000', 'Simulator']
        ]}
      />
    </>
  );
}
