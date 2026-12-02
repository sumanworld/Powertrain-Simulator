import React, { useState } from 'react';
import { LESSONS, LessonContext } from '../data/lessons';

interface LessonPanelProps {
  activeIdx: number | null;
  ctx: LessonContext | null;
  onStart: (idx: number) => void;
  onExit: () => void;
  onCopyLink: () => Promise<boolean>;
}

export const LessonPanel: React.FC<LessonPanelProps> = ({ activeIdx, ctx, onStart, onExit, onCopyLink }) => {
  const [step, setStep] = useState(0);
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const lesson = activeIdx !== null ? LESSONS[activeIdx] : null;
  const passed = !!(lesson && ctx && lesson.check(ctx));

  const start = (i: number) => {
    setStep(0);
    onStart(i);
  };

  const copy = async () => {
    const ok = await onCopyLink();
    setCopied(ok ? 'ok' : 'fail');
    setTimeout(() => setCopied('idle'), 2500);
  };

  return (
    <section className="lesson-panel" aria-label="Guided lessons">
      <div className="lesson-head">
        <div>
          <p className="eyebrow">Learn the Actros powertrain · {LESSONS.length} short chapters</p>
          {!lesson && (
            <p className="lesson-intro">
              Each chapter sets up the truck and the right view for you, explains what to watch, then gives you one experiment to try.
            </p>
          )}
        </div>
        <div className="lesson-tools">
          <button onClick={copy} title="Copy a link that opens this exact setup">
            {copied === 'ok' ? 'Link copied' : copied === 'fail' ? 'Copy failed: use the address bar' : 'Copy link to this setup'}
          </button>
          {lesson && <button onClick={onExit}>Exit lesson</button>}
        </div>
      </div>

      <ol className="lesson-chapters">
        {LESSONS.map((l, i) => (
          <li key={l.id}>
            <button aria-pressed={activeIdx === i} onClick={() => start(i)}>
              <span>{i + 1}</span>
              {l.title}
            </button>
          </li>
        ))}
      </ol>

      {lesson && (
        <div className="lesson-body">
          <div className="lesson-text">
            <h3>
              {activeIdx! + 1}. {lesson.title}
            </h3>
            <p>{lesson.steps[step]}</p>
            <div className="lesson-nav">
              <button onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
                ← Back
              </button>
              <span>
                {step + 1} / {lesson.steps.length}
              </span>
              {step < lesson.steps.length - 1 ? (
                <button className="primary" onClick={() => setStep(step + 1)}>
                  Next →
                </button>
              ) : activeIdx! < LESSONS.length - 1 ? (
                <button className={passed ? 'primary' : ''} onClick={() => start(activeIdx! + 1)}>
                  Next chapter →
                </button>
              ) : (
                <button onClick={onExit}>Finish</button>
              )}
            </div>
          </div>
          <div className={`lesson-try ${passed ? 'is-done' : ''}`}>
            <p className="eyebrow">{passed ? '✓ Experiment complete' : 'Try this'}</p>
            <p className="lesson-task">{lesson.tryThis}</p>
            <p className="small">{passed ? lesson.done : lesson.hint}</p>
            <button onClick={() => start(activeIdx!)}>Reset this experiment</button>
          </div>
        </div>
      )}
    </section>
  );
};
