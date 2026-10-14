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
