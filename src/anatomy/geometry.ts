// Procedural geometry for the anatomy viewer: gears with real tooth flanks,
// helical twist, bevel taper, splined shafts, bolt circles and ribbed castings.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const MODULE = 0.0046; // tooth module in metres, used to pick tooth counts

export function teethFor(pitchR: number, module = MODULE) {
  return Math.max(9, Math.round((2 * pitchR) / module));
}

/** 2D gear outline with an involute-like flank and an optional bore. */
export function gearShape(teeth: number, pitchR: number, opts: { bore?: number; internal?: boolean; outerR?: number } = {}) {
  const m = (2 * pitchR) / teeth;
  const add = m;
  const ded = 1.25 * m;
  const p = (Math.PI * 2) / teeth;
  const pts: THREE.Vector2[] = [];
  const at = (a: number, r: number) => pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  const tipR = opts.internal ? pitchR - add : pitchR + add;
  const rootR = opts.internal ? pitchR + ded : pitchR - ded;
  for (let i = 0; i < teeth; i++) {
    const a = i * p;
    at(a, rootR);
    at(a + 0.08 * p, rootR + (pitchR - rootR) * 0.35);
    at(a + 0.17 * p, pitchR);
    at(a + 0.25 * p, pitchR + (tipR - pitchR) * 0.75);
    at(a + 0.3 * p, tipR);
    at(a + 0.45 * p, tipR);
    at(a + 0.5 * p, pitchR + (tipR - pitchR) * 0.75);
    at(a + 0.58 * p, pitchR);
    at(a + 0.67 * p, rootR + (pitchR - rootR) * 0.35);
    at(a + 0.75 * p, rootR);
  }
  if (opts.internal) {
    // Ring gear: teeth point inwards, outer edge is a plain circle.
    const outer = new THREE.Shape();
    const R = opts.outerR ?? pitchR + 4 * m;
    outer.absarc(0, 0, R, 0, Math.PI * 2, false);
    const hole = new THREE.Path(pts.reverse());
    outer.holes.push(hole);
    return outer;
  }
  const shape = new THREE.Shape(pts);
  if (opts.bore) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, opts.bore, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return shape;
}

/**
 * Extruded gear along +X. `helix` is the twist in radians over the face width;
 * `taper` shrinks the far face (bevel gears).
 */
export function gear(
  teeth: number,
  pitchR: number,
  width: number,
  opts: { bore?: number; helix?: number; taper?: number; internal?: boolean; outerR?: number; steps?: number } = {}
) {
  const shape = gearShape(teeth, pitchR, opts);
  const steps = opts.steps ?? (opts.helix ? 4 : 1);
  const bevel = Math.min(width * 0.08, pitchR * 0.03);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    steps,
    curveSegments: 40,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.7,
    bevelSegments: 1
  });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = v.z / width + 0.5; // 0..1 along face width
    if (opts.helix) {
      const a = opts.helix * (t - 0.5);
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = v.x * c - v.y * s;
      v.y = v.x * s + v.y * c;
      v.x = x;
    }
    if (opts.taper) {
      const k = 1 - opts.taper * t;
      v.x *= k;
      v.y *= k;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.rotateY(Math.PI / 2); // axis along +X
  g.computeVertexNormals();
  return g;
}

/** Plain turned cylinder along X. */
export function shaft(r: number, length: number, seg = 28) {
  const g = new THREE.CylinderGeometry(r, r, length, seg, 1);
  g.rotateZ(Math.PI / 2);
  return g;
}

/** Splined shaft section along X. */
export function splined(r: number, length: number, splines = 18) {
  const shape = new THREE.Shape();
  const n = splines * 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = Math.floor(i / 2) % 2 === 0 ? 1 : 0.9;
    const x = Math.cos(a) * r * k;
    const y = Math.sin(a) * r * k;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, curveSegments: 2 });
  g.translate(0, 0, -length / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

/** Solid of revolution around X from (x, r) profile points. */
export function lathe(profile: [number, number][], seg = 48) {
  const pts = profile.map(([x, r]) => new THREE.Vector2(Math.max(r, 0.0001), x));
  const g = new THREE.LatheGeometry(pts, seg);
  g.rotateZ(-Math.PI / 2); // lathe axis Y → X
  return g;
}

/** Hex bolt heads on a circle in the YZ plane, facing +X (or -X). */
export function boltCircle(count: number, radius: number, size = 0.011, dir: 1 | -1 = 1, start = 0) {
  const geos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const a = start + (i / count) * Math.PI * 2;
    const h = new THREE.CylinderGeometry(size, size, size * 0.8, 6);
    h.rotateZ((-Math.PI / 2) * dir);
    const w = new THREE.CylinderGeometry(size * 1.25, size * 1.25, size * 0.2, 16);
    w.rotateZ((-Math.PI / 2) * dir);
    w.translate((-size * 0.45) * dir, 0, 0);
    const b = mergeGeometries([h.toNonIndexed(), w.toNonIndexed()])!;
    b.translate(0, Math.cos(a) * radius, Math.sin(a) * radius);
    geos.push(b);
  }
  return mergeGeometries(geos)!;
}

/** Radial ribs on a round casting (axis X), each a thin box. */
export function radialRibs(count: number, r0: number, r1: number, x0: number, x1: number, thick = 0.012, start = 0) {
  const geos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const a = start + (i / count) * Math.PI * 2;
    const b = new THREE.BoxGeometry(x1 - x0, r1 - r0, thick);
    b.translate((x0 + x1) / 2, (r0 + r1) / 2, 0);
    b.rotateX(a);
    geos.push(b.toNonIndexed());
  }
  return mergeGeometries(geos)!;
}

export function merge(geos: THREE.BufferGeometry[]) {
  return mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)))!;
}

/** Bent tube through points (exhaust pipes, fuel lines). */
export function tube(points: [number, number, number][], r: number, seg = 48) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, seg, r, 14, false);
}

/** Snail-shaped (volute) housing for a turbo compressor or turbine, axis along Z. */
export function volute(r0: number, r1: number, thick: number, turns = 0.9) {
  const pts: THREE.Vector3[] = [];
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * Math.PI * 2;
    const R = r0 + (r1 - r0) * t;
    pts.push(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0));
  }
  // Straight outlet leaving tangentially from the widest point.
  const last = pts[pts.length - 1];
  const a1 = turns * Math.PI * 2;
  const tan = new THREE.Vector3(-Math.sin(a1), Math.cos(a1), 0);
  pts.push(last.clone().addScaledVector(tan, r1 * 0.6));
  const curve = new THREE.CatmullRomCurve3(pts);
  const scroll = new THREE.TubeGeometry(curve, 64, thick, 16, false);
  // Scale the tube cross-section up along the scroll so it grows like a snail.
  const pos = scroll.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const segs = 64;
  const ring = 17;
  for (let i = 0; i < pos.count; i++) {
    const seg = Math.floor(i / ring) / segs;
    const center = curve.getPointAt(Math.min(seg, 1));
    v.fromBufferAttribute(pos, i).sub(center).multiplyScalar(0.45 + 0.55 * Math.min(seg * 1.2, 1)).add(center);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  scroll.computeVertexNormals();
  const core = new THREE.CylinderGeometry(r0 + thick * 0.2, r0 + thick * 0.2, thick * 1.5, 36);
  core.rotateX(Math.PI / 2);
  return mergeGeometries([scroll.toNonIndexed(), core.toNonIndexed()])!;
}

/** Small speckle canvas used as bump/roughness map for cast surfaces. */
export function castTexture(size = 256, seed = 7) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < size * size * 0.35; i++) {
    const v = Math.floor(90 + rnd() * 80);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

/** Fine concentric/brushed lines for machined faces. */
export function brushedTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7a7a7a';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    const v = 100 + Math.floor(Math.random() * 60);
    ctx.fillStyle = `rgba(${v},${v},${v},0.55)`;
    ctx.fillRect(0, y, size, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
