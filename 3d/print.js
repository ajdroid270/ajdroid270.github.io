// The block-print look: five inks, one shader, and helpers that turn the
// drawings in index.html into solid things.
import {
  BufferGeometry, BufferAttribute, ExtrudeGeometry, ShapeGeometry, LatheGeometry, CylinderGeometry,
  Matrix4, Mesh, ShaderMaterial, Vector2, Vector3, Shape, DoubleSide
} from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { TessellateModifier } from "three/examples/jsm/modifiers/TessellateModifier.js";

export const WALL = 0, INK = 1, PAPER = 2, ACCENT = 3, SECOND = 4;
export const LIGHT = new Vector3(-0.5, 0.72, 0.62).normalize();

const five = () => [0, 1, 2, 3, 4].map(() => new Vector3());
export const shared = {
  uOld: { value: five() },
  uNew: { value: five() },
  uPour: { value: 9 },          // how far the paint has run, in screen heights
  uScreen: { value: new Vector2(1, 1) },
  uLight: { value: LIGHT }
};

const inks = /* glsl */`
uniform vec3 uOld[5]; uniform vec3 uNew[5];`;
const pour = /* glsl */`
uniform float uPour; uniform vec2 uScreen;
float hash(float n) { return fract(sin(n * 91.17) * 43758.5); }
// 1 where the new paint has already run
float painted() {
  if (uPour > 2.) return 1.;
  vec2 p = vec2(gl_FragCoord.x, uScreen.y - gl_FragCoord.y) / uScreen.y;
  float c = p.x * 13., id = floor(c), f = (fract(c) - .5) * 2.;
  float run = uPour * (.92 + .05 * sin(p.x * 5.) + .03 * sin(p.x * 17. + 2.));
  float drip = (.05 + .22 * hash(id)) * sqrt(max(0., 1. - f * f)) * min(1., uPour * 3.);
  return step(p.y, run + drip - .02);
}`;

// plate = which ink when lit, which in shadow, how much engraving, 1 = outline
const vert = /* glsl */`
attribute vec4 plate; uniform float uLine; ${inks}
varying vec3 vN; varying vec3 vP; varying float vCut;
varying vec3 vLitA; varying vec3 vLitB; varying vec3 vDarkA; varying vec3 vDarkB;
void main() {
  int lit = int(plate.x + .5), dark = int(plate.y + .5);
  vLitA = uOld[lit]; vLitB = uNew[lit]; vDarkA = uOld[dark]; vDarkB = uNew[dark];
  vec3 p = position + normal * uLine * plate.w;
  vP = position; vCut = plate.z;
  vN = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.);
}`;
const frag = /* glsl */`
precision highp float; ${pour}
uniform vec3 uLight;
varying vec3 vN; varying vec3 vP; varying float vCut;
varying vec3 vLitA; varying vec3 vLitB; varying vec3 vDarkA; varying vec3 vDarkB;
void main() {
  float n = dot(normalize(vN), uLight);
  // engraving: tapered strokes eat into the light where the form turns away
  float row = vP.y / 7.5 + sin(vP.x * .05 + vP.z * .07) * .35, id = floor(row);
  float cut = .12 + vCut * ((1. - abs(fract(row) - .5) * 2.) * .62 - .3 + (hash(id) - .5) * .3);
  float aa = max(fwidth(n) * .8, .004);
  float lit = smoothstep(cut - aa, cut + aa, n);
  float k = painted();
  gl_FragColor = vec4(mix(mix(vDarkA, vDarkB, k), mix(vLitA, vLitB, k), lit), 1.);
}`;

export function inkMaterial(line = 2) {
  return new ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { ...shared, uLine: { value: line } } });
}
export const print = inkMaterial();

// Hard shadows: every shape pressed flat onto the desk, in ink.
export const shadow = new ShaderMaterial({
  uniforms: { ...shared, uFront: { value: 1e4 } },
  vertexShader: /* glsl */`${inks}
  varying vec3 vA; varying vec3 vB; varying float vZ;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.);
    float h = max(w.y, 0.);
    w.x += h * .62; w.z -= h * .5; w.y = .35;
    vZ = w.z; vA = uOld[1]; vB = uNew[1];
    gl_Position = projectionMatrix * viewMatrix * w;
  }`,
  fragmentShader: /* glsl */`precision highp float; ${pour}
  uniform float uFront; varying vec3 vA; varying vec3 vB; varying float vZ;
  void main() { if (vZ > uFront) discard; gl_FragColor = vec4(mix(vA, vB, painted()), 1.); }`,
  side: DoubleSide
});

// The wall, drawn only while paint is running down it.
export const wall = new ShaderMaterial({
  uniforms: shared, depthTest: false, depthWrite: false,
  vertexShader: `void main() { gl_Position = vec4(position.xy, 1., 1.); }`,
  fragmentShader: `precision highp float; ${inks} ${pour} void main() { gl_FragColor = vec4(painted() > .5 ? uNew[0] : uOld[0], 1.); }`
});

/* ---------- drawings to shapes ---------- */

const svg = new SVGLoader();
// Paths come from drawings with y down and feet at `h`; here y goes up and x is centred.
export function shapesOf(d, w, h) {
  const out = [];
  for (const p of svg.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths) {
    for (const s of p.toShapes()) {
      const { shape, holes } = s.extractPoints(5);
      const flip = pts => pts.map(q => new Vector2(q.x - w / 2, h - q.y));
      const n = new Shape(flip(shape));
      n.holes = holes.map(x => new Shape(flip(x)));
      out.push(n);
    }
  }
  return out;
}
export function drawing(id, w, h) {
  const paths = [...document.querySelectorAll(`#${id} path`)].map(p => p.getAttribute("d"));
  return { d: paths, at: i => shapesOf(paths[i], w, h), of: d => shapesOf(d, w, h) };
}
export const poly = pts => new Shape(pts.map(p => new Vector2(p[0], p[1])));

/* ---------- a cut block: many shapes, one draw ---------- */

export class Block {
  constructor() { this.pos = []; this.nor = []; this.plate = []; this.ext = []; }

  // o: ink, dark (ink in shadow), cut (engraving 0..1), line (outline or not), at (Matrix4 or [x,y,z])
  add(geo, o = {}) {
    const { ink = INK, dark = INK, cut = 0, line = 1, smooth = false } = o;
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (o.at) {
      if (o.at.isObject3D) { o.at.updateMatrix(); g.applyMatrix4(o.at.matrix); }
      else g.applyMatrix4(new Matrix4().makeTranslation(...o.at));
    }
    if (!smooth) g.computeVertexNormals();
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { this.pos.push(p[i]); this.nor.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) this.plate.push(ink, dark, cut, 0);
    if (line) this.#outline(p, n);
    return this;
  }

  // The same skin turned inside out and pushed outwards: what shows past the edge is the ink line.
  #outline(p, n) {
    const sum = new Map(), key = i => `${Math.round(p[i] * 8)},${Math.round(p[i + 1] * 8)},${Math.round(p[i + 2] * 8)}`;
    for (let i = 0; i < p.length; i += 3) {
      const k = key(i), s = sum.get(k) || [0, 0, 0, new Set()];
      const f = `${n[i].toFixed(2)},${n[i + 1].toFixed(2)},${n[i + 2].toFixed(2)}`;
      if (!s[3].has(f)) { s[3].add(f); s[0] += n[i]; s[1] += n[i + 1]; s[2] += n[i + 2]; }
      sum.set(k, s);
    }
    for (let t = 0; t < p.length; t += 9) for (const c of [0, 6, 3]) {
      const i = t + c, s = sum.get(key(i)), l = Math.hypot(s[0], s[1], s[2]) || 1;
      this.pos.push(p[i], p[i + 1], p[i + 2]);
      this.nor.push(s[0] / l, s[1] / l, s[2] / l);
      this.plate.push(INK, INK, 0, 1);
    }
  }

  // Flat marks laid on a surface: z(x, y) says how high it is there.
  mark(shapes, z, ink, o = {}) {
    let g = new ShapeGeometry(shapes, 5);
    if (typeof z === "function") g = new TessellateModifier(o.step || 9, 5).modify(g.index ? g.toNonIndexed() : g);
    else if (g.index) g = g.toNonIndexed();
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, typeof z === "function" ? z(p.getX(i), p.getY(i)) : z);
    for (let i = 0; i < p.count; i += 3) {                      // face the front, or the back
      const area = (p.getX(i + 1) - p.getX(i)) * (p.getY(i + 2) - p.getY(i)) - (p.getX(i + 2) - p.getX(i)) * (p.getY(i + 1) - p.getY(i));
      if (area > 0 !== !!o.back) continue;
      const a = [p.getX(i), p.getY(i), p.getZ(i)];
      p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)); p.setXYZ(i + 1, ...a);
    }
    return this.add(g, { ink, dark: ink, line: 0, at: o.at });
  }

  geometry() {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute("plate", new BufferAttribute(new Float32Array(this.plate), 4));
    return g;
  }
  mesh(cast = true) {
    const g = this.geometry(), m = new Mesh(g, print);
    if (cast) {
      const s = new Mesh(g, shadow);
      s.frustumCulled = false; s.raycast = () => {}; s.renderOrder = -1;
      m.add(s);
    }
    return m;
  }
}

/* ---------- solids ---------- */

// A chiselled slab: the outline, cut `depth` deep, corners knocked off.
export function slab(shapes, depth, chamfer = 0, z = 0) {
  const g = new ExtrudeGeometry(shapes, {
    depth: depth - chamfer * 2, curveSegments: 5, bevelEnabled: chamfer > 0,
    bevelSize: chamfer, bevelOffset: -chamfer, bevelThickness: chamfer, bevelSegments: 1
  });
  return g.translate(0, 0, z - depth / 2 + chamfer);
}
export const turned = (pts, seg = 20) => new LatheGeometry(pts.map(p => new Vector2(p[0], p[1])), seg);
export const rod = (r, h, seg = 8, r2 = r) => new CylinderGeometry(r2, r, h, seg);

// Skin over a run of ellipses: [x, y, z, half-height, half-width, tilt]
export function loft(rings, seg = 12) {
  const v = [], ring = ([x, y, z, a, b, tilt = 0], j) => {
    const t = j / seg * Math.PI * 2, u = Math.cos(t) * a;
    return [x - Math.sin(tilt) * u, y + Math.cos(tilt) * u, z + Math.sin(t) * b];
  };
  const tri = (a, b, c) => v.push(...a, ...b, ...c);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = ring(rings[i], j), b = ring(rings[i + 1], j), c = ring(rings[i + 1], j + 1), d = ring(rings[i], j + 1);
    tri(a, c, b); tri(a, d, c);
  }
  for (const [r, s] of [[rings[0], 0], [rings[rings.length - 1], 1]]) for (let j = 0; j < seg; j++) {
    const a = ring(r, j), b = ring(r, j + 1), c = [r[0], r[1], r[2]];
    s ? tri(c, a, b) : tri(c, b, a);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(v), 3));
  g.computeVertexNormals();
  return g;
}

// Height of a solid's skin over (x, y), looking along z. Points past the edge are pulled in.
export function skin(geo, side = 1, lift = .7) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array;
  let cx = 0, cy = 0;
  for (let i = 0; i < p.length; i += 3) { cx += p[i]; cy += p[i + 1]; }
  cx /= p.length / 3; cy /= p.length / 3;
  const hit = (x, y) => {
    let best = null;
    for (let i = 0; i < p.length; i += 9) {
      const ax = p[i], ay = p[i + 1], bx = p[i + 3], by = p[i + 4], qx = p[i + 6], qy = p[i + 7];
      const d = (by - qy) * (ax - qx) + (qx - bx) * (ay - qy);
      if (Math.abs(d) < 1e-6) continue;
      const u = ((by - qy) * (x - qx) + (qx - bx) * (y - qy)) / d, v = ((qy - ay) * (x - qx) + (ax - qx) * (y - qy)) / d;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const z = u * p[i + 2] + v * p[i + 5] + (1 - u - v) * p[i + 8];
      if (best === null || z * side > best * side) best = z;
    }
    return best;
  };
  return (x, y) => {
    for (let k = 0; k < 12; k++) {
      const z = hit(x + (cx - x) * k * .04, y + (cy - y) * k * .04);
      if (z !== null) return z + lift * side;
    }
    return 0;
  };
}

/* ---------- small maths ---------- */

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const span = (t, a, b) => clamp((t - a) / (b - a));       // where t is between a and b
export const over = (t, k = 1.6) => { t = clamp(t) - 1; return 1 + t * t * ((k + 1) * t + k); }; // lands a little past, settles

export class Spring {
  constructor(x = 0, k = 120, c = 16) { this.x = x; this.v = 0; this.to = x; this.k = k; this.c = c; }
  step(dt) {
    for (let i = 0; i < 2; i++) {
      this.v += ((this.to - this.x) * this.k - this.v * this.c) * dt / 2;
      this.x += this.v * dt / 2;
    }
    if (Math.abs(this.v) < .002 && Math.abs(this.to - this.x) < .0008) { this.x = this.to; this.v = 0; return false; }
    return true;
  }
}
