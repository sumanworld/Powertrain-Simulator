# Actros 963 Powertrain Lab (React + Vite + TypeScript)

An interactive, educational 3D powertrain simulator of the Mercedes-Benz Actros 963 reference configuration (OM 471 diesel engine, G 211-12 PowerShift automated manual transmission, 4×2 drivetrain, and Euro VI exhaust aftertreatment) rewritten as a modern React SPA using Vite and TypeScript.

## Technology Stack

- **Framework**: React 19 + TypeScript
- **Bundler**: Vite
- **3D Graphics**: Three.js (procedural WebGL assembly, custom orbit/touch controls, cutaway views, and raycaster picking)
- **Audio**: Web Audio API procedural diesel synthesizer
- **Physics**: Real-time fixed-substep longitudinal vehicle and clutch dynamics solver

## Getting Started

### Development

```sh
npm install
npm run dev
```

The application runs on `http://localhost:3000`.

### Production Build

```sh
npm run build
npm run preview
```

## Anatomy explorer

Open `?anatomy` (or "Anatomy" in the header) for an interactive, real-scale 3D anatomy of the Actros 963 drivetrain: OM 471 engine, clutch, G 211-12 gearbox, secondary retarder, propeller shaft and R 440 hypoid rear axle, 34 parts in all.

- Orbit, zoom and click any part. Its card explains what it does and how it works and lists facts.
- Explode, cutaway (adjustable cut depth), X-ray, isolate and hide by part or system.
- Pick a gear (R, N, 1–12). Every shaft turns at its true relative speed, the gears that carry torque glow, and the readouts show the overall ratio (for example 14.930 × 2.611 in 1st).
- "Follow the power" walks the torque path from pistons to tyres in 16 steps.
- `?anatomy=<part id>` links straight to a part, for example `?anatomy=gbx.range`.

Each fact links to the page it was checked against: the Mercedes-Benz Powertrain Truck EURO VI brochure (with page numbers), the Mercedes-Benz Powertrain gearbox page, the Roadstars and Daimler Truck OM 471 articles, and the ZF aftermarket parts catalogue for the G 211-12. Values that only describe the 3D model are marked "model". The parts are original procedural models (`src/anatomy/`), not copies of manufacturer CAD.

## Analysis lab

Open `?lab` (or "Analysis lab" in the header) for nine simulations aimed at data analysts and engineers. Each page states its answer in one sentence, shows the charts behind it, exports CSV, and lists every input as published, calculated by the simulator, or illustrative.

| Page | Link | Question |
| --- | --- | --- |
| Duty cycle | `?lab=duty` | Which part does this route wear? |
| Clutch life | `?lab=clutch` | How long will the clutch last? |
| Oil temperature | `?lab=oil` | How hot does the gearbox oil get? |
| Shaft vibration | `?lab=torsion` | What does engine torque hide? |
| Sensors and logging | `?lab=logging` | Can your logger see it? |
| Virtual fleet | `?lab=fleet` | Does the score rank trucks correctly? |
| Fault detection | `?lab=faults` | Which signal reveals a fault? |
| Driving style | `?lab=strategy` | What does gentler driving cost in fuel? |
| Repair cost | `?lab=repair` | What will repairs cost next year? |

Add `&route=highway`, `hilly`, `urban` or `mine` to open a route directly. The calculations are in `src/lab/models/` and run in a web worker. `run.ts` drives the simulator's own `DriveSim` along a route, so the lab and the simulator share one physics model. Wear, oil temperature and repair values are not calibrated; replace them with your own measurements before using them for decisions.

## Simulation notes

**EcoRoll.** Entry and exit use separate limits, and the engine matches gearbox speed before the clutch closes again. Before this, EcoRoll could switch on and off many times a second near the speed limit, which overstated clutch heat.

**Speed matching.** The main box has no synchronisers. During a shift the main-box collar goes to neutral, so the input shaft and countershaft spin free. On an upshift the countershaft brake slows them to output speed × new ratio; on a downshift the clutch closes briefly so the engine can lift them. The "Match speeds" phase lasts until the gap is within 20 rpm, so its length now depends on the gap and the truck. You can switch the countershaft brake off to see an upshift take seconds instead of a fraction of one, and on a steep hill fail. Inertia, drag and brake torque are illustrative values.

- **Step-through gear change:** tick "Pause at each shift phase" in the gear groups card. The simulation stops at each of the 7 phases until you press "Next phase".
- **Open a setup by link:** `?view=clutch&scenario=hill&start=2` opens the simulator in that state. Supported parameters are `view`, `scenario`, `mass`, `grade`, `program`, `start` (1 or 2) and `step=1`.

The simulator is an educational model. Gear ratios, torque curve and component layout follow published reference data; internal geometry, control timings and clutch temperatures are illustrative and not calibrated Mercedes-Benz values.

## Features Ported

1. **Interactive 3D Assembly**:
   - OM 471 12.8L inline-six with 6 operating pistons, connecting rods, crankshaft counterweights, 24 valves, twin overhead camshafts, turbocharger, intercooler, and cooled EGR.
   - Diaphragm dry clutch with flywheel, friction disc, pressure plate, diaphragm spring, and release bearing.
   - G 211-12 12-speed automated manual transmission with helical gearsets and pneumatic selectors.
   - 4×2 drivetrain with propeller shaft, universal joints, differential carrier, crown, pinion, spider, and dual rear wheels.
   - Euro VI one-box exhaust aftertreatment (DOC, DPF, AdBlue dosing/mixing module, SCR, and ASC) with differential pressure and temperature probes.
   - Standalone torque converter comparison bench with pump, turbine, stator, and lock-up clutch.

2. **Dynamic Driving Simulation**:
   - Longitudinal vehicle physics: throttle, service braking, engine brake on overrun, road grade, and vehicle mass.
   - Live automated transmission controller with kickdown, hill hold, upshift/downshift threshold maps, and 7-stage shift sequence.
   - Rolling live SVG cockpit dials (Speedometer & Tachometer) and 3-row historical trace canvas (RPM, Speed, Torque).
   - Trace export to CSV.

3. **Clutch Test Bench**:
   - Independent test bench exploring friction coupling, speed mismatch, and slip heat accumulation.
   - Manual gear change sequence demo (6 → 7) and step-by-step AMT shift animation.

4. **Procedural Diesel Audio**:
   - Multi-oscillator synthesis with combustion pulse harmonics, mechanical rattle, and turbo spooling synchronized to live engine RPM and torque demand.

5. **Research Guide & Theory**:
   - Complete technical documentation, catalog anchors, equations, and literature citations.
