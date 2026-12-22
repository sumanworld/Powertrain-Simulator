// Pages that ask what a route does to the truck: load, clutch life, oil temperature, driving style, torsion.
import React, { useMemo, useState } from 'react';
import { Bars, C, DataTable, Heatmap, LineChart, LoadKey, Scatter, loadColor, num, sig } from './charts';
import { CLUTCH } from './models/clutchLife';
import { ROUTES, ROUTE_IDS, RouteId } from './models/route';
import { HEAT, PARTS, PartId, RouteResult, TORQUE_PARTS, TorquePart, damageByGear, equivalentTorque, loadPerKm } from './models/run';
import { PROGRAM_NAMES, StrategyPoint, pareto } from './models/strategy';
import { GEARBOX } from './models/thermal';
import { DEFAULT_TORSION, SHAFT, TORSION_EVENTS, TorsionEvent } from './models/torsion';
import { Basis, Choice, Figures, Finding, KSlider, Panel, Results, RoutePicker, Slider, routeName, useLab } from './ui';
import { useSim } from './useSim';

const PART_IDS = Object.keys(PARTS) as PartId[];
const GEARS = Array.from({ length: 12 }, (_, i) => i + 1);
const times = (r: number) => (r >= 1.05 ? `${sig(r)} times` : r > 0.95 ? 'about the same as' : `${sig(r)} times`);

/* ---------- Duty cycle ---------- */

export function DutyPage() {
  const { route, k } = useLab();
  const [versus, setVersus] = useState<RouteId>('highway');
  const [part, setPart] = useState<TorquePart>('output');
  const [gear, setGear] = useState(0);
  const sim = useSim('duty', { a: route.settings, b: ROUTES[versus].settings, driver: {} });
  return (
    <>
      <RoutePicker />
      <div className="lab-controls">
        <Choice label="Compare with" value={versus} options={ROUTE_IDS.map((id) => ({ id, name: ROUTES[id].name }))} onChange={setVersus} />
        <KSlider />
      </div>
      <Results sim={sim}>
        {({ a, b }) => <DutyResult a={a} b={b} aName={routeName(route)} bName={ROUTES[versus].name} k={k} part={part} setPart={setPart} gear={gear} setGear={setGear} />}
      </Results>
      <Basis
        text="The simulator's own truck drives the whole route with a scripted driver. Every 5 ms, the turns made by each part are sorted by the torque it carried. Miner's rule then adds them up as turns × torque to the power of the damage exponent. The result compares routes; it does not predict a failure date."
        rows={[
          ['Torque, gear and speed', 'Every 5 ms', 'Simulator'],
          ['Which shafts and gears carry load in each gear', 'G 211-12 ratios', 'Simulator'],
          ['Damage exponent', `${k}`, 'Illustrative'],
          ['Routes and driver', 'Invented, repeatable', 'Illustrative']
        ]}
      />
    </>
  );
}

function DutyResult(p: { a: RouteResult; b: RouteResult; aName: string; bName: string; k: number; part: TorquePart; setPart: (p: TorquePart) => void; gear: number; setGear: (g: number) => void }) {
  const { a, b, k } = p;
  const ratio = PART_IDS.map((id) => {
    const y = loadPerKm(b, id, k);
    return y > 0 ? loadPerKm(a, id, k) / y : 0;
  });
  const worst = ratio.indexOf(Math.max(...ratio));
  const same = Math.max(...ratio) < 1.05 && Math.min(...ratio) > 0.95;
  const byGear = useMemo(() => {
    const d = damageByGear(a, p.part, k);
    const t = d.reduce((x, y) => x + y, 0) || 1;
    return GEARS.map((g) => d[g] / t);
  }, [a, p.part, k]);
  const heat = useMemo(() => {
    const src = p.gear ? a.heat[p.gear] : a.heat[0].map((_, i) => a.heat.reduce((s, h) => s + h[i], 0));
    return Array.from({ length: HEAT.nt }, (_, i) => src.slice(i * HEAT.nn, (i + 1) * HEAT.nn)).reverse();
  }, [a, p.gear]);
  const km = a.kmByGear.map((v) => v / a.km);
  const low = (v: (g: number) => number) => num(GEARS.slice(0, 6).reduce((s, g) => s + v(g), 0) * 100, 1);
  return (
    <>
      <Finding>
        {a.problem ? (
          <>{a.problem} Results cover only the part it drove.</>
        ) : same ? (
          <>Both routes load the gearbox about equally. Pick a different route to compare.</>
        ) : (
          <>
            Per kilometre, {p.aName} is hardest on the <b>{PARTS[PART_IDS[worst]].name.toLowerCase()}</b>: <b data-load style={{ '--c': loadColor(ratio[worst]) } as React.CSSProperties}>{times(ratio[worst])} {p.bName}</b>. Gears 1 to 6 do {low((g) => byGear[g - 1])}% of the damage to the {PARTS[p.part].name.toLowerCase()} in {low((g) => km[g])}% of the distance.
          </>
        )}
      </Finding>
      <Figures
        items={[
          { label: 'Trip time', value: num(a.hours * 60), unit: 'min' },
          { label: 'Fuel', value: num(a.fuelL100, 1), unit: 'l/100 km' },
          { label: 'Gear changes', value: num(a.shifts) },
          { label: 'Equivalent output torque', value: num(equivalentTorque(a, 'output', k)), unit: 'Nm' }
        ]}
      />
      <Panel title={`Load per km, compared with ${p.bName}`} note="1 means equal. Each part has its own scale, so read each row on its own.">
        <Bars rows={PART_IDS.map((id, i) => ({ label: PARTS[id].name, note: PARTS[id].note, values: [ratio[i]], color: loadColor(ratio[i]) }))} series={[{ name: p.aName, color: C.a }]} fmt={(v) => `${sig(v)}×`} highlight={worst} />
        <LoadKey versus={p.bName} />
      </Panel>
      <Panel title="Which gears do the damage" note="Share of the damage, next to share of the distance.">
        <Choice label="Part" value={p.part} options={TORQUE_PARTS.map((id) => ({ id, name: PARTS[id].name }))} onChange={p.setPart} />
        <Bars
          compact
          rows={GEARS.filter((g) => km[g] > 0.001 || byGear[g - 1] > 0.001).map((g) => ({ label: `Gear ${g}`, values: [byGear[g - 1] * 100, km[g] * 100] }))}
          series={[
            { name: 'Damage', color: C.damage },
            { name: 'Distance', color: C.muted }
          ]}
          fmt={(v) => `${num(v, v < 10 ? 1 : 0)}%`}
        />
      </Panel>
      <Panel title="Where the engine torque and speed were spent" note="Torque at the gearbox input. Below zero, the engine is holding the truck back." wide>
        <Choice label="Gear" value={p.gear} options={[{ id: 0, name: 'All' }, ...GEARS.map((g) => ({ id: g, name: String(g) }))]} onChange={p.setGear} />
        <Heatmap
          label="Time spent at each input torque and speed"
          rows={Array.from({ length: HEAT.nt }, (_, i) => String(HEAT.t0 + (HEAT.nt - 1 - i) * HEAT.dt))}
          cols={Array.from({ length: HEAT.nn }, (_, j) => String(HEAT.n0 + j * HEAT.dn))}
          cells={heat}
          xLabel="input speed, rpm"
          yLabel="input torque, Nm"
          fmt={(v) => `${sig(v)} s`}
        />
      </Panel>
      <DataTable
        name="duty-cycle-trace"
        head={['time_s', 'distance_km', 'speed_kmh', 'gear', 'input_torque_Nm', 'clutch_slip_kJ', 'input_rpm', 'retarder_kW']}
        rows={a.trace.map((t, i) => [t.t, t.km, t.speed, t.gear, t.torque, a.perSecond.slipKJ[i], a.perSecond.inputRpm[i], a.perSecond.retarderKW[i]])}
      />
    </>
  );
}

/* ---------- Clutch life ---------- */

export function ClutchPage() {
  const { route } = useLab();
  const [accel, setAccel] = useState(80);
  const [gear, setGear] = useState<0 | 1 | 2>(0);
  const [odo, setOdo] = useState(80);
  const [unc, setUnc] = useState(30);
  const sim = useSim('clutch', { route: route.settings, accelerator: accel / 100, launchGear: gear, life: { odometerKm: odo * 1000, uncertainty: unc } });
  return (
    <>
      <RoutePicker />
      <div className="lab-controls">
        <Slider label="Accelerator" value={accel} min={50} max={100} step={5} unit="%" onChange={setAccel} />
        <Slider label="Distance on this clutch" value={odo} min={0} max={1000} step={10} unit="thousand km" onChange={setOdo} />
        <Slider label="Uncertainty in the wear rate" value={unc} min={10} max={80} step={5} unit="%" onChange={setUnc} />
        <Choice
          label="Starting gear"
          value={gear}
          options={[
            { id: 0 as const, name: 'Automatic' },
            { id: 1 as const, name: '1st' },
            { id: 2 as const, name: '2nd' }
          ]}
          onChange={setGear}
        />
      </div>
      <Results sim={sim}>
        {(d) => {
          const far = d.lifeKm > 1e6;
          const km = (v: number) => (v > 2e6 ? 'over 2,000,000' : num(Math.round(v / 1000) * 1000));
          const span = Math.min(2e6, Math.max(odo * 1000 * 1.1, Math.min(d.lifeHighKm, 2e6), 1000));
          const x = Array.from({ length: 41 }, (_, i) => (i / 40) * span);
          const left = (life: number) => x.map((v) => Math.max(0, (1 - v / life) * 100));
          return (
            <>
              <Finding>
                {d.problem ? (
                  d.problem
                ) : far ? (
                  <>
                    On this route the lining would last <b>more than 1,000,000 km</b>, so something else will need repair first.
                  </>
                ) : (
                  <>
                    The lining lasts about <b>{km(d.lifeKm)} km</b> on this route, and could be anywhere from {km(d.lifeLowKm)} to {km(d.lifeHighKm)}. At {num(odo * 1000)} km it is {d.usedShare >= 1 ? 'past the end of its life' : `${num(d.usedShare * 100)}% used`}.
                  </>
                )}
              </Finding>
              <Figures
                items={[
                  { label: 'Slip energy', value: num(d.kjPerKm, 1), unit: 'kJ/km' },
                  { label: 'Hottest disc surface', value: num(d.peakDisc), unit: '°C' },
                  { label: 'Wear', value: num(d.wearPer1000Km * 1000, 1), unit: 'µm per 1,000 km' },
                  { label: 'Release actuator has moved', value: num(d.actuatorMm, 1), unit: 'mm' }
                ]}
              />
              <Panel title="Lining left" note="The shaded area covers 90% of cases for the uncertainty you set.">
                <LineChart
                  label="Lining left against distance"
                  series={[{ name: 'Lining left', color: C.a, x, y: left(d.lifeKm) }]}
                  band={{ x, lo: left(d.lifeLowKm), hi: left(d.lifeHighKm) }}
                  yMin={0}
                  yMax={100}
                  marker={odo ? { x: odo * 1000, text: 'Now' } : undefined}
                  xLabel="Distance, thousand km"
                  yLabel="lining left, %"
                  xFmt={(v) => num(v / 1000)}
                  yFmt={(v) => `${num(v)}%`}
                />
              </Panel>
              <Panel title="Clutch temperature" note="The disc surface heats up in seconds. The heavy metal behind it takes many minutes.">
                <LineChart
                  label="Clutch disc and body temperature over one trip"
                  series={[
                    { name: 'Disc surface', color: C.b, x: d.temps.map((t) => t.min), y: d.temps.map((t) => t.disc) },
                    { name: 'Pressure plate and flywheel', color: C.a, x: d.temps.map((t) => t.min), y: d.temps.map((t) => t.body) }
                  ]}
                  yMin={60}
                  xLabel="Time, min"
                  yLabel="temperature, °C"
                  yFmt={(v) => num(v, v % 1 ? 1 : 0)}
                />
              </Panel>
              <DataTable name="clutch-temperature" head={['time_min', 'disc_C', 'body_C']} rows={d.temps.map((t) => [t.min, t.disc, t.body])} />
            </>
          );
        }}
      </Results>
      <Basis
        text="Slip energy from the drive model heats a two-mass clutch. Wear follows energy and rises when the disc surface passes 100 °C. The wear rate is set so that City delivery wears out at about 105,000 km, in line with a published city-truck study, so other routes are only as good as that anchor. Your own replacement records would fix the scale."
        rows={[
          ['Slip energy', 'Torque × speed difference', 'Simulator'],
          ['Clutch metal mass', '81 kg', 'Published'],
          ['Disc heats faster than body by', 'About 50 times', 'Published'],
          ['Life on a city route', 'About 105,000 km', 'Published'],
          ['Usable lining, both faces', `${CLUTCH.liningMm} mm`, 'Illustrative'],
          ['Wear doubles every', `${CLUTCH.doubleEvery} °C above 100 °C`, 'Illustrative'],
          ['Actuator travel per mm of wear', `${CLUTCH.lever} mm`, 'Illustrative']
        ]}
      />
    </>
  );
}

/* ---------- Oil temperature ---------- */

export function ThermalPage() {
  const { route } = useLab();
  const [ambient, setAmbient] = useState(30);
  const [cooling, setCooling] = useState(100);
  const [hours, setHours] = useState(8);
  const [cool, hot] = [ambient, Math.min(50, ambient + 15)];
  const sim = useSim('thermal', { route: route.settings, ambients: [cool, hot], hours, cooling });
  return (
    <>
      <RoutePicker />
      <div className="lab-controls">
        <Slider label="Outside temperature" value={ambient} min={-10} max={35} step={5} unit="°C" onChange={setAmbient} help={`Also shown: ${hot} °C`} />
        <Slider label="Oil cooler performance" value={cooling} min={20} max={100} step={10} unit="%" onChange={setCooling} help="Lower it to imitate a clogged cooler." />
        <Slider label="Hours driven" value={hours} min={2} max={12} unit="h" onChange={setHours} />
      </div>
      <Results sim={sim}>
        {([a, b]) => {
          const T = GEARBOX.threshold;
          const age = a.agedHours / hours;
          return (
            <>
              <Finding>
                At {a.ambient} °C outside, the oil peaks at <b>{num(a.peak)} °C</b> and spends {num(a.hoursOver, 1)} of {hours} hours above {T} °C. It ages {age >= 1 ? `${sig(age)} times as fast as` : `at ${sig(age)} times the rate of`} oil held at {T} °C.
              </Finding>
              <Figures
                items={[
                  { label: 'Heat from gears and bearings', value: num(a.heat.gears, 1), unit: 'kW' },
                  { label: 'Heat from oil churning', value: num(a.heat.churn, 1), unit: 'kW' },
                  { label: 'Heat from the retarder', value: num(a.heat.retarder, 1), unit: 'kW' },
                  { label: `Peak at ${b.ambient} °C outside`, value: num(b.peak), unit: '°C' }
                ]}
              />
              <Panel title="Gearbox oil temperature" wide>
                <LineChart
                  label="Oil temperature over the shift"
                  height={280}
                  series={[a, b].map((r, i) => ({ name: `${r.ambient} °C outside`, color: [C.a, C.b][i], x: r.points.map((q) => q.h), y: r.points.map((q) => q.oil) }))}
                  line={{ y: T, text: `${T} °C` }}
                  xLabel="Time, h"
                  yLabel="oil temperature, °C"
                  yFmt={(v) => num(v)}
                />
              </Panel>
              <DataTable name="oil-temperature" head={['time_h', `oil_C_at_${a.ambient}C`, `oil_C_at_${b.ambient}C`]} rows={a.points.map((q, i) => [q.h, q.oil, b.points[i].oil])} />
            </>
          );
        }}
      </Results>
      <Basis
        text="Gear losses, oil churning and part of the retarder's heat warm the oil and the housing. Moving air and an oil cooler take heat away. The route repeats until the hours are used up. Oil ageing doubles for every 10 °C, a common rule of thumb."
        rows={[
          ['Loss in direct gears 6 and 12, and in other gears', '0.7% and 3.3%', 'Published'],
          ['Heat needed to warm oil and housing', `${GEARBOX.heatCapacity} kJ/K`, 'Illustrative'],
          ['Cooling to air', 'Rises with road speed', 'Illustrative'],
          ['Oil cooler', `${GEARBOX.cooler} kW/K above ${GEARBOX.coolant} °C`, 'Illustrative'],
          ['Retarder heat reaching the oil', `${GEARBOX.retarderShare * 100}%`, 'Illustrative']
        ]}
      />
    </>
  );
}

/* ---------- Shift strategy ---------- */

const launchName = (g: number) => (g === 0 ? 'automatic start gear' : g === 1 ? 'starts in 1st' : 'starts in 2nd');
const describe = (x: StrategyPoint) => `${PROGRAM_NAMES[x.program]}, ${x.accelerator * 100}% accelerator, ${launchName(x.launchGear)}`;

export function StrategyPage() {
  const { route, k } = useLab();
  const [part, setPart] = useState<PartId>('clutch');
  const [group, setGroup] = useState<'program' | 'accelerator' | 'launchGear'>('launchGear');
  const sim = useSim('strategy', { route: route.settings, k });
  const groups = {
    program: { names: ['Eco', 'Standard', 'Power'], of: (x: StrategyPoint) => ['eco', 'standard', 'power'].indexOf(x.program) },
    accelerator: { names: ['60%', '80%', '100%'], of: (x: StrategyPoint) => [0.6, 0.8, 1].indexOf(x.accelerator) },
    launchGear: { names: ['Automatic', '1st', '2nd'], of: (x: StrategyPoint) => x.launchGear }
  }[group];
  return (
    <>
      <RoutePicker />
      <div className="lab-controls">
        <Choice label="Part to protect" value={part} options={PART_IDS.map((id) => ({ id, name: PARTS[id].name }))} onChange={setPart} />
        <Choice
          label="Colour by"
          value={group}
          options={[
            { id: 'launchGear' as const, name: 'Start gear' },
            { id: 'program' as const, name: 'Program' },
            { id: 'accelerator' as const, name: 'Accelerator' }
          ]}
          onChange={setGroup}
        />
        <KSlider />
      </div>
      <Results sim={sim}>
        {(all) => {
          const ok = all.filter((x) => x.finished);
          if (!ok.length) return <Finding>The truck could not finish this route with any setting. Lower the gradient or the mass.</Finding>;
          const line = pareto(all, part);
          const kindest = ok.reduce((a, b) => (b.load[part] < a.load[part] ? b : a));
          const thrifty = ok.reduce((a, b) => (b.fuel < a.fuel ? b : a));
          const unit = PARTS[part].unit;
          const failed = all.length - ok.length;
          const less = 1 - kindest.load[part] / Math.max(1e-12, thrifty.load[part]);
          const most = Math.max(...ok.map((x) => x.load[part])) / Math.max(1e-12, kindest.load[part]);
          const extra = kindest.fuel / thrifty.fuel - 1;
          return (
            <>
              <Finding>
                {kindest === thrifty || less < 0.005 ? (
                  <>
                    One setting wins on both counts: <b>{describe(thrifty)}</b>.
                  </>
                ) : (
                  <>
                    Kindest to the {PARTS[part].name.toLowerCase()}: <b>{describe(kindest)}</b>. It loads it {num(less * 100)}% less than the setting that uses least fuel, and burns {num(extra * 100, 1)}% more.
                  </>
                )}
                {most > 3 && ` The worst setting loads the part ${sig(most)} times as much as the best.`}
                {failed > 0 && ` ${failed} of ${all.length} settings could not finish the route.`}
              </Finding>
              <Panel title={`Fuel against load on the ${PARTS[part].name.toLowerCase()}`} note="Each dot is one way to drive the same route. Lower left is better. The dashed line joins the options that nothing else beats." wide>
                <Scatter
                  label="Fuel use against part load for each driving setting"
                  groups={groups.names.map((name, i) => ({ name, color: [C.a, C.b, C.c][i] }))}
                  dots={ok.map((x) => ({ x: x.fuel, y: x.load[part], group: groups.of(x), tip: `${describe(x)}\n${num(x.fuel, 1)} l/100 km\n${sig(x.load[part])} ${unit}\n${num(x.minutes)} min` }))}
                  yLog={most > 8}
                  path={line.map((x) => ({ x: x.fuel, y: x.load[part] }))}
                  xLabel="Fuel, l/100 km"
                  yLabel={`load on the ${PARTS[part].name.toLowerCase()}, ${unit === 'relative' ? 'relative units per km' : unit}`}
                  xFmt={(v) => num(v, v % 1 ? 1 : 0)}
                />
              </Panel>
              <DataTable
                name="shift-strategy"
                head={['program', 'accelerator', 'start_gear', 'finished', 'fuel_l_100km', 'minutes', ...PART_IDS.map((id) => `load_${id}`)]}
                rows={all.map((x) => [x.program, x.accelerator, x.launchGear || 'auto', x.finished ? 'yes' : 'no', x.fuel, x.minutes, ...PART_IDS.map((id) => x.load[id])])}
              />
            </>
          );
        }}
      </Results>
      <Basis
        text="The same truck drives a short version of the route 27 times: three drive programs, three accelerator positions and three start gears. Fuel here comes from the simulator's engine map. Because the trip is shorter, compare the dots with each other and not with other pages."
        rows={[
          ['Shift points for each program', 'Eco, Standard, Power', 'Simulator'],
          ['Fuel map', 'OM 471 shape', 'Simulator'],
          ['Damage exponent', `${k}`, 'Illustrative']
        ]}
      />
    </>
  );
}

/* ---------- Torsion ---------- */

export function TorsionPage() {
  const { k } = useLab();
  const [o, set] = useState(DEFAULT_TORSION);
  const sim = useSim('torsion', { torsion: o, k });
  const upd = (p: Partial<typeof o>) => set({ ...o, ...p });
  return (
    <>
      <div className="lab-controls">
        <Choice label="What happens" value={o.event} options={(Object.keys(TORSION_EVENTS) as TorsionEvent[]).map((id) => ({ id, name: TORSION_EVENTS[id].name }))} onChange={(event) => upd({ event })} />
        <Slider label="Gear" value={o.gear} min={1} max={12} onChange={(gear) => upd({ gear })} />
        <Slider label="Engine torque" value={o.torque} min={400} max={2400} step={100} unit="Nm" onChange={(torque) => upd({ torque })} />
        <Slider label="Time for torque to rise" value={o.ramp} min={0.05} max={2} step={0.05} unit="s" onChange={(ramp) => upd({ ramp })} />
        <Slider label="Mass" value={o.massT} min={10} max={40} unit="t" onChange={(massT) => upd({ massT })} />
        <KSlider />
      </div>
      <Results sim={sim}>
        {(d) => (
          <>
            <Finding>
              The shafts swing at <b>{num(d.hz, 1)} times a second</b> and peak {num(Math.max(0, d.overshoot) * 100)}% above what engine torque suggests. An engine-based estimate would miss this: the real damage is {sig(d.damageRatio)} times as high.
            </Finding>
            <Panel title="Output shaft torque" note={TORSION_EVENTS[o.event].blurb + '.'} wide>
              <LineChart
                label="Output shaft torque with and without shaft wind-up"
                height={300}
                series={[
                  { name: 'With shaft wind-up', color: C.a, x: d.t, y: d.actual },
                  { name: 'Estimate from engine torque', color: C.b, x: d.t, y: d.estimate, kind: 'dashed' },
                  { name: '10 Hz logger', color: C.c, x: d.points.map((p) => p.t), y: d.points.map((p) => p.v), kind: 'points' }
                ]}
                xLabel="Time, s"
                yLabel="torque, kNm"
              />
            </Panel>
            <Figures
              items={[
                { label: 'Peak torque', value: num(d.peak, 1), unit: 'kNm' },
                { label: 'Settles at', value: num(d.steady, 1), unit: 'kNm' },
                { label: 'Large swings counted', value: num(d.cycles) },
                { label: 'Readings per swing at 10 Hz', value: num(10 / d.hz, 1) }
              ]}
            />
            <DataTable name="driveline-torsion" head={['time_s', 'shaft_kNm', 'engine_estimate_kNm']} rows={d.t.map((t, i) => [t, d.actual[i], d.estimate[i]])} />
          </>
        )}
      </Results>
      <Basis
        text="The engine and the truck are two heavy masses joined by a spring, which stands for all the shafts together. Swings are counted with the rainflow method and weighted with the damage exponent. In high gears the swings are fast, so a 10 Hz logger cannot follow them."
        rows={[
          ['Shaft stiffness', `${SHAFT.stiffness / 1000} kNm per radian at the wheels`, 'Published'],
          ['Engine and flywheel inertia', `${SHAFT.engineInertia} kg m²`, 'Illustrative'],
          ['Damping', `${SHAFT.damping * 100}% of critical`, 'Illustrative'],
          ['Judder friction curve', 'Falls as slip rises', 'Illustrative'],
          ['Damage exponent', `${k}`, 'Illustrative']
        ]}
      />
    </>
  );
}
