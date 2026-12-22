// Anatomy catalogue for the Actros 963 reference powertrain.
// Every fact carries either a source (checked against the cited page) or is
// marked as an illustration of the model, so learners can tell the two apart.

export type SystemId = 'engine' | 'clutch' | 'gearbox' | 'retarder' | 'driveline' | 'axle';

export interface Source {
  id: string;
  short: string;
  title: string;
  url: string;
}

export const SOURCES: Record<string, Source> = {
  brochure: {
    id: 'brochure',
    short: 'MB Powertrain brochure',
    title: 'Mercedes-Benz Powertrain · Truck EURO VI product brochure',
    url: 'https://www.powertrain.mercedes-benz-trucks.com/content/dam/powertrain/files/Truck-EURO-VI-Powertrain-EN.pdf.coredownload.pdf'
  },
  gearboxWeb: {
    id: 'gearboxWeb',
    short: 'MB Powertrain · gearbox page',
    title: 'Mercedes-Benz Powertrain · Gearbox technology, Truck EURO VI',
    url: 'https://www.powertrain.mercedes-benz-trucks.com/de/en/gearbox-technology/trucks/truck-euro-vi.html'
  },
  om471gen2: {
    id: 'om471gen2',
    short: 'Roadstars · OM 471 gen 2',
    title: 'Mercedes-Benz Roadstars · "Mercedes-Benz OM 471 – the second generation"',
    url: 'https://roadstars.mercedes-benz-trucks.com/en_GB/magazine/2015/july/mercedes-benz-om-471-the-latest-generation.html'
  },
  om471gen3: {
    id: 'om471gen3',
    short: 'Daimler Truck · OM 471 gen 3',
    title: 'Daimler Truck press release · third generation OM 471 (2022)',
    url: 'https://www.daimlertruck.com/en/newsroom/pressrelease/full-power-even-more-efficiency-in-2022-mercedes-benz-trucks-will-be-launching-the-third-generation-of-its-om-471-heavy-duty-commercial-vehicle-engine-on-the-market-51913559'
  },
  zfParts: {
    id: 'zfParts',
    short: 'ZF parts catalogue G 211',
    title: 'ZF Aftermarket · Transmission repair parts for Mercedes G211-12 / G281-12 / G330-12',
    url: 'https://aftermarket.zf.com/app/controller/opc/getMedia?fileName=0068004_KACV-Tra-Mer_G211-330&typeID=17'
  }
};

export interface Fact {
  label: string;
  value: string;
  /** Source id and page/section. Omitted when the value describes the model only. */
  source?: { id: keyof typeof SOURCES; at?: string };
}

export interface PartInfo {
  id: string;
  system: SystemId;
  name: string;
  /** One sentence: what the part is for. */
  role: string;
  /** How it works, in plain words. */
  how: string;
  facts: Fact[];
  /** What the 3D model simplifies or guesses. */
  modelNote?: string;
}

export const SYSTEMS: { id: SystemId; name: string; color: string; blurb: string }[] = [
  { id: 'engine', name: 'OM 471 engine', color: 'var(--engine)', blurb: '12.8 L in-line six that makes the torque.' },
  { id: 'clutch', name: 'Clutch', color: 'var(--clutch)', blurb: 'Single dry plate that couples engine and gearbox.' },
  { id: 'gearbox', name: 'G 211-12 gearbox', color: 'var(--gearbox)', blurb: '12 speeds from splitter × main box × range group.' },
  { id: 'retarder', name: 'Secondary retarder', color: '#d6c8ff', blurb: 'Wear-free hydrodynamic brake behind the gearbox.' },
  { id: 'driveline', name: 'Propeller shaft', color: '#f0e6cf', blurb: 'Carries torque back to the rear axle.' },
  { id: 'axle', name: 'R 440 rear axle', color: 'var(--axle)', blurb: 'Hypoid final drive, differential and wheel ends.' }
];

const B = (at: string) => ({ id: 'brochure' as const, at });

export const PARTS: PartInfo[] = [
  // ───────────── Engine
  {
    id: 'engine.block',
    system: 'engine',
    name: 'Crankcase',
    role: 'The cast backbone of the engine that holds the six cylinders and the crankshaft bearings.',
    how: 'Cylinder liners sit in the crankcase; the crankshaft runs in main bearings along its lower edge. Water jackets around the liners carry heat to the radiator, and ribs on the outside stiffen the casting against combustion loads.',
    facts: [
      { label: 'Layout', value: 'In-line 6, 12.8 litres', source: B('p. 16') },
      { label: 'Engine dimensions', value: '1,551 × 1,130 × 1,245 mm (L × W × H)', source: B('p. 16') },
      { label: 'Weight', value: '1,078 kg (DIN 70020-GZ)', source: B('p. 16') },
      { label: 'Peak cylinder pressure (gen 3)', value: '250 bar', source: { id: 'om471gen3' } }
    ],
    modelNote: 'Outer shape simplified to a ribbed block; liners and water jackets are not modelled.'
  },
  {
    id: 'engine.head',
    system: 'engine',
    name: 'Cylinder head & valve cover',
    role: 'Closes the cylinders and carries the valves, camshafts and injectors.',
    how: 'Each cylinder has four valves: two let air in, two let exhaust out. Two overhead camshafts open them in time with the pistons. The valve cover on top keeps oil in and dirt out.',
    facts: [
      { label: 'Valve train', value: '2 overhead camshafts, 4-valve technology', source: B('p. 15') },
      { label: 'Compression ratio (gen 3)', value: '20.3 : 1 (up from 18.3 : 1)', source: { id: 'om471gen3' } }
    ],
    modelNote: 'Drawn as one casting over all six cylinders with a ribbed cover; ports are not modelled.'
  },
  {
    id: 'engine.camshafts',
    system: 'engine',
    name: 'Twin overhead camshafts',
    role: 'Open and close the inlet and exhaust valves at the right moment.',
    how: 'The camshafts turn at half crankshaft speed, because a four-stroke cylinder breathes once every two revolutions. Each lobe pushes a valve open as it passes.',
    facts: [
      { label: 'Design', value: 'Twin overhead composite camshafts', source: { id: 'om471gen2' } },
      { label: 'Speed', value: '½ × crankshaft speed (four-stroke)' }
    ],
    modelNote: 'Lobe shapes and timing are illustrative. In the animation they turn at exactly half crank speed.'
  },
  {
    id: 'engine.crank',
    system: 'engine',
    name: 'Crankshaft',
    role: 'Turns the up-and-down push of the pistons into rotation.',
    how: 'Six crank throws sit in three pairs 120° apart, so a cylinder fires every 120° of rotation. Counterweights opposite each throw balance the rotating mass. At the rear the crankshaft drives the flywheel.',
    facts: [
      { label: 'Rated torque range', value: '2,100–2,600 Nm at 1,100 rpm', source: B('p. 16') },
      { label: 'Rated power range', value: '310–390 kW at 1,600 rpm', source: B('p. 16') },
      { label: 'Firing interval', value: '120° crank angle (in-line six, four-stroke)' }
    ],
    modelNote: 'Throw arrangement follows the usual in-line-six layout; journal sizes are illustrative.'
  },
  {
    id: 'engine.pistons',
    system: 'engine',
    name: 'Pistons & connecting rods',
    role: 'Take the force of combustion and pass it to the crankshaft.',
    how: 'Burning fuel pushes the piston down. The connecting rod converts that push into a turning force on the crank throw. In the animation the pistons follow the true slider-crank motion.',
    facts: [
      { label: 'Cylinders', value: '6 in line', source: B('p. 16') },
      { label: 'Combustion bowl', value: 'Piston recess geometry optimised in gen 3', source: { id: 'om471gen3' } }
    ],
    modelNote: 'Bore and stroke are not given on the cited Mercedes-Benz pages, so the proportions are illustrative.'
  },
  {
    id: 'engine.rail',
    system: 'engine',
    name: 'X-Pulse common rail & injectors',
    role: 'Stores fuel at high pressure and sprays it into each cylinder.',
    how: 'A pump fills the rail. Each injector has its own pressure booster, so the spray pressure at the nozzle can rise well above rail pressure. The control unit decides when and how much fuel each cylinder gets.',
    facts: [
      { label: 'Injection pressure', value: 'Up to 2,700 bar', source: B('p. 15') },
      { label: 'Rail pressure (gen 2)', value: 'Up to 1,160 bar, boosted in the injector', source: { id: 'om471gen2' } },
      { label: 'Nozzle', value: '8 holes (gen 2, up from 7)', source: { id: 'om471gen2' } }
    ],
    modelNote: 'Rail and pipe routing are simplified.'
  },
  {
    id: 'engine.turbo',
    system: 'engine',
    name: 'Asymmetric turbocharger',
    role: 'Uses exhaust energy to push more air into the cylinders.',
    how: 'Exhaust from cylinders 4–6 drives the turbine directly, while part of the exhaust from cylinders 1–3 is sent back as cooled EGR. That is why the turbine housing has two unequal inlets. The compressor on the same shaft feeds the charge-air cooler.',
    facts: [
      { label: 'Type', value: 'Single-stage asymmetric turbocharger', source: B('p. 15') },
      { label: 'Turbine', value: 'Fixed geometry, no wastegate (gen 2)', source: { id: 'om471gen2' } },
      { label: 'Exhaust split', value: 'Cylinders 4–6 to turbine, part of 1–3 to EGR', source: { id: 'om471gen2' } }
    ],
    modelNote: 'Housing shapes are illustrative; the two inlet sizes show the asymmetric idea.'
  },
  {
    id: 'engine.manifold',
    system: 'engine',
    name: 'Exhaust manifold & EGR',
    role: 'Collects exhaust from the six cylinders and splits it between turbine and EGR.',
    how: 'The manifold has two branches. The front branch (cylinders 1–3) also feeds the EGR path; an adjustable EGR flap in the manifold sets how much exhaust goes back to the intake.',
    facts: [
      { label: 'EGR flap', value: 'Moved into the exhaust manifold, infinitely adjustable (gen 2)', source: { id: 'om471gen2' } }
    ],
    modelNote: 'Pipe bends are simplified.'
  },
  {
    id: 'engine.oilpan',
    system: 'engine',
    name: 'Oil pan',
    role: 'Holds the engine oil under the crankshaft.',
    how: 'The oil pump draws oil from the pan and sends it to the bearings, camshafts and turbocharger. Gen 3 adds an electrically controlled oil-pressure valve that works with low-viscosity oil.',
    facts: [{ label: 'Oil pressure control (gen 3)', value: 'Electrically actuated valve behind the oil pump', source: { id: 'om471gen3' } }]
  },
  {
    id: 'engine.damper',
    system: 'engine',
    name: 'Front cover & vibration damper',
    role: 'Calms twisting vibrations at the front of the crankshaft and drives the belt.',
    how: 'Each firing pulse twists the crankshaft slightly. The damper ring absorbs this torsional vibration so it does not build up and break the shaft.',
    facts: [],
    modelNote: 'Belt drive and accessories are left out to keep the view clear.'
  },
  {
    id: 'engine.flywheelHousing',
    system: 'engine',
    name: 'Flywheel housing',
    role: 'Bolts the gearbox to the engine and encloses the flywheel.',
    how: 'The bell-shaped housing lines the gearbox input shaft up with the crankshaft. The starter motor sits on its side and engages the ring gear on the flywheel.',
    facts: [{ label: 'Gearbox mounting', value: 'Engine suspension integrated in the gearbox housing', source: { id: 'gearboxWeb' } }]
  },

  // ───────────── Clutch
  {
    id: 'clutch.flywheel',
    system: 'clutch',
    name: 'Flywheel & starter ring gear',
    role: 'Stores rotational energy and gives the clutch a friction face.',
    how: 'The heavy flywheel smooths the speed between firing pulses. Its machined face is one side of the clutch sandwich; the toothed ring around the edge is what the starter motor turns.',
    facts: [{ label: 'Speed', value: 'Always equal to engine speed' }]
  },
  {
    id: 'clutch.disc',
    system: 'clutch',
    name: 'Clutch disc',
    role: 'The friction plate that slips during a launch and locks when engaged.',
    how: 'Friction linings on both faces are squeezed between flywheel and pressure plate. Coil springs in the hub soften torque shocks. The splined hub slides on the gearbox input shaft.',
    facts: [
      { label: 'Type', value: 'Single dry plate' },
      { label: 'Torque it must carry', value: 'Up to 2,200 Nm into the G 211-12', source: B('p. 26') }
    ],
    modelNote: 'Diameter is illustrative; the cited Mercedes-Benz pages do not give the clutch size.'
  },
  {
    id: 'clutch.pressure',
    system: 'clutch',
    name: 'Pressure plate & diaphragm spring',
    role: 'Clamps the disc against the flywheel.',
    how: 'The diaphragm spring pushes the pressure plate forward. Pressing the spring fingers in the centre releases the clamp and opens the clutch.',
    facts: []
  },
  {
    id: 'clutch.release',
    system: 'clutch',
    name: 'Release bearing & clutch actuator',
    role: 'Opens and closes the clutch on command from the transmission control.',
    how: 'There is no clutch pedal: PowerShift is an automated manual gearbox, so an actuator on the clutch housing moves the release bearing. The control unit closes the clutch gradually for a launch and opens it for every shift.',
    facts: [{ label: 'Gearbox type', value: 'Automated shifted manual transmission', source: { id: 'gearboxWeb' } }],
    modelNote: 'Actuator position and shape are illustrative.'
  },

  // ───────────── Gearbox
  {
    id: 'gbx.housing',
    system: 'gearbox',
    name: 'Gearbox housing',
    role: 'Carries the shafts and bearings and holds the oil.',
    how: 'The housing has three sections: the clutch bell at the front, the main case with splitter and main box, and the rear housing with the planetary range group. Use the cutaway to look inside.',
    facts: [
      { label: 'Model', value: 'G 211-12, 12-speed, non-synchronised', source: B('p. 26') },
      { label: 'Dimensions', value: '964 mm long, 596 mm wide', source: B('p. 26') },
      { label: 'Weight', value: '235 kg without oil · 299 kg with retarder', source: B('p. 26') },
      { label: 'Oil', value: '10 litres', source: B('p. 26') },
      { label: 'Centre distance', value: '142 mm (input to countershaft)', source: B('p. 26') }
    ],
    modelNote: 'Rib pattern and bolt count are illustrative.'
  },
  {
    id: 'gbx.input',
    system: 'gearbox',
    name: 'Input shaft & splitter gears',
    role: 'Takes torque from the clutch and offers it to the countershaft through two constant-mesh pairs.',
    how: 'The two splitter pairs are always in mesh. The splitter sleeve chooses which pair drives the countershaft, giving a low or a high half-step. That doubles 3 main ratios into 6.',
    facts: [
      { label: 'Max input torque', value: '2,200 Nm', source: B('p. 26') },
      { label: 'Splitter step', value: '1.279 (e.g. 2.051 ÷ 1.604)', source: B('p. 26') },
      { label: 'Input shaft', value: 'Listed as a single part in the repair catalogue', source: { id: 'zfParts', at: 'chart 02' } }
    ],
    modelNote: 'Tooth counts are illustrative; they are chosen so that the animated speeds match the real ratios.'
  },
  {
    id: 'gbx.splitterSync',
    system: 'gearbox',
    name: 'Splitter synchroniser',
    role: 'Shifts the splitter between low and high without grinding.',
    how: 'A sliding sleeve with cone-shaped friction rings matches speeds before its teeth engage. The splitter and range group use synchronisers, while the main box shifts with plain dog clutches.',
    facts: [{ label: 'Parts', value: 'Synchroniser bodies, cones, rings and sleeves for splitter and range', source: { id: 'zfParts', at: 'charts 04–05' } }]
  },
  {
    id: 'gbx.countershaft',
    system: 'gearbox',
    name: 'Countershaft',
    role: 'The lay shaft that carries one gear for every ratio and feeds them all at once.',
    how: 'All countershaft gears are fixed to the shaft and always mesh with loose gears on the mainshaft. Only the loose gear locked by a dog sleeve carries torque. During an upshift the countershaft brake slows this shaft so the next gear can engage.',
    facts: [
      { label: 'Number', value: 'One countershaft', source: { id: 'zfParts', at: 'chart 03' } },
      { label: 'Centre distance', value: '142 mm', source: B('p. 26') }
    ],
    modelNote: 'Real G 211 gear widths and helix angles are not published; the model uses representative values.'
  },
  {
    id: 'gbx.mainshaft',
    system: 'gearbox',
    name: 'Mainshaft, main gears & dog sleeves',
    role: 'Picks one of three forward main ratios or reverse.',
    how: 'Loose gears for 1st, 2nd and reverse spin freely on the mainshaft. A dog sleeve slides over a gear\'s teeth to lock it to the shaft. 3rd main gear is direct: the sleeve locks the mainshaft to the splitter gear.',
    facts: [
      { label: 'Main box ratios', value: '2.653 · 1.604 · 1.000 (from the published gear steps)', source: B('p. 26') },
      { label: 'Shift forks', value: '"2nd/3rd" and "Reverse/1st" fork kits', source: { id: 'zfParts', at: 'chart 05' } },
      { label: 'Synchronisation', value: 'None in the main box (non-synchronised)', source: B('p. 26') }
    ]
  },
  {
    id: 'gbx.reverseIdler',
    system: 'gearbox',
    name: 'Reverse idler',
    role: 'Adds one extra gear in the path so the output turns backwards.',
    how: 'The countershaft drives the idler, and the idler drives the reverse gear on the mainshaft. The extra gear flips the direction.',
    facts: [{ label: 'Reverse ratios', value: '14.930 and 11.673', source: B('p. 26') }]
  },
  {
    id: 'gbx.csBrake',
    system: 'gearbox',
    name: 'Countershaft brake',
    role: 'Slows the countershaft during upshifts so the next gear can engage quickly.',
    how: 'In neutral the countershaft spins freely and only slows down by oil drag. A short brake pulse brings it to the new target speed in a fraction of a second. Without it, an upshift on a hill can take so long that the truck stops.',
    facts: [],
    modelNote: 'Position at the rear of the countershaft is illustrative. Try it in the simulator\'s speed-matching panel.'
  },
  {
    id: 'gbx.range',
    system: 'gearbox',
    name: 'Planetary range group',
    role: 'Multiplies the six lower ratios by 4.4, or passes the six upper ones straight through.',
    how: 'The mainshaft drives the sun gear. In low range the ring gear is held and the planet carrier turns 4.4 times slower. In high range the ring gear is locked to the carrier and the whole set spins as one block.',
    facts: [
      { label: 'Design', value: 'Planetary reduction unit', source: { id: 'zfParts', at: 'chart 04' } },
      { label: 'Range step', value: '4.4 (e.g. 4.400 ÷ 1.000)', source: B('p. 26') },
      { label: 'Overall spread', value: '14.93 to 1.00', source: B('p. 26') }
    ],
    modelNote: 'Five planets are shown; the real planet count is not on the cited pages.'
  },
  {
    id: 'gbx.shiftModule',
    system: 'gearbox',
    name: 'Gearshift actuator module',
    role: 'Moves the shift forks for splitter, main box and range group.',
    how: 'The transmission control unit decides the gear and the actuators on top of the gearbox move the selector rods. This is what makes the gearbox "automated".',
    facts: [{ label: 'Control', value: 'Automated shifted manual (PowerShift)', source: { id: 'gearboxWeb' } }],
    modelNote: 'Shown as a box with three cylinders; the real module layout is not published on the cited pages.'
  },
  {
    id: 'gbx.oilPump',
    system: 'gearbox',
    name: 'Gearbox oil pump',
    role: 'Sends oil to the bearings and gears.',
    how: 'Driven by the countershaft, the pump lubricates the parts that splash lubrication cannot reach well.',
    facts: [{ label: 'Part', value: 'Oil pump listed with the countershaft group', source: { id: 'zfParts', at: 'chart 03' } }],
    modelNote: 'Position is illustrative.'
  },
  {
    id: 'gbx.output',
    system: 'gearbox',
    name: 'Output flange',
    role: 'Connects the gearbox to the retarder and propeller shaft.',
    how: 'The flange is splined to the planet carrier of the range group, so it always turns at gearbox output speed.',
    facts: [{ label: 'Rear PTO option', value: 'Up to 1,200 Nm', source: { id: 'gearboxWeb' } }]
  },

  // ───────────── Retarder
  {
    id: 'ret.unit',
    system: 'retarder',
    name: 'Secondary retarder',
    role: 'Brakes the truck without wearing the service brakes.',
    how: 'A rotor with vanes, driven by the output shaft, throws oil against a fixed stator. Filling the chamber with more oil gives more braking torque. The heat goes into the cooling system. It sits behind the gearbox, so its braking torque does not depend on the gear.',
    facts: [
      { label: 'Max braking torque', value: '3,500 Nm', source: B('p. 36') },
      { label: 'Max braking power', value: '700 kW', source: B('p. 36') },
      { label: 'Fit', value: 'Secondary oil retarder can be adapted to the G 211-12', source: { id: 'gearboxWeb' } }
    ],
    modelNote: 'Vane count and housing shape are illustrative.'
  },

  // ───────────── Driveline
  {
    id: 'prop.shaft',
    system: 'driveline',
    name: 'Propeller shaft & universal joints',
    role: 'Carries torque from the gearbox back to the rear axle.',
    how: 'A steel tube with a universal joint at each end lets the axle move up and down on its springs. A sliding spline lets the length change as the suspension moves.',
    facts: [{ label: 'With retarder', value: 'Standard shaft length is not affected by the retarder', source: B('p. 36') }],
    modelNote: 'Length and tube diameter are illustrative.'
  },

  // ───────────── Axle
  {
    id: 'axle.housing',
    system: 'axle',
    name: 'Axle housing',
    role: 'Holds the final drive and carries the truck\'s weight to the wheels.',
    how: 'The banjo-shaped housing has the differential in its bulge and tubes out to the wheel ends. The final-drive carrier bolts into the front opening.',
    facts: [
      { label: 'Axle load', value: '13 t', source: B('p. 53') },
      { label: 'Axle weight', value: '680 kg', source: B('p. 53') },
      { label: 'Overall width', value: '2,410–2,482 mm', source: B('p. 53') }
    ]
  },
  {
    id: 'axle.pinion',
    system: 'axle',
    name: 'Hypoid drive pinion',
    role: 'Turns the drive through 90° and reduces speed.',
    how: 'The pinion meets the crown wheel below its centre line (hypoid offset). That lets the teeth slide as well as roll, so they are larger and stronger than plain bevel teeth.',
    facts: [
      { label: 'Drive type', value: 'Single reduction, hypoid', source: B('p. 53') },
      { label: 'Ratio in this simulator', value: '2.611 (one of the long-haul ratios)' }
    ],
    modelNote: 'Spiral teeth are approximated.'
  },
  {
    id: 'axle.crown',
    system: 'axle',
    name: 'Crown wheel',
    role: 'The large ring gear of the final drive.',
    how: 'The crown wheel is bolted to the differential case and turns at propeller-shaft speed divided by the axle ratio.',
    facts: [{ label: 'Ring gear diameter', value: '440 mm (that is the "440" in R 440)', source: B('p. 53') }]
  },
  {
    id: 'axle.diff',
    system: 'axle',
    name: 'Differential',
    role: 'Lets the left and right wheels turn at different speeds in a bend.',
    how: 'Four small bevel gears on a spider sit between two side gears. Driving straight, the whole set turns as one. In a bend the small gears spin and let one side run faster than the other.',
    facts: [],
    modelNote: 'Differential lock is not modelled.'
  },
  {
    id: 'axle.shafts',
    system: 'axle',
    name: 'Half shafts',
    role: 'Connect the differential side gears to the wheel hubs.',
    how: 'Each half shaft runs inside the axle tube and turns its wheel hub.',
    facts: []
  },
  {
    id: 'axle.wheelEnds',
    system: 'axle',
    name: 'Wheel ends, disc brakes & twin tyres',
    role: 'Carry the load to the road and provide the service brake.',
    how: 'Each hub carries a brake disc and caliper and a pair of tyres. The service brakes take over when retarder and engine brake are not enough.',
    facts: [{ label: 'Wheel ends', value: '22.5-inch, disc brake', source: B('p. 53') }],
    modelNote: 'Tyre size 315/70 R22.5 is illustrative; the simulator uses a 0.505 m rolling radius.'
  }
];

/** Parts that sit inside a housing: the explorer opens X-ray when one is picked. */
export const INTERNAL = new Set([
  'engine.camshafts',
  'engine.crank',
  'engine.pistons',
  'clutch.disc',
  'clutch.pressure',
  'gbx.input',
  'gbx.splitterSync',
  'gbx.countershaft',
  'gbx.mainshaft',
  'gbx.reverseIdler',
  'gbx.csBrake',
  'gbx.range',
  'gbx.oilPump',
  'ret.unit',
  'axle.pinion',
  'axle.crown',
  'axle.diff',
  'axle.shafts'
]);

export const PART_BY_ID: Record<string, PartInfo> = Object.fromEntries(PARTS.map((p) => [p.id, p]));

/** The path torque takes from crank to road, used by "Follow the power". */
export const POWER_PATH: { part: string; say: string }[] = [
  { part: 'engine.pistons', say: 'Combustion pushes the six pistons down.' },
  { part: 'engine.crank', say: 'The crankshaft turns that push into torque.' },
  { part: 'clutch.flywheel', say: 'The flywheel carries torque to the clutch.' },
  { part: 'clutch.disc', say: 'The clamped clutch disc passes it to the gearbox input shaft.' },
  { part: 'gbx.input', say: 'A splitter pair passes torque to the countershaft.' },
  { part: 'gbx.countershaft', say: 'The countershaft drives every main gear at once.' },
  { part: 'gbx.mainshaft', say: 'The dog sleeve locks one loose gear to the mainshaft.' },
  { part: 'gbx.range', say: 'The planetary range group reduces speed in low range or passes it through.' },
  { part: 'gbx.output', say: 'The output flange turns at gearbox output speed.' },
  { part: 'ret.unit', say: 'The retarder rotor spins with it, ready to brake.' },
  { part: 'prop.shaft', say: 'The propeller shaft carries torque back to the axle.' },
  { part: 'axle.pinion', say: 'The hypoid pinion turns the drive through 90°.' },
  { part: 'axle.crown', say: 'The crown wheel reduces speed by the axle ratio.' },
  { part: 'axle.diff', say: 'The differential splits torque between left and right.' },
  { part: 'axle.shafts', say: 'Half shafts carry it out to the hubs.' },
  { part: 'axle.wheelEnds', say: 'The tyres push against the road.' }
];
