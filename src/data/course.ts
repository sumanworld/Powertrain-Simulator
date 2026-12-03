// "Engine to wheels" course: a chaptered walk through the Actros / OM 471 / G 211-12 powertrain.
// Every lesson drives the live simulator: it picks the 3D view and scenario, points at the parts it
// talks about, and steps through what to watch. Facts follow the app's reference data (info.ts,
// physics.ts) and the 963 transmission research; the simulator is an educational model, not
// calibrated Mercedes-Benz software, and part geometry is illustrative.

/** Something a lesson step can do to the simulator. All fields optional. */
export interface CourseAction {
  view?: string;
  scenario?: string;
  throttle?: number;
  brake?: number;
  engineBrake?: number;
  retarder?: number;
  stepThrough?: boolean;
  turn?: number;
  explode?: number;
  /** Label of a 3D part to point at (must match a label in the 3D scene). */
  spot?: string;
}

export interface KeyPart {
  /** Must match the 3D label text so the camera can find and highlight it. */
  label: string;
  view: string;
  role: string;
}

export interface CourseStep {
  title: string;
  text: string;
  action?: CourseAction;
}

export type TelemetryKey =
  | 'rpm'
  | 'torque'
  | 'power'
  | 'gear'
  | 'ratio'
  | 'speed'
  | 'slip'
  | 'clamp'
  | 'wheelTorque'
  | 'input'
  | 'output'
  | 'auxBrake';

export interface CourseLesson {
  id: string;
  title: string;
  /** One-line promise shown in the index. */
  teaser: string;
  setup: CourseAction;
  overview: string[];
  parts: KeyPart[];
  steps: CourseStep[];
  tryIt: { task: string; controls: string };
  telemetry: TelemetryKey[];
}

export interface CourseChapter {
  id: string;
  title: string;
  lessons: CourseLesson[];
}

export const COURSE: CourseChapter[] = [
  {
    id: 'path',
    title: 'The power path',
    lessons: [
      {
        id: 'big-picture',
        title: 'From diesel to drive wheels',
        teaser: 'The whole chain in one look: engine, clutch, gearbox, shaft, axle.',
        setup: { view: 'overview', scenario: 'launch' },
        overview: [
          'A tractor unit has one job: turn the chemical energy in diesel into a push at the rear tyres strong enough to move up to 40 t. The chain that does it has five links, and each one changes the rotation in a different way.',
          'The engine makes torque at the crankshaft. The clutch connects or disconnects it. The gearbox trades speed for torque in 12 steps. The propeller shaft carries the rotation back. The rear axle turns it through 90°, reduces it once more and splits it between the two wheels.'
        ],
        parts: [
          { label: 'OM 471 · inline-six', view: 'engine', role: '12.8 L six-cylinder diesel; the torque source.' },
          { label: 'Dry clutch · engine ↔ gearbox', view: 'clutch', role: 'Connects the engine to the gearbox, or lets them turn at different speeds.' },
          { label: 'G 211-12 · PowerShift 3', view: 'transmission', role: '12-speed automated manual gearbox.' },
          { label: 'Propeller shaft + U-joints', view: 'drivetrain', role: 'Carries rotation from the gearbox to the axle.' },
          { label: 'Rear axle · final drive', view: 'drivetrain', role: 'Turns the drive 90°, reduces speed 2.611 : 1, splits it left and right.' }
        ],
        steps: [
          { title: 'Start at the engine', text: 'Combustion pushes six pistons; the crankshaft turns that into torque. Watch the engine speed and torque in the readouts below.', action: { view: 'overview', spot: 'OM 471 · inline-six' } },
          { title: 'Through the clutch', text: 'At a standstill the clutch slips to let the truck start; once the speeds match it locks and passes all the torque.', action: { spot: 'Dry clutch · engine ↔ gearbox' } },
          { title: 'Multiplied in the gearbox', text: 'In first gear the gearbox multiplies torque by 14.93 and divides speed by the same number. In 12th it passes both straight through.', action: { spot: 'G 211-12 · PowerShift 3' } },
          { title: 'Back to the wheels', text: 'The propeller shaft spins at gearbox output speed. The axle reduces it 2.611 times again, so the wheel torque is engine torque × gear ratio × 2.611, minus losses.', action: { spot: 'Rear axle · final drive' } }
        ],
        tryIt: {
          task: 'Watch the gear number and the wheel torque while the truck accelerates. Wheel torque drops at every upshift even though engine torque stays high.',
          controls: 'Accelerator in the controls panel; gear and wheel torque in the readouts.'
        },
        telemetry: ['rpm', 'torque', 'gear', 'ratio', 'wheelTorque', 'speed']
      }
    ]
  },
  {
    id: 'engine',
    title: 'The engine',
    lessons: [
      {
        id: 'six-cylinders',
        title: 'Six cylinders, one crankshaft',
        teaser: 'How four strokes in six cylinders become smooth rotation.',
        setup: { view: 'engine', scenario: 'ready' },
        overview: [
          'Each cylinder runs four strokes: intake, compression, power, exhaust. A diesel has no spark plug: compressing the air makes it hot enough to ignite the fuel when it is injected.',
          'Six cylinders in a line fire one after another, so a power stroke starts every 120° of crankshaft rotation. That overlap, plus the flywheel, is why the output feels smooth.'
        ],
        parts: [
          { label: 'Crankshaft + rods', view: 'engine', role: 'Connecting rods turn the up-and-down piston motion into rotation.' },
          { label: 'OM 471 · inline-six', view: 'engine', role: 'Two overhead camshafts open the intake and exhaust valves.' },
          { label: 'Flywheel · engine speed', view: 'clutch', role: 'Heavy disc on the crankshaft that smooths the pulses and carries the clutch.' }
        ],
        steps: [
          { title: 'Find the crankshaft', text: 'The pistons drive the connecting rods, which turn the crankshaft at the bottom of the engine.', action: { view: 'engine', spot: 'Crankshaft + rods' } },
          { title: 'Slow it down', text: 'Set the engine animation to 1/100 in the controls panel to watch the valves: intake opens on the intake stroke, exhaust on the exhaust stroke, both stay shut for compression and power.', action: { spot: 'OM 471 · inline-six' } },
          { title: 'Add load', text: 'Press the accelerator. More fuel per stroke means more pressure on the pistons, so more torque at the crankshaft.', action: { throttle: 0.6 } }
        ],
        tryIt: { task: 'Watch the engine torque readout rise as you press the accelerator from standstill.', controls: 'Accelerator slider; animation speed selector for the valves.' },
        telemetry: ['rpm', 'torque', 'power']
      },
      {
        id: 'air-in',
        title: 'Air in: turbocharger and cooling',
        teaser: 'Why the engine breathes through a turbine, a compressor and a cooler.',
        setup: { view: 'engine', scenario: 'ready' },
        overview: [
          'More air lets the engine burn more fuel cleanly. The turbocharger uses exhaust energy that would otherwise be wasted: exhaust spins a turbine, which drives a compressor on the same shaft.',
          'Compressing air heats it, and hot air is thin, so the charge-air cooler at the front of the truck cools it before it enters the cylinders. Cooled exhaust gas recirculation (EGR) returns a little exhaust to the intake to lower combustion temperature and NOₓ.'
        ],
        parts: [
          { label: 'Turbocharger', view: 'engine', role: 'Exhaust turbine and intake compressor on one shaft.' },
          { label: 'Charge-air cooler', view: 'engine', role: 'Cools the compressed intake air.' },
          { label: 'Cooled EGR', view: 'engine', role: 'Returns cooled exhaust to the intake to reduce NOₓ.' }
        ],
        steps: [
          { title: 'Turbine side', text: 'Hot exhaust leaves the cylinders and drives the turbine wheel before it goes to the cleaning system.', action: { view: 'engine', spot: 'Turbocharger' } },
          { title: 'Cooler', text: 'Compressed air takes a detour through the cooler at the front so more of it fits into each cylinder.', action: { spot: 'Charge-air cooler' } },
          { title: 'EGR', text: 'A metered share of cooled exhaust goes back into the intake. It slows combustion slightly and cuts NOₓ formation.', action: { spot: 'Cooled EGR' } }
        ],
        tryIt: { task: 'Switch to the Exhaust view and follow the gas after the turbine into the cleaning box.', controls: 'View buttons at the top of the page.' },
        telemetry: ['rpm', 'torque', 'power']
      },
      {
        id: 'torque-curve',
        title: 'The torque curve and the sweet spot',
        teaser: '2,200 Nm from 1,000 rpm, and why trucks cruise low.',
        setup: { view: 'engine', scenario: 'launch' },
        overview: [
          'The OM 471 in the reference makes its full 2,200 Nm from about 1,000 to 1,300 rpm and its 330 kW peak power at 1,600 rpm. Above that, torque falls away.',
          'Fuel use per kWh is lowest in a band around 1,000 to 1,250 rpm at high load. The gearbox and its shift strategy exist largely to keep the engine there, which is why 12th gear at 85 km/h puts the engine at only about 1,170 rpm in this model.'
        ],
        parts: [{ label: 'OM 471 · inline-six', view: 'engine', role: 'Torque peaks low and stays flat; power peaks at 1,600 rpm.' }],
        steps: [
          { title: 'Pull away', text: 'The truck launches in a low gear. Watch the engine speed climb to the upshift point and fall back after each shift.', action: { scenario: 'launch', throttle: 0.8 } },
          { title: 'Read the fuel map', text: 'The fuel-map card further down the page plots the live operating point on the BSFC map. Notice how the shifts keep it near the low-consumption island.' }
        ],
        tryIt: { task: 'Compare the Eco and Power programs: Eco upshifts earlier and keeps the rpm lower.', controls: 'Drive program selector in the controls panel.' },
        telemetry: ['rpm', 'torque', 'power', 'gear']
      },
      {
        id: 'exhaust-clean',
        title: 'Exhaust out: Euro VI cleaning',
        teaser: 'Oxidation catalyst, particulate filter, AdBlue and SCR.',
        setup: { view: 'exhaust' },
        overview: [
          'After the turbine, exhaust passes through a single box with several stages. The oxidation catalyst (DOC) burns off carbon monoxide and hydrocarbons. The particulate filter (DPF) traps soot.',
          'AdBlue, a urea solution, is sprayed in and turns into ammonia in the heat. In the SCR catalyst the ammonia reacts with NOₓ to form nitrogen and water; a final slip catalyst removes leftover ammonia. All of it needs heat to work.'
        ],
        parts: [
          { label: 'Euro VI · one-box system', view: 'exhaust', role: 'DOC, DPF, AdBlue mixing, SCR and slip catalyst in one housing.' },
          { label: 'AdBlue reservoir', view: 'exhaust', role: 'Tank for the urea solution that feeds the SCR.' },
          { label: 'Δp sensor · DPF', view: 'exhaust', role: 'Pressure drop across the filter shows how much soot it holds.' }
        ],
        steps: [
          { title: 'The box', text: 'Every stage sits in one housing behind the cab. The cutaway shows them in order of flow.', action: { view: 'exhaust', spot: 'Euro VI · one-box system' } },
          { title: 'Soot load', text: 'Pressure tubes across the filter measure the pressure drop. When it rises, the control unit plans a regeneration.', action: { spot: 'Δp sensor · DPF' } },
          { title: 'AdBlue', text: 'Dosing depends on exhaust temperature. Cold catalysts convert much less, which is why short cold trips are hardest on NOₓ.', action: { spot: 'AdBlue reservoir' } }
        ],
        tryIt: { task: 'Run the "DPF regeneration demo" and the "Cold aftertreatment" cases in the exhaust card and compare them.', controls: 'Exhaust operating case selector.' },
        telemetry: ['rpm', 'power']
      }
    ]
  },
  {
    id: 'clutch',
    title: 'The clutch',
    lessons: [
      {
        id: 'clutch-layers',
        title: 'Inside the dry clutch',
        teaser: 'Flywheel, disc, pressure plate, spring and release bearing.',
        setup: { view: 'clutch', scenario: 'ready', explode: 55 },
        overview: [
          'The engine side of the clutch is the flywheel and the pressure plate. The gearbox side is the friction disc, splined to the gearbox input shaft.',
          'A diaphragm spring clamps the disc between flywheel and pressure plate. To open the clutch, an air-powered actuator pushes the release bearing against the spring. There is no clutch pedal: the control unit does it.'
        ],
        parts: [
          { label: 'Flywheel · engine speed', view: 'clutch', role: 'Turns with the crankshaft.' },
          { label: 'Friction disc · input speed', view: 'clutch', role: 'Turns with the gearbox input shaft.' },
          { label: 'Pressure plate', view: 'clutch', role: 'Clamps the disc against the flywheel.' },
          { label: 'Diaphragm spring', view: 'clutch', role: 'Provides the clamp force.' },
          { label: 'Release bearing + actuator', view: 'clutch', role: 'Air-powered; pushes the spring to open the clutch.' }
        ],
        steps: [
          { title: 'Explode it', text: 'The layers are pulled apart so you can see each part. Cyan parts turn at engine speed, amber parts at gearbox input speed.', action: { view: 'clutch', explode: 55, spot: 'Friction disc · input speed' } },
          { title: 'The clamp', text: 'The diaphragm spring presses the pressure plate onto the disc. All the torque passes through friction at the two faces of the disc.', action: { spot: 'Diaphragm spring' } },
          { title: 'Opening', text: 'The actuator pushes the release bearing, the spring lets go, and the disc can turn at its own speed.', action: { spot: 'Release bearing + actuator' } }
        ],
        tryIt: { task: 'Close the explode slider and press the accelerator: watch the clamp readout go from 0% to 100%.', controls: 'Explode slider and accelerator.' },
        telemetry: ['rpm', 'input', 'slip', 'clamp']
      },
      {
        id: 'launch',
        title: 'Starting off: slip, then lock',
        teaser: 'Why the clutch has to slip, and where the heat goes.',
        setup: { view: 'clutch', scenario: 'flat40' },
        overview: [
          'At a standstill the gearbox input shaft is stopped while the engine idles. The clutch closes gradually and slips: torque passes across while the two sides turn at different speeds.',
          'Slip power is torque × slip speed, and all of it becomes heat in the clutch. Once the speeds meet, the clutch locks and the heat stops. A heavy truck on a hill slips longer and hotter, which is why the start gear matters.'
        ],
        parts: [
          { label: 'Friction disc · input speed', view: 'clutch', role: 'The surface that absorbs the slip heat.' },
          { label: 'Flywheel · engine speed', view: 'clutch', role: 'The other friction face.' }
        ],
        steps: [
          { title: 'Pull away', text: 'Press the accelerator. Watch the slip readout fall to zero as the clutch locks.', action: { throttle: 0.7 } },
          { title: 'Read the heat', text: 'The clutch heat card below the 3D view logs each start: energy, peak temperature and duration.' }
        ],
        tryIt: { task: 'Try the "40 t · 5% hill start" scenario and compare the clutch energy with this flat start.', controls: 'Scenario selector; clutch heat card.' },
        telemetry: ['rpm', 'input', 'slip', 'clamp', 'gear']
      }
    ]
  },
  {
    id: 'gearbox',
    title: 'The G 211-12 gearbox',
    lessons: [
      {
        id: 'twelve-gears',
        title: '12 gears from 3 groups',
        teaser: 'Splitter × main box × range group = 2 × 3 × 2.',
        setup: { view: 'transmission', scenario: 'launch' },
        overview: [
          'There are not 12 separate gear pairs. Three groups sit in series and their ratios multiply: a front splitter (low 1.279 or direct), a main box (2.653, 1.604 or direct) and a rear planetary range group (4.40 or direct).',
          'Gear 1 is 1.279 × 2.653 × 4.40 = 14.93. Gear 12 has every group direct: 1.00. The gear groups card below the 3D view draws the power path through each group live.'
        ],
        parts: [
          { label: 'Splitter', view: 'transmission', role: 'Front group: splits each main gear into a low and a high step.' },
          { label: 'Main section', view: 'transmission', role: 'Three forward ratios plus reverse, selected by sliding dog collars.' },
          { label: 'Range section', view: 'transmission', role: 'Rear planetary: low for gears 1 to 6, direct for 7 to 12.' }
        ],
        steps: [
          { title: 'Splitter', text: 'The smallest step. Alternate gears (1→2, 3→4 …) only move the splitter.', action: { view: 'transmission', spot: 'Splitter' } },
          { title: 'Main box', text: 'Every second shift also moves the main box. Its collars have no synchronisers.', action: { spot: 'Main section' } },
          { title: 'Range group', text: 'The 6 → 7 shift flips the range group from low to direct, and the splitter and main box go back to their lowest ratios at the same time.', action: { spot: 'Range section', throttle: 0.85 } }
        ],
        tryIt: { task: 'Accelerate until the 6 → 7 range change and watch all three groups move in the gear groups card.', controls: 'Accelerator; gear groups card.' },
        telemetry: ['gear', 'ratio', 'rpm', 'output', 'speed']
      },
      {
        id: 'countershaft',
        title: 'The countershaft and its brake',
        teaser: 'The shaft that carries the main-box gears, and why it has a brake.',
        setup: { view: 'transmission', scenario: 'hill' },
        overview: [
          'The input shaft drives the countershaft through the splitter gears. The countershaft carries a row of gears that mesh with the main-box gears; a sliding collar picks which one drives the main shaft.',
          'With no synchronisers, the collar can only slide in when both sides turn at nearly the same speed. On an upshift the input side is too fast, so a small brake on the countershaft slows it to the new gear’s speed and lets go just before the collar engages.'
        ],
        parts: [
          { label: 'Countershaft', view: 'transmission', role: 'Driven by the input through the splitter; carries the main-box drive gears.' },
          { label: 'Countershaft brake', view: 'transmission', role: 'Lights up while it slows the countershaft on an upshift.' },
          { label: 'Main section', view: 'transmission', role: 'Where the dog collar waits for matched speeds.' }
        ],
        steps: [
          { title: 'Find the countershaft', text: 'It runs below the main shaft. All of its gears turn together, at input speed divided by the splitter ratio.', action: { view: 'transmission', spot: 'Countershaft' } },
          { title: 'Watch the brake', text: 'Accelerate up the hill. At each upshift the brake glows for a fraction of a second while the gap gauge in the gear groups card swings to the green band.', action: { spot: 'Countershaft brake', throttle: 0.85 } },
          { title: 'Turn it off', text: 'Untick "Countershaft brake working" in the gear groups card. Now only oil and bearing drag slow the shafts, and on this hill the truck slows faster than they do.' }
        ],
        tryIt: { task: 'Compare the speed-match time with and without the countershaft brake.', controls: '"Countershaft brake working" switch and gap gauge in the gear groups card.' },
        telemetry: ['gear', 'input', 'rpm', 'speed']
      },
      {
        id: 'seven-phases',
        title: 'A shift in seven phases',
        teaser: 'Unload, open, neutral, match, select, close, restore.',
        setup: { view: 'transmission', scenario: 'launch', stepThrough: true },
        overview: [
          'An automated shift is a sequence the control unit runs in well under a second: reduce engine torque, open the clutch, pull the moving groups to neutral, match speeds, slide the collar in, close the clutch, bring the torque back.',
          'During the middle phases nothing drives the wheels, so the truck coasts. Short, well-matched shifts keep that gap small, which matters most when climbing.'
        ],
        parts: [
          { label: 'Automated dry clutch', view: 'transmission', role: 'Opened and closed by air for every shift.' },
          { label: 'Main section', view: 'transmission', role: 'Collars move by air cylinders in the gearshift module.' }
        ],
        steps: [
          { title: 'Pause at each phase', text: '"Pause at each shift phase" is on. Press the accelerator; the simulation stops at every phase change. Press "Next phase" in the gear groups card to continue.', action: { stepThrough: true, throttle: 0.7 } },
          { title: 'Read the timeline', text: 'The shift timeline further down the page shows the phase you are in and how long each takes. "Match speeds" is the only phase whose length depends on the truck.' }
        ],
        tryIt: { task: 'Step through one full upshift and name the phase where no torque reaches the wheels.', controls: '"Next phase" button in the gear groups card.' },
        telemetry: ['gear', 'rpm', 'input', 'clamp', 'wheelTorque']
      }
    ]
  },
  {
    id: 'braking',
    title: 'Braking without wear',
    lessons: [
      {
        id: 'engine-brake',
        title: 'The engine as a brake',
        teaser: 'Up to 340 kW absorbed by the engine itself.',
        setup: { view: 'overview', scenario: 'braking' },
        overview: [
          'With the fuel cut, the wheels drive the engine through the gearbox. A high-performance engine brake makes the engine absorb far more than its normal drag, up to 340 kW in the reference, in three stages.',
          'It works best at high engine speed, so the gearbox often downshifts while braking to keep the rpm up.'
        ],
        parts: [{ label: 'OM 471 · inline-six', view: 'engine', role: 'Absorbs braking energy when the engine brake is on.' }],
        steps: [
          { title: 'Coast first', text: 'At 80 km/h with the foot off the accelerator, only engine drag and road resistance slow the truck.', action: { throttle: 0, engineBrake: 0, retarder: 0 } },
          { title: 'Engine brake stage 3', text: 'Now the engine absorbs much more. Watch the braking energy card: the engine-brake bar fills and the speed falls faster.', action: { engineBrake: 3 } }
        ],
        tryIt: { task: 'Try stages 1, 2 and 3 and watch the engine-brake power in the braking energy card.', controls: 'Engine brake buttons in the braking energy card.' },
        telemetry: ['rpm', 'gear', 'speed', 'auxBrake']
      },
      {
        id: 'retarder',
        title: 'The retarder and a long descent',
        teaser: 'A water retarder behind the gearbox, and a 40 t truck going down 5%.',
        setup: { view: 'drivetrain', scenario: 'descent' },
        overview: [
          'A secondary retarder sits on the gearbox output. It churns fluid between a rotor and a stator and turns braking energy into heat that the cooling system carries away, up to 3,500 Nm at the driveline in the reference.',
          'It needs speed to work and fades below about 25 km/h. Together with the engine brake it can hold a loaded truck on a long descent without touching the friction brakes.'
        ],
        parts: [
          { label: 'Propeller shaft + U-joints', view: 'drivetrain', role: 'The retarder brakes this side of the driveline.' },
          { label: 'Rear axle · final drive', view: 'drivetrain', role: 'Braking torque reaches the wheels through the final drive.' }
        ],
        steps: [
          { title: 'Let it roll', text: '40 t on a 5% slope at 70 km/h. With nothing on, gravity speeds the truck up.', action: { engineBrake: 0, retarder: 0 } },
          { title: 'Hold it', text: 'Engine brake 3 and retarder 5 hold the speed. The braking energy card shows almost all the energy going to the retarder and engine brake, none to brake pads.', action: { engineBrake: 3, retarder: 5 } }
        ],
        tryIt: { task: 'Find the lowest retarder stage that still holds 70 km/h with the engine brake on 3.', controls: 'Retarder buttons in the braking energy card.' },
        telemetry: ['speed', 'gear', 'rpm', 'auxBrake']
      }
    ]
  },
  {
    id: 'axle',
    title: 'Driveline and axle',
    lessons: [
      {
        id: 'prop-shaft',
        title: 'Propeller shaft and final drive',
        teaser: 'Why the last gear reduction happens in the axle.',
        setup: { view: 'drivetrain', scenario: 'launch' },
        overview: [
          'The propeller shaft spins at gearbox output speed. Universal joints at each end let it work at an angle as the axle moves on its suspension.',
          'In the axle a bevel pinion drives a crown wheel, turning the rotation 90° and reducing it 2.611 times in this model. Doing the last reduction here keeps the shaft fast and its torque, and so its size, smaller.'
        ],
        parts: [
          { label: 'Propeller shaft + U-joints', view: 'drivetrain', role: 'Carries gearbox output speed to the axle.' },
          { label: 'Rear axle · final drive', view: 'drivetrain', role: 'Pinion and crown wheel: 90° turn and 2.611 : 1 reduction.' }
        ],
        steps: [
          { title: 'The shaft', text: 'Compare the output speed readout with the wheel speed: the shaft turns 2.611 times faster than the wheels.', action: { view: 'drivetrain', spot: 'Propeller shaft + U-joints', throttle: 0.6 } },
          { title: 'The final drive', text: 'Torque goes up by the same 2.611 at the crown wheel.', action: { spot: 'Rear axle · final drive' } }
        ],
        tryIt: { task: 'Check it yourself: divide the output rpm by 2.611 and compare it with the wheel rpm.', controls: 'Readouts below the lesson.' },
        telemetry: ['output', 'speed', 'wheelTorque', 'gear']
      },
      {
        id: 'differential',
        title: 'The differential in a corner',
        teaser: 'One shaft in, two wheel speeds out.',
        setup: { view: 'drivetrain', scenario: 'launch', turn: 0 },
        overview: [
          'In a corner the outside wheel travels further than the inside one. An open differential lets them turn at different speeds while sharing the torque equally.',
          'The spider gears inside the carrier only spin on their own axes when the wheel speeds differ. Going straight, the whole carrier turns as one block.'
        ],
        parts: [
          { label: 'Differential gears', view: 'drivetrain', role: 'Spider and side gears that allow different wheel speeds.' },
          { label: 'Left rear', view: 'drivetrain', role: 'Inside wheel in a left turn: slower.' },
          { label: 'Right rear', view: 'drivetrain', role: 'Outside wheel in a left turn: faster.' }
        ],
        steps: [
          { title: 'Straight ahead', text: 'Both rear wheels turn at the same speed; the spider gears do not spin.', action: { view: 'drivetrain', spot: 'Differential gears', turn: 0, throttle: 0.5 } },
          { title: 'Into a corner', text: 'Now one wheel speeds up and the other slows by the same amount. Their average, the carrier speed, stays the same.', action: { turn: 25 } }
        ],
        tryIt: { task: 'Move the "Differential speed split" slider and check that the average of the two wheel speeds does not change.', controls: '"Differential speed split" slider in the controls panel.' },
        telemetry: ['output', 'speed', 'gear']
      }
    ]
  }
];

export const COURSE_LESSONS: CourseLesson[] = COURSE.flatMap((c) => c.lessons);

export function findCourseLesson(id: string): { lesson: CourseLesson; chapter: CourseChapter; index: number } | null {
  let index = 0;
  for (const chapter of COURSE) {
    for (const lesson of chapter.lessons) {
      if (lesson.id === id) return { lesson, chapter, index };
      index++;
    }
  }
  return null;
}
