export interface SubsystemInfo {
  n: string;
  title: string;
  p: string;
  /** Value, label and, where it names one part, that part's colour. */
  facts: [string, string, string?][];
  note: string;
  steps: string[];
}

export const INFO_DATA: Record<string, SubsystemInfo> = {
  converter: {
    n: 'COMPARISON — GENERIC TORQUE CONVERTER',
    title: 'Fluid torque. Mechanical lock-up.',
    p: 'The pump drives oil into the turbine. A stator supplies the reaction that allows torque multiplication at low turbine speed. Near coupling it freewheels. The lock-up clutch connects the input and output mechanically.',
    facts: [
      ['Pump', 'Engine-side input'],
      ['Turbine', 'Gearbox-side output'],
      ['Stator', 'One-way reaction'],
      ['Lock-up', 'Friction bypass']
    ],
    note: 'This converter is not fitted to the selected G 211-12 reference. Its separate bench pauses the truck simulation. Use speed ratio, stall and lock-up controls to explore the mechanism.',
    steps: [
      'Pump and turbine can turn at different speeds.',
      'Torque multiplication falls as speed ratio rises.',
      'Lock-up removes hydrodynamic slip in this idealized model.'
    ]
  },
  clutch: {
    n: '03 — CLUTCH / FRICTION COUPLING',
    title: 'Clamp. Match. Transfer.',
    p: 'The flywheel and pressure plate rotate with the engine. The friction disc drives the gearbox input shaft. When clamped and speed-matched they lock; when their speeds differ, friction can transfer torque while producing heat.',
    facts: [
      ['Engine side', 'Flywheel + pressure plate'],
      ['Gearbox side', 'Disc + splined hub'],
      ['ΔRPM', 'Clutch slip speed'],
      ['T × Δω', 'Slip heating power']
    ],
    note: 'Use Slip demo, then Engage. Blue labels and traces mark engine-side rotation; violet marks gearbox-side rotation. Explode the clutch to inspect each layer.',
    steps: [
      'Disengage: release clamp, zero transmitted torque.',
      'Slip: different shaft speeds under contact create heat.',
      'Lock: equal shaft speeds, torque with no slip heating.'
    ]
  },
  overview: {
    n: '01 — SYSTEM OVERVIEW',
    title: 'Two paths. One engine.',
    p: 'Combustion creates crankshaft torque and hot exhaust. Torque travels through the clutch and transmission to the rear axle. Exhaust drives the turbo, then enters the aftertreatment system.',
    facts: [
      ['12.8 L', 'OM 471 inline-six', 'var(--engine)'],
      ['12 speeds', 'G 211-12 AMT', 'var(--gearbox)'],
      ['4×2', 'Rear axle driven', 'var(--axle)'],
      ['Euro VI', 'Reference emissions system', 'var(--exhaust)']
    ],
    note: 'Try a lower gear at the same RPM. The wheels turn more slowly, while available wheel torque increases.',
    steps: [
      'Engine converts combustion pressure to rotation.',
      'Transmission trades rotational speed for torque.',
      'Final drive turns the power path through 90° and drives both rear wheels.'
    ]
  },
  engine: {
    n: '02 — ENGINE / OM 471',
    title: 'Pressure becomes rotation.',
    p: 'Air enters a cylinder, is compressed, then injected diesel burns. Expanding gas drives the piston downward. The connecting rod turns the crankshaft; the flywheel smooths the pulses. Piston rings seal the cylinder, while two camshafts operate the intake and exhaust valves.',
    facts: [
      ['330 kW', 'Rated at 1,600 rpm'],
      ['2,200 Nm', 'Peak at 1,100 rpm'],
      ['6 in line', 'Four-stroke diesel'],
      ['12.8 L', 'Catalogue displacement']
    ],
    note: 'Choose 1/100 speed to watch the valves: intake opens on the intake stroke; exhaust opens on the exhaust stroke. Both stay closed through idealized compression and power. No spark plug is used in this diesel model.',
    steps: [
      'Turbocharger compresses incoming air.',
      'Charge-air cooler reduces intake temperature.',
      'Cooled EGR returns some exhaust to reduce formation of NOₓ.'
    ]
  },
  transmission: {
    n: '03 — TRANSMISSION / G 211-12',
    title: '2 × 3 × 2 = 12 gears.',
    p: 'PowerShift 3 is an automated manual: an unsynchronised constant-mesh gearbox with a dry clutch, where the control unit and air-powered cylinders do the clutching and shifting. A front splitter gives each main gear a low and high step, the countershaft main box has three forward ratios plus reverse engaged by sliding dog collars, and a rear planetary range group switches between low (gears 1–6) and high (7–12). The cutaway is conceptual; tooth counts are not production geometry.',
    facts: [
      ['14.930 : 1', 'Gear 1 = 1.279 × 2.653 × 4.40'],
      ['1.000 : 1', 'Gear 12 = all stages direct'],
      ['No synchros', 'Speeds matched electronically'],
      ['Air-actuated', 'Clutch + gearshift module']
    ],
    note: 'Blue collars are engaged, amber are pulled to neutral, violet are matching speed or sliding in. Shift 6 → 7 to watch all three groups move: it is the range change. On an upshift the countershaft brake slows the input shaft; on a downshift the engine speeds it up.',
    steps: [
      'Clutch actuator opens the dry clutch with compressed air; torque is interrupted.',
      'Cylinders in the gearshift module move only the groups that change; the main box passes through neutral.',
      'Input speed is matched (countershaft brake or engine), the collar slides in, and the clutch closes again.'
    ]
  },
  drivetrain: {
    n: '04 — DRIVETRAIN / 4×2',
    title: 'One shaft, two wheel speeds.',
    p: 'The propeller shaft carries rotation to the rear axle. The final drive reduces speed and changes the axis of rotation. An open differential lets the outside wheel turn faster in a corner.',
    facts: [
      ['2.611 : 1', 'Assumed final drive'],
      ['0.505 m', 'Assumed rolling radius'],
      ['90%', 'Assumed drive efficiency'],
      ['Open diff', 'Idealized model']
    ],
    note: 'Move the turn slider. The average left/right wheel RPM stays constant while the individual speeds change. Front wheels roll but receive no engine drive torque.',
    steps: [
      'Propeller shaft transfers longitudinal rotation.',
      'Final-drive gears redirect it across the axle.',
      'Differential shares torque between the half-shafts.'
    ]
  },
  exhaust: {
    n: '05 — EXHAUST / EURO VI',
    title: 'Different pollutants, different jobs.',
    p: 'Exhaust leaves the turbine and passes through the cleaning stages. The DPF traps soot; pressure tubes show how its pressure drop can be monitored. Temperature probes support thermal control; SCR uses ammonia from AdBlue to reduce nitrogen oxides. Heat is essential to their operation.',
    facts: [
      ['DOC + DPF', 'Oxidation and filtration'],
      ['AdBlue', 'Ammonia precursor'],
      ['SCR + ASC', 'NOₓ and ammonia control'],
      ['One box', 'Schematic packaging']
    ],
    note: 'Compare cold and warm conditions. Then run the regeneration demo: soot falls once the filter is hot. Stored ash would remain.',
    steps: [
      'DOC oxidizes carbon monoxide and hydrocarbons.',
      'DPF captures soot; regeneration oxidizes it.',
      'AdBlue-derived ammonia reacts in SCR; ASC treats ammonia slip.'
    ]
  }
};

export const STAGE_INFO: Record<string, [string, string]> = {
  turbo: [
    'Turbocharger',
    'Exhaust energy spins the turbine, which drives a compressor on the same shaft. Compressed intake air passes through a charge-air cooler. Exhaust then continues to the cleaning system.'
  ],
  doc: [
    'Diesel oxidation catalyst',
    'DOC oxidizes CO and unburned hydrocarbons, and can produce NO₂ that assists downstream processes. The oxidation reactions depend on temperature.'
  ],
  dpf: [
    'Diesel particulate filter',
    'Porous walls capture soot. Regeneration oxidizes accumulated soot at suitable temperature. Incombustible ash stays behind and needs maintenance.'
  ],
  dose: [
    'AdBlue dosing and mixing',
    'An aqueous urea solution is dosed upstream of SCR. Heat enables formation of ammonia, which mixes with the exhaust. Dosing depends on temperature and emissions control.'
  ],
  scr: [
    'Selective catalytic reduction',
    'Ammonia reacts with nitrogen oxides to form nitrogen and water. Cold catalysts convert less effectively. The model does not predict measured conversion efficiency.'
  ],
  asc: [
    'Ammonia slip catalyst',
    'A downstream catalyst treats excess ammonia that passes through SCR. This functional stage is shown schematically; physical packaging varies by generation.'
  ]
};

export const VIEW_TITLES: Record<string, { title: string; subtitle: string }> = {
  converter: {
    title: 'Torque converter · separate comparison',
    subtitle: 'Detailed mechanical model · drag to inspect · geometry illustrative'
  },
  overview: {
    title: 'From combustion to the road',
    subtitle: '4×2 layout · front at left · exposed mechanical path'
  },
  engine: {
    title: 'Inside the inline-six',
    subtitle: 'Detailed mechanical model · drag to inspect · geometry illustrative'
  },
  clutch: {
    title: 'Clutch: contact, slip and lock',
    subtitle: 'Detailed mechanical model · drag to inspect · geometry illustrative'
  },
  transmission: {
    title: 'Inside the automated manual',
    subtitle: 'Detailed mechanical model · drag to inspect · geometry illustrative'
  },
  drivetrain: {
    title: 'From propeller shaft to wheels',
    subtitle: 'Detailed mechanical model · drag to inspect · geometry illustrative'
  },
  exhaust: {
    title: 'From exhaust gas to treated flow',
    subtitle: 'Detailed mechanical model · drag to inspect · geometry illustrative'
  }
};
