import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from '../components/Header';
import { AnatomyViewer, GearSel, gearState, speeds } from './viewer';
import { INTERNAL, PART_BY_ID, PARTS, POWER_PATH, SOURCES, SYSTEMS, SystemId } from './parts';
import { LAYOUT } from './model';

const GEARS: GearSel[] = ['R', 'N', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const rpmOf = (w: number) => (w * 60) / (Math.PI * 2);

function readInitialPart() {
  const v = new URLSearchParams(window.location.search).get('anatomy');
  return v && PART_BY_ID[v] ? v : null;
}

export default function AnatomyPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<AnatomyViewer | null>(null);

  const [selected, setSelected] = useState<string | null>(readInitialPart);
  const [hovered, setHovered] = useState<string | null>(null);
  const [explode, setExplode] = useState(0);
  const [cutOn, setCutOn] = useState(false);
  const [cutPos, setCutPos] = useState(0.02);
  const [xray, setXray] = useState(false);
  const [isolate, setIsolate] = useState(false);
  const [labels, setLabels] = useState(true);
  const [animate, setAnimate] = useState(true);
  const [gear, setGear] = useState<GearSel>(1);
  const [rpm, setRpm] = useState(1100);
  const [slow, setSlow] = useState(0.05);
  const [powerPath, setPowerPath] = useState(true);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Set<SystemId>>(new Set(['gearbox']));
  const [tour, setTour] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  // Create the viewer once.
  useEffect(() => {
    if (!canvasRef.current || !labelRef.current) return;
    let v: AnatomyViewer;
    try {
      v = new AnatomyViewer(canvasRef.current, labelRef.current, {
        onSelect: (id) => {
          setSelected(id);
          setTour(null);
          if (id) setOpen((o) => new Set(o).add(PART_BY_ID[id].system));
        },
        onHover: setHovered
      });
    } catch {
      setFailed(true);
      return;
    }
    viewerRef.current = v;
    (window as unknown as { __anatomy?: AnatomyViewer }).__anatomy = v;
    const first = readInitialPart();
    if (first) {
      if (INTERNAL.has(first)) setXray(true);
      v.select(first, true);
    }
    return () => {
      v.dispose();
      viewerRef.current = null;
    };
  }, []);

  // Push UI state into the viewer.
  useEffect(() => viewerRef.current?.setExplode(explode), [explode]);
  useEffect(() => viewerRef.current?.setCut(cutOn, cutPos), [cutOn, cutPos]);
  useEffect(() => viewerRef.current?.setXray(xray), [xray]);
  useEffect(() => viewerRef.current?.setIsolate(isolate), [isolate]);
  useEffect(() => viewerRef.current?.setLabels(labels), [labels]);
  useEffect(() => viewerRef.current?.setGear(gear), [gear]);
  useEffect(() => viewerRef.current?.setPowerPath(powerPath), [powerPath]);
  useEffect(() => viewerRef.current?.setHidden(hidden), [hidden]);
  useEffect(() => {
    const v = viewerRef.current;
    if (!v) return;
    v.animate = animate;
    v.rpm = rpm;
    v.slow = slow;
  }, [animate, rpm, slow]);

  // Keep the URL shareable.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    q.set('anatomy', selected ?? '');
    const s = q.toString().replace(/anatomy=(&|$)/, 'anatomy$1');
    window.history.replaceState(null, '', `${window.location.pathname}?${s}`);
  }, [selected]);

  // Picking a part that sits inside a housing opens X-ray so it can be seen.
  const seeInside = useRef({ cutOn, xray });
  seeInside.current = { cutOn, xray };
  const choose = useCallback((id: string | null, focus = true) => {
    if (id && INTERNAL.has(id) && !seeInside.current.cutOn && !seeInside.current.xray) setXray(true);
    setSelected(id);
    viewerRef.current?.select(id, focus);
    if (id) setOpen((o) => new Set(o).add(PART_BY_ID[id].system));
  }, []);

  const toggleHidden = (key: string) =>
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  const goTour = (i: number | null) => {
    setTour(i);
    if (i === null) return;
    const step = POWER_PATH[i];
    if (gear === 'N') setGear(1);
    setPowerPath(true);
    setIsolate(false);
    choose(step.part, true);
  };

  const sp = useMemo(() => speeds(rpm, gear), [rpm, gear]);
  const st = gearState(gear);
  const kmh = Math.abs(sp.wheel) * 0.505 * 3.6;
  const info = selected ? PART_BY_ID[selected] : null;
  const system = info ? SYSTEMS.find((s) => s.id === info.system)! : null;
  const sourcedCount = info ? info.facts.filter((f) => f.source).length : 0;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <>
      <Header page="anatomy" />
      <main className="anatomy">
        <div className="anat-intro">
          <p>
            Take the Actros 963 drivetrain apart. Drag to orbit, scroll to zoom, click any part. Every fact on a part card links to the
            Mercedes-Benz or supplier page it was checked against; values marked <span className="chip model">model</span> describe the 3D model only.
          </p>
        </div>
        <div className="anat-grid">
          {/* ───────── Systems tree */}
          <aside className="anat-tree" aria-label="Powertrain parts">
            <p className="eyebrow">Systems &amp; parts</p>
            {SYSTEMS.map((s) => {
              const isOpen = open.has(s.id);
              const sysHidden = hidden.has(`sys:${s.id}`);
              return (
                <div key={s.id} className="anat-sys" style={{ '--c': s.color } as React.CSSProperties}>
                  <div className="anat-sys-row">
                    <button
                      className="anat-caret"
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${s.name}`}
                      onClick={() =>
                        setOpen((o) => {
                          const n = new Set(o);
                          if (n.has(s.id)) n.delete(s.id);
                          else n.add(s.id);
                          return n;
                        })
                      }
                    >
                      {isOpen ? '▾' : '▸'}
                    </button>
                    <button className="anat-sys-name" onClick={() => viewerRef.current?.focusSystem(s.id)} title="Fly to this system">
                      <i />
                      {s.name}
                    </button>
                    <button
                      className="anat-eye"
                      aria-pressed={!sysHidden}
                      aria-label={`${sysHidden ? 'Show' : 'Hide'} ${s.name}`}
                      onClick={() => toggleHidden(`sys:${s.id}`)}
                    >
                      {sysHidden ? '○' : '●'}
                    </button>
                  </div>
                  {isOpen && (
                    <ul>
                      {PARTS.filter((p) => p.system === s.id).map((p) => (
                        <li key={p.id}>
                          <button
                            className="anat-part"
                            aria-current={selected === p.id ? 'true' : undefined}
                            data-hover={hovered === p.id ? 'true' : undefined}
                            onClick={() => choose(p.id)}
                          >
                            {p.name}
                          </button>
                          <button
                            className="anat-eye small"
                            aria-pressed={!hidden.has(p.id)}
                            aria-label={`${hidden.has(p.id) ? 'Show' : 'Hide'} ${p.name}`}
                            onClick={() => toggleHidden(p.id)}
                          >
                            {hidden.has(p.id) ? '○' : '●'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
            {hidden.size > 0 && (
              <button className="anat-showall" onClick={() => setHidden(new Set())}>
                Show all parts
              </button>
            )}
          </aside>

          {/* ───────── 3D stage */}
          <section className="anat-stage">
            <div className="anat-toolbar" role="toolbar" aria-label="View tools">
              <label className="anat-slider">
                Explode
                <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExplode(Number(e.target.value))} />
              </label>
              <button aria-pressed={cutOn} onClick={() => setCutOn(!cutOn)} title="Cut the housings open">
                Cutaway
              </button>
              {cutOn && (
                <label className="anat-slider narrow">
                  Cut depth
                  <input type="range" min={-0.3} max={0.45} step={0.01} value={cutPos} onChange={(e) => setCutPos(Number(e.target.value))} />
                </label>
              )}
              <button aria-pressed={xray} onClick={() => setXray(!xray)} title="See through the housings">
                X-ray
              </button>
              <button aria-pressed={isolate} disabled={!selected} onClick={() => setIsolate(!isolate)} title="Show only the selected part">
                Isolate
              </button>
              <button aria-pressed={labels} onClick={() => setLabels(!labels)}>
                Labels
              </button>
              <button onClick={() => viewerRef.current?.resetView()}>Reset view</button>
            </div>

            <div className="anat-canvas-wrap">
              <canvas ref={canvasRef} className="anat-canvas" aria-label="3D model of the Actros 963 powertrain" tabIndex={0} />
              <div ref={labelRef} className="anat-labels" />
              {failed && <div className="render-error">3D view could not start on this device (WebGL is unavailable).</div>}
              {hovered && hovered !== selected && <div className="anat-hovertip">{PART_BY_ID[hovered]?.name}</div>}
              {tour !== null && (
                <div className="anat-tour" role="status">
                  <span className="anat-tour-n">
                    {tour + 1} / {POWER_PATH.length}
                  </span>
                  <p>{POWER_PATH[tour].say}</p>
                  <div className="anat-tour-nav">
                    <button disabled={tour === 0} onClick={() => goTour(tour - 1)}>
                      ← Back
                    </button>
                    {tour < POWER_PATH.length - 1 ? (
                      <button className="primary" onClick={() => goTour(tour + 1)}>
                        Next →
                      </button>
                    ) : (
                      <button className="primary" onClick={() => goTour(null)}>
                        Finish
                      </button>
                    )}
                    <button onClick={() => goTour(null)} aria-label="Close the power tour">
                      ✕
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="anat-drive">
              <button className="primary" onClick={() => goTour(0)}>
                ▶ Follow the power
              </button>
              <button aria-pressed={animate} onClick={() => setAnimate(!animate)}>
                {animate ? 'Pause' : 'Animate'}
              </button>
              <div className="anat-gears" role="radiogroup" aria-label="Gear">
                {GEARS.map((g) => (
                  <button key={g} role="radio" aria-checked={gear === g} onClick={() => setGear(g)}>
                    {g}
                  </button>
                ))}
              </div>
              <label className="anat-slider narrow">
                Engine {rpm} rpm
                <input type="range" min={600} max={1800} step={50} value={rpm} onChange={(e) => setRpm(Number(e.target.value))} />
              </label>
              <label className="anat-slider narrow">
                Slow motion {Math.round(1 / slow)}×
                <input type="range" min={0.01} max={0.25} step={0.01} value={slow} onChange={(e) => setSlow(Number(e.target.value))} />
              </label>
              <label className="check">
                <input type="checkbox" checked={powerPath} onChange={(e) => setPowerPath(e.target.checked)} /> Glow the gears that carry torque
              </label>
            </div>
            <div className="anat-readouts">
              <div>
                <label>Gearbox state</label>
                <strong>{st ? `${st.split === 'L' ? 'Split L' : 'Split H'} · ${st.main === 'R' ? 'Reverse' : `Main ${st.main}`} · ${st.range === 'L' ? 'Range L' : 'Range H'}` : 'Neutral'}</strong>
              </div>
              <div>
                <label>Countershaft</label>
                <strong>{Math.round(Math.abs(rpmOf(sp.cs)))}</strong> rpm
              </div>
              <div>
                <label>Gearbox output</label>
                <strong>{Math.round(Math.abs(rpmOf(sp.out)))}</strong> rpm
              </div>
              <div>
                <label>Wheels</label>
                <strong>{Math.round(Math.abs(rpmOf(sp.wheel)))}</strong> rpm · {kmh.toFixed(0)} km/h
              </div>
              <div>
                <label>Overall ratio</label>
                <strong>{sp.out ? (Math.abs(sp.input / sp.out) * LAYOUT.axle).toFixed(2) : '—'}</strong>
                {sp.out ? ` = ${Math.abs(sp.input / sp.out).toFixed(3)} × ${LAYOUT.axle}` : ''}
              </div>
            </div>
          </section>

          {/* ───────── Part card */}
          <aside className="anat-card" aria-live="polite">
            {info && system ? (
              <>
                <div className="anat-card-head">
                  <span className="anat-sys-chip" style={{ '--c': system.color } as React.CSSProperties}>
                    {system.name}
                  </span>
                  <button className="anat-close" onClick={() => choose(null, false)} aria-label="Close part card">
                    ✕
                  </button>
                </div>
                <h2>{info.name}</h2>
                <p className="anat-role">{info.role}</p>
                <div className="anat-actions">
                  <button onClick={() => viewerRef.current?.focusPart(info.id)}>Fly to</button>
                  <button aria-pressed={isolate} onClick={() => setIsolate(!isolate)}>
                    Isolate
                  </button>
                  <button onClick={() => toggleHidden(info.id)}>{hidden.has(info.id) ? 'Show' : 'Hide'}</button>
                  <button onClick={copyLink}>{copied ? 'Link copied' : 'Copy link'}</button>
                </div>
                <h3>How it works</h3>
                <p>{info.how}</p>
                {info.facts.length > 0 && (
                  <>
                    <h3>
                      Facts <small>{sourcedCount} of {info.facts.length} from a cited source</small>
                    </h3>
                    <dl className="anat-facts">
                      {info.facts.map((f) => (
                        <div key={f.label}>
                          <dt>{f.label}</dt>
                          <dd>
                            {f.value}{' '}
                            {f.source ? (
                              <a className="chip src" href={SOURCES[f.source.id].url} target="_blank" rel="noopener noreferrer" title={SOURCES[f.source.id].title}>
                                {SOURCES[f.source.id].short}
                                {f.source.at ? ` · ${f.source.at}` : ''}
                              </a>
                            ) : (
                              <span className="chip model" title="Describes the simulator model, not a published figure">
                                model
                              </span>
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
                {info.modelNote && (
                  <p className="anat-note">
                    <strong>What the 3D model simplifies:</strong> {info.modelNote}
                  </p>
                )}
                <PrevNext id={info.id} onGo={choose} />
              </>
            ) : (
              <>
                <p className="eyebrow">Anatomy explorer</p>
                <h2>Actros 963 powertrain</h2>
                <p>From the OM 471 crankshaft to the tyres: {PARTS.length} parts in six systems, at real scale.</p>
                <ul className="anat-howto">
                  <li>
                    <b>Click</b> a part in the 3D view or in the list to open its card.
                  </li>
                  <li>
                    <b>Explode</b> pulls the assemblies apart; <b>Cutaway</b> and <b>X-ray</b> open the housings.
                  </li>
                  <li>
                    Pick a <b>gear</b> to see which gears carry torque. Every shaft turns at its true relative speed.
                  </li>
                  <li>
                    <b>Follow the power</b> walks you along the torque path in {POWER_PATH.length} steps.
                  </li>
                </ul>
                <div className="anat-systems">
                  {SYSTEMS.map((s) => (
                    <button key={s.id} style={{ '--c': s.color } as React.CSSProperties} onClick={() => viewerRef.current?.focusSystem(s.id)}>
                      <i />
                      <span>
                        <b>{s.name}</b>
                        <small>{s.blurb}</small>
                      </span>
                    </button>
                  ))}
                </div>
                <h3>Sources</h3>
                <ul className="anat-sources">
                  {Object.values(SOURCES).map((s) => (
                    <li key={s.id}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer">
                        {s.title}
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="small">
                  The 3D parts are original models built from these published facts. Shapes the sources do not describe are drawn to look
                  plausible and are marked as model values.
                </p>
              </>
            )}
          </aside>
        </div>
      </main>
    </>
  );
}

function PrevNext({ id, onGo }: { id: string; onGo: (id: string) => void }) {
  const i = PARTS.findIndex((p) => p.id === id);
  const prev = PARTS[i - 1];
  const next = PARTS[i + 1];
  return (
    <div className="anat-prevnext">
      {prev ? <button onClick={() => onGo(prev.id)}>← {prev.name}</button> : <span />}
      {next ? <button onClick={() => onGo(next.id)}>{next.name} →</button> : <span />}
    </div>
  );
}
