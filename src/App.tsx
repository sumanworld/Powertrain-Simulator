import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Header } from './components/Header';
import { TopNav } from './components/TopNav';
import { ModeBar } from './components/ModeBar';
import { SoundBar } from './components/SoundBar';
import { DriverControls } from './components/DriverControls';
import { Stage3D } from './components/Stage3D';
import { DetailPanel } from './components/DetailPanel';
import { DecisionPanel } from './components/DecisionPanel';
import { ClutchLab } from './components/ClutchLab';
import { Metrics } from './components/Metrics';
import { ExhaustCard } from './components/ExhaustCard';
import { MechanismCard } from './components/MechanismCard';
import { GearboxSchematic } from './components/GearboxSchematic';
import { ClutchWearCard } from './components/ClutchWearCard';
import { LessonPanel } from './components/LessonPanel';
import { CoursePanel, CourseTelemetry } from './components/CoursePanel';
import { CourseAction, CourseLesson, findCourseLesson } from './data/course';
import { BrakingEnergyCard } from './components/BrakingEnergyCard';
import { GlossaryCard } from './components/GlossaryCard';
import { LESSONS, LessonContext } from './data/lessons';
import { BsfcMap } from './components/BsfcMap';
import { ResearchSection, ResearchSectionHandle } from './components/ResearchSection';
import { Footer } from './components/Footer';

import { DriveSim, converterResult, RATIOS, MODEL, fullTorque, limit, ease, DRIVE_PHASES } from './sim/physics';
import { EngineAudio } from './sim/audio';
import { gearboxSnapshot } from './sim/gearbox';
import { SceneEngine } from './sim/scene';
import { SimState, CalculatedValues, BenchShiftJob, ClutchBenchJob, ClutchHeatPoint } from './types';

const TAU = Math.PI * 2;
const CLUTCH = { maxClamp: 28000, mu: 0.3, radius: 1 / 6, surfaces: 2 };
const PHASES: [string, number, string][] = [
  ['Unload', 0.9, 'Reduce engine torque before moving the selector.'],
  ['Release', 0.9, 'Actuator releases clamp force; the disc can rotate separately.'],
  ['Neutral', 0.7, 'Disconnect the previous ratio; output speed is held by the test bench.'],
  ['Match speeds', 2, 'Match input speed to output RPM × the target ratio: the countershaft brake slows it on an upshift, the engine raises it on a downshift (no synchronisers).'],
  ['Select gear', 0.9, 'Engage the target ratio only after speed matching.'],
  ['Re-engage', 1.4, 'Restore clamp force with the shafts at matching speed.'],
  ['Restore torque', 0.8, 'Ramp drive torque back in through the selected ratio.']
];

const initialSimState: SimState = {
  rpm: 1300,
  load: 45,
  gear: 12,
  clutch: true,
  brake: false,
  cutaway: true,
  labels: true,
  turn: 0,
  adblue: true,
  regen: false,
  temp: 280,
  soot: 35,
  running: true,
  view: 'overview',
  explode: 0,
  slow: 40,
  flow: true,
  clamp: 100,
  inputRpm: 1300,
  clutchMode: 'lock',
  coastOutput: 0,
  torqueScale: 1,
  clutchEnergy: 0,
  // New Actros enhancements
  engineBrakeStage: 0,
  retarderStage: 0,
  topTorqueActive: false,
  ecoRollActive: false,
  ecoRollEnabled: true,
  driveProgram: 'standard',
  skipShiftEnabled: true,
  speedLimit: 90,
  isGovernorActive: false
};

export const App: React.FC = () => {
  const [mode, setMode] = useState<'drive' | 'bench'>('drive');
  const [view, setView] = useState<string>('overview');
  const [selectedStage, setSelectedStage] = useState<string>('');
  const [simState, setSimState] = useState<SimState>({ ...initialSimState });

  // Drive state
  const driveRef = useRef<DriveSim>(new DriveSim());
  const [driveScenario, setDriveScenario] = useState<string>('ready');
  const [driveRange, setDriveRange] = useState<'D' | 'N' | 'R'>('D');
  const [throttle, setThrottle] = useState<number>(0);
  const [brake, setBrake] = useState<number>(0);
  const [mass, setMass] = useState<number>(18000);
  const [grade, setGrade] = useState<number>(0);
  const [engineBrakeStage, setEngineBrakeStage] = useState<number>(0);
  const [retarderStage, setRetarderStage] = useState<number>(0);
  const [ecoRollEnabled, setEcoRollEnabled] = useState<boolean>(true);
  const [driveProgram, setDriveProgram] = useState<'standard' | 'eco' | 'power'>('standard');
  const [skipShiftEnabled, setSkipShiftEnabled] = useState<boolean>(true);
  const [speedLimit, setSpeedLimit] = useState<number>(90);
  const [autoGear, setAutoGear] = useState<boolean>(true);
  const [simRate, setSimRate] = useState<number>(1);
  const [shiftStretch, setShiftStretch] = useState<number>(2);

  // Bench state
  const [benchScenario, setBenchScenario] = useState<string>('cruise');
  const shiftJobRef = useRef<BenchShiftJob | null>(null);
  const [benchShiftJob, setBenchShiftJob] = useState<BenchShiftJob | null>(null);
  const clutchJobRef = useRef<ClutchBenchJob | null>(null);
  const [labMessage, setLabMessage] = useState<string>('Choose Slip demo, then Engage to watch the shaft speeds match.');
  const [heatHistory, setHeatHistory] = useState<ClutchHeatPoint[]>([]);
  const benchSnapshotRef = useRef<SimState | null>(null);

  // Converter state
  const [converterPump, setConverterPump] = useState<number>(1200);
  const [converterRatio, setConverterRatio] = useState<number>(35);
  const [converterLock, setConverterLock] = useState<boolean>(false);

  // Audio state
  const audioRef = useRef<EngineAudio>(new EngineAudio());
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [audioVolume, setAudioVolume] = useState<number>(30);
  const [audioStatus, setAudioStatus] = useState<string>('Sound off');

  // Scene & Canvas
  const sceneEngineRef = useRef<SceneEngine | null>(null);
  const researchRef = useRef<ResearchSectionHandle>(null);

  // Animation values refs
  const anglesRef = useRef({
    angle: 0,
    inputAngle: 0,
    outputAngle: 0,
    leftAngle: 0,
    rightAngle: 0,
    converterPumpAngle: 0,
    converterTurbineAngle: 0,
    converterFlowTime: 0
  });
  const driveAccumulatorRef = useRef(0);
  const lastTimeRef = useRef(0);
  const historyTimeRef = useRef(0);

  // Calculation function
  const calculate = useCallback(
    (s: SimState): CalculatedValues => {
      if (mode === 'drive') {
        const d = driveRef.current;
        const res = d.result(s.turn);
        return {
          ...res,
          mode: res.clamp < 0.01 || d.ecoRollActive ? 'Open' : d.locked ? 'Locked' : 'Slipping'
        };
      }
      const ratio = s.gear < 0 ? -(s.gear === -1 ? 14.93 : 11.673) : RATIOS[s.gear] || 1;
      const clamp = s.clutch ? limit(s.clamp, 0, 100) : 0;
      const input = s.clutchMode === 'lock' && clamp > 0 ? s.rpm : s.inputRpm;
      const delta = s.rpm - input;
      const capacity = ((CLUTCH.mu * CLUTCH.maxClamp * clamp) / 100) * CLUTCH.radius * CLUTCH.surfaces;
      const demand = (s.brake ? (-1200 * s.rpm) / 2000 : fullTorque(s.rpm, s.topTorqueActive)) * (s.load / 100) * s.torqueScale;
      const slipping = clamp > 0 && Math.abs(delta) > 1e-6;
      const transmitted =
        clamp === 0 ? 0 : slipping ? Math.sign(delta) * Math.min(Math.abs(demand), capacity) : limit(demand, -capacity, capacity);
      const output = shiftJobRef.current ? shiftJobRef.current.output : ratio !== 0 ? input / ratio : s.coastOutput;
      const wheel = output / MODEL.finalDrive;
      const wheelTorque =
        ratio !== 0
          ? transmitted * ratio * MODEL.finalDrive * (transmitted * input < 0 ? 1 / MODEL.efficiency : MODEL.efficiency)
          : 0;
      const heat = slipping ? Math.abs((transmitted * delta) / 9549.296586) : 0;
      const speed = (wheel * TAU * MODEL.radius * 60) / 1000;
      return {
        ratio,
        connected: clamp > 0 && ratio !== 0,
        torque: demand,
        power: (demand * s.rpm) / 9549.296586,
        output,
        wheel,
        speed,
        wheelTorque,
        left: wheel * (1 + s.turn / 100),
        right: wheel * (1 - s.turn / 100),
        input,
        delta,
        capacity,
        transmitted,
        heat,
        clamp,
        mode: clamp === 0 ? 'Open' : slipping ? 'Slipping' : 'Locked',
        clutchInPower: (transmitted * s.rpm) / 9549.296586,
        clutchOutPower: (transmitted * input) / 9549.296586,
        bsfc: 195,
        fuelLph: 12.5,
        fuelL100km: 26.0,
        topTorqueActive: false,
        ecoRollActive: false,
        speedLimit: 90,
        isGovernorActive: false
      };
    },
    [mode]
  );

  // Sync state between Drive and SimState
  const applyDriveState = useCallback(() => {
    const d = driveRef.current;
    const c = d.result(simState.turn);
    const rpm = d.rpm();
    const te = d.te;
    const load = limit((Math.max(0, te) / fullTorque(limit(rpm, 600, 2000), d.topTorqueActive)) * 100, 0, 100);
    setSimState((prev) => ({
      ...prev,
      rpm,
      inputRpm: c.input,
      gear: d.gear,
      clamp: c.clamp,
      clutch: c.clamp > 0,
      clutchMode: d.locked ? 'lock' : 'bench',
      clutchEnergy: d.energy,
      load,
      brake: te < 0,
      torqueScale: 1,
      regen: false,
      topTorqueActive: d.topTorqueActive,
      ecoRollActive: d.ecoRollActive,
      ecoRollEnabled: d.ecoRollEnabled,
      engineBrakeStage: d.engineBrakeStage,
      retarderStage: d.retarderStage,
      driveProgram: d.driveProgram,
      skipShiftEnabled: d.skipShiftEnabled,
      speedLimit: d.speedLimit,
      isGovernorActive: d.isGovernorActive
    }));
  }, [simState.turn]);

  // Mode switching
  const handleSetMode = useCallback(
    (newMode: 'drive' | 'bench') => {
      if (newMode === mode) return;
      if (newMode === 'bench') {
        const curView = view;
        const curRunning = simState.running;
        benchSnapshotRef.current = { ...simState };
        setMode('bench');
        setSimState((prev) => ({
          ...(benchSnapshotRef.current || initialSimState),
          view: curView,
          running: curRunning,
          clamp: 100,
          clutch: true,
          clutchMode: 'lock',
          inputRpm: prev.rpm,
          coastOutput: 0,
          torqueScale: 1
        }));
        shiftJobRef.current = null;
        clutchJobRef.current = null;
        setHeatHistory([]);
      } else {
        benchSnapshotRef.current = { ...simState };
        shiftJobRef.current = null;
        clutchJobRef.current = null;
        setMode('drive');
        applyDriveState();
      }
    },
    [mode, view, simState, applyDriveState]
  );

  // View switching
  const handleSelectView = useCallback((v: string) => {
    setView(v);
    setSelectedStage('');
    setSimState((prev) => ({ ...prev, view: v }));
    if (sceneEngineRef.current) {
      sceneEngineRef.current.home(v);
    }
  }, []);

  // Preset scenarios
  const handleSelectDriveScenario = useCallback(
    (scenarioName: string) => {
      setDriveScenario(scenarioName);
      const d = driveRef.current;
      d.preset(scenarioName);
      setThrottle(d.throttle);
      setBrake(d.brake);
      setMass(d.mass);
      setGrade(d.grade);
      setDriveRange(d.range);
      setEngineBrakeStage(d.engineBrakeStage);
      setRetarderStage(d.retarderStage);
      setAutoGear(d.auto);
      setSimState((prev) => ({
        ...prev,
        running: true,
        temp: scenarioName === 'launch' ? 60 : 280
      }));
      applyDriveState();
    },
    [applyDriveState]
  );

  const handleSelectBenchScenario = useCallback(
    (name: string) => {
      setBenchScenario(name);
      shiftJobRef.current = null;
      clutchJobRef.current = null;
      const presets: Record<string, [number, number, number]> = {
        cruise: [1300, 45, 12],
        low: [1100, 85, 2],
        idle: [600, 0, 0],
        brake: [1700, 65, 9],
        cold: [1000, 20, 0],
        regen: [1100, 20, 0]
      };
      const a = presets[name];
      if (!a) return;
      setSimState((prev) => {
        const next = {
          ...prev,
          rpm: a[0],
          load: a[1],
          gear: a[2],
          brake: name === 'brake',
          regen: name === 'regen',
          clutch: true,
          turn: 0,
          adblue: true,
          running: true,
          temp: name === 'cold' ? 30 : prev.temp,
          soot: name === 'regen' ? Math.max(50, prev.soot) : prev.soot,
          view: name === 'cold' || name === 'regen' ? 'exhaust' : prev.view
        };
        return next;
      });
      if (name === 'cold' || name === 'regen') {
        handleSelectView('exhaust');
      }
    },
    [handleSelectView]
  );

  // Guided lessons
  const [lessonIdx, setLessonIdx] = useState<number | null>(null);
  const [learnTab, setLearnTab] = useState<'course' | 'experiments'>('course');
  const [courseId, setCourseId] = useState<string | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const lessonBaseRef = useRef({ launches: 0, rangeChanges: 0, lastEventId: 0 });
  const lessonFlagsRef = useRef({ serviceBrake: false, auxBrake: false, csBrake: false, dragSync: false });
  const [stepThrough, setStepThrough] = useState(false);

  const setStepThroughMode = useCallback((on: boolean) => {
    driveRef.current.stepThrough = on;
    setStepThrough(on);
    if (!on) setSimState((prev) => ({ ...prev, running: true }));
  }, []);

  /** Apply a shareable or lesson setup. Order matters: the scenario preset resets the truck. */
  const applySetup = useCallback(
    (o: { view?: string; scenario?: string; mass?: number; grade?: number; program?: 'standard' | 'eco' | 'power'; launchGear?: 0 | 1 | 2; stepThrough?: boolean; shiftStretch?: number; turn?: number }) => {
      const d = driveRef.current;
      if (mode !== 'drive') handleSetMode('drive');
      d.launchGearOverride = o.launchGear ?? 0;
      d.csBrakeEnabled = true;
      setStepThroughMode(!!o.stepThrough);
      const stretch = o.shiftStretch ?? 2;
      d.shiftStretch = stretch;
      setShiftStretch(stretch);
      if (o.scenario) handleSelectDriveScenario(o.scenario);
      if (o.mass !== undefined) { d.mass = o.mass; setMass(o.mass); }
      if (o.grade !== undefined) { d.grade = o.grade; setGrade(o.grade); }
      if (o.program) { d.driveProgram = o.program; setDriveProgram(o.program); }
      if (d.v < 0.1 && d.range === 'D' && !d.job) d.gear = d.launchGear();
      if (o.view) handleSelectView(o.view);
      setSimState((prev) => ({ ...prev, running: true, ...(o.turn !== undefined ? { turn: o.turn } : {}) }));
    },
    [mode, handleSetMode, handleSelectDriveScenario, handleSelectView, setStepThroughMode]
  );

  const startLesson = useCallback(
    (idx: number) => {
      applySetup(LESSONS[idx].setup);
      const m = driveRef.current.monitor;
      lessonBaseRef.current = { launches: m.launches, rangeChanges: m.rangeChanges, lastEventId: m.events[0]?.id ?? 0 };
      lessonFlagsRef.current = { serviceBrake: false, auxBrake: false, csBrake: false, dragSync: false };
      setLessonIdx(idx);
      setLearnTab('experiments');
      setCourseId(null);
      sceneEngineRef.current?.spotlight(null);
    },
    [applySetup]
  );

  const exitLesson = useCallback(() => {
    setLessonIdx(null);
    setStepThroughMode(false);
  }, [setStepThroughMode]);

  // Course mode: lessons drive the simulator and point the 3D camera at parts.
  const runCourseAction = useCallback(
    (a: CourseAction, full = false) => {
      const d = driveRef.current;
      if (full || a.scenario) {
        applySetup({ view: a.view, scenario: a.scenario, stepThrough: a.stepThrough, turn: a.turn });
      } else {
        if (a.view) handleSelectView(a.view);
        if (a.stepThrough !== undefined) setStepThroughMode(a.stepThrough);
        if (a.turn !== undefined) setSimState((prev) => ({ ...prev, turn: a.turn! }));
      }
      if (a.throttle !== undefined) {
        d.throttle = a.throttle;
        setThrottle(a.throttle);
        if (a.throttle > 0) {
          d.brake = 0;
          setBrake(0);
        }
      }
      if (a.brake !== undefined) {
        d.brake = a.brake;
        setBrake(a.brake);
      }
      if (a.engineBrake !== undefined) {
        d.engineBrakeStage = a.engineBrake;
        setEngineBrakeStage(a.engineBrake);
      }
      if (a.retarder !== undefined) {
        d.retarderStage = a.retarder;
        setRetarderStage(a.retarder);
      }
      if (a.explode !== undefined) setSimState((prev) => ({ ...prev, explode: a.explode! }));
      const spot = a.spot !== undefined ? a.spot : full ? null : undefined;
      if (spot !== undefined) {
        // After the view switch has re-homed the camera.
        requestAnimationFrame(() => sceneEngineRef.current?.spotlight(spot));
      }
    },
    [applySetup, handleSelectView, setStepThroughMode]
  );

  const openCourseLesson = useCallback(
    (l: CourseLesson) => {
      setLessonIdx(null);
      setLearnTab('course');
      setCourseId(l.id);
      runCourseAction({ explode: 0, ...l.setup }, true);
      // Bring the 3D view and the lesson (now side by side) into view.
      requestAnimationFrame(() => workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    },
    [runCourseAction]
  );

  const exitCourse = useCallback(() => {
    setCourseId(null);
    setStepThroughMode(false);
    sceneEngineRef.current?.spotlight(null);
    if (sceneEngineRef.current) sceneEngineRef.current.home(view);
  }, [setStepThroughMode, view]);

  const buildShareUrl = useCallback(() => {
    const d = driveRef.current;
    const q = new URLSearchParams();
    if (courseId && learnTab === 'course') q.set('course', courseId);
    else if (lessonIdx !== null) q.set('lesson', LESSONS[lessonIdx].id);
    else {
      q.set('view', view);
      q.set('scenario', driveScenario);
      q.set('mass', String(d.mass));
      q.set('grade', String(d.grade));
      q.set('program', d.driveProgram);
      if (d.launchGearOverride) q.set('start', String(d.launchGearOverride));
      if (d.stepThrough) q.set('step', '1');
    }
    return `${window.location.origin}${window.location.pathname}?${q.toString()}`;
  }, [lessonIdx, view, driveScenario, courseId, learnTab]);

  const copyShareUrl = useCallback(async () => {
    const url = buildShareUrl();
    window.history.replaceState(null, '', url);
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      return false;
    }
  }, [buildShareUrl]);

  // Open a shared link once on load.
  const sharedAppliedRef = useRef(false);
  useEffect(() => {
    if (sharedAppliedRef.current) return;
    sharedAppliedRef.current = true;
    const q = new URLSearchParams(window.location.search);
    const course = q.get('course');
    const found = course ? findCourseLesson(course) : null;
    if (found) {
      openCourseLesson(found.lesson);
      return;
    }
    const lesson = q.get('lesson');
    const li = lesson ? LESSONS.findIndex((l) => l.id === lesson) : -1;
    if (li >= 0) {
      startLesson(li);
      return;
    }
    if (!q.get('scenario') && !q.get('view')) return;
    const num = (k: string) => (q.get(k) !== null && !Number.isNaN(Number(q.get(k))) ? Number(q.get(k)) : undefined);
    const prog = q.get('program');
    const start = num('start');
    applySetup({
      view: q.get('view') ?? undefined,
      scenario: q.get('scenario') ?? undefined,
      mass: num('mass') !== undefined ? limit(num('mass')!, 8000, 60000) : undefined,
      grade: num('grade') !== undefined ? limit(num('grade')!, -8, 8) : undefined,
      program: prog === 'eco' || prog === 'power' || prog === 'standard' ? prog : undefined,
      launchGear: start === 1 || start === 2 ? start : 0,
      stepThrough: q.get('step') === '1'
    });
  }, [applySetup, startLesson, openCourseLesson]);

  // Bench actions
  const handleEngageClutch = useCallback(() => {
    shiftJobRef.current = null;
    const c = calculate(simState);
    clutchJobRef.current = { t: 0, duration: 3.6, input: c.input, clamp: c.clamp };
    setSimState((prev) => ({
      ...prev,
      clutchMode: 'bench',
      clutch: true,
      brake: prev.brake && prev.clutchMode === 'bench' ? false : prev.brake,
      running: true,
      view: 'clutch'
    }));
    handleSelectView('clutch');
    setLabMessage('Engaging: clamp rises while the bench gradually matches shaft speed. Actual launch slip depends on vehicle load and inertia.');
  }, [calculate, simState, handleSelectView]);

  const handleReleaseClutch = useCallback(() => {
    shiftJobRef.current = null;
    clutchJobRef.current = null;
    const c = calculate(simState);
    setSimState((prev) => ({
      ...prev,
      inputRpm: c.input,
      coastOutput: c.output,
      clutchMode: 'bench',
      clamp: 0,
      clutch: false
    }));
    setLabMessage('Open: clamp force and transmitted torque are zero. The bench holds the gearbox-side speed; different RPM alone does not create friction heat.');
  }, [calculate, simState]);

  const handleSlipDemo = useCallback(() => {
    shiftJobRef.current = null;
    clutchJobRef.current = null;
    setHeatHistory([]);
    setBenchScenario('custom');
    setSimState((prev) => ({
      ...prev,
      rpm: 1200,
      inputRpm: 600,
      clamp: 30,
      clutch: true,
      clutchMode: 'bench',
      load: 70,
      gear: 2,
      brake: false,
      regen: false,
      torqueScale: 1,
      running: true,
      clutchEnergy: 0,
      cutaway: true,
      explode: 55,
      view: 'clutch'
    }));
    handleSelectView('clutch');
    setLabMessage('Slip demo: 1,200 rpm flywheel versus 600 rpm disc. A test bench sustains the mismatch; this is not a predicted launch.');
  }, [handleSelectView]);

  const handleRequestShift = useCallback(
    (direction: number, stateOverride?: SimState) => {
      if (shiftJobRef.current || clutchJobRef.current) return false;
      const base = stateOverride ?? simState;
      const from = base.gear;
      const to = from + direction;
      if (![1, -1].includes(direction) || from < 1 || to < 1 || to > 12) {
        setLabMessage('Choose a forward gear with an adjacent ratio, or use the 6 → 7 demo.');
        return false;
      }
      const c = calculate(base);
      const target = c.output * RATIOS[to];
      if (target < 600 || target > 2000 || c.mode !== 'Locked') {
        setLabMessage(
          c.mode !== 'Locked'
            ? 'Engage the clutch and match shaft speeds before the shift.'
            : `Target engine speed would be ${Math.round(target)} rpm, outside the 600–2,000 rpm demo range. Set a suitable operating point first.`
        );
        return false;
      }
      const newJob: BenchShiftJob = {
        from,
        to,
        output: c.output,
        startRpm: base.rpm,
        startInput: c.input,
        target,
        t: 0,
        total: PHASES.reduce((s, p) => s + p[1], 0),
        phase: 0,
        phaseProgress: 0,
        phaseTime: 0,
        phaseDuration: PHASES[0][1],
        overallProgress: 0
      };
      shiftJobRef.current = newJob;
      setBenchShiftJob(newJob);
      setSimState((prev) => ({
        ...prev,
        running: true,
        regen: false,
        brake: false,
        inputRpm: c.input,
        coastOutput: c.output,
        clutchMode: 'bench',
        clamp: 100,
        clutch: true,
        view: 'transmission'
      }));
      handleSelectView('transmission');
      setLabMessage(`Illustrative AMT shift ${from} → ${to}. Output speed stays constant while engine and input RPM change.`);
      return true;
    },
    [calculate, simState, handleSelectView]
  );

  const handleCancelShift = useCallback(() => {
    shiftJobRef.current = null;
    setBenchShiftJob(null);
    clutchJobRef.current = null;
    const c = calculate(simState);
    setSimState((prev) => ({
      ...prev,
      inputRpm: c.input,
      coastOutput: c.output,
      clutchMode: 'bench',
      clamp: 0,
      clutch: false,
      torqueScale: 1
    }));
    setLabMessage('Sequence cancelled with the clutch open. The current speeds are held by the bench; choose Engage or a scenario to continue.');
  }, [calculate, simState]);

  const handleRunShiftDemo = useCallback(() => {
    shiftJobRef.current = null;
    clutchJobRef.current = null;
    setBenchScenario('custom');
    // Build the demo operating point explicitly so the shift request does not read a stale state.
    const demoState: SimState = {
      ...simState,
      rpm: 1500,
      gear: 6,
      load: 65,
      brake: false,
      clamp: 100,
      clutch: true,
      clutchMode: 'lock',
      inputRpm: 1500,
      coastOutput: 0,
      torqueScale: 1
    };
    setSimState(demoState);
    handleRequestShift(1, demoState);
  }, [simState, handleRequestShift]);

  // Audio toggle
  const handleToggleAudio = useCallback(async () => {
    const audio = audioRef.current;
    try {
      if (audio.enabled) {
        audio.mute();
        setAudioEnabled(false);
        setAudioStatus('Sound off');
      } else {
        await audio.enable();
        setAudioEnabled(true);
        setAudioStatus('Sound on · follows engine RPM and load');
      }
    } catch {
      setAudioStatus('Could not start audio. Try enabling sound again.');
    }
  }, []);

  const handleChangeVolume = useCallback((vol: number) => {
    setAudioVolume(vol);
    audioRef.current.volume = vol / 100;
  }, []);

  // CSV trace export
  const handleExportCsv = useCallback(() => {
    const d = driveRef.current;
    const header = 'simulation_seconds,engine_rpm,input_rpm,speed_kmh,clutch_torque_Nm,gear,clutch_heat_kW\n';
    const rows = d.trace
      .map((x) => [x.t, x.rpm, x.input, x.speed, x.torque, x.gear, x.heat].map((v) => Number(v).toFixed(3)).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([header + rows], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'actros-driving-trace.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  // Reset handler
  const handleReset = useCallback(() => {
    anglesRef.current = {
      angle: 0,
      inputAngle: 0,
      outputAngle: 0,
      leftAngle: 0,
      rightAngle: 0,
      converterPumpAngle: 0,
      converterTurbineAngle: 0,
      converterFlowTime: 0
    };
    setHeatHistory([]);
    if (mode === 'drive') {
      const d = driveRef.current;
      d.reset();
      d.resetEnergy();
      d.csBrakeEnabled = true;
      setThrottle(0);
      setBrake(0);
      setMass(18000);
      setGrade(0);
      setDriveRange('D');
      setEngineBrakeStage(0);
      setRetarderStage(0);
      setEcoRollEnabled(true);
      setDriveProgram('standard');
      setSkipShiftEnabled(true);
      setSpeedLimit(90);
      setAutoGear(true);
      setDriveScenario('ready');
      setSimState((prev) => ({
        ...prev,
        running: true,
        temp: 80,
        soot: 35,
        view: 'overview',
        engineBrakeStage: 0,
        retarderStage: 0,
        topTorqueActive: false,
        ecoRollActive: false,
        ecoRollEnabled: true
      }));
      handleSelectView('overview');
      applyDriveState();
    } else {
      setSimState({ ...initialSimState });
      shiftJobRef.current = null;
      setBenchShiftJob(null);
      clutchJobRef.current = null;
      setBenchScenario('cruise');
      setLabMessage('Reset: fully engaged, matching shaft speeds.');
      handleSelectView('overview');
    }
  }, [mode, handleSelectView, applyDriveState]);

  // Canvases mounting for SceneEngine
  const handleMountCanvases = useCallback(
    (sceneCanvas: HTMLCanvasElement, labelsCanvas: HTMLCanvasElement) => {
      if (sceneEngineRef.current) sceneEngineRef.current.destroy();
      const engine = new SceneEngine(sceneCanvas, labelsCanvas, (selectedGroup) => {
        handleSelectView(selectedGroup);
      });
      sceneEngineRef.current = engine;
    },
    [handleSelectView]
  );

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      const key = e.key.toLowerCase();
      const d = driveRef.current;

      if (['w', 's', ' '].includes(key) && d.shunt) {
        d.stopShunt();
        setThrottle(0);
        setBrake(0);
      }
      if (key === 'w') {
        const next = Math.min(1, d.throttle + 0.15);
        d.throttle = next;
        setThrottle(next);
        applyDriveState();
      } else if (key === 's') {
        const next = Math.min(1, d.brake + 0.2);
        d.brake = next;
        setBrake(next);
        applyDriveState();
      } else if (key === ' ') {
        d.throttle = 0;
        d.brake = 1;
        setThrottle(0);
        setBrake(1);
        applyDriveState();
      } else if (key === 'b') {
        const next = (d.engineBrakeStage + 1) % 4;
        d.engineBrakeStage = next;
        setEngineBrakeStage(next);
        applyDriveState();
      } else if (key === 'r') {
        const next = (d.retarderStage + 1) % 6;
        d.retarderStage = next;
        setRetarderStage(next);
        applyDriveState();
      } else if (key === 'e') {
        const next = !d.ecoRollEnabled;
        d.ecoRollEnabled = next;
        setEcoRollEnabled(next);
        applyDriveState();
      } else if (key === '[') {
        d.shift(d.gear - 1, 'Driver requested downshift via keyboard.');
        applyDriveState();
      } else if (key === ']') {
        d.shift(d.gear + 1, 'Driver requested upshift via keyboard.');
        applyDriveState();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [applyDriveState]);

  // Main animation frame loop
  useEffect(() => {
    let animId: number;

    const tick = (t: number) => {
      animId = requestAnimationFrame(tick);
      if (t - lastTimeRef.current < 16) return;
      const realDt = lastTimeRef.current ? Math.min((t - lastTimeRef.current) / 1000, 0.08) : 0;
      lastTimeRef.current = t;

      const d = driveRef.current;
      const isRunning = simState.running;
      const currentView = simState.view;
      const isConverter = currentView === 'converter';

      if (isRunning) {
        if (isConverter) {
          const cv = converterResult(converterPump, converterRatio / 100, converterLock);
          anglesRef.current.converterPumpAngle += (realDt * (cv.pumpRpm / 60) * TAU) / simState.slow;
          anglesRef.current.converterTurbineAngle += (realDt * (cv.turbineRpm / 60) * TAU) / simState.slow;
          anglesRef.current.converterFlowTime += realDt * 0.4;
        } else {
          let dt = realDt;
          if (mode === 'drive') {
            dt = realDt * d.rate;
            driveAccumulatorRef.current += dt;
            let pauseAtPhase = false;
            while (driveAccumulatorRef.current >= 0.005) {
              const before = d.job ? d.job.phase : -1;
              d.step(0.005);
              driveAccumulatorRef.current -= 0.005;
              const after = d.job ? d.job.phase : -1;
              if (d.stepThrough && after >= 0 && after !== before) {
                // Step-through teaching mode: stop at the start of every shift phase.
                driveAccumulatorRef.current = 0;
                pauseAtPhase = true;
                break;
              }
            }
            // Lesson bookkeeping: remember which brakes were used since the chapter began.
            if (d.brake > 0.02) lessonFlagsRef.current.serviceBrake = true;
            if (d.engineBrakeStage > 0 || d.retarderStage > 0) lessonFlagsRef.current.auxBrake = true;
            if (d.job && d.job.phase === 3 && d.job.csBrakeOn) lessonFlagsRef.current.csBrake = true;
            if (d.job && d.job.phase === 3 && d.job.sync?.method === 'drag-only') lessonFlagsRef.current.dragSync = true;
            applyDriveState();
            if (pauseAtPhase) setSimState((prev) => ({ ...prev, running: false }));
          } else {
            // Bench coupling step
            if (clutchJobRef.current) {
              const j = clutchJobRef.current;
              j.t = Math.min(j.duration, j.t + dt);
              const u = ease(j.t / j.duration);
              const curClamp = j.clamp + (100 - j.clamp) * u;
              const curInput = j.input + (simState.rpm - j.input) * u;
              setSimState((prev) => ({
                ...prev,
                clamp: curClamp,
                inputRpm: curInput,
                clutch: curClamp > 0
              }));
              if (j.t >= j.duration) {
                clutchJobRef.current = null;
                setSimState((prev) => ({
                  ...prev,
                  clutchMode: 'lock',
                  clamp: 100,
                  clutch: true,
                  inputRpm: prev.rpm
                }));
                setLabMessage('Locked: the flywheel and friction disc rotate together. Static friction transmits torque with no slip heat.');
              }
            }
            if (shiftJobRef.current) {
              const j = shiftJobRef.current;
              j.t = Math.min(j.total, j.t + dt);
              let start = 0;
              let k = 0;
              for (; k < PHASES.length - 1 && j.t >= start + PHASES[k][1]; k++) {
                start += PHASES[k][1];
              }
              j.phase = k;
              const dur = PHASES[k][1];
              const rawProgress = limit((j.t - start) / dur, 0, 1);
              j.phaseProgress = rawProgress;
              j.phaseTime = j.t - start;
              j.phaseDuration = dur;
              j.overallProgress = limit(j.t / j.total, 0, 1);
              const u = ease(rawProgress);
              setBenchShiftJob({ ...j });
              setSimState((prev) => {
                const next = { ...prev, torqueScale: 0, clamp: 0, clutch: false, gear: k < 2 ? j.from : k < 4 ? 0 : j.to };
                if (k === 0) {
                  next.clamp = 100;
                  next.clutch = true;
                  next.torqueScale = 1 - u;
                }
                if (k === 1) {
                  next.clamp = 100 * (1 - u);
                  next.clutch = next.clamp > 0;
                }
                if (k === 3) {
                  next.inputRpm = j.startInput + (j.target - j.startInput) * u;
                  next.rpm = j.startRpm + (j.target - j.startRpm) * u;
                }
                if (k >= 4) {
                  next.inputRpm = j.target;
                  next.rpm = j.target;
                }
                if (k === 5) {
                  next.clamp = 100 * u;
                  next.clutch = next.clamp > 0;
                }
                if (k === 6) {
                  next.clamp = 100;
                  next.clutch = true;
                  next.torqueScale = u;
                }
                if (j.t >= j.total) {
                  next.gear = j.to;
                  next.inputRpm = j.target;
                  next.rpm = j.target;
                  next.clutchMode = 'lock';
                  next.clamp = 100;
                  next.clutch = true;
                  next.torqueScale = 1;
                  setLabMessage(`Shift complete: ${j.from} → ${j.to}. Engine speed ${Math.round(j.startRpm)} → ${Math.round(j.target)} rpm at the same equivalent road speed.`);
                  shiftJobRef.current = null;
                  setBenchShiftJob(null);
                }
                return next;
              });
            }
          }

          const c = calculate(simState);
          anglesRef.current.inputAngle += (dt * (c.input / 60) * TAU) / simState.slow;
          anglesRef.current.angle += (dt * (simState.rpm / 60) * TAU) / simState.slow;
          anglesRef.current.outputAngle += (dt * (c.output / 60) * TAU) / simState.slow;
          anglesRef.current.leftAngle += (dt * (c.left / 60) * TAU) / simState.slow;
          anglesRef.current.rightAngle += (dt * (c.right / 60) * TAU) / simState.slow;

          // Thermal simulation
          const targetTemp = simState.regen ? 600 : simState.brake ? 150 : 100 + simState.load * 3.4 + (simState.rpm - 600) * 0.05;
          const nextTemp = simState.temp + (targetTemp - simState.temp) * (1 - Math.exp(-dt / 9));
          const sootDelta = (simState.brake ? 0 : 0.025 + simState.load * 0.0007) - (simState.temp > 500 ? 1.2 : simState.temp > 350 ? 0.03 : 0);
          const nextSoot = limit(simState.soot + dt * sootDelta, 0, 100);

          setSimState((prev) => ({
            ...prev,
            temp: nextTemp,
            soot: nextSoot,
            clutchEnergy: prev.clutchEnergy + c.heat * dt
          }));

          // Heat history update
          historyTimeRef.current += dt;
          if (historyTimeRef.current > 0.15) {
            historyTimeRef.current = 0;
            setHeatHistory((prev) => {
              const updated = [...prev, { engine: simState.rpm, input: c.input, torque: c.transmitted, heat: c.heat }];
              return updated.length > 180 ? updated.slice(-180) : updated;
            });
          }
        }
      }

      // Audio engine update with decompression engine brake stage
      audioRef.current.update(
        simState.rpm,
        simState.load / 100,
        mode === 'drive' ? d.engineBrakeStage > 0 || (d.engineBrake && d.te < 0) : simState.brake,
        simState.running && simState.view !== 'converter' && !document.hidden,
        mode === 'drive' ? d.engineBrakeStage : 0
      );

      // Render 3D Scene
      if (sceneEngineRef.current) {
        const liveJob = mode === 'drive' ? d.job : shiftJobRef.current;
        sceneEngineRef.current.gearbox = gearboxSnapshot(mode === 'drive' && d.ecoRollActive ? 0 : simState.gear, liveJob);
        const c = calculate(simState);
        const cv = converterResult(converterPump, converterRatio / 100, converterLock);
        sceneEngineRef.current.render(
          simState,
          c,
          anglesRef.current.angle,
          anglesRef.current.inputAngle,
          anglesRef.current.outputAngle,
          anglesRef.current.leftAngle,
          anglesRef.current.rightAngle,
          anglesRef.current.converterPumpAngle,
          anglesRef.current.converterTurbineAngle,
          anglesRef.current.converterFlowTime,
          cv
        );
      }
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [
    simState,
    mode,
    converterPump,
    converterRatio,
    converterLock,
    calculate,
    applyDriveState
  ]);

  // Current calculations for UI
  const currentCalc = calculate(simState);
  const currentConverter = converterResult(converterPump, converterRatio / 100, converterLock);
  const driveSim = driveRef.current;
  const isBenchDisabled = !!shiftJobRef.current || !!clutchJobRef.current;

  // Lesson check context (counters relative to when the chapter started)
  const lessonCtx: LessonContext | null =
    lessonIdx === null
      ? null
      : {
          rpm: simState.rpm,
          throttle: driveSim.throttle,
          gear: driveSim.gear,
          speedKmh: Math.abs(driveSim.v * 3.6),
          clutchMode: currentCalc.mode,
          turn: simState.turn,
          launchesSinceStart: driveSim.monitor.launches - lessonBaseRef.current.launches,
          rangeChangesSinceStart: driveSim.monitor.rangeChanges - lessonBaseRef.current.rangeChanges,
          csBrakeUsesSinceStart: lessonFlagsRef.current.csBrake ? 1 : 0,
          dragOnlyShiftSinceStart: lessonFlagsRef.current.dragSync,
          serviceBrakeUsedSinceStart: lessonFlagsRef.current.serviceBrake,
          auxBrakeUsedSinceStart: lessonFlagsRef.current.auxBrake,
          hillStartGears: driveSim.monitor.events
            .filter((e) => e.id > lessonBaseRef.current.lastEventId && e.kind === 'launch' && e.massT >= 39 && e.gradePct >= 4)
            .map((e) => Number(e.label.slice(-1)))
        };

  const courseOpen = learnTab === 'course' && !!courseId;
  const courseTelemetry: CourseTelemetry = {
    rpm: simState.rpm,
    torque: currentCalc.torque,
    power: currentCalc.power,
    gear: mode === 'drive' ? driveSim.gear : simState.gear,
    ratio: currentCalc.ratio,
    speed: currentCalc.speed,
    slip: currentCalc.delta,
    clamp: currentCalc.clamp,
    wheelTorque: currentCalc.wheelTorque,
    input: currentCalc.input,
    output: currentCalc.output,
    engineBrake: driveSim.engineBrakeStage,
    retarder: driveSim.retarderStage,
    auxBrakeKw: driveSim.sinkPower.engineBrake + driveSim.sinkPower.retarder
  };

  // Text status strings
  const flowStatus =
    shiftJobRef.current
      ? `${PHASES[shiftJobRef.current.phase][0]} · gear change`
      : mode === 'drive'
      ? `${driveSim.job ? `${DRIVE_PHASES[driveSim.job.phase][0]} · ` : `${currentCalc.mode} · `}${
          Math.abs(driveSim.tc) < 1 ? 'Torque interrupted' : driveSim.tc < 0 ? 'Wheels drive engine' : 'Engine drives wheels'
        }`
      : currentCalc.mode === 'Open'
      ? 'Clutch open · no transmitted torque'
      : simState.gear === 0
      ? 'Neutral · no driven-wheel torque'
      : currentCalc.mode === 'Slipping'
      ? 'Clutch slipping · torque transfer + heat'
      : simState.brake
      ? 'Energy flows from wheels to engine'
      : 'Clutch locked · torque flows to wheels';

  const gearStatus =
    simState.gear === 0
      ? 'N · neutral'
      : (simState.gear < 0 ? `Reverse ${-simState.gear}` : `Gear ${simState.gear}`) +
        ` · ${Math.abs(currentCalc.ratio).toFixed(3)} : 1`;

  const torqueDesc = mode === 'drive' ? (driveSim.topTorqueActive ? 'Top Torque boost (+200 Nm) active' : 'Net engine torque · includes speed control') : 'Requested torque · illustrative curve';
  const speedDesc =
    mode === 'drive'
      ? driveSim.ecoRollActive
        ? 'EcoRoll coasting · uncoupled neutral rolling under gravity'
        : 'Solved road speed · mass, gradient and brakes'
      : shiftJobRef.current
      ? 'Output speed held during shift'
      : currentCalc.mode === 'Open' || simState.gear === 0
      ? 'Bench holds disconnected shaft speed'
      : 'Kinematic · no speed limiter';

  const mechanismExplain =
    mode === 'drive'
      ? driveSim.ecoRollActive
        ? 'Predictive Powertrain Control (PPC) EcoRoll has disengaged the clutch and idled the engine at 600 RPM. Kinetic energy maintains momentum on the downhill gradient with zero drivetrain drag.'
        : 'Pedal demand sets available engine torque; the clutch transfers it to the selected ratio. Wheel force minus road load and service braking changes vehicle speed. During a shift the truck coasts; it does not stop when engine torque is interrupted.'
      : shiftJobRef.current
      ? 'During the sequence, output speed is imposed by the test bench. The next ratio determines the required input RPM. Torque is interrupted while neutral and gear selection are demonstrated.'
      : currentCalc.mode === 'Slipping'
      ? 'Flywheel speed and gearbox input speed differ. Use the clutch lab to inspect transmitted torque and the power converted into friction heat. Wheel torque uses transmitted clutch torque, not requested engine torque.'
      : currentCalc.mode === 'Open' || simState.gear === 0
      ? 'The disconnected shaft speed is held by an external test bench in this demonstration. Zero clutch torque does not require zero vehicle or gearbox speed; coasting and inertia are not predicted.'
      : simState.brake
      ? 'The engine absorbs energy from the wheels. Negative torque does not reverse forward wheel rotation. A bench or downhill energy source would sustain this operating point.'
      : 'Gear ratio changes speed and torque. These speeds assume the chosen tyre radius and final drive. Use the shift buttons to see speed matching and torque interruption rather than an instantaneous operating-point change.';

  return (
    <>
      <Header />
      <TopNav currentView={view} onSelectView={handleSelectView} />
      <main>
        <ModeBar
          mode={mode}
          onSetMode={handleSetMode}
          onOpenResearch={() => researchRef.current?.open()}
        />

        <div className="learn-switch" role="tablist" aria-label="Learning mode">
          <button role="tab" aria-selected={learnTab === 'course'} onClick={() => setLearnTab('course')}>
            Engine to wheels · course
          </button>
          <button role="tab" aria-selected={learnTab === 'experiments'} onClick={() => setLearnTab('experiments')}>
            Guided experiments
          </button>
        </div>

        {learnTab === 'course' ? (
          !courseId && <CoursePanel
            activeId={courseId}
            telemetry={courseTelemetry}
            onOpen={openCourseLesson}
            onAction={(a) => runCourseAction(a)}
            onExit={exitCourse}
            onCopyLink={copyShareUrl}
          />
        ) : (
          <LessonPanel
            activeIdx={lessonIdx}
            ctx={lessonCtx}
            onStart={startLesson}
            onExit={exitLesson}
            onCopyLink={copyShareUrl}
          />
        )}

        <SoundBar
          audioEnabled={audioEnabled}
          audioVolume={audioVolume}
          audioStatus={audioStatus}
          onToggleAudio={handleToggleAudio}
          onChangeVolume={handleChangeVolume}
        />

        <div className={`workspace${courseOpen ? ' course-mode' : ''}`} ref={workspaceRef}>
          <DriverControls
            mode={mode}
            view={view}
            running={simState.running}
            onTogglePlay={() => setSimState((prev) => ({ ...prev, running: !prev.running }))}
            onReset={handleReset}
            // Drive controls
            driveScenario={driveScenario}
            onSelectDriveScenario={handleSelectDriveScenario}
            driveRange={driveRange}
            onSetDriveRange={(r) => {
              driveSim.setRange(r);
              setDriveRange(driveSim.range);
              applyDriveState();
            }}
            throttle={throttle}
            onSetThrottle={(t) => {
              if (driveSim.shunt) {
                driveSim.stopShunt();
                setBrake(0);
              }
              setThrottle(t);
              driveSim.throttle = t;
              applyDriveState();
            }}
            brake={brake}
            onSetBrake={(b) => {
              if (driveSim.shunt) {
                driveSim.stopShunt();
                setThrottle(0);
              }
              setBrake(b);
              driveSim.brake = b;
              applyDriveState();
            }}
            engineBrakeStage={engineBrakeStage}
            onSetEngineBrakeStage={(stg) => {
              setEngineBrakeStage(stg);
              driveSim.engineBrakeStage = stg;
              applyDriveState();
            }}
            retarderStage={retarderStage}
            onSetRetarderStage={(stg) => {
              setRetarderStage(stg);
              driveSim.retarderStage = stg;
              applyDriveState();
            }}
            ecoRollEnabled={ecoRollEnabled}
            onSetEcoRollEnabled={(en) => {
              setEcoRollEnabled(en);
              driveSim.ecoRollEnabled = en;
              applyDriveState();
            }}
            driveProgram={driveProgram}
            onSetDriveProgram={(prog) => {
              setDriveProgram(prog);
              driveSim.driveProgram = prog;
              applyDriveState();
            }}
            skipShiftEnabled={skipShiftEnabled}
            onSetSkipShiftEnabled={(en) => {
              setSkipShiftEnabled(en);
              driveSim.skipShiftEnabled = en;
              applyDriveState();
            }}
            mass={mass}
            onSetMass={(m) => {
              setMass(m);
              driveSim.mass = m;
            }}
            grade={grade}
            onSetGrade={(g) => {
              setGrade(g);
              driveSim.grade = g;
            }}
            autoGear={autoGear}
            onSetAutoGear={(ag) => {
              setAutoGear(ag);
              driveSim.auto = ag;
            }}
            onShiftDrive={(delta) => {
              driveSim.shift(driveSim.gear + delta, 'Driver requested shift in teaching mode.');
              applyDriveState();
            }}
            simRate={simRate}
            onSetSimRate={(r) => {
              setSimRate(r);
              driveSim.rate = r;
            }}
            shiftStretch={shiftStretch}
            onSetShiftStretch={(s) => {
              setShiftStretch(s);
              driveSim.shiftStretch = s;
            }}
            isShifting={!!driveSim.job}
            speedLimit={speedLimit}
            onSetSpeedLimit={(lim) => {
              setSpeedLimit(lim);
              driveSim.speedLimit = lim;
              applyDriveState();
            }}
            // Converter controls
            converterPump={converterPump}
            onSetConverterPump={setConverterPump}
            converterRatio={converterRatio}
            onSetConverterRatio={setConverterRatio}
            converterLock={converterLock}
            onSetConverterLock={setConverterLock}
            onConverterStall={() => {
              setConverterRatio(0);
              setConverterLock(false);
            }}
            onConverterCouple={() => {
              setConverterRatio(95);
              setConverterLock(false);
            }}
            // Bench controls
            benchScenario={benchScenario}
            onSelectBenchScenario={handleSelectBenchScenario}
            benchRpm={simState.rpm}
            onSetBenchRpm={(r) => {
              shiftJobRef.current = null;
              clutchJobRef.current = null;
              setBenchScenario('custom');
              setSimState((prev) => ({ ...prev, rpm: r }));
            }}
            benchLoad={simState.load}
            onSetBenchLoad={(l) => {
              shiftJobRef.current = null;
              clutchJobRef.current = null;
              setBenchScenario('custom');
              setSimState((prev) => ({
                ...prev,
                load: l
              }));
            }}
            benchGear={simState.gear}
            onSetBenchGear={(g) => {
              shiftJobRef.current = null;
              clutchJobRef.current = null;
              setBenchScenario('custom');
              setSimState((prev) => ({
                ...prev,
                gear: g,
                clamp: 100,
                clutch: true,
                clutchMode: 'lock',
                inputRpm: prev.rpm,
                coastOutput: 0,
                torqueScale: 1
              }));
            }}
            benchClutch={simState.clutch}
            onSetBenchClutch={(c) => {
              if (c) handleEngageClutch();
              else handleReleaseClutch();
            }}
            benchBrake={simState.brake}
            onSetBenchBrake={(b) => {
              shiftJobRef.current = null;
              clutchJobRef.current = null;
              setBenchScenario('custom');
              setSimState((prev) => ({
                ...prev,
                brake: b,
                regen: false,
                clamp: 100,
                clutch: true,
                clutchMode: 'lock',
                inputRpm: prev.rpm,
                coastOutput: 0,
                torqueScale: 1
              }));
            }}
            benchDisabled={isBenchDisabled}
            // 3D settings
            simState={simState}
            onUpdateSimState={(updater) => setSimState((prev) => ({ ...prev, ...updater }))}
          />

          <Stage3D
            view={view}
            mode={mode}
            running={simState.running}
            calc={currentCalc}
            driveTime={driveSim.time}
            driveRate={driveSim.rate}
            driveAccel={driveSim.accel}
            driveGear={driveSim.gear}
            driveBrake={driveSim.brake}
            engineBrake={driveSim.engineBrakeStage > 0}
            engineBrakeStage={driveSim.engineBrakeStage}
            retarderStage={driveSim.retarderStage}
            driveThrottle={driveSim.throttle}
            driveJob={driveSim.job}
            driveAuto={driveSim.auto}
            driveProgram={driveSim.driveProgram}
            rpm={simState.rpm}
            converterRes={currentConverter}
            flowStatus={flowStatus}
            gearStatus={gearStatus}
            onZoomIn={() => sceneEngineRef.current && (sceneEngineRef.current.camera.zoom = Math.min(2.5, sceneEngineRef.current.camera.zoom * 1.15))}
            onZoomOut={() => sceneEngineRef.current && (sceneEngineRef.current.camera.zoom = Math.max(0.5, sceneEngineRef.current.camera.zoom / 1.15))}
            onHome={() => sceneEngineRef.current && sceneEngineRef.current.home(view)}
            onMountCanvases={handleMountCanvases}
          />

          {courseOpen ? (
            <CoursePanel
              compact
              activeId={courseId}
              telemetry={courseTelemetry}
              onOpen={openCourseLesson}
              onAction={(a) => runCourseAction(a)}
              onExit={exitCourse}
              onCopyLink={copyShareUrl}
            />
          ) : (
            <DetailPanel view={view} selectedStage={selectedStage} />
          )}
        </div>

        {/* Gear groups and power flow through the PowerShift 3 box */}
        {view !== 'converter' && (
          <GearboxSchematic
            mode={mode}
            gear={simState.gear}
            job={mode === 'drive' ? driveSim.job : benchShiftJob}
            clamp={currentCalc.clamp}
            clutchMode={currentCalc.mode}
            engineRpm={simState.rpm}
            inputRpm={currentCalc.input}
            outputRpm={currentCalc.output}
            transmitted={currentCalc.transmitted}
            retarderStage={mode === 'drive' ? driveSim.retarderStage : 0}
            ecoRollActive={mode === 'drive' && driveSim.ecoRollActive}
            counters={mode === 'drive' ? driveSim.counters : undefined}
            stepThrough={mode === 'drive' ? stepThrough : undefined}
            onSetStepThrough={setStepThroughMode}
            pausedAtPhase={mode === 'drive' && stepThrough && !simState.running && !!driveSim.job}
            onNextPhase={() => setSimState((prev) => ({ ...prev, running: true }))}
            sync={mode === 'drive' ? driveSim.job?.sync ?? null : null}
            syncTarget={mode === 'drive' && driveSim.job ? driveSim.target(driveSim.job.to) : undefined}
            lastSync={mode === 'drive' ? driveSim.lastSync : null}
            csBrakeEnabled={mode === 'drive' ? driveSim.csBrakeEnabled : undefined}
            onToggleCsBrake={
              mode === 'drive'
                ? (on: boolean) => {
                    driveSim.csBrakeEnabled = on;
                    setSimState((prev) => ({ ...prev }));
                  }
                : undefined
            }
          />
        )}

        {/* Clutch heat, wear drivers and duty profile (Drive Mode) */}
        {view !== 'converter' && mode === 'drive' && (
          <ClutchWearCard
            tempC={driveSim.monitor.tempC}
            peakTempC={driveSim.monitor.peakTempC}
            slipKw={driveSim.heat}
            live={driveSim.monitor.live}
            events={driveSim.monitor.events}
            duty={driveSim.monitor.summary()}
            launchGearOverride={driveSim.launchGearOverride}
            onSetLaunchGear={(g) => {
              driveSim.launchGearOverride = g;
              if (driveSim.v < 0.1 && driveSim.range === 'D' && !driveSim.job) driveSim.gear = driveSim.launchGear();
              applyDriveState();
            }}
            scenario={driveScenario}
            onScenario={handleSelectDriveScenario}
            onClear={() => {
              driveSim.monitor.clear();
              applyDriveState();
            }}
          />
        )}

        {/* Braking energy balance (Drive Mode) */}
        {view !== 'converter' && mode === 'drive' && (
          <BrakingEnergyCard
            power={driveSim.sinkPower}
            energy={driveSim.sinkEnergy}
            speedKmh={Math.abs(driveSim.v * 3.6)}
            engineBrakeStage={engineBrakeStage}
            retarderStage={retarderStage}
            serviceBrake={driveSim.brake}
            onEngineBrake={(stg) => {
              setEngineBrakeStage(stg);
              driveSim.engineBrakeStage = stg;
              applyDriveState();
            }}
            onRetarder={(stg) => {
              setRetarderStage(stg);
              driveSim.retarderStage = stg;
              applyDriveState();
            }}
            onScenario={handleSelectDriveScenario}
            onReset={() => {
              driveSim.resetEnergy();
              applyDriveState();
            }}
          />
        )}

        {/* Decision Panel (Drive Mode) */}
        {view !== 'converter' && mode === 'drive' && (
          <DecisionPanel
            job={driveSim.job}
            gear={driveSim.gear}
            clutchMode={currentCalc.mode}
            reason={driveSim.noticeUntil > driveSim.time ? driveSim.notice : driveSim.reason}
            downThreshold={driveSim.down}
            upThreshold={driveSim.up}
            targetSpeed={driveSim.job ? driveSim.target(driveSim.job.to) : driveSim.gear > 0 && driveSim.gear < 12 ? driveSim.target(driveSim.gear + 1) : null}
            clutchTorque={driveSim.tc}
            force={driveSim.force}
            road={driveSim.road}
            trace={driveSim.trace}
            events={driveSim.events}
            driveTime={driveSim.time}
            topTorqueActive={driveSim.topTorqueActive}
            ecoRollActive={driveSim.ecoRollActive}
            fuelL100km={currentCalc.fuelL100km}
            fuelLph={currentCalc.fuelLph}
            bsfc={currentCalc.bsfc}
            onInspectShift={() => {
              handleSelectView('transmission');
              setSimState((prev) => ({ ...prev, cutaway: true }));
            }}
            onExportCsv={handleExportCsv}
          />
        )}

        {/* Interactive OM 471 BSFC Fuel Map */}
        {view !== 'converter' && (
          <BsfcMap
            rpm={simState.rpm}
            torque={Math.max(0, currentCalc.torque)}
            bsfc={currentCalc.bsfc}
            fuelLph={currentCalc.fuelLph}
            fuelL100km={currentCalc.fuelL100km}
            topTorqueActive={driveSim.topTorqueActive}
          />
        )}

        {/* Clutch & Gearbox Lab */}
        {view !== 'converter' && (
          <ClutchLab
            mode={mode}
            calc={currentCalc}
            engineRpm={simState.rpm}
            clutchEnergy={simState.clutchEnergy}
            clamp={simState.clamp}
            onSetClamp={(cl) => {
              shiftJobRef.current = null;
              clutchJobRef.current = null;
              setSimState((prev) => ({
                ...prev,
                inputRpm: currentCalc.input,
                clutchMode: 'bench',
                clamp: cl,
                clutch: cl > 0,
                brake: false
              }));
              setLabMessage('Clamp controls capacity, not slip speed. Set gearbox input RPM separately to explore slip on this test bench.');
            }}
            inputRpm={simState.inputRpm}
            onSetInputRpm={(irpm) => {
              shiftJobRef.current = null;
              clutchJobRef.current = null;
              setSimState((prev) => ({
                ...prev,
                clutchMode: 'bench',
                inputRpm: irpm,
                brake: false
              }));
              setLabMessage('Bench-imposed shaft speed: slip is the difference between flywheel and disc RPM. Actual vehicle acceleration is not modelled.');
            }}
            onEngage={handleEngageClutch}
            onRelease={handleReleaseClutch}
            onSlipDemo={handleSlipDemo}
            shiftJob={benchShiftJob}
            driveJob={mode === 'drive' ? driveSim.job : null}
            clutchJob={clutchJobRef.current}
            onShiftDown={() => handleRequestShift(-1)}
            onShiftUp={() => handleRequestShift(1)}
            onShiftDemo={handleRunShiftDemo}
            onCancelShift={handleCancelShift}
            labMessage={
              mode === 'drive'
                ? `Driving mode: ${currentCalc.mode.toLowerCase()} clutch · ${Math.round(currentCalc.clamp)}% clamp command. Flywheel and input speed are solved with engine and vehicle inertia. ${
                    driveSim.job
                      ? DRIVE_PHASES[driveSim.job.phase][0]
                      : currentCalc.mode === 'Slipping'
                      ? 'Friction transfers torque while the two sides rotate at different speeds.'
                      : currentCalc.mode === 'Locked'
                      ? 'Static friction couples equal shaft speeds, with essentially zero slip heating.'
                      : 'The vehicle can continue rolling with the clutch open.'
                  }`
                : labMessage
            }
            gear={simState.gear}
            heatHistory={heatHistory}
            disabled={isBenchDisabled}
          />
        )}

        {/* Operating Point Metrics */}
        {view !== 'converter' && (
          <Metrics calc={currentCalc} torqueDesc={torqueDesc} speedDesc={speedDesc} />
        )}

        {/* Lower Cards: Exhaust and Mechanism */}
        {view !== 'converter' && (
          <div className="lower">
            <ExhaustCard
              temp={simState.temp}
              soot={simState.soot}
              regen={simState.regen}
              adblue={simState.adblue}
              onSelectStage={(stage) => {
                handleSelectView('exhaust');
                setSelectedStage(stage);
              }}
              onColdStart={() => setSimState((prev) => ({ ...prev, temp: 30, regen: false }))}
              onWarmSystem={() => setSimState((prev) => ({ ...prev, temp: 320 }))}
              onToggleRegen={() => {
                shiftJobRef.current = null;
                clutchJobRef.current = null;
                setSimState((prev) => {
                  const nextRegen = !prev.regen;
                  return {
                    ...prev,
                    regen: nextRegen,
                    brake: nextRegen ? false : prev.brake,
                    load: nextRegen ? 20 : prev.load,
                    rpm: nextRegen ? 1100 : prev.rpm,
                    gear: nextRegen ? 0 : prev.gear,
                    soot: nextRegen ? Math.max(prev.soot, 50) : prev.soot,
                    running: true,
                    view: nextRegen ? 'exhaust' : prev.view
                  };
                });
                handleSelectView('exhaust');
              }}
              onToggleAdBlue={(en) => setSimState((prev) => ({ ...prev, adblue: en }))}
            />

            <MechanismCard
              calc={currentCalc}
              mechanismExplain={mechanismExplain}
              engineAngle={anglesRef.current.angle}
            />
          </div>
        )}

        <GlossaryCard />

        {/* Complete Research Section */}
        <ResearchSection ref={researchRef} />

        <Footer />
      </main>
    </>
  );
};
