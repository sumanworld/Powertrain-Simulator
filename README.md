# Actros 963 Powertrain Lab — full source project

This is the editable multi-file version of the simulator. The HTML loads separate JavaScript and CSS files; the JavaScript is no longer embedded in the page. All procedural 3D geometry is included in `js/scene.js`. There are no missing CAD, model or texture downloads.

## Run

Extract the entire ZIP, then open `index.html` in a browser with WebGL enabled. Keep the `js`, `styles` and `vendor` directories beside the HTML. It runs offline; only the research-source links need internet access.

For a local development server, install Node.js 18 or newer and run:

```sh
npm start
```

Then open http://127.0.0.1:8000. No `npm install` is required: there are no package dependencies to download, and Three.js is included in `vendor/`.

## Files

| File | Purpose |
|---|---|
| `index.html` | Dashboard, controls, research guide, source citations and page structure |
| `styles/app.css` | Complete layout, gauges, control styling and responsive rules |
| `js/physics.js` | Reference ratios, torque curve, vehicle/engine/clutch dynamics, automatic shift controller and converter model |
| `js/powertrain.js` | Shared application state, clutch test-bench logic, component explanations and base UI updates |
| `js/scene.js` | Full Three.js scene, lights, materials, procedural engine/clutch/gears/drivetrain/aftertreatment/converter geometry and camera controls |
| `js/controls.js` | Driving pedals, scenario selection, gauges, shift explanations, traces and CSV export |
| `js/audio.js` | Synthesized diesel audio, RPM/load response, turbo tone, engine braking, volume and mute |
| `js/main.js` | Animation loop, fixed-step simulation scheduling, initialization and optional WebMCP interfaces |
| `vendor/three.min.js` | Bundled Three.js r160.1 library |
| `vendor/THREE-LICENSE.txt` | Third-party MIT license |
| `scripts/serve.cjs` | Local development server using only Node built-ins |
| `scripts/build-standalone.cjs` | Rebuilds a single offline HTML from the source files |
| `tests/physics.cjs` | Numerical model checks against `js/physics.js` |
| `tests/integration.cjs` | Script loading, scene transforms, controls, clutch, shifts and driving checks |
| `package.json` | Start, test and standalone-build commands |
| `vercel.json` | Vercel deployment configuration: build command, output directory (`dist`), and security headers |
| `.vercelignore` | Deployment file exclusions for Vercel |
| `.gitignore` | Generated-output and local-file exclusions |

Application JavaScript is human-readable. The bundled third-party Three.js library is minified. The six application scripts use ordinary deferred scripts with a shared browser global scope, in the order listed in `index.html`; they are not ES modules. Preserve that order. This also lets the project run directly from a local file without an ES-module server requirement.

## Deploy to Vercel

The project is pre-configured for Vercel deployment via `vercel.json`.

### Option 1: Git Integration (Recommended)
1. Push this repository to GitHub/GitLab.
2. In the Vercel dashboard, click **Add New...** > **Project** and import the repository.
3. Vercel automatically detects `vercel.json` (`npm run build` and output directory `dist`).
4. Click **Deploy**.

### Option 2: Vercel CLI
From the project root, run:

```sh
# Deploy preview
npx vercel

# Deploy to production
npx vercel --prod
```

## Develop and verify

Edit the JavaScript/CSS files and reload the page. For example, change the driving equations and thresholds in `js/physics.js`, the mesh construction in `js/scene.js`, or pedal and dashboard behavior in `js/controls.js`.

```sh
npm test
npm run build
```

`npm test` runs the supplied numerical and integration checks. `npm run build` generates a self-contained `dist/index.html` alongside modular assets in `dist/`. The source page remains the development entry point. The local server disables caching to make edits visible on reload.

The integration checks use actual Three.js geometry with a stub WebGL renderer and DOM. They check script load order, finite 3D transforms, mode switching, controls and physics; they do not verify rendered browser pixels or GPU behavior.

## Features

- Accelerator and service-brake sliders, D/N/R selection, speedometer, tachometer and torque/power telemetry.
- Automatic shifts with visible upshift/downshift thresholds, kickdown, hill-load checks, target RPM and event log.
- Seven-phase shifts: unload, release clutch, neutral, match speeds, select gear, re-engage and restore torque.
- Engine and clutch inertia, friction slip/capture, wheel force, road gradient, mass, drag and braking.
- Clutch bench controls for engagement, release, imposed speed mismatch and slip heat.
- Detailed rotatable cutaways, exploded views and animated power/exhaust flow.
- Separate torque-converter bench with pump, turbine, stator, lock-up, torque multiplication, efficiency and heat.
- Cited research guide and simulation assumptions in the page.

## Reference and limitations

The reference combines a catalogue OM 471 330 kW engine and G 211-12 PowerShift automated manual transmission. Series 963 alone does not identify a VIN-specific build. The converter is a separate comparison, not inserted into that AMT reference. The special Mercedes turbo-retarder fluid coupling is distinguished in the research guide.

This is an independent educational simulator, not OEM software or CAD. Shift thresholds/timing, clutch friction parameters, final drive, tyre radius, inertia, vehicle resistance, braking and thermal constants are disclosed assumptions. The model omits PPC route prediction, OEM skip-shift maps, tyre traction/ABS, clutch temperature/wear, fuel consumption and certified emissions. The 3D geometry is procedural and illustrative. Static hill hold prevents rollback. The assumed fuel governor does not prevent downhill overspeed.

The existing app uses plain JavaScript, not React. There is no Python backend or external runtime API to include. The included Node server is optional and serves static files only.


## Engine sound

Click **Enable engine sound** above the driving controls. Sound starts only after this click and defaults to 30% volume. It follows engine RPM and load in driving and clutch-bench modes: upshifts lower the pitch, downshifts raise it, and engine braking adds a rougher tone. Pause, the converter comparison, and a hidden tab silence the audio. Volume and mute are independent of the physics; visual slow motion does not change the pitch.

The Web Audio synthesis uses three combustion pulses per crank revolution for a four-stroke six-cylinder engine, filtered harmonics, noise and an illustrative turbo tone. This is an educational approximation, not a recording or calibrated acoustic model of the OM 471. No audio downloads or new dependencies are required.

`npm test` includes audio lifecycle and control checks using a mock AudioContext. These checks do not validate perceived sound quality or real browser audio output.
