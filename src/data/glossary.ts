// Glossary for learners. "where" points to the part of the app that shows the term.
// Facts follow the 963 transmission research report and the app's reference data.

export interface GlossaryEntry {
  term: string;
  group: 'Gearbox' | 'Clutch' | 'Control' | 'Braking' | 'Engine & driveline';
  meaning: string;
  where?: string;
}

export const GLOSSARY: GlossaryEntry[] = [
  { term: 'AMT (automated manual transmission)', group: 'Gearbox', meaning: 'A manual-type gearbox with a dry clutch, where a control unit and actuators do the clutching and shifting instead of the driver.', where: 'Gear groups card' },
  { term: 'PowerShift 3', group: 'Gearbox', meaning: 'Mercedes-Benz name for the third-generation automation of its truck gearboxes on the 963 platform (Actros, Arocs, Antos).' },
  { term: 'G 211-12 / G 281-12 / G 330-12', group: 'Gearbox', meaning: 'Gearbox type codes in the 963 family; the number after the dash is the number of gears, and higher codes are for higher-torque engines. The simulator uses the G 211-12 (12 speeds, direct top gear).' },
  { term: 'Splitter', group: 'Gearbox', meaning: 'Two-ratio stage at the front of the gearbox that splits each main gear into a low and a high step.', where: 'Gear groups card, first box' },
  { term: 'Main box (countershaft)', group: 'Gearbox', meaning: 'Middle section with three forward ratios and reverse. Gear pairs between the main shaft and a countershaft are selected by sliding dog clutches.', where: 'Gear groups card, middle box' },
  { term: 'Range group', group: 'Gearbox', meaning: 'Planetary stage at the rear: low range for gears 1–6, high (direct) for 7–12. 2 × 3 × 2 = 12 gears.', where: 'Gear groups card, third box' },
  { term: 'Dog clutch (sliding collar)', group: 'Gearbox', meaning: 'Toothed collar that locks a gear to its shaft. It can only engage when both sides turn at nearly the same speed.' },
  { term: 'Unsynchronised', group: 'Gearbox', meaning: 'No synchroniser cones in the main box. The control unit matches shaft speeds electronically before the collar slides in.' },
  { term: 'Countershaft', group: 'Gearbox', meaning: 'Shaft parallel to the main shaft, driven by the input through the splitter gears. Its gears mesh with the main-box gears; a sliding collar picks which one drives the main shaft.', where: 'Gear groups card, "Countershaft and speed matching"; 3D transmission view' },
  { term: 'Countershaft brake', group: 'Gearbox', meaning: 'Small friction brake on the countershaft. On an upshift, with the clutch open and the box in neutral, it slows the countershaft and input shaft to the new gear’s speed and releases just before the collar slides in. Not used on downshifts.', where: 'Gear groups card, lights up while it acts; try switching it off' },
  { term: 'Dog clash', group: 'Gearbox', meaning: 'When a sliding collar meets its gear with too large a speed difference, the dog teeth ratchet instead of sliding in. Speed matching exists to prevent it.', where: 'Gear groups card, counters and speed-gap gauge' },
  { term: 'Range change', group: 'Gearbox', meaning: 'The 6 ↔ 7 shift. Splitter, main box and range group all change at once; it is the largest ratio step.', where: 'Learn chapter 3' },
  { term: 'Skip shift', group: 'Gearbox', meaning: 'Upshift that jumps a gear (for example 2 → 4) when load is light and the road is flat.' },
  { term: 'Dry clutch', group: 'Clutch', meaning: 'Single friction plate between the flywheel and gearbox input. Pressure plate, clutch plate and release bearing make up the kit.', where: 'Clutch view' },
  { term: 'Slip', group: 'Clutch', meaning: 'Engine and gearbox sides of the clutch turning at different speeds while torque passes. Slip power = torque × speed difference, and it becomes heat.', where: 'Clutch heat card' },
  { term: 'Clutch actuator', group: 'Clutch', meaning: 'Air-powered cylinder that moves the release fork and bearing, with a travel sensor. There is no clutch pedal.', where: 'Gear groups card, air cylinders' },
  { term: 'Clutch wear reserve', group: 'Clutch', meaning: 'Remaining lining life as tracked by the control unit from the engaged clutch position. Read in Xentry or via Uptime/Fleetboard.' },
  { term: 'Gearshift module', group: 'Control', meaning: 'Unit bolted to the gearbox with air valves, cylinders and position sensors that move the splitter, main and range selectors.' },
  { term: 'TCM ("GS")', group: 'Control', meaning: 'Transmission control unit. Reads shaft speeds, selector positions, clutch travel, air pressure and oil temperature; fault codes show as GS codes.' },
  { term: 'Torque interruption', group: 'Control', meaning: 'Time during a shift when no drive torque reaches the wheels because the clutch is open or a group is in neutral.', where: 'Step-through gear change' },
  { term: 'Kickdown', group: 'Control', meaning: 'Pressing the accelerator nearly fully makes the gearbox drop a gear for more pulling power. Not available in Economy.' },
  { term: 'EcoRoll', group: 'Control', meaning: 'Coasting in neutral on gentle descents with the engine idling, to save fuel.' },
  { term: 'PPC (Predictive Powertrain Control)', group: 'Control', meaning: 'Uses GPS map data on hills, bends and junctions to choose gears and speed ahead of time. Not modelled in the simulator.' },
  { term: 'Crawler / rocking mode', group: 'Control', meaning: 'Crawler: clutch closes as the brake is released for walking-pace creeping. Rocking: rocks a stuck truck free. Not modelled.' },
  { term: 'Engine brake', group: 'Braking', meaning: 'Three-stage brake that makes the engine absorb energy through the driveline. Wear-free.', where: 'Braking energy card' },
  { term: 'Secondary retarder', group: 'Braking', meaning: 'Hydrodynamic brake on the gearbox output. A rotor churns oil against a stator; heat goes to the engine cooling system. No friction parts.', where: 'Braking energy card' },
  { term: 'Service brakes', group: 'Braking', meaning: 'Friction brakes at the wheels. They wear and fade when overheated on long descents.' },
  { term: 'Top Torque', group: 'Engine & driveline', meaning: 'Extra engine torque in the top gears for pulling up hills without a downshift.' },
  { term: 'BSFC', group: 'Engine & driveline', meaning: 'Brake-specific fuel consumption, grams of fuel per kWh of work. Lower is more efficient.', where: 'Fuel map card' },
  { term: 'Final drive', group: 'Engine & driveline', meaning: 'Gear set in the rear axle that reduces speed once more (2.611 : 1 here) and turns the drive through 90°.', where: 'Drivetrain view' },
  { term: 'Open differential', group: 'Engine & driveline', meaning: 'Lets the two driven wheels turn at different speeds in a corner while sharing torque equally.', where: 'Learn chapter 5' },
  { term: 'Duty profile', group: 'Engine & driveline', meaning: 'How a truck is used: average speed, stop frequency, load, low-speed share. It drives how fast the clutch wears.', where: 'Clutch heat card' }
];

/** What the simulator models faithfully and what is simplified. */
export const MODEL_LIMITS: { item: string; status: 'reference' | 'illustrative' | 'not modelled' }[] = [
  { item: 'Gear ratios (14.93 to 1.00) and their splitter × main × range factorisation', status: 'reference' },
  { item: 'Engine torque curve (2,200 Nm plateau, 330 kW) and final drive', status: 'reference' },
  { item: 'Internal gearbox layout, tooth counts, which stage pair is direct', status: 'illustrative' },
  { item: 'Shift timing, shift thresholds and control logic', status: 'illustrative' },
  { item: 'Speed matching: shaft inertia, drag, countershaft-brake torque, clash threshold', status: 'illustrative' },
  { item: 'Clutch temperature and brake powers', status: 'illustrative' },
  { item: 'PPC, crawler and rocking modes, 16-speed and overdrive gearboxes', status: 'not modelled' }
];
