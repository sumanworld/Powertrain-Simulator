// Interactive viewer for the powertrain anatomy: orbit, pick, explode,
// cutaway, X-ray, isolate, labels and a kinematically correct animation.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildModel, LAYOUT, Model, SpeedKey } from './model';
import { PART_BY_ID, SYSTEMS } from './parts';

export type GearSel = number | 'R' | 'N';

export interface ViewerCallbacks {
  onSelect?: (id: string | null) => void;
  onHover?: (id: string | null) => void;
}

/** Which splitter/main/range state a gear uses (G 211-12 factorisation). */
export function gearState(gear: GearSel) {
  if (gear === 'N') return null;
  if (gear === 'R') return { split: 'L' as const, main: 'R' as const, range: 'L' as const };
  const idx = (gear - 1) % 6;
  return {
    split: idx % 2 === 0 ? ('L' as const) : ('H' as const),
    main: (Math.floor(idx / 2) + 1) as 1 | 2 | 3,
    range: gear <= 6 ? ('L' as const) : ('H' as const)
  };
}

/** Shaft speeds in rad/s for engine speed (rpm) and gear. */
export function speeds(rpm: number, gear: GearSel): Record<SpeedKey, number> {
  const w = (rpm * Math.PI * 2) / 60;
  const st = gearState(gear);
  const split = st?.split === 'L' ? LAYOUT.split : 1;
  const input = w;
  const cs = -input / (LAYOUT.cB * split);
  const g1 = (-cs * LAYOUT.cB) / LAYOUT.main[0];
  const g2 = (-cs * LAYOUT.cB) / LAYOUT.main[1];
  const gR = (cs * LAYOUT.cB) / LAYOUT.main[0];
  const splitLoose = -cs * LAYOUT.cB;
  let main = 0;
  if (st) main = st.main === 'R' ? gR : st.main === 1 ? g1 : st.main === 2 ? g2 : splitLoose;
  const sun = main;
  const lowRange = st?.range !== 'H';
  const carrier = lowRange ? sun / LAYOUT.range : sun;
  const ring = lowRange ? 0 : sun;
  const planet = lowRange ? (-(sun - carrier) * 0.037) / 0.044 : 0;
  const out = carrier;
  const crown = -out / LAYOUT.axle;
  return {
    crank: w,
    cam: w / 2,
    input,
    splitLoose,
    cs,
    main,
    g1,
    g2,
    gR,
    idler: (-cs * 0.0467) / 0.036,
    sun,
    carrier,
    ring,
    planet,
    out,
    prop: out,
    pinion: out,
    crown,
    wheel: crown
  };
}

const SYSTEM_COLOR = Object.fromEntries(SYSTEMS.map((s) => [s.id, s.color]));

export class AnatomyViewer {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  model: Model;
  canvas: HTMLCanvasElement;
  labelLayer: HTMLElement;
  cb: ViewerCallbacks;

  explode = 0;
  private explodeTarget = 0;
  cutOn = false;
  cutPos = 0.0;
  plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  xray = false;
  animate = true;
  rpm = 900;
  slow = 0.05;
  gear: GearSel = 1;
  powerPath = false;
  labels = true;
  selected: string | null = null;
  hovered: string | null = null;
  isolated = false;
  hidden = new Set<string>();

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pickables: THREE.Mesh[] = [];
  private hiMat = new Map<THREE.Material, THREE.Material>();
  private selMat = new Map<THREE.Material, THREE.Material>();
  private glowMat = new Map<THREE.Material, THREE.Material>();
  private ghost = new THREE.MeshStandardMaterial({ color: '#8fa7b8', transparent: true, opacity: 0.06, depthWrite: false, metalness: 0, roughness: 1 });
  private crankAngle = 0;
  private timer = new THREE.Timer();
  private raf = 0;
  private fly: { from: THREE.Vector3; to: THREE.Vector3; camFrom: THREE.Vector3; camTo: THREE.Vector3; t: number } | null = null;
  private labelEls = new Map<string, HTMLDivElement>();
  private downAt: { x: number; y: number } | null = null;
  private ro: ResizeObserver;
  failed = false;

  constructor(canvas: HTMLCanvasElement, labelLayer: HTMLElement, cb: ViewerCallbacks = {}) {
    this.canvas = canvas;
    this.labelLayer = labelLayer;
    this.cb = cb;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.localClippingEnabled = true;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    pmrem.dispose();
    this.scene.background = new THREE.Color('#1a232d');
    this.scene.fog = new THREE.Fog('#1a232d', 14, 30);

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.03, 80);
    this.camera.position.set(1.6, 3.4, 7.4);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(-0.2, 0.75, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.35;
    this.controls.maxDistance = 16;
    this.controls.maxPolarAngle = Math.PI * 0.62;

    this.initLights();
    this.initGround();

    this.model = buildModel();
    this.scene.add(this.model.root);
    this.model.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.userData.base = o.material;
        let p: THREE.Object3D | null = o;
        while (p && !PART_BY_ID[p.name]) p = p.parent;
        if (p) {
          o.userData.part = p.name;
          this.pickables.push(o);
        }
      }
    });
    this.buildLabels();

    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointerleave', () => this.setHover(null));
    this.controls.addEventListener('start', () => (this.fly = null));

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement ?? canvas);
    this.resize();
    this.applyMaterials();
    this.resetView();
    if (this.fly) this.fly.t = 1;
    this.loop();
  }

  // ───────────── Scene setup
  private initLights() {
    this.scene.add(new THREE.HemisphereLight(0xdfeeff, 0x2a3440, 0.9));
    const key = new THREE.DirectionalLight(0xfff3e2, 2.6);
    key.position.set(-2.5, 7, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 1, far: 20 });
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fc8ff, 1.4);
    rim.position.set(4, 3, -5);
    this.scene.add(rim);
  }

  private initGround() {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.MeshStandardMaterial({ color: '#202a33', roughness: 0.92, metalness: 0 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    const grid = new THREE.GridHelper(16, 32, 0x3c4b58, 0x2a3742);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.5;
    grid.position.y = 0.001;
    this.scene.add(grid);
  }

  private resize() {
    const el = this.canvas.parentElement ?? this.canvas;
    const w = Math.max(el.clientWidth, 10);
    const h = Math.max(el.clientHeight, 10);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ───────────── Materials (highlight, glow, ghost, cutaway, X-ray)
  private variant(cache: Map<THREE.Material, THREE.Material>, base: THREE.Material, color: string, intensity: number) {
    let m = cache.get(base);
    if (!m) {
      m = base.clone();
      const s = m as THREE.MeshStandardMaterial;
      if (s.emissive) {
        s.emissive = new THREE.Color(color);
        s.emissiveIntensity = intensity;
      }
      cache.set(base, m);
    }
    // Keep cutaway/X-ray state in step with the base material.
    const b = base as THREE.MeshStandardMaterial;
    m.clippingPlanes = b.clippingPlanes;
    m.transparent = b.transparent;
    m.opacity = b.opacity;
    m.depthWrite = b.depthWrite;
    return m;
  }

  private activeGlow(): Set<string> {
    const st = gearState(this.gear);
    const s = new Set<string>();
    if (!st || !this.powerPath) return s;
    s.add(`split-${st.split}`);
    s.add(`main-${st.main}`);
    if (st.range === 'L') s.add('range-L');
    return s;
  }

  applyMaterials() {
    for (const m of this.model.shellMaterials) {
      m.clippingPlanes = this.cutOn ? [this.plane] : [];
      m.transparent = this.xray;
      m.opacity = this.xray ? 0.14 : 1;
      m.depthWrite = !this.xray;
      m.needsUpdate = true;
    }
    const glowMeshes = new Set<THREE.Mesh>();
    for (const key of this.activeGlow()) for (const m of this.model.glow.get(key) ?? []) glowMeshes.add(m);
    for (const o of this.pickables) {
      const base = o.userData.base as THREE.Material;
      const pid = o.userData.part as string;
      let mat: THREE.Material = base;
      if (this.isolated && this.selected && pid !== this.selected) mat = this.ghost;
      else if (pid === this.selected) mat = this.variant(this.selMat, base, '#3fb6ff', 0.26);
      else if (pid === this.hovered) mat = this.variant(this.hiMat, base, '#5fd0ff', 0.16);
      else if (glowMeshes.has(o)) mat = this.variant(this.glowMat, base, '#ff9a2e', 0.7);
      o.material = mat;
    }
    for (const [id, groups] of this.model.parts) {
      const sys = this.model.systemOf.get(id)!;
      const vis = !this.hidden.has(id) && !this.hidden.has(`sys:${sys}`);
      for (const g of groups) g.obj.visible = vis;
    }
  }

  // ───────────── Public controls
  setExplode(v: number) {
    this.explodeTarget = v;
  }
  setCut(on: boolean, pos = this.cutPos) {
    this.cutOn = on;
    this.cutPos = pos;
    this.plane.constant = pos;
    this.applyMaterials();
  }
  setXray(on: boolean) {
    this.xray = on;
    this.applyMaterials();
  }
  setGear(g: GearSel) {
    this.gear = g;
    this.applyMaterials();
  }
  setPowerPath(on: boolean) {
    this.powerPath = on;
    this.applyMaterials();
  }
  setIsolate(on: boolean) {
    this.isolated = on;
    this.applyMaterials();
  }
  setHidden(h: Set<string>) {
    this.hidden = new Set(h);
    this.applyMaterials();
  }
  setLabels(on: boolean) {
    this.labels = on;
  }
  select(id: string | null, focus = true) {
    this.selected = id;
    this.applyMaterials();
    if (id && focus) this.focusPart(id);
  }

  partBox(id: string) {
    const box = new THREE.Box3();
    for (const g of this.model.parts.get(id) ?? []) box.expandByObject(g.obj);
    return box;
  }

  /** Fly the camera so that the box fills the view. `pad` > 1 leaves room around it. */
  focusBox(box: THREE.Box3, pad = 1.15, dirOverride?: THREE.Vector3) {
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.1);
    const dir = dirOverride ? dirOverride.clone() : this.camera.position.clone().sub(this.controls.target);
    dir.normalize();
    if (dir.y < 0.18) {
      dir.y = 0.18;
      dir.normalize();
    }
    const vf = THREE.MathUtils.degToRad(this.camera.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * this.camera.aspect);
    const dist = Math.min(Math.max((r / Math.sin(Math.min(vf, hf))) * pad, 0.45), 15);
    this.fly = { from: this.controls.target.clone(), to: c, camFrom: this.camera.position.clone(), camTo: c.clone().add(dir.multiplyScalar(dist)), t: 0 };
  }

  private visibleBox(filter?: (id: string) => boolean) {
    this.updateExplode(true);
    const box = new THREE.Box3();
    for (const [id, groups] of this.model.parts) {
      if (filter && !filter(id)) continue;
      for (const g of groups) if (g.obj.visible) box.expandByObject(g.obj);
    }
    return box;
  }

  focusPart(id: string) {
    // Use the exploded target layout so the camera lands where the part will be.
    this.updateExplode(true);
    // Look into the axle from the front and above, past the twin tyres.
    const axleInside = id.startsWith('axle.') && id !== 'axle.wheelEnds';
    this.focusBox(this.partBox(id), axleInside ? 2.2 : 1.5, axleInside ? new THREE.Vector3(-0.7, 0.85, 0.35) : undefined);
  }

  focusSystem(sys: string) {
    this.focusBox(this.visibleBox((id) => this.model.systemOf.get(id) === sys), 0.95);
  }

  /** Frame everything that is visible, seen from the front-left quarter. */
  resetView() {
    this.focusBox(this.visibleBox(), 0.78, new THREE.Vector3(0.22, 0.42, 1));
  }

  // ───────────── Picking
  private pick(ev: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables.filter((m) => this.visibleDeep(m)), false);
    for (const h of hits) {
      const pid = h.object.userData.part as string;
      if (this.isolated && this.selected && pid !== this.selected) continue;
      // Respect the cutaway: ignore hits on the clipped half of shells.
      const mat = (h.object as THREE.Mesh).material as THREE.Material;
      if (this.cutOn && mat.clippingPlanes?.length && this.plane.distanceToPoint(h.point) < 0) continue;
      if (this.xray && this.model.shellMaterials.includes((h.object as THREE.Mesh).userData.base)) continue;
      return pid;
    }
    return null;
  }

  private visibleDeep(o: THREE.Object3D) {
    let p: THREE.Object3D | null = o;
    while (p) {
      if (!p.visible) return false;
      p = p.parent;
    }
    return true;
  }

  private setHover(id: string | null) {
    if (id === this.hovered) return;
    this.hovered = id;
    this.canvas.style.cursor = id ? 'pointer' : '';
    this.applyMaterials();
    this.cb.onHover?.(id);
  }

  private onMove = (ev: PointerEvent) => {
    if (ev.buttons) return;
    this.setHover(this.pick(ev));
  };
  private onDown = (ev: PointerEvent) => {
    this.downAt = { x: ev.clientX, y: ev.clientY };
  };
  private onUp = (ev: PointerEvent) => {
    if (!this.downAt) return;
    const moved = Math.hypot(ev.clientX - this.downAt.x, ev.clientY - this.downAt.y);
    this.downAt = null;
    if (moved > 5) return;
    const id = this.pick(ev);
    this.select(id, false);
    this.cb.onSelect?.(id);
  };

  // ───────────── Labels
  private buildLabels() {
    for (const [id] of this.model.parts) {
      const info = PART_BY_ID[id];
      if (!info) continue;
      const el = document.createElement('div');
      el.className = 'anat-label';
      el.textContent = info.name;
      el.style.setProperty('--c', SYSTEM_COLOR[info.system]);
      el.addEventListener('click', () => {
        this.select(id, true);
        this.cb.onSelect?.(id);
      });
      this.labelLayer.appendChild(el);
      this.labelEls.set(id, el);
    }
  }

  private updateLabels() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const selSys = this.selected ? PART_BY_ID[this.selected]?.system : null;
    const v = new THREE.Vector3();
    // Candidates in priority order: selected, hovered, then the rest.
    const order = [...this.labelEls.keys()].sort((a, b) => this.labelRank(b) - this.labelRank(a));
    const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const id of order) {
      const el = this.labelEls.get(id)!;
      const info = PART_BY_ID[id];
      const groups = this.model.parts.get(id)!;
      const visible = groups[0].obj.visible;
      const important = id === this.selected || id === this.hovered;
      let show = visible && important;
      if (this.labels && visible && !show) {
        if (this.isolated && this.selected) show = false;
        else if (selSys) show = info.system === selSys;
        else show = this.explode > 0.35;
      }
      if (show) {
        this.partBox(id).getCenter(v);
        v.project(this.camera);
        if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) show = false;
      }
      if (show) {
        const x = ((v.x + 1) / 2) * w;
        const y = ((1 - v.y) / 2) * h - 24;
        const half = info.name.length * 3.4 + 10;
        const r = { x0: x - half, x1: x + half, y0: y - 13, y1: y + 13 };
        if (!important && placed.some((p) => r.x0 < p.x1 && r.x1 > p.x0 && r.y0 < p.y1 && r.y1 > p.y0)) show = false;
        else {
          placed.push(r);
          el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        }
      }
      el.style.display = show ? 'block' : 'none';
      el.classList.toggle('is-selected', id === this.selected);
      el.classList.toggle('is-hover', id === this.hovered && id !== this.selected);
    }
  }

  private labelRank(id: string) {
    return id === this.selected ? 3 : id === this.hovered ? 2 : 0;
  }

  // ───────────── Animation
  private updateExplode(snap = false) {
    if (snap) this.explode = this.explodeTarget;
    else this.explode += (this.explodeTarget - this.explode) * 0.12;
    const e = this.explode;
    for (const [id, groups] of this.model.parts) {
      const sys = this.model.systemOf.get(id)!;
      const s = this.model.systemExplode[sys];
      for (const g of groups) g.obj.position.set((s.x + g.explode.x) * e, (s.y + g.explode.y) * e, (s.z + g.explode.z) * e);
    }
  }

  private step(dt: number) {
    if (this.animate) {
      const sp = speeds(this.rpm, this.gear);
      const k = this.slow * dt;
      for (const s of this.model.spinners) s.obj.rotation[s.axis] += sp[s.key] * s.k * k;
      this.crankAngle += sp.crank * k;
    }
    const { crankY, crankR, rodL } = this.model;
    for (const p of this.model.pistons) {
      const a = p.phase + this.crankAngle;
      const py = crankR * Math.cos(a);
      const pz = crankR * Math.sin(a);
      const ps = py + Math.sqrt(rodL * rodL - pz * pz);
      p.piston.position.set(p.x, crankY + ps, 0);
      p.rod.position.set(p.x, crankY + py, pz);
      p.rod.rotation.x = Math.atan2(-pz, ps - py);
    }
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    this.renderFrame(dt);
  };

  /** Advance and draw one frame (also used by tests with the loop stopped). */
  renderFrame(dt = 1 / 60) {
    this.updateExplode();
    this.step(dt);
    if (this.fly) {
      this.fly.t = Math.min(this.fly.t + dt * 1.6, 1);
      const t = 1 - Math.pow(1 - this.fly.t, 3);
      this.controls.target.lerpVectors(this.fly.from, this.fly.to, t);
      this.camera.position.lerpVectors(this.fly.camFrom, this.fly.camTo, t);
      if (this.fly.t >= 1) this.fly = null;
    }
    this.controls.update();
    try {
      this.renderer.render(this.scene, this.camera);
    } catch {
      this.failed = true;
    }
    this.updateLabels();
  }

  stopLoop() {
    cancelAnimationFrame(this.raf);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointerup', this.onUp);
    for (const el of this.labelEls.values()) el.remove();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.renderer.dispose();
  }
}
