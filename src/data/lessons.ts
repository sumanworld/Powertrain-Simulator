// Guided "Learn" chapters. Each chapter sets up the simulator (view, scenario,
// truck settings) and offers one hands-on experiment with an automatic check.
// Facts follow the 963 transmission research and the app's reference data; the
// simulator itself is an educational model, not calibrated Mercedes software.

export interface LessonSetup {
  view: string;
  scenario?: string;
  launchGear?: 0 | 1 | 2;
  stepThrough?: boolean;
  shiftStretch?: number;
  turn?: number;
}

/** What a check can look at. Counters are relative to when the chapter was set up. */
export interface LessonContext {
  rpm: number;
  throttle: number;
  gear: number;
  speedKmh: number;
  clutchMode: string;
  turn: number;
  launchesSinceStart: number;
  rangeChangesSinceStart: number;
  csBrakeUsesSinceStart: number;
  /** An upshift was matched with the countershaft brake switched off. */
  dragOnlyShiftSinceStart: boolean;
  serviceBrakeUsedSinceStart: boolean;
  auxBrakeUsedSinceStart: boolean;
  /** Start events logged since the chapter began, as "gear@mass@grade". */
  hillStartGears: number[];
}

export interface Lesson {
  id: string;
  title: string;
  setup: LessonSetup;
  steps: string[];
  tryThis: string;
  hint: string;
  check: (c: LessonContext) => boolean;
  done: string;
}

export const LESSONS: Lesson[] = [
  {
    id: 'engine',
    title: 'Engine: pressure becomes torque',
    setup: { view: 'engine', scenario: 'launch' },
    steps: [
      'The OM 471 is a 12.8 litre inline-six diesel. Each cylinder runs intake, compression, power and exhaust over two crank turns; the strip under "What the numbers mean" shows which stroke each cylinder is on.',
      'Torque is highest, about 2,200 Nm, from roughly 1,000 to 1,300 rpm. Rated power, 330 kW, comes at 1,600 rpm. Above that, torque falls away.',
      'That flat torque plateau is why the gearbox needs 12 ratios: it keeps the engine in this narrow, efficient band while road speed goes from 0 to 90 km/h. The fuel map (BSFC) below shows the best efficiency in the same area.'
    ],
    tryThis: 'Get the engine into its peak-torque band, 1,000 to 1,300 rpm, with more than 60% accelerator.',
    hint: 'Use the accelerator slider or press W a few times, then watch the tachometer.',
    check: (c) => c.rpm >= 1000 && c.rpm <= 1300 && c.throttle > 0.6,
    done: 'You are on the torque plateau: maximum pull for the least engine speed.'
  },
  {
    id: 'clutch',
    title: 'Clutch: slip, then lock',
    setup: { view: 'clutch', scenario: 'ready' },
    steps: [
      'A single dry clutch sits between the flywheel (engine side, cyan) and the gearbox input shaft (amber). There is no clutch pedal: an air-powered actuator moves the release bearing.',
      'When the truck starts off, the two sides turn at different speeds. Friction still passes torque across, but the speed difference times the torque becomes heat. This is "slipping".',
      'Once the speeds match, the clutch "locks": the same torque passes with no heat. Watch the clutch state badge and the RPM trace in the clutch lab.'
    ],
    tryThis: 'Start from rest and watch the clutch go from Slipping to Locked.',
    hint: 'Raise the accelerator above about 30%. The clutch closes automatically.',
    check: (c) => c.launchesSinceStart >= 1 && c.clutchMode === 'Locked',
    done: 'Locked: flywheel and input shaft now turn together, so slip heat has stopped.'
  },
  {
    id: 'groups',
    title: 'Splitter × main box × range = 12 gears',
    setup: { view: 'transmission', scenario: 'launch' },
    steps: [
      'The G 211-12 is three gearboxes in a row. The splitter at the front has 2 ratios, the main box has 3 (plus reverse) and the range planetary at the back has 2. 2 × 3 × 2 = 12 forward gears.',
      'In the "Gear groups and power flow" card, the green line shows the torque path through the engaged step of each group. The gear grid shows how each gear is built.',
      'Gears 1 to 6 use the range group in low (×4.40); gears 7 to 12 use it in high (direct, ×1.00). So between 6 and 7, all three groups change at once.'
    ],
    tryThis: 'Drive until the truck changes into gear 7 or higher, and watch the range group switch from Low to High.',
    hint: 'Keep the accelerator around 60 to 70%. On a flat road this takes about half a minute.',
    check: (c) => c.rangeChangesSinceStart >= 1,
    done: 'Range change seen: splitter, main box and range group all moved in one shift.'
  },
  {
    id: 'shift',
    title: 'A gear change in slow motion',
    setup: { view: 'transmission', scenario: 'launch', stepThrough: true, shiftStretch: 3 },
    steps: [
      'Every automated shift follows 7 phases: unload torque, open the clutch, pull the moving groups to neutral, match speeds, slide the collar in, close the clutch, restore torque.',
      'The main box has no synchronisers, so the control unit has to match speeds itself. On an upshift the input shaft is too fast, so a countershaft brake slows it. On a downshift the engine speeds it up.',
      '"Pause at each shift phase" is switched on for this chapter. The simulation stops at every phase; press "Next phase" to continue and read what changed.'
    ],
    tryThis: 'Step through an upshift until you reach the phase where the countershaft brake is ON.',
    hint: 'Accelerate until the first upshift starts, then press "Next phase" in the gear groups card.',
    check: (c) => c.csBrakeUsesSinceStart >= 1,
    done: 'That was the countershaft brake pulling the input shaft down to the new gear’s speed.'
  },
  {
    id: 'countershaft',
    title: 'The countershaft and its brake',
    setup: { view: 'transmission', scenario: 'hill' },
    steps: [
      'The input shaft drives the countershaft through the splitter gears. The countershaft carries the gears that mesh with the main-box gears, and a sliding collar picks which one drives the main shaft.',
      'In neutral the clutch disc, input shaft and countershaft spin free. On an upshift they are too fast for the new gear, so the countershaft brake slows them to output speed × new ratio and lets go just before the collar slides in.',
      'Watch "Countershaft and speed matching" in the gear groups card: the dot on the gauge must reach the green band before the gear can engage. A 40 t truck on a 5% hill loses speed every moment it has no drive.'
    ],
    tryThis: 'Untick "Countershaft brake working", then drive up the hill and compare how long the upshifts take.',
    hint: 'Untick the box in the gear groups card, press the accelerator and wait for an upshift. Watch the timer next to the gauge.',
    check: (c) => c.dragOnlyShiftSinceStart,
    done: 'Without the brake only oil and bearing drag slow the shafts. Matching takes seconds instead of a fraction of one, and on this hill the truck slows faster than the shafts do: the upshift fails, the control unit re-selects a lower gear, and the truck may stop and start again.'
  },
  {
    id: 'axle',
    title: 'Final drive and differential',
    setup: { view: 'drivetrain', scenario: 'kickdown', turn: 0 },
    steps: [
      'The propeller shaft carries the gearbox output to the rear axle. The final drive (2.611 : 1 here) reduces speed once more and turns the drive through 90°.',
      'An open differential lets the two rear wheels turn at different speeds in a corner while sharing the torque.',
      'Wheel torque = clutch torque × gear ratio × final drive × efficiency. Compare the torque figures in the gear groups card with the wheel torque in the metrics.'
    ],
    tryThis: 'Move the "Differential speed split" slider and watch left and right wheel speeds separate.',
    hint: 'The slider is in the left control panel, under the 3D settings.',
    check: (c) => Math.abs(c.turn) >= 10,
    done: 'The outside wheel speeds up and the inside slows down; their average stays the same.'
  },
  {
    id: 'braking',
    title: 'Braking without wearing the brakes',
    setup: { view: 'drivetrain', scenario: 'braking' },
    steps: [
      'Heavy trucks slow down mainly with wear-free brakes. The engine brake (up to three stages) makes the engine absorb energy through the driveline.',
      'The optional secondary retarder sits on the gearbox output. A rotor churns oil against a stator and turns motion into heat, which goes to the engine cooling system. It has no friction parts.',
      'Watch the power-flow line turn amber: energy now flows from the wheels back into the driveline. The "Where the braking energy goes" card shows how much each brake absorbs and what share avoided friction-brake wear.'
    ],
    tryThis: 'Slow from 80 km/h to below 50 km/h using only the engine brake and the retarder, without the service brake.',
    hint: 'Press B for engine brake stages and R for retarder stages. Keep the brake pedal at 0.',
    check: (c) => c.speedKmh < 50 && c.auxBrakeUsedSinceStart && !c.serviceBrakeUsedSinceStart,
    done: 'Done without touching the service brakes: their linings did no work.'
  },
  {
    id: 'wear',
    title: 'What really wears the clutch',
    setup: { view: 'clutch', scenario: 'hill', launchGear: 1 },
    steps: [
      'The research shows the clutch, not the gearbox, is usually what decides the repair bill, and heat from slip is what wears it.',
      'A gear change adds almost no heat because speeds are matched first. Starting off is different: a heavier truck, an uphill start or a higher start gear means more slip for longer.',
      'The "Clutch heat and what drives wear" card logs every start and shift. Compare the bars.'
    ],
    tryThis: 'Do the 40 t, 5% hill start once in 1st gear and once in 2nd. Which one puts more heat into the clutch?',
    hint: 'This chapter starts in 1st. Then choose "Force 2nd gear" under Start gear and click "40 t · 5% hill".',
    check: (c) => c.hillStartGears.includes(1) && c.hillStartGears.includes(2),
    done: 'The 2nd-gear start needs roughly twice the slip energy. That is why the automatic picks 1st when heavy or uphill.'
  }
];
