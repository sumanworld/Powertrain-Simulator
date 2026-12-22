import React, { useEffect, useMemo, useRef, useState } from 'react';

/** Series colours, checked for colour-blind separation on the panel background. Always used in this order. */
export const C = { a: 'var(--s1)', b: 'var(--s2)', c: 'var(--s3)', muted: 'var(--s-muted)', damage: 'var(--load-4)' };

/** Pale yellow to red: how many times harder one route loads a part than another. */
const LOAD_STEPS = [2, 4, 6, 10];
export const loadColor = (ratio: number) => `var(--load-${LOAD_STEPS.filter((s) => ratio >= s).length + 1})`;

export function LoadKey({ versus }: { versus: string }) {
  return (
    <p className="lab-loadkey">
      Load compared with {versus}: under 2×
      <span aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <i key={n} style={{ background: `var(--load-${n})` }} />
        ))}
      </span>
      10× or more
    </p>
  );
}

export const num = (v: number, d = 0) =>
  Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }) : 'n/a';
/** About three significant figures, without needless decimals. */
export const sig = (v: number) => {
  const a = Math.abs(v);
  return num(v, a >= 100 || a === 0 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3);
};

/** Axis labels: no trailing zeros. */
const plain = (v: number) => (+v.toPrecision(4)).toLocaleString('en-US', { maximumFractionDigits: 4 });

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function ticks(lo: number, hi: number, n: number): number[] {
  const raw = (hi - lo) / n;
  if (!(raw > 0)) return [lo];
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * p >= raw)! * p;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return out;
}

export interface Series {
  name: string;
  color: string;
  x: number[];
  y: number[];
  kind?: 'line' | 'points' | 'dashed' | 'area';
}

export function Legend({ items }: { items: { name: string; color: string; kind?: Series['kind'] }[] }) {
  return (
    <ul className="lab-legend">
      {items.map((s) => (
        <li key={s.name}>
          <i data-kind={s.kind ?? 'line'} style={{ '--c': s.color } as React.CSSProperties} />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

interface LineChartProps {
  series: Series[];
  xLabel: string;
  yLabel: string;
  label: string;
  height?: number;
  xFmt?: (v: number) => string;
  yFmt?: (v: number) => string;
  yMin?: number;
  yMax?: number;
  /** Space points evenly and label each one (for settings such as logging rate). */
  categories?: string[];
  line?: { y: number; text: string };
  marker?: { x: number; text: string };
  /** Shaded range between two values of y. */
  band?: { x: number[]; lo: number[]; hi: number[] };
}

export function LineChart(p: LineChartProps) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const H = p.height ?? 240;
  const xf = p.xFmt ?? plain;
  const yf = p.yFmt ?? sig;
  const ya = p.yFmt ?? plain;
  const g = useMemo(() => {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = p.yMin ?? Infinity;
    let y1 = p.yMax ?? -Infinity;
    for (const s of p.series) {
      for (const v of s.x) {
        if (v < x0) x0 = v;
        if (v > x1) x1 = v;
      }
      for (const v of s.y) {
        if (p.yMin === undefined && v < y0) y0 = v;
        if (p.yMax === undefined && v > y1) y1 = v;
      }
    }
    if (p.band) for (const v of p.band.hi) if (p.yMax === undefined && v > y1) y1 = v;
    if (p.line) {
      y1 = Math.max(y1, p.line.y);
      y0 = Math.min(y0, p.line.y);
    }
    if (y1 <= y0) y1 = y0 + 1;
    if (x1 <= x0) x1 = x0 + 1;
    if (p.yMax === undefined) y1 += (y1 - y0) * 0.06;
    return { x0, x1, y0, y1 };
  }, [p.series, p.yMin, p.yMax, p.line, p.band]);
  const yt = ticks(g.y0, g.y1, 4);
  const L = 12 + Math.max(...yt.map((v) => ya(v).length)) * 7.2;
  const R = 14;
  const T = 10;
  const B = 42;
  const X = (v: number) => L + ((v - g.x0) / (g.x1 - g.x0)) * (W - L - R);
  const Y = (v: number) => T + (1 - (Math.min(g.y1, Math.max(g.y0, v)) - g.y0) / (g.y1 - g.y0)) * (H - T - B);
  const xt = p.categories ? p.categories.map((_, i) => i) : ticks(g.x0, g.x1, Math.max(3, Math.floor(W / 110)));
  const path = (s: Series) => s.x.map((x, i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(s.y[i]).toFixed(1)}`).join('');
  const nearest = (s: Series, x: number) => {
    let lo = 0;
    let hi = s.x.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (s.x[m] < x) lo = m;
      else hi = m;
    }
    return Math.abs(s.x[lo] - x) < Math.abs(s.x[hi] - x) ? lo : hi;
  };
  const tips = hover === null ? [] : p.series.filter((s) => s.x.length).map((s) => ({ s, i: nearest(s, hover) }));
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = g.x0 + ((e.clientX - box.left - L) / (W - L - R)) * (g.x1 - g.x0);
    setHover(Math.min(g.x1, Math.max(g.x0, x)));
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const step = p.categories ? 1 : (g.x1 - g.x0) / 50;
    setHover((h) => Math.min(g.x1, Math.max(g.x0, (h ?? g.x0) + (e.key === 'ArrowRight' ? step : -step))));
  };
  const hx = hover === null ? 0 : p.categories && tips[0] ? tips[0].s.x[tips[0].i] : hover;
  return (
    <div className="lab-chart" ref={ref}>
      {p.series.length > 1 && <Legend items={p.series} />}
      <div className="lab-plot">
        <svg width={W} height={H} role="img" aria-label={p.label} tabIndex={0} onPointerMove={move} onPointerLeave={() => setHover(null)} onKeyDown={key} onBlur={() => setHover(null)}>
          {yt.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="grid" />
              <text x={L - 8} y={Y(v) + 4} textAnchor="end">
                {ya(v)}
              </text>
            </g>
          ))}
          {xt.map((v) => (
            <text key={v} x={X(v)} y={H - B + 18} textAnchor="middle">
              {p.categories ? p.categories[v] : xf(v)}
            </text>
          ))}
          <text x={(L + W - R) / 2} y={H - 5} textAnchor="middle" className="axis">
            {p.xLabel}
          </text>
          {p.band && (
            <path
              className="band"
              d={p.band.x.map((x, i) => `${i ? 'L' : 'M'}${X(x)} ${Y(p.band!.hi[i])}`).join('') + [...p.band.x].reverse().map((x, i) => `L${X(x)} ${Y(p.band!.lo[p.band!.x.length - 1 - i])}`).join('') + 'Z'}
            />
          )}
          {p.line && (
            <g>
              <line x1={L} x2={W - R} y1={Y(p.line.y)} y2={Y(p.line.y)} className="ref" />
              <text x={W - R} y={Y(p.line.y) - 6} textAnchor="end">
                {p.line.text}
              </text>
            </g>
          )}
          {p.series.map((s) =>
            s.kind === 'points' ? (
              <g key={s.name} fill={s.color} className="dots">
                {s.x.map((x, i) => (
                  <circle key={i} cx={X(x)} cy={Y(s.y[i])} r={4} />
                ))}
              </g>
            ) : (
              <g key={s.name}>
                {s.kind === 'area' && s.x.length > 0 && <path d={`${path(s)}L${X(s.x[s.x.length - 1])} ${Y(g.y0)}L${X(s.x[0])} ${Y(g.y0)}Z`} fill={s.color} opacity={0.16} />}
                <path d={path(s)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeDasharray={s.kind === 'dashed' ? '6 5' : undefined} />
                {p.categories && s.x.map((x, i) => <circle key={i} cx={X(x)} cy={Y(s.y[i])} r={4} fill={s.color} />)}
              </g>
            )
          )}
          {p.marker && (
            <g>
              <line x1={X(p.marker.x)} x2={X(p.marker.x)} y1={T} y2={H - B} className="ref" />
              <text x={X(p.marker.x) + (X(p.marker.x) > W * 0.7 ? -6 : 6)} y={T + 10} textAnchor={X(p.marker.x) > W * 0.7 ? 'end' : 'start'}>
                {p.marker.text}
              </text>
            </g>
          )}
          {hover !== null && <line x1={X(hx)} x2={X(hx)} y1={T} y2={H - B} className="cross" />}
          {tips.map(({ s, i }) => (
            <circle key={s.name} cx={X(s.x[i])} cy={Y(s.y[i])} r={4.5} fill={s.color} className="ring" />
          ))}
        </svg>
        {hover !== null && (
          <div className="lab-tip" data-side={X(hx) > W / 2 ? 'left' : 'right'} style={{ left: X(hx) }}>
            {p.xLabel} <b>{p.categories ? p.categories[Math.round(hx)] : p.xFmt ? xf(hx) : sig(hx)}</b>
            {tips.map(({ s, i }) => (
              <div key={s.name}>
                <i style={{ background: s.color }} />
                {s.name} <b>{yf(s.y[i])}</b>
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="lab-yname">Vertical axis: {p.yLabel}</p>
    </div>
  );
}

/** Horizontal bars, optionally one per series in each row. */
export function Bars(p: {
  rows: { label: string; note?: string; values: number[]; /** Overrides the series colour. */ color?: string }[];
  series: { name: string; color: string }[];
  fmt?: (v: number, row: number) => string;
  max?: number;
  highlight?: number;
  /** Short labels and many rows. */
  compact?: boolean;
}) {
  const max = p.max ?? Math.max(1e-12, ...p.rows.flatMap((r) => r.values));
  const f = p.fmt ?? ((v: number) => sig(v));
  return (
    <div className="lab-chart">
      {p.series.length > 1 && <Legend items={p.series.map((s) => ({ ...s, kind: 'area' as const }))} />}
      <div className="lab-bars" data-compact={p.compact || undefined}>
        {p.rows.map((r, i) => (
          <div className="lab-bar-row" key={r.label} data-on={p.highlight === i || undefined}>
            <div className="lab-bar-label">
              {r.label}
              {r.note && <small>{r.note}</small>}
            </div>
            <div className="lab-bar-set">
              {r.values.map((v, j) => (
                <div className="lab-bar" key={j} title={`${r.label}, ${p.series[j].name}: ${f(v, i)}`}>
                  <span className="lab-bar-track">
                    <i style={{ width: `${Math.min(100, (Math.max(0, v) / max) * 100)}%`, background: r.color ?? p.series[j].color }} />
                  </span>
                  <b>{f(v, i)}</b>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Columns(p: { x: string[]; y: number[]; label: string; xLabel: string; fmt: (v: number) => string; height?: number }) {
  const [ref, W] = useWidth();
  const [on, setOn] = useState<number | null>(null);
  const H = p.height ?? 220;
  const B = 42;
  const L = 48;
  const T = 10;
  const max = Math.max(1e-9, ...p.y) * 1.08;
  const w = (W - L - 8) / p.y.length;
  const every = Math.ceil(p.y.length / Math.max(2, Math.floor(W / 70)));
  const yt = ticks(0, max, 4);
  const Y = (v: number) => T + (1 - v / max) * (H - T - B);
  return (
    <div className="lab-chart" ref={ref}>
      <div className="lab-plot">
        <svg width={W} height={H} role="img" aria-label={p.label} onPointerLeave={() => setOn(null)}>
          {yt.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - 8} y1={Y(v)} y2={Y(v)} className="grid" />
              <text x={L - 8} y={Y(v) + 4} textAnchor="end">
                {p.fmt(v)}
              </text>
            </g>
          ))}
          {p.y.map((v, i) => (
            <g key={i} onPointerEnter={() => setOn(i)}>
              <rect x={L + i * w} y={T} width={w} height={H - T - B} fill="transparent" />
              <rect x={L + i * w + 1} y={Y(v)} width={Math.max(1, w - 2)} height={Math.max(0, H - B - Y(v))} rx={Math.min(4, w / 4)} fill="var(--s1)" opacity={on === null || on === i ? 1 : 0.55} />
              {i % every === 0 && (
                <text x={L + i * w + w / 2} y={H - B + 18} textAnchor="middle">
                  {p.x[i]}
                </text>
              )}
            </g>
          ))}
          <text x={(L + W) / 2} y={H - 5} textAnchor="middle" className="axis">
            {p.xLabel}
          </text>
        </svg>
        {on !== null && (
          <div className="lab-tip" data-side={on > p.y.length / 2 ? 'left' : 'right'} style={{ left: L + (on + 0.5) * w }}>
            {p.x[on]} <b>{p.fmt(p.y[on])}</b>
          </div>
        )}
      </div>
    </div>
  );
}

export interface Dot {
  x: number;
  y: number;
  group: number;
  tip: string;
}
export function Scatter(p: {
  dots: Dot[];
  groups: { name: string; color: string }[];
  xLabel: string;
  yLabel: string;
  label: string;
  xFmt?: (v: number) => string;
  yFmt?: (v: number) => string;
  path?: { x: number; y: number }[];
  yMin?: number;
  xMin?: number;
  height?: number;
  /** Logarithmic vertical axis, for values that differ many times over. */
  yLog?: boolean;
}) {
  const [ref, W] = useWidth();
  const [on, setOn] = useState<number | null>(null);
  const H = p.height ?? 320;
  const xf = p.xFmt ?? plain;
  const yf = p.yFmt ?? plain;
  const span = (v: number[], fixed?: number) => {
    const lo = fixed ?? Math.min(...v);
    const hi = Math.max(...v);
    const pad = (hi - lo || 1) * 0.07;
    return [fixed ?? lo - pad, hi + pad];
  };
  const [x0, x1] = span(p.dots.map((d) => d.x), p.xMin);
  const scale = p.yLog ? Math.log10 : (v: number) => v;
  const [y0, y1] = span(p.dots.map((d) => scale(d.y)), p.yMin);
  const yt = p.yLog
    ? Array.from({ length: Math.ceil(y1) - Math.floor(y0) + 1 }, (_, i) => [1, 2, 5].map((m) => m * Math.pow(10, Math.floor(y0) + i)))
        .flat()
        .filter((v) => Math.log10(v) >= y0 && Math.log10(v) <= y1)
    : ticks(y0, y1, 5);
  const L = 14 + Math.max(0, ...yt.map((v) => yf(v).length)) * 7.2;
  const X = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - 14);
  const Y = (v: number) => 10 + (1 - (scale(v) - y0) / (y1 - y0)) * (H - 52);
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    let best = 26 * 26;
    let hit: number | null = null;
    p.dots.forEach((d, i) => {
      const q = (X(d.x) - e.clientX + b.left) ** 2 + (Y(d.y) - e.clientY + b.top) ** 2;
      if (q < best) {
        best = q;
        hit = i;
      }
    });
    setOn(hit);
  };
  return (
    <div className="lab-chart" ref={ref}>
      {p.groups.length > 1 && <Legend items={p.groups.map((g) => ({ ...g, kind: 'points' as const }))} />}
      <div className="lab-plot">
        <svg width={W} height={H} role="img" aria-label={p.label} onPointerMove={move} onPointerLeave={() => setOn(null)}>
          {yt.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - 14} y1={Y(v)} y2={Y(v)} className="grid" />
              <text x={L - 8} y={Y(v) + 4} textAnchor="end">
                {yf(v)}
              </text>
            </g>
          ))}
          {ticks(x0, x1, Math.max(3, Math.floor(W / 110))).map((v) => (
            <text key={v} x={X(v)} y={H - 24} textAnchor="middle">
              {xf(v)}
            </text>
          ))}
          <text x={(L + W) / 2} y={H - 5} textAnchor="middle" className="axis">
            {p.xLabel}
          </text>
          {p.path && <path d={p.path.map((q, i) => `${i ? 'L' : 'M'}${X(q.x)} ${Y(q.y)}`).join('')} className="ref" fill="none" />}
          {p.dots.map((d, i) => (
            <circle key={i} cx={X(d.x)} cy={Y(d.y)} r={on === i ? 7 : 5} fill={p.groups[d.group].color} className="ring" />
          ))}
        </svg>
        {on !== null && p.dots[on] && (
          <div className="lab-tip" data-side={X(p.dots[on].x) > W / 2 ? 'left' : 'right'} style={{ left: X(p.dots[on].x), top: Math.max(0, Y(p.dots[on].y) - 20) }}>
            {p.dots[on].tip.split('\n').map((t) => (
              <div key={t}>{t}</div>
            ))}
          </div>
        )}
      </div>
      <p className="lab-yname">Vertical axis: {p.yLabel}
        {p.yLog && ', logarithmic'}</p>
    </div>
  );
}

/** Cells shaded from the panel colour to light blue; the scale is square-root so rare states stay visible. */
export function Heatmap(p: { rows: string[]; cols: string[]; cells: number[][]; xLabel: string; yLabel: string; label: string; fmt: (v: number) => string }) {
  const [on, setOn] = useState<[number, number] | null>(null);
  const max = Math.max(1e-9, ...p.cells.flat());
  return (
    <div className="lab-chart">
      <div className="lab-heat" role="img" aria-label={p.label} style={{ gridTemplateColumns: `56px repeat(${p.cols.length}, minmax(0, 1fr))` }} onPointerLeave={() => setOn(null)}>
        {p.rows.map((r, i) => (
          <React.Fragment key={r}>
            <span className="lab-heat-y">{r}</span>
            {p.cells[i].map((v, j) => (
              <i
                key={j}
                onPointerEnter={() => setOn([i, j])}
                style={v > 0 ? { background: `color-mix(in oklab, var(--heat-hi) ${8 + 92 * Math.sqrt(v / max)}%, var(--heat-lo))` } : undefined}
              />
            ))}
          </React.Fragment>
        ))}
        <span />
        {p.cols.map((c, j) => (
          <span className="lab-heat-x" key={c}>
            {j % 3 === 0 ? c : ''}
          </span>
        ))}
      </div>
      <p className="lab-yname">
        {on ? (
          <>
            {p.yLabel} {p.rows[on[0]]}, {p.xLabel} {p.cols[on[1]]}: <b>{p.fmt(p.cells[on[0]][on[1]])}</b>
          </>
        ) : (
          <>
            Across: {p.xLabel}. Up: {p.yLabel}. Lighter means more time.
          </>
        )}
      </p>
    </div>
  );
}

export function downloadCsv(name: string, head: string[], rows: (string | number)[][]) {
  const cell = (v: string | number) => (typeof v === 'number' ? String(+v.toPrecision(7)) : /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const url = URL.createObjectURL(new Blob([[head, ...rows].map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The numbers behind a chart: a table to read and the same rows as a file. */
export function DataTable(p: { name: string; head: string[]; rows: (string | number)[][]; show?: number }) {
  const shown = p.rows.slice(0, p.show ?? 40);
  return (
    <details className="lab-data">
      <summary>Data behind this page</summary>
      <button type="button" onClick={() => downloadCsv(p.name, p.head, p.rows)}>
        Download CSV ({num(p.rows.length)} rows)
      </button>
      <div className="lab-table">
        <table>
          <thead>
            <tr>
              {p.head.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j}>{typeof v === 'number' ? sig(v) : v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {p.rows.length > shown.length && <p>Showing the first {shown.length} rows. The file has all of them.</p>}
    </details>
  );
}
