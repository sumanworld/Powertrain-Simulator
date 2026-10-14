import React, { useRef, useImperativeHandle, forwardRef } from 'react';

export interface ResearchSectionHandle {
  open: () => void;
}

export const ResearchSection = forwardRef<ResearchSectionHandle>((_, ref) => {
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useImperativeHandle(ref, () => ({
    open: () => {
      if (detailsRef.current) {
        detailsRef.current.open = true;
        detailsRef.current.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }));

  const brochure = 'https://www.powertrain.mercedes-benz-trucks.com/content/dam/powertrain/files/Truck-EURO-VI-Powertrain-EN.pdf.coredownload.pdf';

  return (
    <details className="sources" id="research" ref={detailsRef}>
      <summary>Research guide — Actros architecture, automatic shifts, equations & sources</summary>
      <div className="source-body research-content">
        <h2>Mercedes-Benz Actros 963 powertrain</h2>
        <nav className="research-nav" aria-label="Research sections">
          <a href="#research-architecture">Architecture</a>
          <a href="#research-engine">Torque generation</a>
          <a href="#research-shifting">Shifting</a>
          <a href="#research-converter">Torque converter</a>
          <a href="#research-exhaust">Aftertreatment</a>
          <a href="#research-model">Model & limits</a>
          <a href="#research-experiments">Experiments</a>
          <a href="#research-sources">References</a>
        </nav>

        <h3 id="research-architecture">Reference configuration and evidence</h3>
        <p>
          “Automatic” describes the driver's experience; it does not uniquely identify the mechanism inside the transmission. This platform models a PowerShift automated manual transmission (AMT), with automatic clutch operation and ratio selection. A torque-converter comparison is a separate bench, so the reference truck's mechanical power path stays consistent.
        </p>
        <p>
          Series 963 includes multiple builds. Daimler's Actros F announcement identifies the family with OM 470/OM 471 engines and several axle arrangements. A VIN datacard, year, market and option list are needed to reproduce a particular vehicle.{' '}
          <a
            href="https://www.daimlertruck.com/en/newsroom/pressrelease/new-truck-models-of-the-actros-range-now-available-for-order-sales-start-of-actros-f-and-edition-2-48693798"
            target="_blank"
            rel="noopener noreferrer"
          >
            [1 · Daimler Truck]
          </a>
        </p>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Reference</th>
                <th>Published catalogue anchor</th>
                <th>Location</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>OM 471</td>
                <td>12.8 L, inline-six; 330 kW / 449 hp at 1,600 rpm; 2,200 Nm at 1,100 rpm</td>
                <td>
                  <a className="catalogue" href={brochure} target="_blank" rel="noopener noreferrer">
                    [2 · p. 16]
                  </a>
                </td>
              </tr>
              <tr>
                <td>G 211-12</td>
                <td>12-speed, non-synchronized AMT; maximum input 2,200 Nm; direct top gear</td>
                <td>
                  <a className="catalogue" href={brochure} target="_blank" rel="noopener noreferrer">
                    [2 · p. 26]
                  </a>
                </td>
              </tr>
              <tr>
                <td>Forward ratios</td>
                <td>14.930, 11.673, 9.024, 7.056, 5.628, 4.400, 3.393, 2.653, 2.051, 1.604, 1.279, 1.000</td>
                <td>
                  <a className="catalogue" href={brochure} target="_blank" rel="noopener noreferrer">
                    [2 · p. 26, interleaved splitter rows]
                  </a>
                </td>
              </tr>
              <tr>
                <td>Reverse</td>
                <td>14.930 and 11.673; driving mode uses the first reverse ratio</td>
                <td>
                  <a className="catalogue" href={brochure} target="_blank" rel="noopener noreferrer">
                    [2 · p. 26]
                  </a>
                </td>
              </tr>
              <tr>
                <td>Emissions</td>
                <td>Cooled EGR; DPF/SCR aftertreatment, AdBlue and regeneration</td>
                <td>
                  <a className="catalogue" href={brochure} target="_blank" rel="noopener noreferrer">
                    [2 · pp. 14, 19]
                  </a>
                </td>
              </tr>
              <tr>
                <td>Top Torque</td>
                <td>Automatic +200 Nm torque boost in gears 7–12 (up to 2,400 Nm) under heavy load or incline</td>
                <td>
                  <a className="catalogue" href={brochure} target="_blank" rel="noopener noreferrer">
                    [2 · p. 16]
                  </a>
                </td>
              </tr>
              <tr>
                <td>PPC & EcoRoll</td>
                <td>Predictive Powertrain Control with automated neutral coasting on slight descents (-1% to -4%)</td>
                <td>
                  <a href="https://www.mercedes-benz-trucks.com/int/en/trucks/actros-l.html" target="_blank" rel="noopener noreferrer">
                    [4 · Actros L PPC]
                  </a>
                </td>
              </tr>
              <tr>
                <td>Auxiliary Braking</td>
                <td>3-stage High Performance Engine Brake (up to 340 kW) + Voith Secondary Water Retarder (up to 3,500 Nm)</td>
                <td>
                  <a className="catalogue" href={brochure} target="_blank" rel="noopener noreferrer">
                    [2 · pp. 20, 32]
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p>
          The catalogue distinguishes the optional turbo-retarder coupling from conventional converters: its hydrodynamic launch function uses a fill-controlled fluid coupling. Current heavy-haul Actros material also describes this special starting and braking equipment. Neither source establishes it as fitted to the selected G 211-12 reference.{' '}
          <a className="catalogue" href={brochure} target="_blank" rel="noopener noreferrer">
            [2 · pp. 32–33]
          </a>{' '}
          <a href="https://www.mercedes-benz-trucks.com/int/en/trucks/actros-l-500-t.html" target="_blank" rel="noopener noreferrer">
            [3 · heavy-haul Actros]
          </a>
        </p>

        <h3 id="research-engine">How accelerator demand becomes engine torque</h3>
        <p>
          The accelerator requests propulsion. In a diesel, the control system changes injected fuel subject to available air and operating limits. Cylinder pressure acting on the piston produces connecting-rod force and crankshaft torque. Six cylinders distribute combustion events across a four-stroke cycle; the flywheel reduces rotational unevenness. Increasing fuel demand generally raises available torque, but the resulting RPM depends on the load resisting the crankshaft.
        </p>
        <p>
          A stationary engine can increase RPM while the clutch is open. With the clutch locked, the engine cannot independently choose its speed: wheel speed, tyre radius, final drive and gearbox ratio constrain it. An accelerator step can therefore produce acceleration with only a gradual RPM rise; the next upshift reduces engine RPM while the truck keeps moving. Engine torque and wheel torque are different quantities.
        </p>

        <div className="equation">
          Engine power [kW] = torque [Nm] × RPM / 9,549.3
          <br />
          Wheel torque ≈ transmitted clutch torque × gearbox ratio × final drive × efficiency
          <br />
          Tractive force [N] = wheel torque / rolling radius
        </div>

        <p>
          These are mechanics relationships, not manufacturer calibration. The app interpolates a teaching torque curve through the published anchors. At 1,100 rpm and 2,200 Nm, calculated power is approximately 253 kW. The same maximum torque is not assumed at every RPM. Displayed engine power is instantaneous net shaft power, and can become negative on overrun. The modeled accelerator response has a 0.30-second lag; it is not a turbocharger or fuel-injection model.
        </p>

        <h3 id="research-shifting">Automatic selection and the gear-change sequence</h3>
        <p>
          An AMT must decide both which ratio to use and how to transfer from the current ratio to it. The educational controller evaluates engine speed, effective accelerator request, selected direction, braking, current gear, vehicle speed, mass and road grade. It checks the engine speed that a candidate ratio would require. Upshifting lowers required input RPM; downshifting raises it. Demanding too low a gear at high road speed risks excessive engine speed.
        </p>
        <p>
          For example, a 6 → 7 change at 1,500 rpm would require approximately <code>1,500 × 3.393 / 4.400 = 1,157 rpm</code> if output speed stayed constant. In driving mode, output speed continues to change under road load during the interruption, so the target is recalculated continuously. The separate bench deliberately holds output speed fixed to isolate this ratio relationship.
        </p>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Teaching phase</th>
                <th>Mechanical purpose</th>
                <th>What to watch</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Unload</td>
                <td>Reduce torque before releasing the old ratio</td>
                <td>Clutch-torque trace falls</td>
              </tr>
              <tr>
                <td>Release</td>
                <td>Reduce clamping force</td>
                <td>Pressure plate travel; engine/input can separate</td>
              </tr>
              <tr>
                <td>Neutral</td>
                <td>Remove the old input-to-output constraint</td>
                <td>Zero clutch drive torque; output still rotates</td>
              </tr>
              <tr>
                <td>Match speeds</td>
                <td>Control engine and free input shaft toward target RPM</td>
                <td>RPM traces converge toward the next ratio's requirement</td>
              </tr>
              <tr>
                <td>Select gear</td>
                <td>Establish the target ratio after shaft-speed matching</td>
                <td>Selector moves; gear indicator changes</td>
              </tr>
              <tr>
                <td>Re-engage</td>
                <td>Restore friction capacity and resolve residual mismatch</td>
                <td>Clamp rises; any slip creates heat</td>
              </tr>
              <tr>
                <td>Restore torque</td>
                <td>Ramp propulsion through the new path</td>
                <td>Tractive force and acceleration recover</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p>
          This sequence is a conceptual explanation of a clutch-open AMT shift, not a recovered PowerShift actuator command trace. Actual control can vary with shift type, splitter/range operation, transmission generation and load. The nonsynchronized reference is not illustrated with an invented passenger-car synchronizer cone. The input-speed matching actuator is idealized; its pneumatic, gear-brake and control details are not reproduced.
        </p>
        <p>
          The public material reviewed does not provide the reference ECU shift map, exact clutch friction parameters or measured shift-phase durations. The app therefore makes its own thresholds visible. Light accelerator demand favors lower RPM upshifts. High demand raises the upshift threshold; a kickdown rule can request a lower gear when the projected RPM remains acceptable. On a hill, a candidate upshift is held if its estimated tractive force cannot exceed the road load by the model's reserve margin. Separate downshift thresholds and a dwell period reduce hunting.
        </p>
        <p>
          In accordance with Daimler Truck's Euro VI engineering specifications, the simulator incorporates <strong>Predictive Powertrain Control (PPC) EcoRoll</strong>, <strong>PowerShift 3 Intelligent Skip-Shifting</strong>, and <strong>Top Torque (+200 Nm)</strong>. On gentle downhill stretches (-1% to -4%), the transmission automatically selects neutral and returns the OM 471 engine to 600 RPM idle, conserving kinetic momentum without engine drag. Under light payloads or on level highways, PowerShift 3 commands multi-gear block shifts (e.g., 2 → 4 → 6 → 8 → 10 → 12), while Top Torque automatically delivers up to 2,400 Nm in gears 7 through 12 to crest grades without disruptive downshifts.{' '}
          <a href="https://www.mercedes-benz-trucks.com/int/en/trucks/actros-l.html" target="_blank" rel="noopener noreferrer">
            [4 · Actros L, “Full power. Intelligently put on the road.”]
          </a>
        </p>

        <h3>Clutch engagement, slip and braking</h3>
        <p>
          The engine-side flywheel and pressure plate sandwich a gearbox-side friction disc. Clamp force sets the maximum friction torque; it does not directly set a slip percentage. While the surfaces slide, friction opposes their relative motion. Once enough friction capacity is available, their speeds can lock while torque continues to pass through static friction. The separate animated layers make that transition visible.
        </p>
        <div className="equation">
          Clutch capacity = μ × clamp force × mean friction radius × friction faces
          <br />
          Slip power [kW] = |clutch torque × (engine RPM − input RPM)| / 9,549.3
          <br />
          Accumulated heat [kJ] = integral of slip power over simulation seconds
        </div>
        <p>
          An open clutch produces no modeled friction heat even if the shafts have very different speeds. During launch, transmitted torque both loads the engine and accelerates the vehicle. Sustained slip transfers some engine power to heat instead of useful gearbox power. The displayed heat is an energy measure, not clutch temperature or wear prediction. The pictured diaphragm release, damper springs and dimensions are generic teaching geometry.
        </p>
        <p>
          The service brake acts at the road wheels and can slow the vehicle while the clutch is open. Engine braking instead absorbs energy through the connected driveline; downshifting raises engine speed and can increase the modeled braking effect. Near standstill, the clutch opens to avoid forcing the engine to zero RPM. The brake pedal overrides accelerator fuel demand in this platform. Pneumatic pressure buildup, brake blending, ABS, wheel slip and an optional retarder are outside the model.
        </p>

        <h3 id="research-converter">Torque converter, fluid coupling and lock-up</h3>
        <p>
          A conventional converter has an engine-driven pump, a turbine connected to its output, a stator that supplies a fluid-reaction path, and a lock-up clutch. At low turbine speed, a held stator redirects returning oil and allows turbine torque to exceed pump torque. As turbine speed approaches pump speed, the stator can freewheel and torque multiplication fades. Lock-up provides a mechanical connection that bypasses hydrodynamic slip.{' '}
          <a
            href="https://www.kalmarottawa.com/49bee8/globalassets/media/279607/279607_OM8491EN_202109.pdf.pdf"
            target="_blank"
            rel="noopener noreferrer"
          >
            [5 · Allison operator's manual, p. 147]
          </a>
        </p>
        <p>
          The comparison shows each rotor separately, animated fluid circulation and the lock-up plate. At stall, the turbine is stationary although output torque can exist: output power is zero. When turbine speed rises, output power increases. Torque multiplication does not multiply energy. With speed ratio <code>s = turbine RPM / pump RPM</code> and torque ratio <code>R = turbine torque / pump torque</code>, efficiency is <code>s × R</code>, and the remaining input power becomes loss.
        </p>
        <p>
          The generic bench assumes 900 Nm pump torque and an illustrative torque ratio that declines from 2.10 at stall to 1.00 at speed ratio 0.85. At 1,200 pump rpm and 35% speed ratio, turbine speed is 420 rpm, turbine torque is about 1,482 Nm, efficiency about 58%, and loss about 48 kW. These are calculated examples from the chosen map, not a converter product specification. Lock-up is ideal and instantaneous here; no lock-up apply transient, oil-temperature model or complete planetary automatic gearbox is simulated.
        </p>
        <p>
          Allison describes its converter-based fully automatic approach and contrasts it with dry-clutch transmissions. That supports the comparison category, not fitment in an Actros 963. The special Mercedes turbo-retarder unit is a fluid-coupling launch/braking solution and should not be inferred to have this conventional stator torque-multiplication behavior.{' '}
          <a href="https://www.allisontransmission.com/innovation-and-technology/the-allison-advantage/torque-converter" target="_blank" rel="noopener noreferrer">
            [6 · Allison]
          </a>{' '}
          <a className="catalogue" href={brochure} target="_blank" rel="noopener noreferrer">
            [2 · p. 32]
          </a>
        </p>

        <h3 id="research-exhaust">Engine air path and exhaust aftertreatment</h3>
        <p>
          The engine view connects combustion with the turbocharger, charge-air cooler and EGR branch. Exhaust energy drives the turbine; the compressor supplies intake air. The exhaust path and mechanical torque path are separate: no shaft connects the exhaust canister to the wheels. Increased modeled load raises the temperature target and combustion glow, while brake overrun reduces the heating target.
        </p>
        <p>
          The functional aftertreatment sequence is DOC oxidation, DPF soot filtration, urea dosing/mixing, SCR reduction of nitrogen oxides and an ammonia-slip treatment stage. These stages perform different chemical tasks. Cold operation limits catalyst activity. Regeneration oxidizes soot trapped in the DPF, while noncombustible ash remains. A primary patent describes these general functions and thermal limitations; it does not establish the exact packaging of every Actros.{' '}
          <a href="https://patents.google.com/patent/US9512761B2/en" target="_blank" rel="noopener noreferrer">
            [7 · Cummins patent US9512761B2]
          </a>
        </p>
        <p>
          In this platform, thermal response and the relative soot index are deliberately accelerated. AdBlue availability changes the explanation and flow animation, but does not implement regulatory inducement or an OEM derating strategy. The regeneration button switches to the stationary bench experiment. Nothing in this demonstration is a service regeneration instruction or an emissions prediction.
        </p>

        <h3 id="research-model">Equations, calibration assumptions and boundaries</h3>
        <div className="equation">
          m × dv/dt = clutch tractive force − rolling resistance − aerodynamic drag − grade force − service braking
          <br />
          J × dω/dt = net engine torque − clutch torque
          <br />
          Gearbox input ω = vehicle speed × |gear ratio| × final drive / rolling radius, when a ratio is selected
        </div>
        <p>
          The driving solver uses small, fixed 5 ms steps. Each step advances the free engine and vehicle speeds, then solves the clutch torque required to close their speed difference. That torque is limited by commanded friction capacity. Below capacity the coupling locks; above capacity the surfaces slip. Gearbox internal inertia is omitted. A simplified efficiency factor accounts for forward and overrun driveline losses. Small numerical losses remain possible during integration and lock capture.
        </p>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Assumed parameter</th>
                <th>Value or rule</th>
                <th>Meaning / limitation</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Vehicle</td>
                <td>18 t default; 8–40 t slider; gradient −8% to +8%</td>
                <td>Illustrative combination mass, not homologation data</td>
              </tr>
              <tr>
                <td>Final drive / tyre</td>
                <td>2.611 / 0.505 m rolling radius</td>
                <td>Not VIN-verified; sets RPM-to-road-speed mapping</td>
              </tr>
              <tr>
                <td>Road losses</td>
                <td>Crr 0.006; CdA 6.5 m²; air 1.225 kg/m³; gravity 9.81 m/s²</td>
                <td>No wind, tyre slip, trailer articulation or road surface model</td>
              </tr>
              <tr>
                <td>Rotating inertia / efficiency</td>
                <td>Engine 4 kg·m²; forward driveline efficiency 0.90</td>
                <td>Combined teaching inertia; reverse power flow uses inverse efficiency</td>
              </tr>
              <tr>
                <td>Clutch capacity</td>
                <td>μ 0.30 × 28,000 N × 1/6 m × 2 faces = 2,800 Nm</td>
                <td>Generic friction parameters; no fade, temperature or wear model</td>
              </tr>
              <tr>
                <td>Launch</td>
                <td>Second gear below 22 t and up to 2% grade; otherwise first</td>
                <td>Selected for demonstration; not a documented OEM launch map</td>
              </tr>
              <tr>
                <td>Upshift</td>
                <td>1,350 + 400 × effective pedal + grade/load allowance, capped at 1,880 rpm</td>
                <td>Next RPM ≥950; hill reserve ≥8%, with a high-RPM override</td>
              </tr>
              <tr>
                <td>Downshift / kickdown</td>
                <td>850 + 200 × effective pedal; kickdown above 92% pedal with RPM &lt;1,350</td>
                <td>Adjacent ratios only; kickdown candidate 1,100–1,900 rpm</td>
              </tr>
              <tr>
                <td>Guards</td>
                <td>2.5 s post-shift dwell, bypassed above 1,900 rpm; requested target 650–2,000 rpm</td>
                <td>Teaching protections; no claim these are production limits</td>
              </tr>
              <tr>
                <td>Shift times</td>
                <td>0.18 / 0.16 / 0.12 / 0.38 / 0.12 / 0.26 / 0.20 s × chosen multiplier</td>
                <td>Total 1.42, 2.84 or 4.26 s; longer shifts also mean longer coasting</td>
              </tr>
              <tr>
                <td>Braking / speed control</td>
                <td>Full service brake = mass × 4 m/s²; engine brake up to 1,200 Nm at 2,000 rpm</td>
                <td>Forward fuel tapers from 87–90 km/h; reverse from 9–12 km/h; this is not a brake speed clamp. Downhill overspeed is possible.</td>
              </tr>
              <tr>
                <td>Stop / direction</td>
                <td>Automatic static hill hold; D↔R requires near-zero speed</td>
                <td>No rollback, stall, air system or driveline shock prediction</td>
              </tr>
              <tr>
                <td>Aftertreatment</td>
                <td>9 s temperature time constant; model SCR threshold 180°C; soot burn threshold 500°C</td>
                <td>Accelerated qualitative behavior, not calibration or service limits</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p>
          The 3D assemblies are procedural educational geometry, not factory CAD: gear teeth, selector layout, valve timing, housing dimensions, clutch mechanism and canister arrangement are illustrative. The gear-pair animation explains paths rather than reproducing each internal tooth count. The open differential imposes different wheel speeds around a common mean; it has no traction or differential-lock model. Rotation slowdown is independent of simulation time. A 1/40 rotation setting slows visible shaft motion while the dashboard still calculates real RPM.
        </p>

        <h3 id="research-experiments">Experiments to try</h3>
        <ol>
          <li>
            <b>Launch:</b> choose “Accelerate from rest.” Inspect the clutch. Engine and disc speeds initially differ; heat appears; then they lock. Watch torque and speed fall into their new relationship at each shift.
          </li>
          <li>
            <b>Gentle versus full demand:</b> reset and compare 30% with 90% accelerator. The visible upshift threshold rises with demand. Reduce simulation time to 0.25× during a shift to inspect all seven stages.
          </li>
          <li>
            <b>Kickdown:</b> load the 50 km/h scenario, then move the accelerator above 92%. Read the proposed target RPM and compare the lower gear's larger wheel-torque multiplication.
          </li>
          <li>
            <b>Hill:</b> use the 40 t / 5% preset. The lower launch gear provides extra wheel torque. Watch the controller hold a gear when a higher one lacks tractive reserve.
          </li>
          <li>
            <b>Brake to stop:</b> load the 80 km/h scenario and apply 30–50% service brake. Observe falling wheel speed, downshift requests, and clutch opening near a stop. Repeat with engine braking selected.
          </li>
          <li>
            <b>Converter:</b> choose its comparison view. Compare stall, 35% speed ratio, near coupling and lock-up. Inspect the stator and compare torque multiplication with efficiency and heat.
          </li>
          <li>
            <b>Controlled clutch slip:</b> switch to Bench mode, select Slip demo, then Engage. Here a bench holds shaft speeds; the controls intentionally isolate friction from vehicle acceleration.
          </li>
          <li>
            <b>Top Torque & EcoRoll:</b> accelerate to highway cruise, then set a 2% uphill grade to observe the Top Torque (+200 Nm) boost preventing downshifts. On a -2% downhill gradient, watch PPC EcoRoll disengage the clutch and idle the engine at 600 RPM for friction-free kinetic coasting.
          </li>
          <li>
            <b>3-Stage Engine Brake & Secondary Retarder:</b> load the 80 km/h scenario on a steep -5% descent and test auxiliary braking. Step through HPEB decompression stages (120 / 230 / 340 kW) and the Voith secondary water retarder (up to 3,500 Nm) to maintain safe speed with zero service-brake wear.
          </li>
          <li>
            <b>OM 471 BSFC Fuel Island:</b> observe the live operating point on the BSFC map. Cruising in 11th or 12th gear between 1,000 and 1,250 RPM tracks directly into the &le;188 g/kWh thermal efficiency sweet spot.
          </li>
        </ol>

        <h3 id="research-sources">Sources / references</h3>
        <p>
          Primary sources reviewed on 11 September 2026. Undated live pages describe the products shown when accessed; they do not retroactively specify every series 963 vehicle. Published anchors, general mechanisms and the app's assumed calibration are separated above.
        </p>
        <ol className="sources-list">
          <li>
            Daimler Truck.{' '}
            <a
              href="https://www.daimlertruck.com/en/newsroom/pressrelease/new-truck-models-of-the-actros-range-now-available-for-order-sales-start-of-actros-f-and-edition-2-48693798"
              target="_blank"
              rel="noopener noreferrer"
            >
              New truck models of the Actros range now available for order: sales start of Actros F and Edition 2.
            </a>{' '}
            Product announcement; family and configuration context.
          </li>
          <li>
            Mercedes-Benz Trucks Powertrain.{' '}
            <a className="catalogue" href={brochure} target="_blank" rel="noopener noreferrer">
              Truck EURO VI Powertrain catalogue.
            </a>{' '}
            PDF; pp. 14, 16, 19, 26, 32–33. Rating, ratios, architecture and TRC distinction.
          </li>
          <li>
            Mercedes-Benz Trucks.{' '}
            <a href="https://www.mercedes-benz-trucks.com/int/en/trucks/actros-l-500-t.html" target="_blank" rel="noopener noreferrer">
              Actros L up to 500 t.
            </a>{' '}
            Live product page; special heavy-haul launch and braking system.
          </li>
          <li>
            Mercedes-Benz Trucks.{' '}
            <a href="https://www.mercedes-benz-trucks.com/int/en/trucks/actros-l.html" target="_blank" rel="noopener noreferrer">
              Actros L with ProCabin.
            </a>{' '}
            Live product page; PPC/navigation and PowerShift Advanced context.
          </li>
          <li>
            Allison Transmission.{' '}
            <a
              href="https://www.kalmarottawa.com/49bee8/globalassets/media/279607/279607_OM8491EN_202109.pdf.pdf"
              target="_blank"
              rel="noopener noreferrer"
            >
              3000 and 4000 Series operator's manual, OM8491EN (September 2021).
            </a>{' '}
            Manufacturer manual hosted by Kalmar Ottawa; section 10.1, p. 147.
          </li>
          <li>
            Allison Transmission.{' '}
            <a href="https://www.allisontransmission.com/innovation-and-technology/the-allison-advantage/torque-converter" target="_blank" rel="noopener noreferrer">
              Torque Converter — The Allison Advantage.
            </a>{' '}
            Live manufacturer overview.
          </li>
          <li>
            Cummins.{' '}
            <a href="https://patents.google.com/patent/US9512761B2/en" target="_blank" rel="noopener noreferrer">
              US9512761B2 (2016).
            </a>{' '}
            Primary patent; general aftertreatment functions and thermal context.
          </li>
        </ol>
      </div>
    </details>
  );
});

ResearchSection.displayName = 'ResearchSection';
