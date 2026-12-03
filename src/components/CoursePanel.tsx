import React, { useEffect, useState } from 'react';
import { COURSE, COURSE_LESSONS, CourseAction, CourseLesson, TelemetryKey, findCourseLesson } from '../data/course';

export interface CourseTelemetry {
  rpm: number;
  torque: number;
  power: number;
  gear: number;
  ratio: number;
  speed: number;
  slip: number;
  clamp: number;
  wheelTorque: number;
  input: number;
  output: number;
  engineBrake: number;
  retarder: number;
  auxBrakeKw: number;
}

interface CoursePanelProps {
  activeId: string | null;
  telemetry: CourseTelemetry;
  onOpen: (lesson: CourseLesson) => void;
  onAction: (a: CourseAction) => void;
  onExit: () => void;
  onCopyLink: () => Promise<boolean>;
  /** Side-by-side with the 3D view: lesson column only, contents as a drop-down. */
  compact?: boolean;
}

type Tab = 'overview' | 'parts' | 'steps' | 'try';
const TABS: [Tab, string][] = [
  ['overview', 'Overview'],
  ['parts', 'Key parts'],
  ['steps', 'Steps'],
  ['try', 'Try it']
];

const STORE = 'course-explored-v1';
const loadExplored = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

const n0 = (v: number) => Math.round(v).toLocaleString('en-US');

function readout(k: TelemetryKey, t: CourseTelemetry): [string, string] {
  switch (k) {
    case 'rpm':
      return ['Engine', `${n0(t.rpm)} rpm`];
    case 'torque':
      return ['Engine torque', `${n0(t.torque)} Nm`];
    case 'power':
      return ['Power', `${n0(t.power)} kW`];
    case 'gear':
      return ['Gear', t.gear === 0 ? 'N' : t.gear < 0 ? `R${-t.gear}` : String(t.gear)];
    case 'ratio':
      return ['Gear ratio', t.ratio ? `${Math.abs(t.ratio).toFixed(2)} : 1` : '—'];
    case 'speed':
      return ['Road speed', `${Math.abs(t.speed).toFixed(0)} km/h`];
    case 'slip':
      return ['Clutch slip', `${n0(Math.abs(t.slip))} rpm`];
    case 'clamp':
      return ['Clutch clamp', `${n0(t.clamp)} %`];
    case 'wheelTorque':
      return ['Wheel torque', `${(t.wheelTorque / 1000).toFixed(1)} kNm`];
    case 'input':
      return ['Gearbox input', `${n0(t.input)} rpm`];
    case 'output':
      return ['Gearbox output', `${n0(Math.abs(t.output))} rpm`];
    case 'auxBrake':
      return ['Engine brake · retarder', `${t.engineBrake} · ${t.retarder} → ${n0(t.auxBrakeKw)} kW`];
  }
}

export const CoursePanel: React.FC<CoursePanelProps> = ({ activeId, telemetry, onOpen, onAction, onExit, onCopyLink, compact = false }) => {
  const [tab, setTab] = useState<Tab>('overview');
  const [step, setStep] = useState(0);
  const [activePart, setActivePart] = useState<string | null>(null);
  const [explored, setExplored] = useState<string[]>(loadExplored);
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const found = activeId ? findCourseLesson(activeId) : null;
  const lesson = found?.lesson ?? null;

  useEffect(() => {
    if (!activeId) return;
    setTab('overview');
    setStep(0);
    setActivePart(null);
    setExplored((prev) => {
      if (prev.includes(activeId)) return prev;
      const next = [...prev, activeId];
      try {
        localStorage.setItem(STORE, JSON.stringify(next));
      } catch {
        /* private mode: progress just isn't kept */
      }
      return next;
    });
  }, [activeId]);

  const goStep = (i: number) => {
    if (!lesson) return;
    setStep(i);
    const a = lesson.steps[i]?.action;
    if (a) onAction(a);
  };

  const openTab = (t: Tab) => {
    setTab(t);
    if (t === 'steps' && lesson) goStep(step);
  };

  const copy = async () => {
    const ok = await onCopyLink();
    setCopied(ok ? 'ok' : 'fail');
    setTimeout(() => setCopied('idle'), 2500);
  };

  const total = COURSE_LESSONS.length;
  const idx = found?.index ?? -1;
  const prev = idx > 0 ? COURSE_LESSONS[idx - 1] : null;
  const next = idx >= 0 && idx < total - 1 ? COURSE_LESSONS[idx + 1] : null;
  let counter = 0;
  const exploredCount = explored.filter((id) => findCourseLesson(id)).length;

  return (
    <section className={`course-panel${compact ? ' is-compact' : ''}`} aria-label="Engine to wheels course">
      {compact && (
        <div className="course-jump">
          <select value={activeId ?? ''} onChange={(e) => { const f = findCourseLesson(e.target.value); if (f) onOpen(f.lesson); }} aria-label="Go to lesson">
            {COURSE.map((c, ci) => (
              <optgroup key={c.id} label={`${String(ci + 1).padStart(2, '0')} ${c.title}`}>
                {c.lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {String(COURSE_LESSONS.indexOf(l) + 1).padStart(2, '0')} {l.title}
                    {explored.includes(l.id) ? ' ✓' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <span className="course-progress">
            <b>{exploredCount}</b> / {total} explored
          </span>
        </div>
      )}
      {!compact && (
      <aside className="course-index" aria-label="Course contents">
        <div className="course-progress">
          <span>
            <b>{exploredCount}</b> / {total} explored
          </span>
          <div className="course-bar">
            <i style={{ width: `${(100 * exploredCount) / total}%` }} />
          </div>
        </div>
        {COURSE.map((c, ci) => (
          <div key={c.id} className="course-chapter">
            <p className="course-chapter-title">
              <span>{String(ci + 1).padStart(2, '0')}</span> {c.title}
            </p>
            <ol>
              {c.lessons.map((l) => {
                counter++;
                return (
                  <li key={l.id}>
                    <button
                      aria-current={l.id === activeId ? 'true' : undefined}
                      className={explored.includes(l.id) ? 'is-explored' : ''}
                      onClick={() => onOpen(l)}
                    >
                      <span className="course-num">{String(counter).padStart(2, '0')}</span>
                      <span>{l.title}</span>
                      {explored.includes(l.id) && <span className="course-tick" aria-label="explored">✓</span>}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </aside>
      )}

      <article className="course-lesson">
        {!lesson ? (
          <div className="course-welcome">
            <p className="eyebrow">Engine to wheels · Mercedes-Benz Actros</p>
            <h3>How a heavy truck powertrain works, part by part</h3>
            <p>
              {total} short lessons in {COURSE.length} chapters follow the power from the OM 471 engine through the clutch, the G 211-12
              gearbox and its countershaft, the retarder and the axle to the tyres. Each lesson drives the 3D model and the simulator
              below: it points at the parts it talks about, runs the right scenario, and shows the live numbers that matter.
            </p>
            <button className="primary" onClick={() => onOpen(COURSE_LESSONS[0])}>
              Start with lesson 1 →
            </button>
          </div>
        ) : (
          <>
            <div className="course-head">
              <div>
                <p className="eyebrow">
                  {found!.chapter.title} · Lesson {idx + 1} of {total}
                </p>
                <h3>{lesson.title}</h3>
                <p className="course-teaser">{lesson.teaser}</p>
              </div>
              <div className="lesson-tools">
                <button onClick={copy} title="Copy a link that opens this lesson">
                  {copied === 'ok' ? 'Link copied' : copied === 'fail' ? 'Copy failed: use the address bar' : 'Copy link'}
                </button>
                <button onClick={() => onOpen(lesson)} title="Set the lesson up again">
                  Restart
                </button>
                <button onClick={onExit}>Close</button>
              </div>
            </div>

            <div className="course-tabs" role="tablist">
              {TABS.map(([t, label]) => (
                <button key={t} role="tab" aria-selected={tab === t} onClick={() => openTab(t)}>
                  {label}
                </button>
              ))}
            </div>

            <div className="course-tabpanel" role="tabpanel">
              {tab === 'overview' && lesson.overview.map((p, i) => <p key={i}>{p}</p>)}

              {tab === 'parts' && (
                <>
                  <p className="small">Pick a part: the 3D view turns to it and marks it.</p>
                  <ul className="course-parts">
                    {lesson.parts.map((p) => (
                      <li key={p.label}>
                        <button
                          aria-pressed={activePart === p.label}
                          onClick={() => {
                            setActivePart(p.label);
                            onAction({ view: p.view, spot: p.label });
                          }}
                        >
                          <b>{p.label}</b>
                          <span>{p.role}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {tab === 'steps' && (
                <>
                  <ol className="course-steps">
                    {lesson.steps.map((s, i) => (
                      <li key={i} className={i === step ? 'is-current' : i < step ? 'is-done' : ''}>
                        <button onClick={() => goStep(i)}>
                          <b>{s.title}</b>
                          {i === step && <span>{s.text}</span>}
                        </button>
                      </li>
                    ))}
                  </ol>
                  <div className="lesson-nav">
                    <button onClick={() => goStep(Math.max(0, step - 1))} disabled={step === 0}>
                      ← Back
                    </button>
                    <span>
                      Step {step + 1} / {lesson.steps.length}
                    </span>
                    {step < lesson.steps.length - 1 ? (
                      <button className="primary" onClick={() => goStep(step + 1)}>
                        Next step →
                      </button>
                    ) : (
                      <button className="primary" onClick={() => openTab('try')}>
                        Try it →
                      </button>
                    )}
                  </div>
                </>
              )}

              {tab === 'try' && (
                <div className="lesson-try">
                  <p className="eyebrow">Try this</p>
                  <p className="lesson-task">{lesson.tryIt.task}</p>
                  <p className="small">Controls: {lesson.tryIt.controls}</p>
                </div>
              )}
            </div>

            <div className="course-telemetry" aria-label="Live readouts">
              {lesson.telemetry.map((k) => {
                const [label, value] = readout(k, telemetry);
                return (
                  <span key={k}>
                    <small>{label}</small>
                    <b>{value}</b>
                  </span>
                );
              })}
            </div>

            <div className="course-foot">
              {prev ? <button onClick={() => onOpen(prev)}>← {prev.title}</button> : <span />}
              {next ? (
                <button className="primary" onClick={() => onOpen(next)}>
                  {next.title} →
                </button>
              ) : (
                <button onClick={onExit}>Finish the course</button>
              )}
            </div>
          </>
        )}
      </article>
    </section>
  );
};
