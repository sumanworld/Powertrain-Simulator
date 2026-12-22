import { useEffect, useRef, useState } from 'react';
import type { ClutchLifeResult, ClutchLifeSettings } from './models/clutchLife';
import type { FaultResult, FaultSettings } from './models/faults';
import type { FleetResult, FleetSettings } from './models/fleet';
import type { LoggerResult, LoggerSettings } from './models/logger';
import type { RepairResult, RepairSettings } from './models/repair';
import type { RouteSettings } from './models/route';
import type { DriverSettings, RouteResult } from './models/run';
import type { StrategyPoint } from './models/strategy';
import type { ThermalRun } from './models/thermal';
import type { TorsionResult, TorsionSettings } from './models/torsion';

export interface SimArgs {
  duty: { a: RouteSettings; b: RouteSettings; driver: Partial<DriverSettings> };
  logger: { route: RouteSettings; logger: LoggerSettings; k: number };
  fleet: FleetSettings;
  clutch: { route: RouteSettings; accelerator: number; launchGear: 0 | 1 | 2; life: ClutchLifeSettings };
  fault: FaultSettings;
  thermal: { route: RouteSettings; ambients: number[]; hours: number; cooling: number };
  strategy: { route: RouteSettings; k: number };
  torsion: { torsion: TorsionSettings; k: number };
  repair: RepairSettings;
}
export interface SimResults {
  duty: { a: RouteResult; b: RouteResult };
  logger: LoggerResult;
  fleet: FleetResult;
  clutch: ClutchLifeResult & { problem: string };
  fault: FaultResult;
  thermal: ThermalRun[];
  strategy: StrategyPoint[];
  torsion: TorsionResult;
  repair: RepairResult;
}
export type SimKind = keyof SimArgs;

export interface SimState<K extends SimKind> {
  data?: SimResults[K];
  busy: boolean;
  progress: number;
  error: string;
}

interface Reply {
  id: number;
  data?: unknown;
  progress?: number;
  error?: string;
}
interface Job {
  id: number;
  kind: SimKind;
  args: unknown;
  onReply: (r: Reply) => void;
}

// One worker, one job at a time. A newer request replaces the one that is still waiting.
let worker: Worker | null = null;
let running: Job | null = null;
let waiting: Job | null = null;
let nextId = 1;

function finish(reply: Reply) {
  const job = running;
  running = null;
  job?.onReply(reply);
  pump();
}
function pump() {
  if (running || !waiting) return;
  running = waiting;
  waiting = null;
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Reply>) => {
      if (!running || e.data.id !== running.id) return;
      if (e.data.progress !== undefined) running.onReply(e.data);
      else finish(e.data);
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      finish({ id: running?.id ?? 0, error: 'The simulation stopped unexpectedly.' });
    };
  }
  worker.postMessage({ id: running.id, kind: running.kind, args: running.args });
}

export function useSim<K extends SimKind>(kind: K, args: SimArgs[K]): SimState<K> {
  const [state, setState] = useState<SimState<K>>({ busy: true, progress: 0, error: '' });
  const latest = useRef(0);
  const key = JSON.stringify(args);
  useEffect(() => {
    const id = nextId++;
    latest.current = id;
    setState((s) => ({ ...s, busy: true, progress: 0 }));
    const timer = window.setTimeout(() => {
      waiting = {
        id,
        kind,
        args: JSON.parse(key),
        onReply: (r) => {
          if (latest.current !== id) return;
          if (r.progress !== undefined) setState((s) => ({ ...s, progress: r.progress! }));
          else if (r.error) setState((s) => ({ ...s, busy: false, error: r.error! }));
          else setState({ data: r.data as SimResults[K], busy: false, progress: 1, error: '' });
        }
      };
      pump();
    }, 180);
    return () => {
      window.clearTimeout(timer);
      latest.current = 0;
      if (waiting?.id === id) waiting = null;
    };
  }, [kind, key]);
  return state;
}
