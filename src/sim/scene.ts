import { PART, UI } from '../palette';
import * as THREE from 'three';
import { SimState, CalculatedValues } from '../types';
import { converterResult } from './physics';
import { GearboxSnapshot, gearboxSnapshot } from './gearbox';

const T = THREE;
const TAU = Math.PI * 2;
const V = (a: [number, number, number]) => new T.Vector3(...a);
const Y = new T.Vector3(0, 1, 0);
const Z = new T.Vector3(0, 0, 1);

const mat = (color: string | number, metalness = 0.65, roughness = 0.33, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, ...extra });

export class SceneEngine {
  canvas: HTMLCanvasElement;
  overlay: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  renderer: THREE.WebGLRenderer | null = null;
  world: THREE.Scene;
  glCamera: THREE.PerspectiveCamera;
  raycaster: THREE.Raycaster;
  renderFailure: boolean = false;

  assembly: Record<string, THREE.Group> = {};
  solidOnly: THREE.Object3D[] = [];
  cutOnly: THREE.Object3D[] = [];
  headParts: THREE.Group[] = [];
  pistons: THREE.Group[] = [];
  rods: THREE.Mesh[] = [];
  cranks: THREE.Group[] = [];
  valves: { o: THREE.Group; cylinder: number; intake: boolean; y: number }[] = [];
  cams: { o: THREE.Group; i: number }[] = [];
  wheels: { o: THREE.Group; side: number; front: boolean }[] = [];
  spinners: { o: THREE.Object3D; kind: string; axis?: 'x' | 'y' | 'z' }[] = [];
  labels3: { group: string; p: THREE.Vector3; text: string; color: string; dy: number; detail: boolean }[] = [];
  exhaustMarkers: THREE.Mesh[] = [];
  powerMarkers: THREE.Mesh[] = [];
  filterBodies: THREE.Mesh[] = [];
  adblueSpray: THREE.Group = new T.Group();

  clutchParts: {
    fly?: THREE.Group;
    disc?: THREE.Group;
    plate?: THREE.Group;
    cover?: THREE.Group;
    bearing?: THREE.Group;
    fork?: THREE.Mesh;
    fingers: { o: THREE.Mesh; th: number }[];
  } = { fingers: [] };

  converterParts: {
    pump?: THREE.Group;
    turbine?: THREE.Group;
    stator?: THREE.Group;
    lock?: THREE.Group;
    dots?: THREE.Mesh[];
  } = {};

  gearsets: { upper: THREE.Group; lower: THREE.Group; ratio: number }[] = [];
  selectors: THREE.Mesh[] = [];
  /** Countershaft brake caliper; lights up while the brake is applied on an upshift. */
  csBrake: THREE.Mesh | null = null;
  /** Set by the app each frame so the selector collars follow the splitter / main / range state. */
  gearbox: GearboxSnapshot | null = null;
  inputShaft?: THREE.Group;
  outputShaft?: THREE.Group;
  propshaft?: THREE.Group;
  diffCarrier?: THREE.Group;
  leftSide?: THREE.Group;
  rightSide?: THREE.Group;
  spider?: THREE.Group;
  flowGroup: THREE.Group = new T.Group();

  camera = { yaw: -0.57, pitch: 0.49, zoom: 1 };
  focus: [number, number, number] = [0.4, 0, 0];
  /** Course mode: label text of the part being pointed at; others are dimmed. */
  spot: string | null = null;
  W = 800;
  H = 460;

  geomCache = new Map<string, THREE.BufferGeometry>();
  unitBox = new T.BoxGeometry(1, 1, 1);
  unitSphere = new T.SphereGeometry(1, 24, 16);

  materials: Record<string, THREE.MeshStandardMaterial> = {};
  frictionMaterial: THREE.MeshStandardMaterial;

  pointers = new Map<number, [number, number]>();
  startPointer: [number, number] | null = null;
  moved = false;
  pinchDist = 0;

  onSelectView?: (view: string) => void;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement, onSelectView?: (view: string) => void) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.ctx = overlay.getContext('2d')!;
    this.onSelectView = onSelectView;

    this.world = new T.Scene();
    this.glCamera = new T.PerspectiveCamera(36, 1, 0.05, 120);
    this.raycaster = new T.Raycaster();

    this.initMaterials();
    this.initRenderer();
    this.initLights();
    this.buildGeometry();
    this.bindEvents();
  }

  initMaterials() {
    this.materials = {
      cast: mat('#5c727c', 0.6, 0.48),
      steel: mat('#b4c1c7', 0.92, 0.24),
      alloy: mat('#d0d5d7', 0.8, 0.31),
      dark: mat('#283943', 0.65, 0.43),
      rubber: mat('#151b20', 0.03, 0.85),
      tread: mat('#252c30', 0.02, 0.88),
      blue: mat('#489db7', 0.5, 0.3),
      amber: mat('#d9953f', 0.45, 0.35, { emissive: '#6b3a08', emissiveIntensity: 0.6 }),
      violet: mat('#8f7ad8', 0.45, 0.35, { emissive: '#2e2266', emissiveIntensity: 0.6 }),
      brakeOn: mat('#62d8ee', 0.4, 0.3, { emissive: '#1a8fa8', emissiveIntensity: 1.2 }),
      copper: mat('#99705b', 0.78, 0.36),
      gold: mat('#cbae71', 0.82, 0.28),
      pipe: mat('#aab4b8', 0.9, 0.24),
      ceramic: mat('#aa9e8d', 0.04, 0.79),
      purple: mat('#8d7caa', 0.24, 0.53),
      green: mat('#629c88', 0.7, 0.35),
      black: mat('#0c1921', 0.1, 0.6)
    };
    this.frictionMaterial = mat('#755243', 0.08, 0.83, { emissive: '#cc3311', emissiveIntensity: 0 });
  }

  initRenderer() {
    try {
      this.renderer = new T.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      this.renderer.setClearColor(0x101a26, 0);
      this.renderer.outputColorSpace = T.SRGBColorSpace;
      this.renderer.toneMapping = T.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.15;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;

      const studio = new T.Scene();
      studio.background = new T.Color('#7e8c9a');
      const lightConfigs: [[number, number, number], [number, number, number], string][] = [
        [[-3, 5, 3], [7, 0.1, 4], '#ffffff'],
        [[6, 1, 0], [0.1, 5, 6], '#9bbdde'],
        [[0, 2, -5], [8, 3, 0.1], '#ffffff']
      ];
      for (const [p, s, c] of lightConfigs) {
        const lightPanel = new T.Mesh(new T.BoxGeometry(...s), new T.MeshBasicMaterial({ color: c }));
        lightPanel.position.set(...p);
        studio.add(lightPanel);
      }
      const pmrem = new T.PMREMGenerator(this.renderer);
      this.world.environment = pmrem.fromScene(studio, 0.08).texture;
      pmrem.dispose();
      studio.traverse((o: THREE.Object3D) => {
        if ('geometry' in o && o.geometry) (o.geometry as THREE.BufferGeometry).dispose();
        if ('material' in o && o.material) (o.material as THREE.Material).dispose();
      });
    } catch {
      this.renderFailure = true;
    }
  }

  initLights() {
    this.world.add(new T.HemisphereLight(0xcfe7ff, 0x293440, 2.0));
    const key = new T.DirectionalLight(0xfff0db, 3.5);
    key.position.set(-3, 8, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 0.5, far: 25 });
    key.shadow.normalBias = 0.025;
    key.shadow.bias = -0.0002;
    this.world.add(key);

    const fill = new T.DirectionalLight(0x9dc9ff, 2);
    fill.position.set(3, 2, -5);
    this.world.add(fill);

    const rim = new T.DirectionalLight(0xffffff, 1.6);
    rim.position.set(5, 5, 1);
    this.world.add(rim);
  }

  mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, p: [number, number, number] = [0, 0, 0]) {
    const o = new T.Mesh(geometry, material);
    o.position.set(...p);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  }

  box3(parent: THREE.Object3D, p: [number, number, number], size: [number, number, number], material: THREE.Material) {
    const o = this.mesh(parent, this.unitBox, material, p);
    o.scale.set(...size);
    return o;
  }

  roundBox(parent: THREE.Object3D, p: [number, number, number], size: [number, number, number], material: THREE.Material, r = 0.06) {
    r = Math.min(r, ...size.map((x) => x * 0.35));
    const [w, h, d] = size;
    const shape = new T.Shape();
    const x = -w / 2;
    const y = -h / 2;
    shape.moveTo(x + r, y);
    shape.lineTo(x + w - r, y);
    shape.quadraticCurveTo(x + w, y, x + w, y + r);
    shape.lineTo(x + w, y + h - r);
    shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    shape.lineTo(x + r, y + h);
    shape.quadraticCurveTo(x, y + h, x, y + h - r);
    shape.lineTo(x, y + r);
    shape.quadraticCurveTo(x, y, x + r, y);
    const geo = new T.ExtrudeGeometry(shape, {
      depth: d - 2 * r,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: r * 0.45,
      bevelThickness: r,
      curveSegments: 6
    });
    geo.translate(0, 0, -d / 2 + r);
    return this.mesh(parent, geo, material, p);
  }

  cyl(parent: THREE.Object3D, a: [number, number, number], b: [number, number, number], r: number, material: THREE.Material, n = 24, r2 = r) {
    const len = V(b).distanceTo(V(a));
    const key = [r, r2, len.toFixed(5), n].join(',');
    let geo = this.geomCache.get(key);
    if (!geo) {
      geo = new T.CylinderGeometry(r2, r, len, n, 1);
      this.geomCache.set(key, geo);
    }
    const o = this.mesh(parent, geo, material, V(a).add(V(b)).multiplyScalar(0.5).toArray() as [number, number, number]);
    o.quaternion.setFromUnitVectors(Y, V(b).sub(V(a)).normalize());
    return o;
  }

  rodMesh(parent: THREE.Object3D, r: number, material: THREE.Material) {
    return this.mesh(parent, new T.CylinderGeometry(r, r, 1, 12), material);
  }

  connect(o: THREE.Object3D, a: [number, number, number] | THREE.Vector3, b: [number, number, number] | THREE.Vector3) {
    const av = a instanceof THREE.Vector3 ? a : V(a);
    const bv = b instanceof THREE.Vector3 ? b : V(b);
    o.position.copy(av.clone().add(bv).multiplyScalar(0.5));
    o.scale.y = av.distanceTo(bv);
    o.quaternion.setFromUnitVectors(Y, bv.clone().sub(av).normalize());
  }

  ring(parent: THREE.Object3D, p: [number, number, number], r: number, t: number, material: THREE.Material, axis: 'x' | 'y' | 'z' = 'y', arc = TAU) {
    const o = this.mesh(parent, new T.TorusGeometry(r, t, 8, 48, arc), material, p);
    if (axis === 'x') o.rotation.y = Math.PI / 2;
    if (axis === 'y') o.rotation.x = Math.PI / 2;
    return o;
  }

  pipe(parent: THREE.Object3D, points: [number, number, number][], r: number, material: THREE.Material) {
    const curve = new T.CatmullRomCurve3(points.map((p) => V(p)), false, 'centripetal');
    return this.mesh(parent, new T.TubeGeometry(curve, Math.max(16, points.length * 9), r, 10, false), material);
  }

  fasteners(parent: THREE.Object3D, positions: [number, number, number][], axis: 'x' | 'y' | 'z' = 'y') {
    const inst = new T.InstancedMesh(new T.CylinderGeometry(0.026, 0.026, 0.035, 6), this.materials.steel, positions.length);
    const q = new T.Quaternion().setFromUnitVectors(Y, axis === 'x' ? new T.Vector3(1, 0, 0) : axis === 'z' ? Z : Y);
    const dummy = new T.Object3D();
    positions.forEach((p, i) => {
      dummy.position.set(...p);
      dummy.quaternion.copy(q);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.castShadow = true;
    parent.add(inst);
    return inst;
  }

  helixGear(
    parent: THREE.Object3D,
    p: [number, number, number],
    r: number,
    w: number,
    teeth: number,
    material: THREE.Material,
    axis: 'x' | 'y' | 'z' = 'x',
    twist = 0.14,
    taper = 1
  ) {
    const verts: number[] = [];
    const indices: number[] = [];
    const N = teeth * 4;
    const layers = 5;
    for (let j = 0; j <= layers; j++) {
      const z = -w / 2 + (w * j) / layers;
      const k = 1 + (taper - 1) * (j / layers);
      for (let i = 0; i < N; i++) {
        const rad = r * (i % 4 === 1 || i % 4 === 2 ? 1 : 0.86) * k;
        const t = (i * TAU) / N + (twist * j) / layers;
        verts.push(Math.cos(t) * rad, Math.sin(t) * rad, z);
      }
    }
    for (let j = 0; j < layers; j++) {
      for (let i = 0; i < N; i++) {
        const a = j * N + i;
        const b = j * N + ((i + 1) % N);
        const c = b + N;
        const d = a + N;
        indices.push(a, b, d, b, c, d);
      }
    }
    const c0 = verts.length / 3;
    verts.push(0, 0, -w / 2);
    const c1 = verts.length / 3;
    verts.push(0, 0, w / 2);
    for (let i = 0; i < N; i++) {
      indices.push(c0, (i + 1) % N, i, c1, layers * N + i, layers * N + ((i + 1) % N));
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const g = new T.Group();
    g.position.set(...p);
    if (axis === 'x') g.rotation.y = Math.PI / 2;
    else if (axis === 'y') g.rotation.x = Math.PI / 2;
    parent.add(g);
    this.mesh(g, geo, material);
    this.cyl(g, [0, 0, -w * 0.7], [0, 0, w * 0.7], r * 0.23, this.materials.steel, 24);
    return g;
  }

  tag(group: string, p: [number, number, number], text: string, color = '#c7d8e4', dy = -25, detail = false) {
    this.labels3.push({ group, p: V(p), text, color, dy, detail });
  }

  showSolid(o: THREE.Object3D) {
    this.solidOnly.push(o);
    return o;
  }

  showCut(o: THREE.Object3D) {
    this.cutOnly.push(o);
    return o;
  }

  annulus(parent: THREE.Object3D, x: number, inner: number, outer: number, thickness: number, material: THREE.Material) {
    const s = new T.Shape();
    s.absarc(0, 0, outer, 0, TAU, false);
    const hole = new T.Path();
    hole.absarc(0, 0, inner, 0, TAU, true);
    s.holes.push(hole);
    const geo = new T.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false, steps: 1, curveSegments: 48 });
    geo.translate(0, 0, -thickness / 2);
    const o = this.mesh(parent, geo, material, [x, 0, 0]);
    o.rotation.y = Math.PI / 2;
    return o;
  }

  makeWheel(parent: THREE.Object3D, x: number, z: number, side: number, front = false) {
    const g = new T.Group();
    g.position.set(x, -0.65, z);
    parent.add(g);
    const tyre = this.mesh(g, new T.TorusGeometry(0.431, 0.128, 12, 56), this.materials.rubber);
    tyre.scale.z = 1.35;
    for (const dz of [-0.12, 0.12]) {
      this.ring(g, [0, 0, dz], 0.416, 0.009, this.materials.tread, 'z');
      this.ring(g, [0, 0, dz], 0.484, 0.007, this.materials.tread, 'z');
    }
    this.cyl(g, [0, 0, -0.133], [0, 0, 0.133], 0.315, this.materials.alloy, 40);
    this.cyl(g, [0, 0, -0.145], [0, 0, 0.145], 0.223, this.materials.steel, 40);
    this.cyl(g, [0, 0, -0.175], [0, 0, 0.175], 0.11, this.materials.cast, 28);
    const holes: [number, number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const t = (i * TAU) / 10;
      for (const d of [-0.136, 0.136]) {
        this.cyl(g, [0.26 * Math.cos(t), 0.26 * Math.sin(t), d], [0.26 * Math.cos(t), 0.26 * Math.sin(t), d + Math.sign(d) * 0.008], 0.032, this.materials.dark, 12);
      }
      holes.push([0.158 * Math.cos(t), 0.158 * Math.sin(t), side * 0.152]);
    }
    this.fasteners(g, holes, 'z');
    const count = 40 * 4;
    const inst = new T.InstancedMesh(new T.BoxGeometry(0.064, 0.02, 0.064), this.materials.tread, count);
    const dummy = new T.Object3D();
    let j = 0;
    for (let i = 0; i < 40; i++) {
      for (let k = 0; k < 4; k++) {
        const t = (i * TAU) / 40 + (k % 2) * 0.045;
        dummy.position.set(0.553 * Math.sin(t), 0.553 * Math.cos(t), -0.106 + k * 0.071);
        dummy.rotation.set(0, 0, -t);
        dummy.updateMatrix();
        inst.setMatrixAt(j++, dummy.matrix);
      }
    }
    inst.castShadow = true;
    g.add(inst);
    this.wheels.push({ o: g, side, front });
    return g;
  }

  buildGeometry() {
    const M = this.materials;
    for (const name of ['overview', 'engine', 'clutch', 'transmission', 'drivetrain', 'exhaust', 'converter']) {
      const g = new T.Group();
      g.userData.subsystem = name;
      this.assembly[name] = g;
      this.world.add(g);
    }

    // --- ENGINE ---
    {
      const g = this.assembly.engine;
      this.roundBox(g, [-2.25, -0.25, 0], [2.66, 0.43, 0.9], M.cast, 0.1);
      this.roundBox(g, [-2.25, -0.48, 0], [2.36, 0.22, 0.73], M.dark, 0.1);
      for (let x = -3.45; x < -0.95; x += 0.23) {
        this.box3(g, [x, -0.3, 0.448], [0.038, 0.28, 0.025], M.cast);
        this.box3(g, [x, -0.3, -0.448], [0.038, 0.28, 0.025], M.cast);
      }
      this.fasteners(g, Array.from({ length: 12 }, (_, i) => [-3.48 + i * 0.22, -0.07, 0.4]));
      this.roundBox(g, [-2.25, 0.48, -0.32], [2.7, 1.02, 0.18], M.cast);
      this.showSolid(this.roundBox(g, [-2.25, 0.48, 0.32], [2.7, 1.02, 0.19], M.cast));
      for (const x of [-3.63, -0.87]) this.roundBox(g, [x, 0.44, 0], [0.14, 0.92, 0.73], M.cast, 0.04);
      this.cyl(g, [-3.72, 0.18, 0], [-0.71, 0.18, 0], 0.09, M.steel);

      for (let i = 0; i < 6; i++) {
        const x = -3.36 + i * 0.435;
        const sleeve = new T.Mesh(new T.CylinderGeometry(0.207, 0.207, 0.76, 32, 1, true, Math.PI / 2, Math.PI), M.steel);
        sleeve.position.set(x, 0.69, 0);
        g.add(sleeve);
        const piston = new T.Group();
        piston.position.x = x;
        g.add(piston);
        this.cyl(piston, [0, -0.13, 0], [0, 0.09, 0], 0.178, M.alloy, 32);
        this.cyl(piston, [0, 0.09, 0], [0, 0.112, 0], 0.177, M.steel, 32);
        for (let j = 0; j < 3; j++) this.ring(piston, [0, 0.053 - j * 0.036, 0], 0.179, 0.009, M.dark);
        this.cyl(piston, [0, 0.112, 0], [0, 0.115, 0], 0.079, M.dark, 24);
        this.ring(piston, [0, 0.114, 0], 0.088, 0.009, M.alloy);
        this.cyl(piston, [-0.21, -0.05, 0], [0.21, -0.05, 0], 0.044, M.steel, 16);
        this.pistons.push(piston);
        const rod = this.rodMesh(g, 0.045, M.alloy);
        this.rods.push(rod);
        const crank = new T.Group();
        crank.position.set(x, 0.18, 0);
        g.add(crank);
        for (const side of [-0.08, 0.08]) {
          const counter = this.helixGear(crank, [side, 0, 0], 0.23, 0.052, 12, M.cast, 'x', 0);
          counter.children[0].scale.set(1, 0.82, 1);
          this.cyl(crank, [side - 0.025, 0.18, 0], [side + 0.025, 0.18, 0], 0.105, M.steel, 16);
        }
        this.cyl(crank, [-0.09, 0.18, 0], [0.09, 0.18, 0], 0.068, M.steel);
        this.cranks.push(crank);
        const gas = this.mesh(
          g,
          new T.CylinderGeometry(0.166, 0.166, 1, 24),
          new T.MeshStandardMaterial({
            color: '#7fbdd5',
            emissive: '#517fa0',
            emissiveIntensity: 0.3,
            transparent: true,
            opacity: 0.2,
            depthWrite: false,
            metalness: 0,
            roughness: 1
          })
        );
        gas.position.x = x;
        gas.userData.cylinder = i;
        this.showCut(gas);
        piston.userData.gas = gas;
      }

      const head = new T.Group();
      g.add(head);
      this.headParts.push(head);
      this.roundBox(head, [-2.25, 1.24, -0.23], [2.77, 0.19, 0.23], M.alloy, 0.03);
      const top = this.roundBox(head, [-2.25, 1.51, 0], [2.81, 0.27, 0.8], M.dark, 0.08);
      this.showSolid(top);

      for (let i = 0; i < 6; i++) {
        const x = -3.36 + i * 0.435;
        for (const z of [-0.12, 0.12]) {
          for (const dx of [-0.085, 0.085]) {
            const valve = new T.Group();
            valve.position.set(x + dx, 1.21, z);
            head.add(valve);
            this.cyl(valve, [0, -0.06, 0], [0, 0.26, 0], 0.016, M.steel, 12);
            this.cyl(valve, [0, -0.08, 0], [0, -0.062, 0], 0.052, M.alloy, 16);
            for (let k = 0; k < 5; k++) this.ring(valve, [0, 0.13 + k * 0.021, 0], 0.029, 0.006, M.steel);
            this.valves.push({ o: valve, cylinder: i, intake: z < 0, y: 1.21 });
          }
        }
        this.cyl(head, [x, 1.15, 0], [x, 1.6, 0], 0.027, M.gold, 12);
        this.cyl(head, [x, 1.57, 0], [x, 1.68, 0], 0.038, M.dark, 12);
        this.pipe(head, [[x, 1.65, 0], [x + 0.045, 1.76, 0.1], [x + 0.045, 1.75, 0.4]], 0.011, M.steel);
      }
      this.cyl(head, [-3.54, 1.75, 0.4], [-1.0, 1.75, 0.4], 0.046, M.steel, 20);
      for (const z of [-0.19, 0.19]) {
        this.cyl(head, [-3.54, 1.55, z], [-1, 1.55, z], 0.037, M.steel, 16);
        for (let i = 0; i < 6; i++) {
          const cam = new T.Group();
          cam.position.set(-3.36 + i * 0.435, 1.55, z);
          head.add(cam);
          const lobe = this.cyl(cam, [-0.034, 0, 0], [0.034, 0, 0], 0.074, M.gold, 20);
          lobe.scale.z = 0.78;
          this.cams.push({ o: cam, i });
        }
      }
      this.fasteners(head, Array.from({ length: 12 }, (_, i) => [-3.51 + i * 0.22, 1.37, -0.34]));

      const pulley = this.helixGear(g, [-3.76, 0.18, 0], 0.31, 0.1, 40, M.dark, 'x', 0);
      this.spinners.push({ o: pulley, kind: 'engine' });
      for (const z of [-0.22, 0.22]) this.ring(g, [-3.82, 0.18, z * 0.1], 0.26, 0.018, M.rubber, 'x');
      for (const x of [-3.05, -2.63]) {
        this.cyl(g, [x, 0.08, 0.56], [x, 0.51, 0.56], 0.105, M.alloy, 24);
        this.cyl(g, [x, 0.51, 0.56], [x, 0.56, 0.56], 0.12, M.dark, 24);
      }
      for (let i = 0; i < 6; i++) {
        this.pipe(g, [[-3.36 + i * 0.435, 1.15, 0.25], [-3.36 + i * 0.435, 0.98, 0.58], [-3.26 + i * 0.435, 0.93, 0.76]], 0.053, M.copper);
      }
      this.pipe(g, [[-3.38, 0.93, 0.76], [-2.5, 0.93, 0.76], [-1.55, 0.93, 0.76], [-1.1, 0.81, 0.92]], 0.105, M.copper);
      const turbo = new T.Group();
      turbo.position.set(-1.05, 0.75, 1.02);
      g.add(turbo);
      this.ring(turbo, [0, 0, 0], 0.235, 0.085, M.copper, 'z', TAU * 0.91);
      this.ring(turbo, [0, 0, 0.34], 0.218, 0.093, M.alloy, 'z', TAU * 0.94);
      this.cyl(turbo, [0, 0, 0.01], [0, 0, 0.36], 0.13, M.steel);
      this.cyl(turbo, [0, 0, 0.3], [0, 0, 0.49], 0.155, M.dark);
      const impeller = this.helixGear(turbo, [0, 0, 0.47], 0.145, 0.04, 14, M.alloy, 'z', 0.45, 0.55);
      this.spinners.push({ o: impeller, kind: 'turbo' });

      this.pipe(g, [[-1.05, 0.96, 1.34], [-1.45, 1.15, 1.26], [-3.87, 1.13, 1.06], [-4.1, 0.9, 0.62]], 0.09, M.blue);
      this.roundBox(g, [-4.04, 0.61, 0], [0.19, 1.24, 1.2], M.dark, 0.04);
      for (let i = 0; i < 18; i++) this.box3(g, [-4.15, 0.06 + i * 0.061, 0], [0.028, 0.018, 1.08], M.alloy);
      for (const z of [-0.56, 0.56]) this.roundBox(g, [-4.05, 0.6, z], [0.29, 1.24, 0.1], M.alloy, 0.04);
      this.pipe(g, [[-4.05, 1.15, -0.6], [-3.65, 1.25, -0.67], [-1.35, 1.25, -0.67]], 0.082, M.blue);
      for (let i = 0; i < 6; i++) {
        this.pipe(g, [[-3.36 + i * 0.435, 1.25, -0.67], [-3.36 + i * 0.435, 1.22, -0.43], [-3.36 + i * 0.435, 1.16, -0.2]], 0.045, M.blue);
      }
      this.pipe(g, [[-2.55, 0.94, 0.75], [-2.65, 1.8, 0.74], [-2.65, 1.86, -0.72], [-2.65, 1.26, -0.7]], 0.038, M.pipe);
      this.roundBox(g, [-2.65, 1.86, 0], [0.37, 0.19, 0.9], M.alloy, 0.03);
      for (let i = 0; i < 8; i++) this.box3(g, [-2.8 + i * 0.043, 1.97, 0], [0.014, 0.02, 0.76], M.dark);

      this.tag('engine', [-2.1, 1.85, 0], 'OM 471 · inline-six', PART.engine, -45);
      this.tag('engine', [-2.65, 2.0, -0.4], 'Cooled EGR', PART.engine, -40, true);
      this.tag('engine', [-1.05, 1.12, 1.3], 'Turbocharger', PART.engine, -30, true);
      this.tag('engine', [-4.1, 1.18, 0], 'Charge-air cooler', PART.engine, -25, true);
      this.tag('engine', [-2.2, 0.08, 0.15], 'Crankshaft + rods', PART.engine, 55, true);
    }

    // --- CLUTCH ---
    {
      const g = this.assembly.clutch;
      g.position.y = 0;
      const fly = new T.Group();
      fly.position.set(-0.85, 0.18, 0);
      g.add(fly);
      this.clutchParts.fly = fly;
      this.cyl(fly, [-0.08, 0, 0], [0.08, 0, 0], 0.445, M.steel, 48);
      this.helixGear(fly, [0, 0, 0], 0.465, 0.1, 48, M.steel, 'x', 0);
      this.annulus(fly, 0.085, 0.17, 0.417, 0.012, M.alloy);
      this.box3(fly, [0.1, 0.31, 0], [0.013, 0.16, 0.018], M.blue);
      this.fasteners(
        fly,
        Array.from({ length: 8 }, (_, i) => [0.1, 0.13 * Math.cos((i * TAU) / 8), 0.13 * Math.sin((i * TAU) / 8)]),
        'x'
      );

      const disc = new T.Group();
      disc.position.set(-0.67, 0.18, 0);
      g.add(disc);
      this.clutchParts.disc = disc;
      this.annulus(disc, 0, 0.12, 0.402, 0.027, M.dark);
      for (const x of [-0.022, 0.022]) {
        this.annulus(disc, x, 0.245, 0.408, 0.012, this.frictionMaterial);
        for (const r of [0.28, 0.34, 0.392]) {
          this.ring(disc, [x + Math.sign(x) * 0.009, 0, 0], r, 0.0025, M.dark, 'x');
        }
      }
      this.helixGear(disc, [0, 0, 0], 0.092, 0.16, 18, M.steel, 'x', 0);
      this.annulus(disc, 0, 0.09, 0.218, 0.065, M.alloy);
      for (let i = 0; i < 6; i++) {
        const th = (i * TAU) / 6;
        const spring = new T.Group();
        spring.position.set(0, 0.175 * Math.cos(th), 0.175 * Math.sin(th));
        spring.rotation.x = th;
        disc.add(spring);
        for (let k = 0; k < 8; k++) this.ring(spring, [0, 0.008, k * 0.011 - 0.038], 0.026, 0.006, M.gold, 'z');
      }
      this.box3(disc, [0.047, 0.32, 0], [0.014, 0.16, 0.022], M.gold);

      const plate = new T.Group();
      plate.position.set(-0.54, 0.18, 0);
      g.add(plate);
      this.clutchParts.plate = plate;
      this.annulus(plate, 0, 0.2, 0.42, 0.07, M.alloy);
      this.annulus(plate, 0.042, 0.25, 0.405, 0.016, M.steel);

      const cover = new T.Group();
      cover.position.set(-0.34, 0.18, 0);
      g.add(cover);
      this.clutchParts.cover = cover;
      this.annulus(cover, 0, 0.29, 0.445, 0.06, M.cast);
      for (let i = 0; i < 9; i++) {
        const a = (i * TAU) / 9;
        this.box3(cover, [-0.15, 0.424 * Math.cos(a), 0.424 * Math.sin(a)], [0.3, 0.033, 0.033], M.cast);
      }
      this.fasteners(
        cover,
        Array.from({ length: 12 }, (_, i) => [0.043, 0.41 * Math.cos((i * TAU) / 12), 0.41 * Math.sin((i * TAU) / 12)]),
        'x'
      );
      for (let i = 0; i < 18; i++) {
        const th = (i * TAU) / 18;
        const finger = this.rodMesh(cover, 0.011, M.steel);
        this.clutchParts.fingers.push({ o: finger, th });
      }

      const bearing = new T.Group();
      bearing.position.set(-0.095, 0.18, 0);
      g.add(bearing);
      this.clutchParts.bearing = bearing;
      this.annulus(bearing, 0, 0.077, 0.135, 0.075, M.cast);
      this.ring(bearing, [-0.045, 0, 0], 0.115, 0.014, M.steel, 'x');
      this.cyl(g, [-0.72, 0.18, 0], [0.16, 0.18, 0], 0.06, M.steel, 24);
      this.roundBox(g, [0.015, -0.27, 0.48], [0.28, 0.25, 0.25], M.dark, 0.04);
      this.cyl(g, [0.015, -0.15, 0.48], [0.015, 0.13, 0.48], 0.032, M.steel, 12);
      const fork = this.rodMesh(g, 0.025, M.blue);
      this.clutchParts.fork = fork;
      this.showSolid(this.cyl(g, [-1, 0.18, 0], [0.09, 0.18, 0], 0.52, M.cast, 40, 0.39));
      const half = this.mesh(new T.Group(), new T.CylinderGeometry(0.39, 0.52, 1.09, 36, 1, true, Math.PI, Math.PI), M.cast, [-0.455, 0.18, 0]);
      half.rotation.z = Math.PI / 2;
      g.add(half);
      this.showCut(half);

      this.tag('clutch', [-0.75, 0.77, 0], 'Dry clutch · engine ↔ gearbox', PART.clutch, -32);
      this.tag('clutch', [-0.85, 0.57, -0.2], 'Flywheel · engine speed', PART.engine, -50, true);
      this.tag('clutch', [-0.67, 0.18, 0.42], 'Friction disc · input speed', PART.gearbox, 55, true);
      this.tag('clutch', [-0.48, 0.58, 0.2], 'Pressure plate', PART.clutch, -25, true);
      this.tag('clutch', [-0.24, 0.42, -0.15], 'Diaphragm spring', PART.clutch, -45, true);
      this.tag('clutch', [-0.095, 0.18, 0.15], 'Release bearing + actuator', PART.clutch, 78, true);
    }

    // --- TRANSMISSION ---
    {
      const g = this.assembly.transmission;
      this.roundBox(g, [0.65, -0.35, 0], [1.83, 0.19, 1.02], M.cast, 0.045);
      this.roundBox(g, [0.65, 0.07, -0.42], [1.85, 0.88, 0.16], M.alloy, 0.045);
      this.showSolid(this.roundBox(g, [0.65, 0.09, 0.43], [1.85, 0.92, 0.16], M.alloy, 0.045));
      this.showSolid(this.roundBox(g, [0.65, 0.55, 0], [1.84, 0.15, 0.9], M.alloy, 0.04));
      for (let i = 0; i < 12; i++) {
        const x = -0.2 + i * 0.158;
        this.box3(g, [x, -0.37, 0.49], [0.032, 0.2, 0.032], M.alloy);
        this.box3(g, [x, 0.09, -0.52], [0.033, 0.76, 0.033], M.alloy);
      }
      this.inputShaft = new T.Group();
      this.inputShaft.position.set(-0.17, 0.18, 0);
      g.add(this.inputShaft);
      this.cyl(this.inputShaft, [0, 0, 0], [1.75, 0, 0], 0.065, M.steel);
      this.spinners.push({ o: this.inputShaft, kind: 'input', axis: 'x' });
      this.cyl(g, [-0.12, -0.19, 0.24], [1.47, -0.19, 0.24], 0.065, M.steel);
      // Countershaft brake on the rear end of the countershaft: friction disc plus an air-applied caliper.
      // (Placed at the rear so it stays visible; the position is explanatory.)
      this.cyl(g, [1.47, -0.19, 0.24], [1.53, -0.19, 0.24], 0.16, M.steel, 28);
      this.csBrake = this.roundBox(g, [1.5, -0.03, 0.24], [0.12, 0.12, 0.18], M.dark, 0.02);

      for (let i = 0; i < 3; i++) {
        const x = 0.03 + i * 0.51;
        const r = 0.185 + i * 0.025;
        const R = 0.29 - i * 0.025;
        const upper = this.helixGear(g, [x, 0.18, 0], r, 0.15, 18 + i * 2, M.steel, 'x', 0.2);
        const lower = this.helixGear(g, [x, -0.19, 0.24], R, 0.15, 28 - i * 2, M.gold, 'x', -0.2);
        this.gearsets.push({ upper, lower, ratio: r / R });
        const sel = this.ring(g, [x + 0.18, 0.18, 0], 0.22, 0.023, M.blue, 'x');
        this.selectors.push(sel);
        this.pipe(g, [[x + 0.18, 0.18, 0.22], [x + 0.18, 0.48, 0.22], [x + 0.18, 0.56, -0.21]], 0.023, M.blue);
      }
      this.cyl(g, [-0.1, 0.56, -0.21], [1.55, 0.56, -0.21], 0.027, M.steel);
      this.roundBox(g, [1.14, 0.65, -0.14], [0.48, 0.23, 0.43], M.dark, 0.04);
      for (let i = 0; i < 3; i++) this.cyl(g, [0.97 + i * 0.14, 0.63, -0.37], [0.97 + i * 0.14, 0.69, -0.37], 0.04, M.black);
      this.cyl(g, [1.48, 0.18, 0], [1.7, 0.18, 0], 0.18, M.cast, 32);
      this.outputShaft = this.helixGear(g, [1.62, 0.18, 0], 0.19, 0.095, 20, M.steel, 'x', 0);
      this.spinners.push({ o: this.outputShaft, kind: 'output' });
      this.fasteners(g, Array.from({ length: 10 }, (_, i) => [-0.08 + i * 0.17, -0.24, 0.52]), 'z');

      this.tag('transmission', [0.55, 0.81, 0], 'G 211-12 · PowerShift 3', PART.gearbox, -40);
      this.tag('transmission', [-0.44, 0.53, 0.1], 'Automated dry clutch', PART.clutch, -50, true);
      this.tag('transmission', [0.05, -0.12, 0.45], 'Splitter', PART.gearbox, 55, true);
      this.tag('transmission', [0.56, -0.12, 0.45], 'Main section', PART.gearbox, 55, true);
      this.tag('transmission', [1.1, -0.12, 0.45], 'Range section', PART.gearbox, 55, true);
      this.tag('transmission', [0.3, -0.3, 0.4], 'Countershaft', PART.gearbox, 70, true);
      this.tag('transmission', [1.5, -0.03, 0.34], 'Countershaft brake', PART.gearbox, 60, true);
    }

    // --- DRIVETRAIN ---
    {
      const g = this.assembly.drivetrain;
      this.propshaft = new T.Group();
      this.propshaft.position.set(1.67, 0.18, 0);
      this.propshaft.quaternion.setFromUnitVectors(Y, V([3.83, -0.47, 0]).sub(V([1.67, 0.18, 0])).normalize());
      g.add(this.propshaft);
      const length = V([3.83, -0.47, 0]).distanceTo(V([1.67, 0.18, 0]));
      this.cyl(this.propshaft, [0, 0, 0], [0, length, 0], 0.079, M.steel);
      for (const y of [0.1, length - 0.1]) {
        this.cyl(this.propshaft, [0, y - 0.05, 0], [0, y + 0.05, 0], 0.1, M.cast);
        this.cyl(this.propshaft, [-0.135, y, 0], [0.135, y, 0], 0.033, M.alloy);
        this.cyl(this.propshaft, [0, y, -0.135], [0, y, 0.135], 0.033, M.alloy);
      }
      for (let i = 0; i < 8; i++) {
        this.box3(
          this.propshaft,
          [0.075 * Math.cos((i * TAU) / 8), 0.23, 0.075 * Math.sin((i * TAU) / 8)],
          [0.011, 0.24, 0.011],
          M.alloy
        );
      }
      for (const side of [-1, 1]) {
        this.cyl(g, [4.15, -0.53, side * 0.38], [4.15, -0.53, side * 1.0], 0.13, M.cast, 32, 0.16);
        this.cyl(g, [4.15, -0.53, side * 0.96], [4.15, -0.53, side * 1.15], 0.25, M.dark, 32);
        for (const dz of [0.98, 1.04]) this.ring(g, [4.15, -0.53, side * dz], 0.25, 0.013, M.steel, 'z');
      }
      const pumpkin = this.mesh(g, this.unitSphere, M.cast, [4.15, -0.53, 0]);
      pumpkin.scale.set(0.49, 0.43, 0.44);
      this.showSolid(pumpkin);
      const backCase = this.mesh(g, new T.SphereGeometry(0.45, 28, 18, Math.PI, Math.PI), M.cast, [4.15, -0.53, 0]);
      this.showCut(backCase);

      this.diffCarrier = new T.Group();
      this.diffCarrier.position.set(4.15, -0.53, 0);
      g.add(this.diffCarrier);
      this.helixGear(this.diffCarrier, [0, 0, -0.19], 0.355, 0.105, 36, M.gold, 'z', 0.19, 0.94);
      for (const d of [-0.2, 0.2]) this.ring(this.diffCarrier, [0, 0, d], 0.263, 0.025, M.steel, 'z');
      for (const t of [0, Math.PI]) {
        this.cyl(this.diffCarrier, [0.22 * Math.cos(t), 0.22 * Math.sin(t), -0.19], [0.22 * Math.cos(t), 0.22 * Math.sin(t), 0.19], 0.029, M.steel);
      }
      this.leftSide = this.helixGear(g, [4.15, -0.53, -0.12], 0.148, 0.11, 16, M.steel, 'z', 0, 0.68);
      this.rightSide = this.helixGear(g, [4.15, -0.53, 0.12], 0.148, 0.11, 16, M.steel, 'z', 0, 1.45);
      this.spider = this.helixGear(this.diffCarrier, [0, 0.125, 0], 0.12, 0.085, 12, M.gold, 'y', 0, 0.65);
      const pinion = this.helixGear(g, [3.85, -0.53, -0.15], 0.151, 0.14, 14, M.steel, 'x', 0.18, 0.66);
      this.spinners.push({ o: pinion, kind: 'output' });

      this.makeWheel(g, 4.15, -1.1, -1);
      this.makeWheel(g, 4.15, -1.45, -1);
      this.makeWheel(g, 4.15, 1.1, 1);
      this.makeWheel(g, 4.15, 1.45, 1);

      for (const z of [-0.67, 0.67]) {
        this.roundBox(g, [4.15, -0.3, z], [0.53, 0.08, 0.28], M.cast, 0.025);
        this.cyl(g, [4.15, -0.29, z], [4.15, 0.13, z], 0.165, M.rubber);
        for (const yy of [-0.2, -0.1, 0]) this.ring(g, [4.15, yy, z], 0.166, 0.011, M.tread);
      }

      this.tag('drivetrain', [4.14, 0.17, 0], 'Rear axle · final drive', PART.axle, -40);
      this.tag('drivetrain', [2.35, 0.3, 0], 'Propeller shaft + U-joints', PART.axle, -35, true);
      this.tag('drivetrain', [4.16, -0.5, 0], 'Differential gears', PART.axle, 70, true);
      this.tag('drivetrain', [4.15, -0.16, -1.5], 'Left rear', PART.axle, -30, true);
      this.tag('drivetrain', [4.15, -0.16, 1.5], 'Right rear', PART.axle, -30, true);
    }

    // --- OVERVIEW (FRAME & STEER AXLE) ---
    {
      const g = this.assembly.overview;
      for (const z of [-0.73, 0.73]) {
        this.box3(g, [0.2, -0.45, z], [8.9, 0.23, 0.05], M.dark);
        this.box3(g, [0.2, -0.56, z], [8.9, 0.035, 0.17], M.dark);
        this.box3(g, [0.2, -0.34, z], [8.9, 0.035, 0.17], M.dark);
        this.fasteners(
          g,
          Array.from({ length: 20 }, (_, i) => [-3.9 + i * 0.42, -0.43, z + Math.sign(z) * 0.03]),
          'z'
        );
      }
      for (const x of [-3.8, -0.6, 1.8, 3.9]) this.box3(g, [x, -0.44, 0], [0.12, 0.14, 1.5], M.dark);
      this.cyl(g, [-3.1, -0.65, -1.12], [-3.1, -0.65, 1.12], 0.082, M.cast);
      this.makeWheel(g, -3.1, -1.29, -1, true);
      this.makeWheel(g, -3.1, 1.29, 1, true);
      for (const z of [-0.66, 0.66]) {
        for (let i = 0; i < 3; i++) {
          this.box3(g, [-3.1, -0.5 - i * 0.029, z], [1.06 - i * 0.14, 0.026, 0.11], M.cast);
        }
      }
    }

    // --- EXHAUST (EURO VI AFTERTREATMENT) ---
    {
      const g = this.assembly.exhaust;
      const z = 2.08;
      this.pipe(g, [[-1.05, 0.75, 1.04], [-0.91, 0.35, 1.16], [-0.95, -0.05, 1.95], [-0.59, -0.05, z]], 0.084, M.copper);
      for (let i = 0; i < 9; i++) this.ring(g, [-0.9, 0.33 - i * 0.023, 1.28 + i * 0.025], 0.088, 0.014, M.pipe, 'y');
      this.roundBox(g, [0.74, -0.48, z], [2.83, 0.1, 0.86], M.dark, 0.025);
      const shell = this.roundBox(g, [0.75, -0.05, z], [2.88, 0.78, 0.88], M.pipe, 0.11);
      this.showSolid(shell);
      this.roundBox(g, [0.75, -0.12, z - 0.37], [2.88, 0.64, 0.07], M.pipe, 0.04);

      const xs = [-0.28, 0.34, 1.34, 1.96];
      const names = ['DOC', 'DPF', 'SCR', 'ASC'];
      xs.forEach((x, i) => {
        const material = [M.ceramic, M.ceramic, M.purple, M.green][i];
        const substrate = this.cyl(g, [x - 0.23, -0.05, z], [x + 0.23, -0.05, z], 0.298, material, 40);
        this.showCut(substrate);
        this.filterBodies.push(substrate);
        for (const dx of [-0.25, 0.25]) {
          this.ring(g, [x + dx, -0.05, z], 0.323, 0.019, M.steel, 'x');
          this.fasteners(
            g,
            Array.from({ length: 8 }, (_, j) => [x + dx, -0.05 + 0.354 * Math.cos((j * TAU) / 8), z + 0.354 * Math.sin((j * TAU) / 8)]),
            'x'
          );
        }
        const positions: [number, number, number][] = [];
        for (let j = -6; j <= 6; j++) {
          for (let k = -6; k <= 6; k++) {
            if (j * j + k * k < 39 && (i !== 1 || (j + k) % 2 === 0)) {
              positions.push([x + 0.232, -0.05 + j * 0.043, z + k * 0.043]);
            }
          }
        }
        const holes = new T.InstancedMesh(new T.BoxGeometry(0.009, 0.027, 0.027), M.black, positions.length);
        const dummy = new T.Object3D();
        positions.forEach((p, j) => {
          dummy.position.set(...p);
          dummy.updateMatrix();
          holes.setMatrixAt(j, dummy.matrix);
        });
        g.add(holes);
        this.showCut(holes);
        if (i < 3) this.cyl(g, [x + 0.25, -0.05, z], [xs[i + 1] - 0.25, -0.05, z], 0.12, M.pipe);
        this.tag('exhaust', [x, 0.46, z], names[i], ['#edcaa4', '#e3d3b9', '#d7c6ff', '#bdebd7'][i], -28, true);
      });

      for (const x of [-0.45, 2.15]) {
        this.roundBox(g, [x, -0.02, z + 0.44], [0.075, 0.69, 0.035], M.dark, 0.01);
        this.roundBox(g, [x, -0.02, z - 0.44], [0.075, 0.69, 0.035], M.dark, 0.01);
      }
      for (const x of [-0.48, 0.75, 2.28]) {
        this.cyl(g, [x, 0.27, z], [x, 0.46, z], 0.022, M.steel, 12);
        this.cyl(g, [x, 0.43, z], [x, 0.5, z], 0.039, M.dark, 12);
        this.pipe(g, [[x, 0.5, z], [x + 0.1, 0.56, z - 0.16], [x + 0.1, 0.42, z - 0.48]], 0.01, M.black);
      }
      this.roundBox(g, [0.3, 0.56, z - 0.54], [0.3, 0.16, 0.2], M.dark, 0.02);
      for (const x of [0.08, 0.6]) {
        this.pipe(g, [[x, 0.21, z], [x, 0.45, z - 0.2], [0.3, 0.52, z - 0.54]], 0.012, M.pipe);
      }
      this.roundBox(g, [0.72, 0.59, z - 0.89], [0.51, 0.63, 0.47], M.dark, 0.06);
      this.cyl(g, [0.72, 0.9, z - 0.89], [0.72, 0.96, z - 0.89], 0.066, M.blue, 20);
      for (const y of [0.38, 0.75]) this.box3(g, [0.72, y, z - 0.645], [0.49, 0.025, 0.016], M.steel);
      this.pipe(g, [[0.72, 0.7, z - 0.65], [0.95, 0.66, z - 0.53], [0.95, 0.41, z], [0.95, 0.09, z]], 0.017, M.blue);
      this.roundBox(g, [0.95, 0.38, z], [0.17, 0.18, 0.16], M.blue, 0.03);
      this.cyl(g, [0.95, 0.31, z], [0.95, 0.14, z], 0.026, M.steel, 12);
      const mixer = this.helixGear(g, [0.97, -0.05, z], 0.2, 0.028, 8, M.steel, 'x', 0.45);
      this.showCut(mixer);
      this.pipe(g, [[2.23, -0.05, z], [2.63, -0.05, z], [2.85, -0.23, z + 0.05]], 0.11, M.pipe);
      this.cyl(g, [2.85, -0.23, z + 0.05], [2.94, -0.27, z + 0.05], 0.096, M.black, 24);

      this.tag('exhaust', [0.85, 0.93, z], 'Euro VI · one-box system', PART.exhaust, -34);
      this.tag('exhaust', [0.72, 1.05, z - 0.89], 'AdBlue reservoir', PART.exhaust, -30, true);
      this.tag('exhaust', [0.3, 0.7, z - 0.54], 'Δp sensor · DPF', PART.exhaust, -30, true);

      const turboRef = new T.Group();
      turboRef.position.set(-1.05, 0.75, 1.04);
      g.add(turboRef);
      this.ring(turboRef, [0, 0, 0], 0.22, 0.075, M.copper, 'z');
      turboRef.userData.onlyExhaust = true;

      for (let i = 0; i < 24; i++) {
        const marker = this.mesh(g, new T.SphereGeometry(0.027, 8, 6), new T.MeshBasicMaterial({ color: '#f0b878' }));
        marker.castShadow = false;
        this.exhaustMarkers.push(marker);
      }
      this.adblueSpray = new T.Group();
      g.add(this.adblueSpray);
      for (let i = 0; i < 7; i++) {
        const m = this.mesh(this.adblueSpray, new T.SphereGeometry(0.016, 6, 4), new T.MeshBasicMaterial({ color: '#68dcff' }));
        m.castShadow = false;
      }
    }

    // --- CONVERTER BENCH ---
    {
      const g = this.assembly.converter;
      const rotorConfigs: ['pump' | 'turbine' | 'stator', number, THREE.MeshStandardMaterial, number][] = [
        ['pump', -0.3, M.blue, 1],
        ['turbine', 0.3, M.gold, -1],
        ['stator', 0, M.purple, 1]
      ];
      for (const [name, x, col, reverse] of rotorConfigs) {
        const rotor = new T.Group();
        rotor.position.set(x, 0.12, 0);
        g.add(rotor);
        this.converterParts[name] = rotor;
        const outer = name === 'stator' ? 0.42 : 0.87;
        const inner = name === 'stator' ? 0.15 : 0.28;
        this.annulus(rotor, 0, inner, outer, 0.045, col);
        this.cyl(rotor, [-0.11, 0, 0], [0.11, 0, 0], inner * 0.94, M.steel);
        const count = name === 'stator' ? 15 : 28;
        for (let i = 0; i < count; i++) {
          const verts: number[] = [];
          const ids: number[] = [];
          for (let j = 0; j <= 12; j++) {
            const t = j / 12;
            const r = inner + (outer - inner) * t;
            const a = (i / count) * TAU + reverse * 0.44 * Math.sin((t * Math.PI) / 2);
            const depth = (name === 'stator' ? 0.11 : 0.23) * Math.sin(t * Math.PI);
            verts.push(-depth / 2, r * Math.sin(a), r * Math.cos(a), depth / 2, r * Math.sin(a + 0.07), r * Math.cos(a + 0.07));
            if (j < 12) {
              const k = j * 2;
              ids.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
            }
          }
          const geo = new T.BufferGeometry();
          geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
          geo.setIndex(ids);
          geo.computeVertexNormals();
          const material = col.clone();
          material.side = T.DoubleSide;
          this.mesh(rotor, geo, material);
        }
        this.ring(rotor, [0, 0, 0], outer, 0.022, M.steel, 'x');
      }
      this.cyl(g, [-1.4, 0.12, 0], [-0.42, 0.12, 0], 0.12, M.blue);
      this.cyl(g, [0.42, 0.12, 0], [1.4, 0.12, 0], 0.1, M.gold);
      const lock = new T.Group();
      lock.position.set(-0.62, 0.12, 0);
      g.add(lock);
      this.converterParts.lock = lock;
      this.annulus(lock, 0, 0.23, 0.77, 0.04, M.green);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        this.box3(lock, [0, 0.62 * Math.sin(a), 0.62 * Math.cos(a)], [0.08, 0.035, 0.04], M.steel);
      }
      const housing = this.ring(g, [0, 0.12, 0], 0.98, 0.1, M.cast, 'x', TAU * 0.7);
      this.showSolid(housing);
      this.ring(g, [0, 0.12, 0], 0.98, 0.055, M.cast, 'x', TAU * 0.48);

      const dots: THREE.Mesh[] = [];
      for (let i = 0; i < 28; i++) {
        const m = this.mesh(g, new T.SphereGeometry(0.029, 8, 6), new T.MeshBasicMaterial({ color: '#8ae7ff' }));
        m.castShadow = false;
        dots.push(m);
      }
      this.converterParts.dots = dots;

      this.tag('converter', [-0.9, 0.12, 0], 'Engine → pump', PART.engine, -65, true);
      this.tag('converter', [0.9, 0.12, 0], 'Turbine → gearbox', PART.gearbox, 55, true);
      this.tag('converter', [0, 0.48, 0], 'Stator · one-way reaction', UI.text, -70, true);
      this.tag('converter', [-0.62, -0.43, 0], 'Lock-up friction plate', PART.clutch, 55, true);
    }

    // Floor and Grid
    const floor = this.mesh(this.world, new T.PlaneGeometry(200, 200), new T.ShadowMaterial({ opacity: 0.28 }), [0, -1.24, 0]);
    floor.rotation.x = -Math.PI / 2;
    floor.castShadow = false;

    const grid = new T.GridHelper(28, 56, 0x496475, 0x2a4050);
    grid.position.y = -1.245;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.27;
    this.world.add(grid);

    this.world.add(this.flowGroup);
    for (let i = 0; i < 18; i++) {
      const m = this.mesh(this.flowGroup, new T.SphereGeometry(0.028, 8, 6), new T.MeshBasicMaterial({ color: '#85e8ba', depthTest: false }));
      m.castShadow = false;
      m.renderOrder = 10;
      this.powerMarkers.push(m);
    }
  }

  samplePath(points: [number, number, number][], t: number): THREE.Vector3 {
    const lengths: number[] = [];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      const len = V(points[i]).distanceTo(V(points[i - 1]));
      lengths.push(len);
      total += len;
    }
    let d = t * total;
    for (let i = 0; i < lengths.length; i++) {
      if (d <= lengths[i]) return V(points[i]).lerp(V(points[i + 1]), d / lengths[i]);
      d -= lengths[i];
    }
    return V(points[points.length - 1]);
  }

  cycle(angle: number, i: number) {
    const phases = [0, (TAU * 2) / 3, (TAU * 4) / 3, (TAU * 4) / 3 + TAU, (TAU * 2) / 3 + TAU, TAU];
    return (((angle + phases[i]) % (TAU * 2)) + TAU * 2) % (TAU * 2);
  }

  animateClutch(state: SimState, c: CalculatedValues, angle: number, inputAngle: number) {
    const e = state.explode / 100;
    const spread = state.view === 'clutch' ? e : 0;
    const release = 1 - c.clamp / 100;
    const cp = this.clutchParts;
    if (cp.fly) {
      cp.fly.position.x = -0.85 - spread * 0.65;
      cp.fly.rotation.x = angle;
    }
    if (cp.disc) {
      cp.disc.position.x = -0.67 - spread * 0.18;
      cp.disc.rotation.x = inputAngle;
      cp.disc.userData.slipRPM = c.delta;
    }
    if (cp.plate) {
      cp.plate.position.x = -0.54 + release * 0.08 + spread * 0.34;
      cp.plate.rotation.x = angle;
    }
    if (cp.cover) {
      cp.cover.position.x = -0.34 + spread * 0.68;
      cp.cover.rotation.x = angle;
    }
    if (cp.bearing) {
      cp.bearing.position.x = -0.095 - release * 0.07 + spread * 1.02;
    }
    for (const f of cp.fingers) {
      const a = f.th;
      this.connect(f.o, [0, 0.29 * Math.cos(a), 0.29 * Math.sin(a)], [0.14 - release * 0.09, 0.098 * Math.cos(a), 0.098 * Math.sin(a)]);
    }
    if (cp.fork && cp.bearing) {
      this.connect(cp.fork, [0.015, 0.13, 0.48], [cp.bearing.position.x, 0.18, 0.13]);
    }
    this.frictionMaterial.emissiveIntensity = Math.min(0.95, c.heat / 100);
  }

  animateConverter(state: SimState, pumpAngle: number, turbineAngle: number, flowTime: number, cv: ReturnType<typeof converterResult>) {
    const e = state.explode / 100;
    const spread = 0.12 + e * 0.65;
    const cp = this.converterParts;
    if (cp.pump) {
      cp.pump.position.x = -0.3 - spread;
      cp.pump.rotation.x = pumpAngle;
    }
    if (cp.turbine) {
      cp.turbine.position.x = 0.3 + spread;
      cp.turbine.rotation.x = turbineAngle;
    }
    if (cp.lock) {
      cp.lock.position.x = -0.3 - spread - (cv.locked ? 0.055 : 0.2);
      cp.lock.rotation.x = pumpAngle;
    }
    if (cp.stator) {
      cp.stator.rotation.x = cv.stator === 'Holding reaction' ? 0 : turbineAngle;
    }
    if (cp.dots) {
      cp.dots.forEach((m, i) => {
        const a = (flowTime + i / 28) * TAU;
        const t = ((i % 4) / 4) * TAU + pumpAngle * 0.12;
        const r = 0.55 + 0.3 * Math.cos(a);
        m.position.set((0.33 + spread) * Math.sin(a), 0.12 + r * Math.sin(t), r * Math.cos(t));
        m.visible = state.flow && !cv.locked;
      });
    }
  }

  projectPoint(p: THREE.Vector3): [number, number, number] {
    const v = p.clone().project(this.glCamera);
    return [(this.W * (v.x + 1)) / 2, (this.H * (1 - v.y)) / 2, v.z];
  }

  /** Point the camera at a labelled part and highlight it (null clears). Returns false if no such label. */
  spotlight(label: string | null): boolean {
    this.spot = label;
    if (!label) return true;
    const tag = this.labels3.find((t) => t.text === label);
    const g = tag && this.assembly[tag.group];
    if (!tag || !g) return false;
    g.updateMatrixWorld(true);
    const w = g.localToWorld(tag.p.clone());
    this.focus = [w.x, w.y, w.z];
    this.camera.zoom = 1.45;
    return true;
  }

  drawSpot(state: SimState) {
    const tag = this.labels3.find((t) => t.text === this.spot);
    const g = tag && this.assembly[tag.group];
    if (!tag || !g || !g.visible) return;
    const q = this.projectPoint(g.localToWorld(tag.p.clone()));
    if (q[2] < -1 || q[2] > 1) return;
    const t = (typeof performance !== 'undefined' ? performance.now() : 0) / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = UI.accent;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.5 + 0.5 * pulse;
    ctx.beginPath();
    ctx.arc(q[0], q[1], 10 + 8 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = UI.accent;
    ctx.beginPath();
    ctx.arc(q[0], q[1], 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '600 14px system-ui';
    const w = ctx.measureText(tag.text).width + 22;
    const x = Math.max(w / 2 + 8, Math.min(this.W - w / 2 - 8, q[0]));
    const y = Math.max(22, q[1] - 46);
    ctx.beginPath();
    ctx.moveTo(q[0], q[1]);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = UI.tag;
    ctx.fillRect(x - w / 2, y - 15, w, 30);
    ctx.strokeRect(x - w / 2, y - 15, w, 30);
    ctx.fillStyle = UI.text;
    ctx.textAlign = 'center';
    ctx.fillText(tag.text, x, y + 5);
    ctx.restore();
    void state;
  }

  drawLabels(state: SimState) {
    this.ctx.clearRect(0, 0, this.W, this.H);
    if (!state.labels) {
      if (this.spot) this.drawSpot(state);
      return;
    }
    const used: { x: number; y: number; w: number }[] = [];
    this.ctx.globalAlpha = this.spot ? 0.35 : 1;
    for (const tag of this.labels3) {
      if (tag.text === this.spot) continue;
      const g = this.assembly[tag.group];
      if (!g || !g.visible || (tag.detail && state.view === 'overview') || (!tag.detail && state.view !== 'overview' && tag.group === 'exhaust')) {
        continue;
      }
      const pos = g.localToWorld(tag.p.clone());
      const q = this.projectPoint(pos);
      if (q[2] < -1 || q[2] > 1 || q[0] < -30 || q[0] > this.W + 30) continue;
      this.ctx.font = '12px system-ui';
      const w = this.ctx.measureText(tag.text).width + 30;
      let x = Math.max(w / 2 + 8, Math.min(this.W - w / 2 - 8, q[0]));
      let y = Math.max(19, Math.min(this.H - 35, q[1] + tag.dy));
      for (let j = 0; j < 5 && used.some((b) => Math.abs(b.x - x) < (w + b.w) / 2 + 4 && Math.abs(b.y - y) < 25); j++) {
        y += 26;
      }
      if (y > this.H - 30) continue;
      used.push({ x, y, w });
      this.ctx.strokeStyle = tag.color + '99';
      this.ctx.lineWidth = 1;
      this.ctx.beginPath();
      this.ctx.moveTo(q[0], q[1]);
      this.ctx.lineTo(x, y);
      // Pass the line under labels already drawn, so it never crosses their text.
      this.ctx.globalCompositeOperation = 'destination-over';
      this.ctx.stroke();
      this.ctx.globalCompositeOperation = 'source-over';
      this.ctx.fillStyle = UI.tag;
      this.ctx.fillRect(x - w / 2, y - 12, w, 25);
      this.ctx.strokeStyle = tag.color;
      this.ctx.strokeRect(x - w / 2, y - 12, w, 25);
      this.ctx.fillStyle = tag.color;
      this.ctx.beginPath();
      this.ctx.arc(x - w / 2 + 12, y + 0.5, 4, 0, TAU);
      this.ctx.fill();
      this.ctx.fillStyle = UI.text;
      this.ctx.textAlign = 'center';
      this.ctx.fillText(tag.text, x + 7, y + 4);
    }
    this.ctx.globalAlpha = 1;
    if (this.spot) this.drawSpot(state);
  }

  animateAssembly(
    state: SimState,
    c: CalculatedValues,
    angle: number,
    inputAngle: number,
    outputAngle: number,
    leftAngle: number,
    rightAngle: number,
    converterPumpAngle: number,
    converterTurbineAngle: number,
    converterFlowTime: number,
    cv: ReturnType<typeof converterResult>
  ) {
    const e = state.explode / 100;
    const phases = [0, (TAU * 2) / 3, (TAU * 4) / 3, (TAU * 4) / 3 + TAU, (TAU * 2) / 3 + TAU, TAU];

    for (const [name, g] of Object.entries(this.assembly)) {
      g.visible = (state.view === 'overview' && name !== 'converter') || state.view === name || (name === 'clutch' && state.view === 'transmission');
      g.position.set(0, 0, 0);
    }
    this.assembly.engine.position.x = state.view === 'overview' ? -e * 0.45 : 0;
    this.assembly.drivetrain.position.x = state.view === 'overview' ? e * 0.65 : 0;
    this.assembly.exhaust.position.z = e * 0.9;

    for (const o of this.solidOnly) o.visible = !state.cutaway;
    for (const o of this.cutOnly) o.visible = state.cutaway;

    for (const head of this.headParts) head.position.y = state.cutaway ? 0.22 + e * 0.8 : 0;

    for (let i = 0; i < 6; i++) {
      const a = angle + phases[i];
      const p = this.pistons[i];
      const x = p.position.x;
      const py = 0.18 + 0.18 * Math.cos(a) + Math.sqrt(0.6 * 0.6 - (0.18 * Math.sin(a)) ** 2);
      p.position.y = py;
      const pin: [number, number, number] = [x, 0.18 + 0.18 * Math.cos(a), 0.18 * Math.sin(a)];
      this.connect(this.rods[i], pin, [x, py - 0.05, 0]);
      this.cranks[i].rotation.x = a;

      const gas = p.userData.gas as THREE.Mesh;
      const top = 1.145;
      const h = Math.max(0.012, top - (py + 0.115));
      gas.position.y = top - h / 2;
      gas.scale.y = h;
      const stroke = Math.floor(this.cycle(angle, i) / Math.PI);
      const col = ['#76b6d7', '#b3a3d2', state.brake || state.load === 0 ? '#9da9b1' : '#ff893e', '#8d9daa'][stroke];
      (gas.material as THREE.MeshStandardMaterial).color.set(col);
      (gas.material as THREE.MeshStandardMaterial).emissive.set(col);
      (gas.material as THREE.MeshStandardMaterial).opacity = stroke === 2 && !state.brake && state.load > 0 ? 0.28 + (0.12 * state.load) / 100 : 0.15;
      (gas.material as THREE.MeshStandardMaterial).emissiveIntensity = stroke === 2 && !state.brake ? 1.0 : 0.25;
    }

    for (const v of this.valves) {
      const th = this.cycle(angle, v.cylinder);
      const stroke = Math.floor(th / Math.PI);
      const lift = (v.intake ? stroke === 0 : stroke === 3) ? Math.sin(th % Math.PI) * 0.065 : 0;
      v.o.position.y = v.y - lift;
    }

    for (const cam of this.cams) {
      cam.o.rotation.x = (angle + phases[cam.i]) / 2;
    }

    for (const { o, kind, axis } of this.spinners) {
      const a = kind === 'engine' ? angle : kind === 'input' ? inputAngle : kind === 'turbo' ? angle * 3 : outputAngle;
      o.rotation[axis || 'z'] = a;
    }

    this.animateClutch(state, c, angle, inputAngle);
    this.animateConverter(state, converterPumpAngle, converterTurbineAngle, converterFlowTime, cv);

    // Selector collars: 0 = splitter, 1 = main box, 2 = range group (matches the 3D tags).
    const snap = this.gearbox ?? gearboxSnapshot(state.gear, null);
    const keys = ['splitter', 'main', 'range'] as const;
    const lanes: Record<(typeof keys)[number], (string | number)[]> = { splitter: ['L', 'H'], main: [1, 2, 3, 'R'], range: ['L', 'H'] };
    // All lower gears sit on the countershaft, which the input drives through the engaged splitter pair.
    const splitShown = snap.shown?.splitter;
    const splitRatio = splitShown === 'H' ? 1.0 : splitShown === 'L' ? 1.279 : snap.plan?.to?.splitter === 'H' ? 1.0 : 1.279;
    const csAngle = -inputAngle / splitRatio;
    if (this.csBrake) this.csBrake.material = snap.countershaftBrake ? this.materials.brakeOn : this.materials.dark;
    this.gearsets.forEach((s, i) => {
      const a = inputAngle / (1 + i);
      s.upper.rotation.z = i === 0 ? inputAngle : a;
      s.lower.rotation.z = csAngle;
      const key = keys[i];
      const pos = snap.shown ? snap.shown[key] : 'N';
      const idx = lanes[key].indexOf(pos as string | number);
      const status = snap.selector[key];
      this.selectors[i].material =
        status === 'engaged' && idx >= 0
          ? this.materials.blue
          : status === 'neutral'
          ? this.materials.amber
          : status === 'synchronising' || status === 'engaging'
          ? this.materials.violet
          : this.materials.cast;
      const offset = idx < 0 ? 0 : key === 'main' ? [-0.06, 0.0, 0.06, -0.09][idx] : idx === 0 ? -0.05 : 0.05;
      this.selectors[i].position.x = 0.03 + i * 0.51 + 0.18 + offset;
    });

    if (this.propshaft) {
      if (!this.propshaft.userData.baseQuaternion) {
        this.propshaft.userData.baseQuaternion = this.propshaft.quaternion.clone();
      }
      this.propshaft.quaternion.copy(this.propshaft.userData.baseQuaternion).multiply(new T.Quaternion().setFromAxisAngle(Y, outputAngle));
    }

    if (this.diffCarrier) this.diffCarrier.rotation.z = (leftAngle + rightAngle) / 2;
    if (this.leftSide) this.leftSide.rotation.z = leftAngle;
    if (this.rightSide) this.rightSide.rotation.z = rightAngle;
    if (this.spider) this.spider.rotation.z = (leftAngle - rightAngle) / 2;

    for (const w of this.wheels) {
      w.o.rotation.z = w.front ? (leftAngle + rightAngle) / 2 : w.side < 0 ? leftAngle : rightAngle;
    }

    for (const o of this.assembly.exhaust.children) {
      if (o.userData.onlyExhaust) o.visible = state.view === 'exhaust';
    }

    this.exhaustMarkers.forEach((m, i) => {
      const t = (angle * 0.035 + i / this.exhaustMarkers.length) % 1;
      m.position.copy(this.samplePath([[-1.05, 0.75, 1.04], [-0.91, 0.35, 1.16], [-0.95, -0.05, 1.95], [-0.59, -0.05, 2.08], [2.85, -0.23, 2.13]], t));
      m.position.y += 0.03;
      (m.material as THREE.MeshBasicMaterial).color.set(m.position.x > 1.5 && state.adblue && state.temp > 180 ? '#a0e6c3' : '#f1b778');
      m.visible = state.flow;
    });

    this.adblueSpray.visible = state.adblue && state.temp > 180 && state.flow;
    this.adblueSpray.children.forEach((m, i) => {
      const t = (angle * 0.06 + i / 7) % 1;
      m.position.set(0.95 + ((i % 3) - 1) * 0.02 * t, 0.24 - 0.27 * t, 2.08 + (i % 2 ? 0.03 : -0.03) * t);
    });

    this.flowGroup.visible = state.flow && c.connected && Math.abs(c.transmitted) > 1 && (state.view === 'overview' || state.view === 'drivetrain');
    this.powerMarkers.forEach((m, i) => {
      const t = ((((angle * 0.08 * (c.transmitted < 0 ? -1 : 1) + i / 18) % 1) + 1) % 1);
      m.position.copy(this.samplePath([[-0.72, 0.18, 0], [1.65, 0.18, 0], [3.85, -0.5, 0], [4.15, -0.5, 0]], t));
      (m.material as THREE.MeshBasicMaterial).color.set(c.transmitted < 0 ? '#ffc076' : '#80e5b8');
    });
  }

  render(
    state: SimState,
    c: CalculatedValues,
    angle: number,
    inputAngle: number,
    outputAngle: number,
    leftAngle: number,
    rightAngle: number,
    converterPumpAngle: number,
    converterTurbineAngle: number,
    converterFlowTime: number,
    cv: ReturnType<typeof converterResult>
  ) {
    const r = this.canvas.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    this.W = r.width;
    this.H = r.height;

    if (
      this.renderer &&
      (this.canvas.clientWidth !== this.W ||
        this.renderer.domElement.width !== Math.round(this.W * this.renderer.getPixelRatio()) ||
        this.renderer.domElement.height !== Math.round(this.H * this.renderer.getPixelRatio()))
    ) {
      this.renderer.setSize(this.W, this.H, false);
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.overlay.width !== Math.round(this.W * dpr) || this.overlay.height !== Math.round(this.H * dpr)) {
      this.overlay.width = Math.round(this.W * dpr);
      this.overlay.height = Math.round(this.H * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.animateAssembly(state, c, angle, inputAngle, outputAngle, leftAngle, rightAngle, converterPumpAngle, converterTurbineAngle, converterFlowTime, cv);

    this.glCamera.aspect = this.W / this.H;
    const fitWidth: Record<string, number> = { converter: 4.6, overview: 11.5, clutch: 3.5, engine: 5.4, transmission: 3.8, drivetrain: 5.1, exhaust: 5.2 };
    const fitHeight: Record<string, number> = { converter: 3.0, overview: 5.2, clutch: 2.6, engine: 3.8, transmission: 2.8, drivetrain: 3.5, exhaust: 3.7 };
    const fw = fitWidth[state.view] || 11.5;
    const fh = fitHeight[state.view] || 5.2;
    const dist = (Math.max(fh, fw / this.glCamera.aspect) / (2 * Math.tan((this.glCamera.fov * Math.PI) / 360)) / this.camera.zoom) * (1 + (state.explode / 100) * 0.12);
    const target = V(this.focus);
    if (state.view === 'exhaust') target.z += (state.explode / 100) * 0.9;
    this.glCamera.position.set(
      target.x + Math.sin(this.camera.yaw) * Math.cos(this.camera.pitch) * dist,
      target.y + Math.sin(this.camera.pitch) * dist,
      target.z + Math.cos(this.camera.yaw) * Math.cos(this.camera.pitch) * dist
    );
    this.glCamera.lookAt(target);
    this.glCamera.updateProjectionMatrix();
    this.glCamera.updateMatrixWorld();
    this.world.updateMatrixWorld(true);

    if (this.renderer && !this.renderFailure) {
      this.renderer.render(this.world, this.glCamera);
    }
    this.drawLabels(state);
  }

  home(view: string) {
    this.camera = {
      yaw: view === 'clutch' ? -0.9 : view === 'exhaust' ? -0.32 : -0.57,
      pitch: 0.49,
      zoom: 1
    };
    const focusMap: Record<string, [number, number, number]> = {
      converter: [0, 0.12, 0],
      overview: [0.2, 0, 0],
      clutch: [-0.4, 0.18, 0],
      engine: [-2.3, 0.55, 0],
      transmission: [0.1, 0.1, 0],
      drivetrain: [3.25, -0.35, 0],
      exhaust: [0.65, 0.1, 1.9]
    };
    this.focus = focusMap[view] || [0.2, 0, 0];
  }

  pickComponent(x: number, y: number) {
    this.raycaster.setFromCamera(new T.Vector2((x / this.W) * 2 - 1, 1 - (y / this.H) * 2), this.glCamera);
    const hits = this.raycaster.intersectObjects(Object.values(this.assembly), true);
    for (const hit of hits) {
      let o: THREE.Object3D | null = hit.object;
      let shown = true;
      let group = '';
      while (o) {
        if (!o.visible) shown = false;
        if (o.userData.subsystem) group = o.userData.subsystem;
        o = o.parent;
      }
      if (shown && group && group !== 'overview') {
        if (this.onSelectView) this.onSelectView(group);
        return;
      }
    }
  }

  bindEvents() {
    this.canvas.onpointerdown = (e) => {
      this.canvas.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
      this.startPointer = [e.clientX, e.clientY];
      this.moved = false;
      if (this.pointers.size === 2) {
        const a = [...this.pointers.values()];
        this.pinchDist = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
      }
    };

    this.canvas.onpointermove = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const old = this.pointers.get(e.pointerId)!;
      this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.pointers.size === 2) {
        const a = [...this.pointers.values()];
        const d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
        if (this.pinchDist) this.camera.zoom = Math.max(0.5, Math.min(2.5, (this.camera.zoom * d) / this.pinchDist));
        this.pinchDist = d;
        this.moved = true;
      } else {
        this.camera.yaw += (e.clientX - old[0]) * 0.008;
        this.camera.pitch = Math.max(0.08, Math.min(1.38, this.camera.pitch + (e.clientY - old[1]) * 0.006));
        if (this.startPointer && Math.hypot(e.clientX - this.startPointer[0], e.clientY - this.startPointer[1]) > 5) {
          this.moved = true;
        }
      }
    };

    this.canvas.onpointerup = (e) => {
      this.pointers.delete(e.pointerId);
      if (!this.moved) {
        const r = this.canvas.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        this.pickComponent(x, y);
      }
      this.pinchDist = 0;
    };

    this.canvas.onpointercancel = (e) => {
      this.pointers.delete(e.pointerId);
      this.pinchDist = 0;
    };

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.camera.zoom = Math.max(0.5, Math.min(2.5, this.camera.zoom * Math.exp(-e.deltaY * 0.001)));
      },
      { passive: false }
    );

    this.canvas.onkeydown = (e) => {
      let handled = true;
      if (e.key === 'ArrowLeft') this.camera.yaw -= 0.1;
      else if (e.key === 'ArrowRight') this.camera.yaw += 0.1;
      else if (e.key === 'ArrowUp') this.camera.pitch = Math.min(1.38, this.camera.pitch + 0.1);
      else if (e.key === 'ArrowDown') this.camera.pitch = Math.max(0.08, this.camera.pitch - 0.1);
      else if (e.key === '+' || e.key === '=') this.camera.zoom = Math.min(2.5, this.camera.zoom * 1.1);
      else if (e.key === '-') this.camera.zoom = Math.max(0.5, this.camera.zoom / 1.1);
      else handled = false;
      if (handled) e.preventDefault();
    };
  }

  destroy() {
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
