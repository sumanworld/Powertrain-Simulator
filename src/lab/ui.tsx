import React, { createContext, useContext, useId } from 'react';
import { ROUTES, ROUTE_IDS, RouteId, RouteSettings, elevation } from './models/route';
import type { SimState, SimKind } from './useSim';

export interface RouteChoice {
  id: RouteId | 'custom';
  settings: RouteSettings;
}
export const routeName = (r: RouteChoice) => (r.id === 'custom' ? 'Custom route' : ROUTES[r.id].name);

interface Shared {
  route: RouteChoice;
  setRoute: (r: RouteChoice) => void;
  /** Damage exponent for gears and shafts. */
  k: number;
  setK: (k: number) => void;
}
export const LabContext = createContext<Shared>(null!);
export const useLab = () => useContext(LabContext);

export function Slider(p: { label: string; value: number; min: number; max: number; step?: number; unit?: string; help?: string; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="lab-field">
      <label htmlFor={id}>
        {p.label}
        <output>
          {p.value.toLocaleString('en-US')}
          {p.unit && (p.unit.startsWith('%') ? '' : ' ') + p.unit}
        </output>
      </label>
      <input id={id} type="range" min={p.min} max={p.max} step={p.step ?? 1} value={p.value} onChange={(e) => p.onChange(Number(e.target.value))} />
      {p.help && <small>{p.help}</small>}
    </div>
  );
}

export function Choice<T extends string | number>(p: { label: string; value: T; options: { id: T; name: string }[]; onChange: (v: NoInfer<T>) => void }) {
  return (
    <fieldset className="lab-choice">
      <legend>{p.label}</legend>
      <div>
        {p.options.map((o) => (
          <button type="button" key={o.id} aria-pressed={o.id === p.value} onClick={() => p.onChange(o.id)}>
            {o.name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Check(p: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="lab-check">
      <input type="checkbox" checked={p.value} onChange={(e) => p.onChange(e.target.checked)} />
      {p.label}
    </label>
  );
}

export function KSlider() {
  const { k, setK } = useLab();
  return <Slider label="Damage exponent" value={k} min={3} max={9} step={0.5} onChange={setK} help="How strongly high torque counts. Doubling torque at 5 does 32 times the damage." />;
}

function Profile({ settings }: { settings: RouteSettings }) {
  const pts = elevation(settings);
  const hi = Math.max(...pts.map((p) => p.m));
  const lo = Math.min(...pts.map((p) => p.m));
  // Fixed scale up to 150 m, so a flat route looks flat next to a hilly one.
  const span = Math.max(150, hi - lo);
  const X = (km: number) => (km / settings.km) * 1000;
  const Y = (m: number) => 86 - ((m - lo) / span) * 74;
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.km).toFixed(1)} ${Y(p.m).toFixed(1)}`).join('');
  const stops: number[] = [];
  for (let s = settings.stopKm; s < settings.km - 0.01; s += settings.stopKm) stops.push(s);
  const heightAt = (km: number) => pts.reduce((b, p) => (Math.abs(p.km - km) < Math.abs(b.km - km) ? p : b), pts[0]).m;
  return (
    <figure className="lab-profile">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label={`Road profile: ${Math.round(hi - lo)} m between the lowest and highest point, ${stops.length + 1} stops`}>
        <path d={`${d}L1000 100L0 100Z`} className="ground" />
        <path d={d} className="road" vectorEffect="non-scaling-stroke" />
        {stops.map((s) => (
          <line key={s} x1={X(s)} x2={X(s)} y1={Y(heightAt(s))} y2={Y(heightAt(s)) - 9} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <figcaption>
        {settings.km} km, {Math.round(hi - lo)} m between lowest and highest point, {stops.length + 1} {stops.length ? 'stops' : 'stop'} (ticks)
      </figcaption>
    </figure>
  );
}

export function RoutePicker() {
  const { route, setRoute } = useLab();
  const s = route.settings;
  const set = (part: Partial<RouteSettings>) => setRoute({ id: 'custom', settings: { ...s, ...part } });
  return (
    <section className="lab-route" aria-label="Route">
      <div className="lab-route-top">
        <Choice
          label="Route"
          value={route.id}
          options={[...ROUTE_IDS.map((id) => ({ id: id as RouteChoice['id'], name: ROUTES[id].name })), ...(route.id === 'custom' ? [{ id: 'custom' as const, name: 'Custom' }] : [])]}
          onChange={(id) => id !== 'custom' && setRoute({ id, settings: ROUTES[id].settings })}
        />
        <p>{route.id === 'custom' ? 'Your own settings' : ROUTES[route.id].blurb}</p>
      </div>
      <Profile settings={s} />
      <details>
        <summary>Adjust this route</summary>
        <div className="lab-fields">
          <Slider label="Gradient" value={s.hill} min={0} max={10} step={0.5} unit="%" onChange={(hill) => set({ hill })} />
          <Slider label="Distance between stops" value={s.stopKm} min={0.4} max={20} step={0.2} unit="km" onChange={(stopKm) => set({ stopKm })} />
          <Slider label="Speed limit" value={s.speed} min={20} max={85} step={5} unit="km/h" onChange={(speed) => set({ speed })} />
          <Slider label="Mass uphill" value={s.massT} min={10} max={40} unit="t" onChange={(massT) => set({ massT })} />
          <Slider label="Mass downhill" value={s.massDownT} min={10} max={40} unit="t" onChange={(massDownT) => set({ massDownT })} />
        </div>
      </details>
    </section>
  );
}

/** The one-sentence answer at the top of each page. */
export function Finding({ children }: { children: React.ReactNode }) {
  return (
    <p className="lab-finding" role="status">
      {children}
    </p>
  );
}

export function Figures({ items }: { items: { label: string; value: string; unit?: string }[] }) {
  return (
    <dl className="lab-figures">
      {items.map((i) => (
        <div key={i.label}>
          <dt>{i.label}</dt>
          <dd>
            {i.value} {i.unit && <span>{i.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Panel(p: { title: string; note?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <section className="lab-panel" data-wide={p.wide || undefined}>
      <h3>{p.title}</h3>
      {p.note && <p className="lab-note">{p.note}</p>}
      {p.children}
    </section>
  );
}

export type Source = 'Published' | 'Simulator' | 'Illustrative';
export function Basis({ text, rows }: { text: string; rows: [string, string, Source][] }) {
  return (
    <details className="lab-basis">
      <summary>How this is calculated</summary>
      <p>{text}</p>
      <div className="lab-table">
        <table>
          <thead>
            <tr>
              <th>Input</th>
              <th>Value</th>
              <th>Where it comes from</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([a, b, c]) => (
              <tr key={a}>
                <td>{a}</td>
                <td>{b}</td>
                <td>
                  <span className="lab-source" data-source={c}>
                    {c}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="lab-note">Published: from a paper or regulation. Simulator: calculated by this app's own drive model. Illustrative: a reasonable guess to replace with your measurements.</p>
    </details>
  );
}

/** Keeps the previous result on screen, dimmed, while a new one is calculated. */
export function Results<K extends SimKind>({ sim, children }: { sim: SimState<K>; children: (data: NonNullable<SimState<K>['data']>) => React.ReactNode }) {
  if (sim.error)
    return (
      <p className="lab-error" role="alert">
        This simulation could not finish: {sim.error} Change a setting to run it again.
      </p>
    );
  const pct = sim.progress > 0 && sim.progress < 1 ? ` ${Math.round(sim.progress * 100)}%` : '';
  if (!sim.data)
    return (
      <p className="lab-wait" role="status">
        Running the simulation{pct}…
      </p>
    );
  return (
    <div className="lab-results" data-busy={sim.busy || undefined} aria-busy={sim.busy}>
      {sim.busy && (
        <span className="lab-updating" role="status">
          Updating{pct}…
        </span>
      )}
      {children(sim.data as NonNullable<SimState<K>['data']>)}
    </div>
  );
}
