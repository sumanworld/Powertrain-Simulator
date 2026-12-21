// Builds the Actros 963 reference powertrain at real scale (metres).
// X runs from the engine front (−X) to the rear axle (+X); Y is up; Z is to the
// truck's left. Crankshaft axis sits 0.95 m above the ground, axle at 0.505 m.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  boltCircle,
  castTexture,
  brushedTexture,
  gear,
  lathe,
  merge,
  radialRibs,
  shaft,
  splined,
  teethFor,
  tube,
  volute
} from './geometry';

export type SpeedKey =
  | 'crank'
  | 'cam'
  | 'input'
  | 'splitLoose'
  | 'cs'
  | 'main'
  | 'g1'
  | 'g2'
  | 'gR'
  | 'idler'
  | 'sun'
  | 'carrier'
  | 'ring'
  | 'planet'
  | 'out'
  | 'prop'
  | 'crown'
  | 'pinion'
  | 'wheel';

export interface Spinner {
  obj: THREE.Object3D;
  axis: 'x' | 'y' | 'z';
  key: SpeedKey;
  k: number;
}

export interface PartGroup {
  obj: THREE.Group;
  explode: THREE.Vector3;
}

export interface Model {
  root: THREE.Group;
  parts: Map<string, PartGroup[]>;
  spinners: Spinner[];
  pistons: { piston: THREE.Object3D; rod: THREE.Object3D; phase: number; x: number }[];
  shellMaterials: THREE.MeshStandardMaterial[];
  systemExplode: Record<string, THREE.Vector3>;
  systemOf: Map<string, string>;
  crankY: number;
  crankR: number;
  rodL: number;
  glow: Map<string, THREE.Mesh[]>; // power-path meshes keyed by gear state id
}

// Geometry constants shared with the animation (see speeds in viewer.ts).
export const LAYOUT = {
  crankY: 0.95,
  csY: 0.95 - 0.142, // G 211-12 centre distance 142 mm (brochure p. 26)
  axleX: 3.25,
  axleY: 0.505,
  cB: 1.3, // countershaft / input reduction through the high splitter pair
  split: 1.279,
  main: [2.653, 1.604, 1.0],
  range: 4.4,
  axle: 2.611
};

export function buildModel(): Model {
  const root = new THREE.Group();
  const parts = new Map<string, PartGroup[]>();
  const spinners: Spinner[] = [];
  const pistons: Model['pistons'] = [];
  const systemOf = new Map<string, string>();
  const glow = new Map<string, THREE.Mesh[]>();

  // ───────────── Materials
  const cast = castTexture();
  const brushed = brushedTexture();
  const std = (color: string, metalness: number, roughness: number, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
    new THREE.MeshPhysicalMaterial({ color, metalness, roughness, ...extra });
  const M = {
    alu: std('#b4b8bb', 0.78, 0.5, { bumpMap: cast, bumpScale: 0.6, roughnessMap: cast }),
    aluMachined: std('#d4d7da', 0.95, 0.24, { roughnessMap: brushed }),
    enginePaint: std('#2e3338', 0.35, 0.48, { clearcoat: 0.35, clearcoatRoughness: 0.4, bumpMap: cast, bumpScale: 0.4 }),
    cover: std('#1b1e21', 0.2, 0.36, { clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    steel: std('#c8ccd0', 1, 0.26, { roughnessMap: brushed }),
    gearSteel: std('#a3a8ad', 1, 0.3),
    gearDark: std('#7b8086', 1, 0.36),
    darkSteel: std('#5d6268', 1, 0.42),
    hot: std('#6e5a4c', 0.75, 0.58, { bumpMap: cast, bumpScale: 0.8 }),
    bronze: std('#b57c3f', 1, 0.34),
    friction: std('#4d3e33', 0, 0.92, { bumpMap: cast, bumpScale: 1.2 }),
    axlePaint: std('#1d2023', 0.3, 0.5, { clearcoat: 0.3, bumpMap: cast, bumpScale: 0.5 }),
    propPaint: std('#2a2e33', 0.4, 0.42, { clearcoat: 0.4 }),
    rubber: std('#151617', 0, 0.86),
    rim: std('#d2d5d8', 0.85, 0.3, { clearcoat: 0.5 }),
    disc: std('#83868a', 0.95, 0.5, { roughnessMap: brushed }),
    caliper: std('#3a3d41', 0.6, 0.5),
    brass: std('#c9a35b', 1, 0.3),
    blackPlastic: std('#121315', 0, 0.6),
    spring: std('#3c5468', 0.9, 0.35)
  };
  // Shell materials get the cutaway clipping plane and the X-ray mode.
  const shell = (m: THREE.MeshPhysicalMaterial) => {
    const c = m.clone();
    c.side = THREE.DoubleSide;
    shellMaterials.push(c);
    return c;
  };
  const shellMaterials: THREE.MeshStandardMaterial[] = [];
  const S = {
    alu: shell(M.alu),
    enginePaint: shell(M.enginePaint),
    cover: shell(M.cover),
    axlePaint: shell(M.axlePaint),
    bolts: shell(M.darkSteel)
  };

  // ───────────── Helpers
  const part = (id: string, system: string, explode: [number, number, number] = [0, 0, 0]) => {
    const g = new THREE.Group();
    g.name = id;
    root.add(g);
    const list = parts.get(id) ?? [];
    list.push({ obj: g, explode: new THREE.Vector3(...explode) });
    parts.set(id, list);
    systemOf.set(id, system);
    return g;
  };
  const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, p: [number, number, number] = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const pivot = (parent: THREE.Object3D, p: [number, number, number], key?: SpeedKey, k = 1, axis: Spinner['axis'] = 'x') => {
    const g = new THREE.Group();
    g.position.set(...p);
    parent.add(g);
    if (key) spinners.push({ obj: g, axis, key, k });
    return g;
  };
  const tag = (state: string, m: THREE.Mesh) => {
    const list = glow.get(state) ?? [];
    list.push(m);
    glow.set(state, list);
  };

  const Y = LAYOUT.crankY;
  const CY = LAYOUT.csY;

  // ════════════════ ENGINE (OM 471) ════════════════
  const cylX = (i: number) => -3.12 + i * 0.205;
  const crankR = 0.078;
  const rodL = 0.26;
  {
    // Crankcase: ribbed block with a skirt down to the oil pan rail.
    const g = part('engine.block', 'engine', [0, 0, -0.85]);
    mesh(g, new RoundedBoxGeometry(1.36, 0.6, 0.5, 4, 0.035), S.enginePaint, [-2.6, Y + 0.12, 0]);
    mesh(g, new RoundedBoxGeometry(1.36, 0.22, 0.62, 4, 0.03), S.enginePaint, [-2.6, Y - 0.24, 0]);
    // Vertical ribs on both sides
    const ribs: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= 6; i++) {
      for (const z of [-1, 1]) {
        const r = new THREE.BoxGeometry(0.03, 0.5, 0.03);
        r.translate(cylX(i) - 0.1, Y + 0.08, z * 0.255);
        ribs.push(r);
      }
    }
    // Horizontal stiffening belt and main bearing cap bulges
    for (const z of [-1, 1]) {
      const b = new THREE.BoxGeometry(1.34, 0.04, 0.04);
      b.translate(-2.6, Y - 0.1, z * 0.3);
      ribs.push(b);
    }
    mesh(g, merge(ribs), S.enginePaint);
    // Head-bolt row along the deck
    const bolts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      for (const z of [-0.21, 0.21]) {
        const b = new THREE.CylinderGeometry(0.012, 0.012, 0.02, 6);
        b.translate(cylX(i) - 0.1, Y + 0.43, z);
        bolts.push(b);
      }
    }
    mesh(g, merge(bolts), S.bolts);
    // Cylinder liners (visible in the cutaway)
    const liner = M.steel.clone();
    liner.side = THREE.DoubleSide;
    for (let i = 0; i < 6; i++) {
      const l = new THREE.CylinderGeometry(0.072, 0.072, 0.3, 32, 1, true);
      mesh(g, l, liner, [cylX(i), Y + 0.22, 0]);
    }
    // Oil filter / oil cooler module on the intake side
    mesh(g, new RoundedBoxGeometry(0.36, 0.2, 0.06, 3, 0.02), M.alu, [-2.55, Y + 0.02, -0.3]);
    mesh(g, new THREE.CylinderGeometry(0.05, 0.05, 0.16, 28), M.blackPlastic, [-2.42, Y + 0.18, -0.33]);
    mesh(g, new THREE.CylinderGeometry(0.056, 0.056, 0.03, 12), M.blackPlastic, [-2.42, Y + 0.27, -0.33]);
    // Coolant pump and thermostat housing at the front
    mesh(g, lathe([[-0.04, 0.0], [-0.04, 0.09], [0.03, 0.1], [0.05, 0.06], [0.05, 0.0]], 32), M.alu, [-3.38, Y + 0.18, 0.12]);
    mesh(g, tube([[-3.36, Y + 0.3, 0.12], [-3.38, Y + 0.5, 0.1], [-3.45, Y + 0.56, 0.0]], 0.026, 16), M.blackPlastic);
    // Starter motor on the flywheel-housing side
    mesh(g, shaft(0.055, 0.24), M.cover, [-1.98, Y - 0.2, -0.34]);
  }
  {
    const g = part('engine.head', 'engine', [0, 0.62, 0]);
    mesh(g, new RoundedBoxGeometry(1.34, 0.17, 0.5, 4, 0.02), S.enginePaint, [-2.6, Y + 0.52, 0]);
    // Valve cover with longitudinal ribs and six injector bosses
    mesh(g, new RoundedBoxGeometry(1.28, 0.1, 0.42, 6, 0.045), S.cover, [-2.6, Y + 0.655, 0]);
    const cr: THREE.BufferGeometry[] = [];
    for (const z of [-0.12, 0, 0.12]) {
      const r = new THREE.BoxGeometry(1.18, 0.018, 0.02);
      r.translate(-2.6, Y + 0.712, z);
      cr.push(r);
    }
    mesh(g, merge(cr), S.cover);
    for (let i = 0; i < 6; i++) mesh(g, new THREE.CylinderGeometry(0.028, 0.032, 0.03, 20), M.blackPlastic, [cylX(i), Y + 0.72, -0.06]);
  }
  {
    // Two overhead camshafts at half crank speed
    const g = part('engine.camshafts', 'engine', [0, 1.0, 0]);
    for (const z of [-0.09, 0.09]) {
      const p = pivot(g, [-2.6, Y + 0.56, z], 'cam');
      mesh(p, shaft(0.017, 1.28, 16), M.steel);
      for (let i = 0; i < 6; i++) {
        for (const dx of [-0.04, 0.04]) {
          const lobe = new THREE.CylinderGeometry(0.03, 0.03, 0.022, 20);
          lobe.scale(1, 1, 1);
          lobe.rotateZ(Math.PI / 2);
          // Egg-shaped lobe: stretch in Y then rotate by firing phase
          lobe.scale(1, 1.35, 1);
          lobe.translate(0, 0.008, 0);
          lobe.rotateX((i * 2 * Math.PI) / 3 + (z > 0 ? 0.6 : 0));
          mesh(p, lobe, M.gearSteel, [cylX(i) + dx + 2.6, 0, 0]);
        }
      }
      mesh(p, gear(teethFor(0.07), 0.07, 0.02, { bore: 0.012 }), M.gearDark, [-0.66, 0, 0]);
    }
  }
  {
    // Crankshaft: 7 main journals, 6 throws in 3 pairs 120° apart, counterweights
    const g = part('engine.crank', 'engine', [0, -0.35, 0]);
    const p = pivot(g, [0, Y, 0], 'crank');
    const throwAngle = [0, 2.094, 4.189, 4.189, 2.094, 0];
    for (let j = 0; j <= 6; j++) mesh(p, shaft(0.045, 0.06), M.steel, [cylX(j) - 0.1, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const a = throwAngle[i];
      const cy = Math.cos(a) * crankR;
      const cz = Math.sin(a) * crankR;
      mesh(p, shaft(0.042, 0.06), M.steel, [cylX(i), cy, cz]);
      for (const dx of [-0.055, 0.055]) {
        const web = new THREE.BoxGeometry(0.03, 0.2, 0.11);
        web.translate(0, 0.02, 0);
        const cw = new THREE.CylinderGeometry(0.1, 0.1, 0.03, 24, 1, false, -0.9, 1.8);
        cw.rotateZ(Math.PI / 2);
        cw.rotateX(Math.PI);
        const w = merge([web, cw]);
        w.rotateX(-a);
        mesh(p, w, M.gearDark, [cylX(i) + dx, 0, 0]);
      }
    }
    mesh(p, shaft(0.04, 0.2), M.steel, [-3.4, 0, 0]);
    mesh(p, shaft(0.06, 0.05), M.steel, [-1.92, 0, 0]);
    pistonSetup(g, p);
  }
  function pistonSetup(g: THREE.Group, _p: THREE.Group) {
    const pg = part('engine.pistons', 'engine', [0, 0.25, 0]);
    void g;
    const throwAngle = [0, 2.094, 4.189, 4.189, 2.094, 0];
    for (let i = 0; i < 6; i++) {
      const pistonObj = new THREE.Group();
      pistonObj.position.set(cylX(i), Y + crankR + rodL, 0);
      pg.add(pistonObj);
      const body = lathe([
        [-0.06, 0.064],
        [-0.055, 0.066],
        [0.05, 0.066],
        [0.06, 0.06],
        [0.06, 0.0]
      ]);
      body.rotateZ(Math.PI / 2);
      mesh(pistonObj, body, M.aluMachined);
      // Ring grooves
      for (const yy of [0.035, 0.022, 0.009]) mesh(pistonObj, new THREE.TorusGeometry(0.066, 0.0025, 6, 40).rotateX(Math.PI / 2), M.darkSteel, [0, yy, 0]);
      // Combustion bowl hint
      mesh(pistonObj, new THREE.CylinderGeometry(0.035, 0.02, 0.012, 24), M.darkSteel, [0, 0.056, 0]);
      const rodObj = new THREE.Group();
      pg.add(rodObj);
      const rod = new THREE.BoxGeometry(0.025, rodL, 0.04);
      rod.translate(0, rodL / 2, 0);
      const bigEnd = new THREE.CylinderGeometry(0.05, 0.05, 0.04, 24);
      bigEnd.rotateZ(Math.PI / 2);
      const small = new THREE.CylinderGeometry(0.025, 0.025, 0.04, 16);
      small.rotateZ(Math.PI / 2);
      small.translate(0, rodL, 0);
      mesh(rodObj, merge([rod, bigEnd, small]), M.gearSteel);
      pistons.push({ piston: pistonObj, rod: rodObj, phase: throwAngle[i], x: cylX(i) });
    }
  }
  {
    // X-Pulse common rail on the intake side, with six injector lines
    const g = part('engine.rail', 'engine', [0, 0.35, -0.45]);
    mesh(g, shaft(0.017, 1.05, 18), M.steel, [-2.62, Y + 0.48, -0.31]);
    for (const x of [-3.15, -2.09]) mesh(g, shaft(0.024, 0.04, 6), M.darkSteel, [x, Y + 0.48, -0.31]);
    for (let i = 0; i < 6; i++) {
      mesh(g, tube([[cylX(i), Y + 0.48, -0.31], [cylX(i), Y + 0.58, -0.28], [cylX(i), Y + 0.66, -0.17], [cylX(i), Y + 0.7, -0.08]], 0.0055, 16), M.steel);
      // Injector body (shown above the head)
      mesh(g, new THREE.CylinderGeometry(0.014, 0.012, 0.13, 16), M.steel, [cylX(i), Y + 0.66, -0.06]);
    }
    // High-pressure pump at the front
    mesh(g, new RoundedBoxGeometry(0.16, 0.14, 0.12, 3, 0.02), M.alu, [-3.22, Y + 0.25, -0.34]);
    mesh(g, tube([[-3.22, Y + 0.32, -0.34], [-3.2, Y + 0.45, -0.33], [-3.15, Y + 0.48, -0.31]], 0.007, 12), M.steel);
  }
  {
    // Exhaust manifold: two branches (cylinders 1–3 and 4–6), EGR take-off on the front branch
    const g = part('engine.manifold', 'engine', [0, 0.05, 0.42]);
    const z0 = 0.3;
    const front = [0, 1, 2].map((i) => [cylX(i), Y + 0.43, z0] as [number, number, number]);
    const rear = [3, 4, 5].map((i) => [cylX(i), Y + 0.43, z0] as [number, number, number]);
    mesh(g, tube(front.concat([[cylX(2) + 0.14, Y + 0.4, z0 + 0.04]]), 0.04, 32), M.hot);
    mesh(g, tube(rear.slice().reverse().concat([[cylX(3) - 0.04, Y + 0.38, z0 + 0.05]]), 0.045, 32), M.hot);
    for (let i = 0; i < 6; i++) mesh(g, new RoundedBoxGeometry(0.11, 0.1, 0.03, 2, 0.01), M.hot, [cylX(i), Y + 0.43, z0 - 0.03]);
    // EGR pipe back over the engine to the intake (front)
    mesh(g, tube([[cylX(0) - 0.05, Y + 0.45, z0 + 0.02], [-3.32, Y + 0.6, 0.2], [-3.34, Y + 0.68, 0], [-3.3, Y + 0.6, -0.22]], 0.026, 32), M.steel);
    mesh(g, new THREE.CylinderGeometry(0.05, 0.05, 0.32, 24).rotateX(Math.PI / 2), M.alu, [-3.3, Y + 0.48, -0.36]);
  }
  {
    // Asymmetric turbocharger: two unequal turbine inlets, compressor volute
    const g = part('engine.turbo', 'engine', [0, 0.25, 0.8]);
    const tx = -2.45;
    const ty = Y + 0.3;
    const tz = 0.48;
    const turb = volute(0.06, 0.1, 0.05);
    mesh(g, turb, M.hot, [tx + 0.06, ty, tz]).rotation.y = Math.PI / 2;
    const comp = volute(0.07, 0.11, 0.055);
    const cm = mesh(g, comp, M.alu, [tx - 0.12, ty, tz]);
    cm.rotation.y = Math.PI / 2;
    cm.rotation.x = Math.PI;
    mesh(g, shaft(0.05, 0.1), M.darkSteel, [tx - 0.03, ty, tz]);
    // Compressor inlet (air filter side) and charge-air pipe forward to the cooler
    mesh(g, lathe([[-0.07, 0.065], [0, 0.06], [0.0, 0.0]]), M.alu, [tx - 0.2, ty, tz]);
    mesh(g, tube([[tx - 0.27, ty, tz], [tx - 0.4, ty + 0.02, tz + 0.02], [tx - 0.55, ty + 0.14, tz + 0.06], [tx - 0.75, ty + 0.2, tz + 0.06]], 0.05, 24), M.blackPlastic);
    mesh(g, tube([[tx - 0.12, ty + 0.1, tz + 0.02], [tx - 0.26, ty + 0.15, tz + 0.05], [-3.05, ty + 0.12, tz + 0.05], [-3.36, ty - 0.04, 0.38], [-3.42, Y - 0.22, 0.3]], 0.034, 40), M.aluMachined);
    // Unequal turbine inlets from the two manifold branches
    mesh(g, tube([[cylX(2) + 0.14, Y + 0.4, 0.34], [tx + 0.04, ty - 0.02, tz - 0.06]], 0.034, 10), M.hot);
    mesh(g, tube([[cylX(3) - 0.04, Y + 0.38, 0.35], [tx + 0.1, ty - 0.04, tz - 0.06]], 0.044, 10), M.hot);
    // Downpipe back towards the exhaust system
    mesh(g, tube([[tx + 0.1, ty, tz + 0.06], [tx + 0.2, ty - 0.12, tz + 0.12], [tx + 0.24, Y - 0.25, tz + 0.12], [tx + 0.26, Y - 0.5, tz + 0.1]], 0.055, 32), M.steel);
    // Rotating wheel (visible through the inlet)
    const wheel = pivot(g, [tx - 0.21, ty, tz], 'crank', 18);
    for (let b = 0; b < 10; b++) {
      const blade = new THREE.BoxGeometry(0.04, 0.05, 0.004);
      blade.translate(0, 0.025, 0);
      blade.rotateX((b / 10) * Math.PI * 2);
      mesh(wheel, blade, M.aluMachined);
    }
  }
  {
    const g = part('engine.oilpan', 'engine', [0, -0.45, 0]);
    const pan = new RoundedBoxGeometry(1.3, 0.2, 0.52, 4, 0.04);
    mesh(g, pan, S.cover, [-2.6, Y - 0.45, 0]);
    // Deeper sump at the front
    mesh(g, new RoundedBoxGeometry(0.5, 0.12, 0.42, 4, 0.04), S.cover, [-2.95, Y - 0.58, 0]);
    const b: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 12; i++) {
      for (const z of [-0.27, 0.27]) {
        const h = new THREE.CylinderGeometry(0.008, 0.008, 0.015, 6);
        h.translate(-3.2 + i * 0.11, Y - 0.35, z);
        b.push(h);
      }
    }
    mesh(g, merge(b), S.bolts);
  }
  {
    const g = part('engine.damper', 'engine', [-0.45, 0, 0]);
    mesh(g, new RoundedBoxGeometry(0.08, 0.6, 0.5, 4, 0.04), S.enginePaint, [-3.31, Y + 0.12, 0]);
    const p = pivot(g, [-3.42, Y, 0], 'crank');
    mesh(p, lathe([[-0.04, 0.05], [-0.04, 0.17], [0.04, 0.17], [0.04, 0.05]]), M.gearDark);
    mesh(p, new THREE.TorusGeometry(0.15, 0.006, 6, 60).rotateY(Math.PI / 2), M.steel, [-0.042, 0, 0]);
    mesh(p, boltCircle(6, 0.08, 0.009, -1), M.darkSteel, [-0.045, 0, 0]);
  }
  {
    const g = part('engine.flywheelHousing', 'engine', [0, 0, -0.5]);
    mesh(g, lathe([[-1.94, 0.24], [-1.92, 0.33], [-1.88, 0.36], [-1.85, 0.36], [-1.84, 0.34], [-1.84, 0.33]], 56), S.enginePaint, [0, Y, 0]);
    mesh(g, boltCircle(12, 0.345, 0.011, 1), S.bolts, [-1.835, Y, 0]);
  }

  // ════════════════ CLUTCH ════════════════
  {
    const g = part('clutch.flywheel', 'clutch', [-0.35, 0, 0]);
    const p = pivot(g, [-1.865, Y, 0], 'crank');
    mesh(p, lathe([[-0.03, 0.05], [-0.03, 0.27], [0.03, 0.27], [0.03, 0.22], [0.02, 0.2], [0.02, 0.05]], 64), M.steel);
    mesh(p, gear(teethFor(0.29, 0.007), 0.29, 0.03, { bore: 0.265 }), M.gearDark, [-0.005, 0, 0]);
    mesh(p, boltCircle(8, 0.07, 0.01, -1), M.darkSteel, [-0.032, 0, 0]);
  }
  {
    const g = part('clutch.disc', 'clutch', [-0.15, 0, 0]);
    const p = pivot(g, [-1.835, Y, 0], 'input');
    // Two friction rings on a steel carrier
    mesh(p, lathe([[-0.009, 0.14], [-0.009, 0.215], [0.009, 0.215], [0.009, 0.14]], 64), M.friction);
    mesh(p, lathe([[-0.004, 0.06], [-0.004, 0.14], [0.004, 0.14], [0.004, 0.06]], 48), M.steel);
    // Torsion damper springs in the hub
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sp = new THREE.CylinderGeometry(0.012, 0.012, 0.05, 12);
      sp.rotateX(Math.PI / 2);
      sp.rotateX(a);
      mesh(p, sp, M.spring, [0, Math.cos(a) * 0.09, Math.sin(a) * 0.09]);
    }
    mesh(p, splined(0.035, 0.05, 16), M.steel);
  }
  {
    const g = part('clutch.pressure', 'clutch', [0.02, 0, 0]);
    const p = pivot(g, [-1.81, Y, 0], 'crank');
    mesh(p, lathe([[-0.012, 0.14], [-0.012, 0.215], [0.012, 0.215], [0.012, 0.14]], 64), M.steel);
    // Cover with windows
    mesh(p, lathe([[-0.015, 0.265], [0.04, 0.265], [0.05, 0.24], [0.05, 0.2]], 64), M.gearDark);
    // Diaphragm spring fingers
    for (let i = 0; i < 18; i++) {
      const f = new THREE.BoxGeometry(0.006, 0.13, 0.022);
      f.translate(0, 0.12, 0);
      f.rotateZ(0.12);
      f.rotateX((i / 18) * Math.PI * 2);
      mesh(p, f, M.spring, [0.04, 0, 0]);
    }
    mesh(p, boltCircle(9, 0.25, 0.008, 1), M.darkSteel, [0.05, 0, 0]);
  }
  {
    const g = part('clutch.release', 'clutch', [0.22, 0, 0.3]);
    mesh(g, lathe([[-0.02, 0.045], [-0.02, 0.07], [0.02, 0.07], [0.02, 0.045]]), M.steel, [-1.745, Y, 0]);
    // Actuator cylinder on the bell, with fork
    mesh(g, shaft(0.045, 0.2), M.alu, [-1.7, Y + 0.08, 0.36]);
    mesh(g, new THREE.BoxGeometry(0.02, 0.24, 0.03), M.darkSteel, [-1.74, Y + 0.02, 0.12]);
    mesh(g, tube([[-1.6, Y + 0.08, 0.36], [-1.55, Y + 0.15, 0.36], [-1.45, Y + 0.32, 0.25]], 0.006, 12), M.blackPlastic);
  }

  // ════════════════ G 211-12 GEARBOX ════════════════
  // Pitch radii chosen so every mesh has a 142 mm centre distance and the
  // animated speeds reproduce the published ratios (see viewer speeds()).
  const cd = 0.142;
  const pair = (r: number) => [cd / (1 + r), (cd * r) / (1 + r)]; // [driver, driven] for ratio driven/driver
  const [k2In, k2Cs] = pair(LAYOUT.cB); // high splitter pair
  const [k1In, k1Cs] = pair(LAYOUT.cB * LAYOUT.split); // low splitter pair
  const [g1Cs, g1Main] = pair(LAYOUT.main[0] / LAYOUT.cB);
  const [g2Cs, g2Main] = pair(LAYOUT.main[1] / LAYOUT.cB);
  const gx = { k1: -1.6, sync: -1.555, k2: -1.51, s23: -1.455, g2: -1.39, g1: -1.29, s1R: -1.235, gR: -1.18, range: -1.02, out: -0.82 };
  const helix = 0.45;
  {
    const g = part('gbx.housing', 'gearbox', [0, 0, -0.75]);
    // Clutch bell
    mesh(g, lathe([[-1.84, 0.33], [-1.84, 0.36], [-1.82, 0.36], [-1.72, 0.3], [-1.66, 0.26], [-1.64, 0.25]], 56), S.alu, [0, Y, 0]);
    mesh(g, radialRibs(14, 0.26, 0.345, -1.8, -1.69, 0.01), S.alu, [0, Y, 0]);
    // Main case: rounded box around the two shafts with bolted flanges
    const main = new RoundedBoxGeometry(0.5, 0.42, 0.42, 5, 0.06);
    mesh(g, main, S.alu, [-1.39, Y - 0.06, 0]);
    const fl = new RoundedBoxGeometry(0.03, 0.47, 0.47, 3, 0.03);
    mesh(g, fl, S.alu, [-1.64, Y - 0.06, 0]);
    mesh(g, fl.clone(), S.alu, [-1.13, Y - 0.06, 0]);
    // Ribs on the case
    const r: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      for (const z of [-0.215, 0.215]) {
        const b = new THREE.BoxGeometry(0.015, 0.36, 0.02);
        b.translate(-1.6 + i * 0.085, Y - 0.06, z);
        r.push(b);
      }
    }
    mesh(g, merge(r), S.alu);
    // Range housing (round)
    mesh(g, lathe([[-1.13, 0.2], [-1.12, 0.215], [-0.92, 0.2], [-0.88, 0.16], [-0.85, 0.09], [-0.85, 0.07]], 56), S.alu, [0, Y, 0]);
    mesh(g, radialRibs(10, 0.15, 0.215, -1.11, -0.92, 0.01), S.alu, [0, Y, 0]);
    // Bolt rows on the flanges
    const bolts: THREE.BufferGeometry[] = [];
    for (const x of [-1.66, -1.115]) {
      for (let i = 0; i < 6; i++) {
        for (const [dy, dz] of [
          [-0.2, -0.24 + i * 0.096],
          [0.17, -0.24 + i * 0.096]
        ]) {
          const b = new THREE.CylinderGeometry(0.009, 0.009, 0.016, 6);
          b.rotateZ(Math.PI / 2);
          b.translate(x, Y - 0.06 + dy, dz);
          bolts.push(b);
        }
      }
    }
    mesh(g, merge(bolts), S.bolts);
    // Engine mounting bracket (engine suspension integrated in housing)
    for (const z of [-1, 1]) mesh(g, new RoundedBoxGeometry(0.12, 0.08, 0.12, 2, 0.015), S.alu, [-1.3, Y - 0.08, z * 0.27]);
    // Drain and fill plugs
    mesh(g, shaft(0.014, 0.02, 6), S.bolts, [-1.36, Y - 0.28, 0.12]);
  }
  {
    const g = part('gbx.input', 'gearbox', [-0.28, 0, 0]);
    const p = pivot(g, [0, Y, 0], 'input');
    mesh(p, splined(0.03, 0.16), M.steel, [-1.82, 0, 0]);
    mesh(p, shaft(0.034, 0.14), M.steel, [-1.68, 0, 0]);
    // Low splitter gear (input side) – always meshed with the countershaft
    const k1 = mesh(p, gear(teethFor(k1In), k1In, 0.04, { bore: 0.02, helix }), M.gearSteel, [gx.k1, 0, 0]);
    tag('split-L', k1);
    // High splitter / 3rd gear (input side, loose on its bearing)
    const pl = pivot(g, [0, Y, 0], 'splitLoose');
    const k2 = mesh(pl, gear(teethFor(k2In), k2In, 0.045, { bore: 0.02, helix }), M.gearSteel, [gx.k2, 0, 0]);
    tag('split-H', k2);
    tag('main-3', k2);
  }
  {
    const g = part('gbx.splitterSync', 'gearbox', [-0.15, 0.32, 0]);
    const p = pivot(g, [0, Y, 0], 'input');
    mesh(p, lathe([[-0.02, 0.035], [-0.02, 0.052], [0.02, 0.052], [0.02, 0.035]]), M.steel, [gx.sync, 0, 0]);
    // Friction cones (bronze) either side
    for (const dx of [-0.024, 0.024]) mesh(p, lathe([[-0.004, 0.03], [-0.004, 0.044], [0.004, 0.041], [0.004, 0.03]]), M.bronze, [gx.sync + dx, 0, 0]);
    mesh(p, new THREE.TorusGeometry(0.053, 0.006, 8, 40).rotateY(Math.PI / 2), M.gearDark, [gx.sync, 0, 0]);
  }
  {
    const g = part('gbx.mainshaft', 'gearbox', [0, 0.42, 0]);
    const p = pivot(g, [0, Y, 0], 'main');
    mesh(p, splined(0.03, 0.42, 20), M.steel, [-1.27, 0, 0]);
    // Dog sleeves (locked to the mainshaft)
    for (const x of [gx.s23, gx.s1R]) {
      mesh(p, lathe([[-0.018, 0.034], [-0.018, 0.058], [0.018, 0.058], [0.018, 0.034]]), M.steel, [x, 0, 0]);
      mesh(p, new THREE.TorusGeometry(0.06, 0.006, 8, 40).rotateY(Math.PI / 2), M.gearDark, [x, 0, 0]);
      // Dog teeth
      const dogs: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 12; i++) {
        const d = new THREE.BoxGeometry(0.012, 0.012, 0.01);
        d.translate(0.024, 0.045, 0);
        d.rotateX((i / 12) * Math.PI * 2);
        dogs.push(d);
        const d2 = d.clone();
        d2.translate(-0.048, 0, 0);
        dogs.push(d2);
      }
      mesh(p, merge(dogs), M.gearDark, [x, 0, 0]);
    }
    // Loose gears (each on its own needle bearing → own speed)
    const l2 = pivot(g, [0, Y, 0], 'g2');
    tag('main-2', mesh(l2, gear(teethFor(g2Main), g2Main, 0.045, { bore: 0.032, helix: -helix }), M.gearSteel, [gx.g2, 0, 0]));
    const l1 = pivot(g, [0, Y, 0], 'g1');
    tag('main-1', mesh(l1, gear(teethFor(g1Main), g1Main, 0.05, { bore: 0.032, helix: -helix }), M.gearSteel, [gx.g1, 0, 0]));
    const lR = pivot(g, [0, Y, 0], 'gR');
    tag('main-R', mesh(lR, gear(teethFor(g1Main), g1Main, 0.04, { bore: 0.032 }), M.gearDark, [gx.gR, 0, 0]));
  }
  {
    const g = part('gbx.countershaft', 'gearbox', [0, -0.34, 0]);
    const p = pivot(g, [0, CY, 0], 'cs');
    mesh(p, shaft(0.028, 0.6), M.steel, [-1.36, 0, 0]);
    tag('split-L', mesh(p, gear(teethFor(k1Cs), k1Cs, 0.04, { bore: 0.02, helix: -helix }), M.gearSteel, [gx.k1, 0, 0]));
    const ck2 = mesh(p, gear(teethFor(k2Cs), k2Cs, 0.045, { bore: 0.02, helix: -helix }), M.gearSteel, [gx.k2, 0, 0]);
    tag('split-H', ck2);
    tag('main-2', mesh(p, gear(teethFor(g2Cs), g2Cs, 0.045, { bore: 0.02, helix }), M.gearSteel, [gx.g2, 0, 0]));
    tag('main-1', mesh(p, gear(teethFor(g1Cs), g1Cs, 0.05, { bore: 0.02, helix }), M.gearSteel, [gx.g1, 0, 0]));
    tag('main-R', mesh(p, gear(teethFor(g1Cs), g1Cs, 0.04, { bore: 0.02 }), M.gearDark, [gx.gR, 0, 0]));
    // Bearings
    for (const x of [-1.645, -1.08]) mesh(p, lathe([[-0.012, 0.028], [-0.012, 0.05], [0.012, 0.05], [0.012, 0.028]]), M.steel, [x, 0, 0]);
  }
  {
    // Reverse idler sits beside the two shafts and meshes with both R gears.
    const g = part('gbx.reverseIdler', 'gearbox', [0, 0, 0.35]);
    const ri = 0.036;
    // Solve the idler centre in the YZ plane.
    const a = g1Cs + ri;
    const b = g1Main + ri;
    const yy = (a * a - b * b + cd * cd) / (2 * cd); // distance from countershaft toward mainshaft
    const zz = Math.sqrt(Math.max(a * a - yy * yy, 0));
    const p = pivot(g, [0, CY + yy, zz], 'idler');
    mesh(p, gear(teethFor(ri), ri, 0.04, { bore: 0.012 }), M.gearDark, [gx.gR, 0, 0]);
    mesh(g, shaft(0.012, 0.08), M.steel, [gx.gR, CY + yy, zz]);
    tag('main-R', p.children[0] as THREE.Mesh);
  }
  {
    const g = part('gbx.csBrake', 'gearbox', [0.2, -0.22, 0]);
    const p = pivot(g, [0, CY, 0], 'cs');
    mesh(p, lathe([[-0.006, 0.03], [-0.006, 0.075], [0.006, 0.075], [0.006, 0.03]], 40), M.disc, [-1.05, 0, 0]);
    mesh(g, new RoundedBoxGeometry(0.05, 0.07, 0.06, 2, 0.01), M.alu, [-1.05, CY - 0.075, 0]);
    mesh(g, shaft(0.02, 0.06), M.darkSteel, [-1.05, CY - 0.12, 0]);
  }
  {
    // Planetary range group: sun on the mainshaft, five planets, carrier to output, ring gear
    const g = part('gbx.range', 'gearbox', [0.3, 0, 0]);
    const sunR = 0.037;
    const plR = 0.044;
    const ringR = 0.125;
    const sun = pivot(g, [0, Y, 0], 'sun');
    tag('range-L', mesh(sun, gear(teethFor(sunR, 0.0055), sunR, 0.06, { bore: 0.015 }), M.gearSteel, [gx.range, 0, 0]));
    const carrier = pivot(g, [0, Y, 0], 'carrier');
    mesh(carrier, lathe([[-0.004, 0.02], [-0.004, 0.11], [0.004, 0.11], [0.004, 0.02]], 48), M.gearDark, [gx.range - 0.036, 0, 0]);
    mesh(carrier, lathe([[-0.004, 0.03], [-0.004, 0.11], [0.004, 0.11], [0.004, 0.03]], 48), M.gearDark, [gx.range + 0.036, 0, 0]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const pc = new THREE.Group();
      pc.position.set(gx.range, Math.cos(a) * (sunR + plR), Math.sin(a) * (sunR + plR));
      carrier.add(pc);
      const pp = new THREE.Group();
      pc.add(pp);
      spinners.push({ obj: pp, axis: 'x', key: 'planet', k: 1 });
      tag('range-L', mesh(pp, gear(teethFor(plR, 0.0055), plR, 0.06, { bore: 0.008 }), M.gearSteel));
      mesh(pc, shaft(0.008, 0.08, 10), M.steel);
    }
    const ring = pivot(g, [0, Y, 0], 'ring');
    tag('range-L', mesh(ring, gear(teethFor(ringR, 0.0055), ringR, 0.06, { internal: true, outerR: 0.15 }), M.gearDark, [gx.range, 0, 0]));
    // Range synchroniser sleeve
    mesh(ring, lathe([[-0.012, 0.12], [-0.012, 0.16], [0.012, 0.16], [0.012, 0.12]], 48), M.bronze, [gx.range + 0.07, 0, 0]);
  }
  {
    const g = part('gbx.output', 'gearbox', [0.42, 0, 0]);
    const p = pivot(g, [0, Y, 0], 'out');
    mesh(p, splined(0.032, 0.12), M.steel, [-0.92, 0, 0]);
    mesh(p, lathe([[-0.03, 0.04], [-0.03, 0.065], [0.0, 0.07], [0.0, 0.1], [0.018, 0.1], [0.018, 0.04]], 48), M.steel, [gx.out, 0, 0]);
    mesh(p, boltCircle(8, 0.083, 0.008, 1), M.darkSteel, [gx.out + 0.02, 0, 0]);
  }
  {
    const g = part('gbx.shiftModule', 'gearbox', [0, 0.55, 0]);
    mesh(g, new RoundedBoxGeometry(0.34, 0.1, 0.26, 3, 0.02), M.alu, [-1.39, Y + 0.2, 0]);
    for (let i = 0; i < 3; i++) mesh(g, shaft(0.03, 0.12), M.cover, [-1.47 + i * 0.08, Y + 0.27, -0.06 + i * 0.06]);
    mesh(g, new RoundedBoxGeometry(0.12, 0.06, 0.1, 2, 0.01), M.blackPlastic, [-1.27, Y + 0.28, 0.06]);
    // Selector rods down into the case
    for (const [x, z] of [
      [-1.455, 0.06],
      [-1.235, 0.06],
      [-1.555, -0.06]
    ]) mesh(g, new THREE.CylinderGeometry(0.008, 0.008, 0.14, 10), M.steel, [x, Y + 0.1, z]);
  }
  {
    const g = part('gbx.oilPump', 'gearbox', [-0.15, -0.25, 0]);
    mesh(g, shaft(0.04, 0.05), M.alu, [-1.67, CY, 0]);
    const p = pivot(g, [-1.67, CY, 0], 'cs');
    mesh(p, gear(10, 0.022, 0.02, { bore: 0.006 }), M.gearDark);
  }

  // ════════════════ SECONDARY RETARDER ════════════════
  {
    const g = part('ret.unit', 'retarder', [0.7, 0, 0]);
    mesh(g, lathe([[-0.8, 0.12], [-0.79, 0.21], [-0.74, 0.23], [-0.62, 0.23], [-0.58, 0.2], [-0.56, 0.12], [-0.56, 0.06]], 56), S.alu, [0, Y, 0]);
    mesh(g, radialRibs(16, 0.2, 0.235, -0.77, -0.6, 0.008), S.alu, [0, Y, 0]);
    mesh(g, boltCircle(12, 0.215, 0.009, -1), S.bolts, [-0.795, Y, 0]);
    // Coolant connections (heat goes into the cooling system)
    mesh(g, tube([[-0.68, Y + 0.22, 0.05], [-0.66, Y + 0.33, 0.1], [-0.6, Y + 0.38, 0.18]], 0.02, 14), M.blackPlastic);
    mesh(g, tube([[-0.68, Y - 0.22, 0.05], [-0.66, Y - 0.32, 0.12], [-0.6, Y - 0.36, 0.2]], 0.02, 14), M.blackPlastic);
    // Stator (fixed) and rotor (spins with output)
    const vanes = (n: number, x0: number, dir: 1 | -1) => {
      const geos: THREE.BufferGeometry[] = [lathe([[x0, 0.06], [x0, 0.19], [x0 + 0.01 * dir, 0.19], [x0 + 0.01 * dir, 0.06]], 48)];
      for (let i = 0; i < n; i++) {
        const v = new THREE.BoxGeometry(0.04, 0.12, 0.004);
        v.rotateY(0.6 * dir);
        v.translate(x0 + 0.02 * dir, 0.125, 0);
        v.rotateX((i / n) * Math.PI * 2);
        geos.push(v);
      }
      return merge(geos);
    };
    mesh(g, vanes(28, -0.72, 1), M.alu, [0, Y, 0]);
    const rp = pivot(g, [0, Y, 0], 'out');
    mesh(rp, vanes(30, -0.63, -1), M.steel);
    mesh(rp, shaft(0.03, 0.26), M.steel, [-0.67, 0, 0]);
    mesh(rp, lathe([[-0.02, 0.04], [-0.02, 0.09], [0.015, 0.09], [0.015, 0.04]], 40), M.steel, [-0.53, 0, 0]);
  }

  // ════════════════ PROPELLER SHAFT ════════════════
  const propA = new THREE.Vector3(-0.48, Y, 0);
  const propB = new THREE.Vector3(LAYOUT.axleX - 0.42, LAYOUT.axleY + 0.04, 0);
  {
    const g = part('prop.shaft', 'driveline', [0.95, 0.15, 0]);
    const dir = propB.clone().sub(propA);
    const len = dir.length();
    const holder = new THREE.Group();
    holder.position.copy(propA);
    holder.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.clone().normalize());
    g.add(holder);
    const p = pivot(holder, [0, 0, 0], 'prop');
    const yoke = () => {
      const y = new THREE.Group();
      const ear = new THREE.BoxGeometry(0.05, 0.03, 0.025);
      for (const s of [-1, 1]) mesh(y, ear.clone(), M.gearDark, [0.035, s * 0.045, 0]);
      mesh(y, lathe([[0, 0.03], [0, 0.06], [0.012, 0.06], [0.012, 0.03]], 32), M.gearDark);
      // Cross spider
      mesh(y, new THREE.CylinderGeometry(0.011, 0.011, 0.1, 12), M.steel, [0.055, 0, 0]);
      mesh(y, new THREE.CylinderGeometry(0.011, 0.011, 0.1, 12).rotateX(Math.PI / 2), M.steel, [0.055, 0, 0]);
      for (const s of [-1, 1]) mesh(y, new THREE.BoxGeometry(0.05, 0.025, 0.03), M.gearDark, [0.08, 0, s * 0.045]);
      return y;
    };
    const y1 = yoke();
    p.add(y1);
    const y2 = yoke();
    y2.rotation.y = Math.PI;
    y2.position.x = len;
    p.add(y2);
    mesh(p, splined(0.035, 0.2, 16), M.steel, [0.2, 0, 0]);
    mesh(p, shaft(0.042, 0.06), M.propPaint, [0.32, 0, 0]);
    mesh(p, shaft(0.055, len - 0.48, 32), M.propPaint, [len / 2 + 0.1, 0, 0]);
    // Balance weights
    mesh(p, new THREE.BoxGeometry(0.03, 0.005, 0.02), M.steel, [len * 0.3, 0.057, 0]);
    mesh(p, new THREE.BoxGeometry(0.03, 0.005, 0.02), M.steel, [len * 0.72, -0.057, 0]);
  }

  // ════════════════ R 440 REAR AXLE ════════════════
  const AX = LAYOUT.axleX;
  const AY = LAYOUT.axleY;
  const crownR = 0.22; // 440 mm ring gear (brochure p. 53)
  const hypoidOffset = 0.04;
  {
    const g = part('axle.housing', 'axle', [0, -0.55, 0]);
    // Banjo bulge
    const banjo = new THREE.SphereGeometry(0.3, 48, 32);
    banjo.scale(0.75, 1, 0.62);
    mesh(g, banjo, S.axlePaint, [AX, AY, 0]);
    // Rear cover
    const rc = new THREE.SphereGeometry(0.24, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2);
    rc.rotateZ(-Math.PI / 2);
    rc.scale(0.35, 1, 1);
    mesh(g, rc, S.axlePaint, [AX + 0.18, AY, 0]);
    // Final-drive carrier neck towards the prop shaft
    mesh(g, lathe([[-0.36, 0.09], [-0.3, 0.1], [-0.2, 0.17], [-0.12, 0.22], [-0.1, 0.22]], 48), S.axlePaint, [AX, AY - hypoidOffset, 0]);
    mesh(g, boltCircle(14, 0.2, 0.01, -1), S.bolts, [AX - 0.105, AY - hypoidOffset, 0]);
    // Axle tubes to the wheel ends
    for (const s of [-1, 1]) {
      const t = new THREE.CylinderGeometry(0.075, 0.09, 0.66, 32, 1, true);
      t.rotateX(Math.PI / 2);
      mesh(g, t, S.axlePaint, [AX, AY, s * 0.52]);
      // Spring seats
      mesh(g, new RoundedBoxGeometry(0.22, 0.04, 0.16, 2, 0.01), S.axlePaint, [AX, AY + 0.1, s * 0.465]);
    }
  }
  {
    const g = part('axle.pinion', 'axle', [-0.4, 0, 0]);
    const p = pivot(g, [0, AY - hypoidOffset, 0], 'pinion');
    mesh(p, gear(11, 0.055, 0.11, { taper: 0.35, helix: 0.9, bore: 0.0 }), M.gearSteel, [AX - 0.17, 0, -0.0]);
    mesh(p, shaft(0.035, 0.22), M.steel, [AX - 0.33, 0, 0]);
    mesh(p, lathe([[-0.02, 0.04], [-0.02, 0.09], [0.012, 0.09], [0.012, 0.04]], 40), M.steel, [AX - 0.43, 0, 0]);
    mesh(p, boltCircle(8, 0.075, 0.007, -1), M.darkSteel, [AX - 0.45, 0, 0]);
  }
  {
    const g = part('axle.crown', 'axle', [0, 0.1, -0.35]);
    const p = pivot(g, [AX, AY, 0], 'crown', 1, 'z');
    // Face-cut crown wheel: a deep ring with tapered, curved (spiral) teeth on a backing flange
    const crown = gear(Math.round(11 * LAYOUT.axle), crownR - 0.012, 0.075, { taper: 0.22, helix: -0.35, bore: 0.14, steps: 6 });
    crown.rotateY(Math.PI / 2);
    mesh(p, crown, M.gearSteel, [0, 0, 0.07]);
    const flange = lathe([[-0.02, 0.1], [-0.02, 0.2], [0.012, 0.2], [0.012, 0.1]], 64);
    flange.rotateY(Math.PI / 2);
    mesh(p, flange, M.gearDark, [0, 0, 0.022]);
    mesh(p, boltCircle(16, 0.14, 0.008, 1).rotateY(Math.PI / 2), M.darkSteel, [0, 0, 0.02]);
  }
  {
    const g = part('axle.diff', 'axle', [0, 0.5, 0]);
    const p = pivot(g, [AX, AY, 0], 'crown', 1, 'z');
    const caseG = lathe([[-0.1, 0.05], [-0.08, 0.1], [0.05, 0.12], [0.08, 0.06]], 40);
    caseG.rotateY(Math.PI / 2);
    const cm = mesh(p, caseG, M.gearDark);
    cm.scale.set(1, 1, 1);
    // Spider with four planet bevel gears
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const bg = gear(12, 0.03, 0.025, { taper: 0.35, bore: 0.008 });
      const m = mesh(p, bg, M.gearSteel, [Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0]);
      m.rotation.z = a + Math.PI;
    }
    for (const s of [-1, 1]) {
      const sg = gear(18, 0.045, 0.03, { taper: 0.3, bore: 0.012 });
      sg.rotateY((-Math.PI / 2) * s);
      mesh(p, sg, M.gearSteel, [0, 0, s * 0.05]);
    }
  }
  {
    const g = part('axle.shafts', 'axle', [0, 0.32, 0]);
    for (const s of [-1, 1]) {
      const p = pivot(g, [AX, AY, 0], 'wheel', 1, 'z');
      const sh = new THREE.CylinderGeometry(0.028, 0.028, 0.86, 20);
      sh.rotateX(Math.PI / 2);
      mesh(p, sh, M.steel, [0, 0, s * 0.5]);
    }
  }
  for (const s of [-1, 1]) {
    const g = part('axle.wheelEnds', 'axle', [0, 0, s * 0.55]);
    const p = pivot(g, [AX, AY, s * 0.95], 'wheel', 1, 'z');
    // Hub
    const hub = lathe([[-0.11, 0.08], [-0.1, 0.13], [0.06, 0.13], [0.08, 0.1], [0.1, 0.06]], 40);
    hub.rotateY((Math.PI / 2) * s);
    mesh(p, hub, M.gearDark);
    // Brake disc with vent slots
    const disc = lathe([[-0.022, 0.12], [-0.022, 0.215], [0.022, 0.215], [0.022, 0.12]], 64);
    disc.rotateY(Math.PI / 2);
    mesh(p, disc, M.disc, [0, 0, -s * 0.07]);
    // Twin tyres + rims
    for (const tz of [0.02, 0.36]) {
      const tyre = new THREE.TorusGeometry(0.39, 0.115, 20, 64);
      tyre.scale(1, 1, 1.32);
      mesh(p, tyre, M.rubber, [0, 0, s * tz]);
      const rim = lathe([[-0.13, 0.27], [-0.13, 0.29], [0.13, 0.29], [0.13, 0.27]], 48);
      rim.rotateY(Math.PI / 2);
      mesh(p, rim, M.rim, [0, 0, s * tz]);
      const face = new THREE.CylinderGeometry(0.27, 0.27, 0.01, 48);
      face.rotateX(Math.PI / 2);
      mesh(p, face, M.rim, [0, 0, s * (tz + 0.08)]);
      // Hand holes and nuts
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const nut = new THREE.CylinderGeometry(0.014, 0.014, 0.03, 6);
        nut.rotateX(Math.PI / 2);
        mesh(p, nut, M.steel, [Math.cos(a) * 0.17, Math.sin(a) * 0.17, s * (tz + 0.095)]);
      }
      // Tread blocks
      const tread: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const b = new THREE.BoxGeometry(0.04, 0.012, 0.25);
        b.translate(0, 0.497, 0);
        b.rotateZ(a);
        tread.push(b);
      }
      mesh(p, merge(tread), M.rubber, [0, 0, s * tz]);
    }
    // Caliper (fixed, not spinning)
    mesh(g, new RoundedBoxGeometry(0.11, 0.16, 0.09, 3, 0.02), M.caliper, [AX - 0.16, AY + 0.1, s * (0.95 - 0.07)]);
  }

  const systemExplode: Record<string, THREE.Vector3> = {
    engine: new THREE.Vector3(-1.1, 0, 0),
    clutch: new THREE.Vector3(-0.45, 0, 0),
    gearbox: new THREE.Vector3(0, 0, 0),
    retarder: new THREE.Vector3(0.25, 0, 0),
    driveline: new THREE.Vector3(0.4, 0, 0),
    axle: new THREE.Vector3(1.0, 0, 0)
  };

  return { root, parts, spinners, pistons, shellMaterials, systemExplode, systemOf, crankY: Y, crankR, rodL, glow };
}
