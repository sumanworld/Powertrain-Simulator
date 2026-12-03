// Conceptual model of the G 211-12 PowerShift 3 gear groups.
//
// The 12 forward ratios are built from three stages in series:
//   splitter (2 ratios) × main box (3 ratios) × range group (2 ratios) = 12 gears.
// The catalogue ratios in physics.ts factor exactly into these stage ratios:
//   splitter  Low 1.279  · High 1.000 (direct)
//   main box  1st 2.653  · 2nd 1.604  · 3rd 1.000 (direct)
//   range     Low 4.400  · High 1.000 (direct)
// e.g. gear 1 = 1.279 × 2.653 × 4.400 = 14.93, gear 12 = 1 × 1 × 1 = 1.00.
// Internal layout (which stage pair is direct, tooth counts) is explanatory and
// not production geometry; the factorisation is what the ratios imply.
//
// Everything here is pure and side-effect free so a later health-estimation
// phase can reuse the same group decomposition (e.g. counting range shifts).

import { RATIOS, DRIVE_PHASES } from './physics';

export type SplitterPos = 'L' | 'H';
export type MainPos = 1 | 2 | 3 | 'R';
export type RangePos = 'L' | 'H';

export interface GroupState {
  splitter: SplitterPos;
  main: MainPos;
  range: RangePos;
}

export const STAGE_RATIOS = {
  splitter: { L: 1.279, H: 1.0 } as Record<SplitterPos, number>,
  main: { 1: 2.653, 2: 1.604, 3: 1.0, R: 2.653 } as Record<string, number>,
  range: { L: 4.4, H: 1.0 } as Record<RangePos, number>
};

/** Group positions for a gear. 0 = neutral (main box out), negative = reverse. */
export function groupsForGear(gear: number): GroupState | null {
  if (gear === 0) return null;
  if (gear < 0) return { splitter: gear === -1 ? 'L' : 'H', main: 'R', range: 'L' };
  const k = gear - 1;
  return {
    range: k < 6 ? 'L' : 'H',
    main: ((Math.floor((k % 6) / 2) + 1) as 1 | 2 | 3),
    splitter: k % 2 === 0 ? 'L' : 'H'
  };
}

export function gearFromGroups(g: GroupState): number {
  if (g.main === 'R') return g.splitter === 'L' ? -1 : -2;
  return (g.range === 'L' ? 0 : 6) + (g.main - 1) * 2 + (g.splitter === 'L' ? 1 : 2);
}

export function stageRatio(g: GroupState) {
  return {
    splitter: STAGE_RATIOS.splitter[g.splitter],
    main: STAGE_RATIOS.main[String(g.main)],
    range: STAGE_RATIOS.range[g.range]
  };
}

/** Product of the stage ratios; matches RATIOS[gear] within 0.003 for forward gears. */
export function composedRatio(gear: number): number {
  const g = groupsForGear(gear);
  if (!g) return 0;
  const r = stageRatio(g);
  return r.splitter * r.main * r.range;
}

export type ShiftKind = 'splitter' | 'main' | 'range' | 'none';

export interface ShiftPlan {
  from: GroupState | null;
  to: GroupState | null;
  moves: { splitter: boolean; main: boolean; range: boolean };
  kind: ShiftKind;
  direction: 'up' | 'down' | 'none';
  /** How the unsynchronised box matches input-shaft speed to the target ratio. */
  syncMethod: 'countershaft-brake' | 'engine-speed-up' | 'none';
  summary: string;
}

const groupName = { splitter: 'splitter', main: 'main box', range: 'range group' };

export function planShift(fromGear: number, toGear: number): ShiftPlan {
  const from = groupsForGear(fromGear);
  const to = groupsForGear(toGear);
  const moves = {
    splitter: !!from && !!to && from.splitter !== to.splitter,
    main: !!from && !!to && from.main !== to.main,
    range: !!from && !!to && from.range !== to.range
  };
  const kind: ShiftKind = moves.range ? 'range' : moves.main ? 'main' : moves.splitter ? 'splitter' : 'none';
  const direction = toGear > fromGear ? 'up' : toGear < fromGear ? 'down' : 'none';
  const syncMethod = direction === 'up' ? 'countershaft-brake' : direction === 'down' ? 'engine-speed-up' : 'none';
  const moving = (Object.keys(moves) as (keyof typeof moves)[]).filter((k) => moves[k]).map((k) => groupName[k]);
  const summary =
    kind === 'none'
      ? 'No group change.'
      : `${fromGear} → ${toGear}: ${moving.join(' + ')} ${moving.length > 1 ? 'move' : 'moves'}` +
        (kind === 'range' ? ' (range change: low ↔ high planetary, the largest ratio step).' : kind === 'splitter' ? ' (split step only: smallest ratio step, quickest shift).' : '.');
  return { from, to, moves, kind, direction, syncMethod, summary };
}

export interface ShiftJobView {
  from: number;
  to: number;
  phase: number;
  phaseProgress?: number;
  /** Drive mode: true only while the countershaft brake is actually applied. Absent (bench) means "during Match speeds". */
  csBrakeOn?: boolean;
}

export type SelectorStatus = 'engaged' | 'neutral' | 'synchronising' | 'engaging';
type Shown<T> = T | 'N';

export interface GearboxSnapshot {
  gear: number;
  /** Position each group shows right now; 'N' while that group's sliding collar is out. */
  shown: { splitter: Shown<SplitterPos>; main: Shown<MainPos>; range: Shown<RangePos> } | null;
  selector: { splitter: SelectorStatus; main: SelectorStatus; range: SelectorStatus };
  plan: ShiftPlan | null;
  phase: number;
  phaseName: string;
  countershaftBrake: boolean;
  engineSpeedUp: boolean;
  /** True when no torque path exists through the box (a group in N or the clutch being opened). */
  pathOpen: boolean;
}

/**
 * Describe what each group and actuator is doing for the current gear and
 * (optionally) an in-progress 7-phase shift job.
 * Phases: 0 Unload · 1 Release · 2 Neutral · 3 Match speeds · 4 Select gear · 5 Re-engage · 6 Restore torque
 * Only the groups whose position changes are pulled to neutral; the others stay engaged.
 */
export function gearboxSnapshot(gear: number, job: ShiftJobView | null): GearboxSnapshot {
  if (!job) {
    const g = groupsForGear(gear);
    const s: SelectorStatus = g ? 'engaged' : 'neutral';
    return {
      gear,
      shown: g ? { ...g } : { splitter: 'L', main: 'N', range: 'L' },
      selector: { splitter: g ? s : 'engaged', main: s, range: g ? s : 'engaged' },
      plan: null,
      phase: -1,
      phaseName: '',
      countershaftBrake: false,
      engineSpeedUp: false,
      pathOpen: !g
    };
  }
  const plan = planShift(job.from, job.to);
  const p = job.phase;
  const from = plan.from;
  const to = plan.to;
  if (!from || !to) return gearboxSnapshot(job.to, null);
  // Model assumption: the main-box collar goes to neutral on every shift, so the countershaft and input
  // shaft spin free of the wheels and can be braked or sped up. A moving splitter is pulled to neutral,
  // then pre-selected into its new position while speeds are matched; the main-box dog clutch is the
  // one that needs matched speeds to slide in. The range group stays out until "Select gear".
  const mainStatus: SelectorStatus = p < 2 || p >= 5 ? 'engaged' : p === 2 ? 'neutral' : p === 3 ? 'synchronising' : 'engaging';
  const splitStatus: SelectorStatus = !plan.moves.splitter || p < 2 || p >= 3 ? 'engaged' : 'neutral';
  const rangeStatus: SelectorStatus =
    !plan.moves.range || p < 2 || p >= 5 ? 'engaged' : p === 2 ? 'neutral' : p === 3 ? 'synchronising' : 'engaging';
  const shown = {
    splitter: (!plan.moves.splitter ? to.splitter : p < 2 ? from.splitter : p === 2 ? 'N' : to.splitter) as Shown<SplitterPos>,
    main: (p < 2 ? from.main : p <= 3 ? 'N' : to.main) as Shown<MainPos>,
    range: (!plan.moves.range ? to.range : p < 2 ? from.range : p <= 3 ? 'N' : to.range) as Shown<RangePos>
  };
  return {
    gear,
    shown,
    selector: { splitter: splitStatus, main: mainStatus, range: rangeStatus },
    plan,
    phase: p,
    phaseName: DRIVE_PHASES[p]?.[0] ?? '',
    countershaftBrake: p === 3 && plan.syncMethod === 'countershaft-brake' && (job.csBrakeOn ?? true),
    engineSpeedUp: p === 3 && plan.syncMethod === 'engine-speed-up',
    pathOpen: p >= 2 && p <= 4
  };
}

/** Shaft speeds through the box (rpm). Input is the clutch-disc side. */
export function shaftSpeeds(inputRpm: number, outputRpm: number, snap: GearboxSnapshot) {
  const s = snap.shown;
  const target = snap.plan?.to;
  const sp = s && s.splitter !== 'N' ? s.splitter : target?.splitter ?? 'L';
  const rg = s && s.range !== 'N' ? s.range : target?.range ?? 'L';
  // Countershaft is driven from the input through the splitter pair.
  const countershaft = inputRpm / STAGE_RATIOS.splitter[sp];
  // Main shaft is tied to the output through the range group, even with the main box in neutral.
  const mainshaft = Math.abs(outputRpm) * STAGE_RATIOS.range[rg];
  return { input: inputRpm, countershaft, mainshaft, output: Math.abs(outputRpm) };
}

/** Sanity check used in development: stage products reproduce catalogue ratios. */
export function ratioTableCheck(): number {
  let worst = 0;
  for (let g = 1; g <= 12; g++) worst = Math.max(worst, Math.abs(composedRatio(g) - RATIOS[g]));
  return worst;
}

/** Simple actuation counters. Not a health score; just events the control unit would see. */
export interface ActuationCounters {
  shifts: number;
  splitterMoves: number;
  mainMoves: number;
  rangeMoves: number;
  countershaftBrakeApplications: number;
  clutchEngagements: number;
  /** Engagements where the dog teeth met with too large a speed difference. */
  dogClashes: number;
}

export const emptyCounters = (): ActuationCounters => ({
  shifts: 0,
  splitterMoves: 0,
  mainMoves: 0,
  rangeMoves: 0,
  countershaftBrakeApplications: 0,
  clutchEngagements: 0,
  dogClashes: 0
});

export function countShift(
  c: ActuationCounters,
  from: number,
  to: number,
  actual?: { csBrakeUsed: boolean; clashed: boolean }
): ActuationCounters {
  const p = planShift(from, to);
  return {
    ...c,
    shifts: c.shifts + 1,
    splitterMoves: c.splitterMoves + (p.moves.splitter ? 1 : 0),
    // Every shift passes the main box through neutral; count a move when its gear changes.
    mainMoves: c.mainMoves + (p.moves.main ? 1 : 0),
    rangeMoves: c.rangeMoves + (p.moves.range ? 1 : 0),
    countershaftBrakeApplications:
      c.countershaftBrakeApplications + ((actual ? actual.csBrakeUsed : p.syncMethod === 'countershaft-brake') ? 1 : 0),
    clutchEngagements: c.clutchEngagements + 1,
    dogClashes: c.dogClashes + (actual?.clashed ? 1 : 0)
  };
}
