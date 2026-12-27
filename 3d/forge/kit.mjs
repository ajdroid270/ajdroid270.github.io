// Tools for making the models: solids described by distance, meshed, thinned out,
// and shaded where light has trouble getting in. Everything is in centimetres.
import * as T from "three";
import { MeshBVH } from "three-mesh-bvh";
import { MeshoptSimplifier } from "meshoptimizer";
import { mergeVertices, mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
await MeshoptSimplifier.ready;

/* What a surface is made of. The page's five colours decide what that looks like. */
export const ROLE = { pale: 0, dark: 1, metal: 2, cloth: 3, stone: 4, clay: 5, wood: 6, paper: 7, ink: 8, paint: 9, glow: 10, sea: 11, moss: 12, wall: 13, sheet: 14, gloss: 15, desk: 16, split: 17 };

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------- distances ---------- */

export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ball = (x, y, z, c, r) => {                    // an ellipsoid, near enough
  const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2], k = Math.hypot(px, py, pz);
  const g = Math.hypot(px / r[0], py / r[1], pz / r[2]);
  return g < 1e-6 ? -Math.min(...r) : k * (k - 1) / g;
};
export const cone = (x, y, z, a, b, ra, rb) => {            // a rounded stick from a to b
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - mix(ra, rb, t);
};
export const brick = (x, y, z, c, h, r) => {
  const qx = Math.abs(x - c[0]) - h[0] + r, qy = Math.abs(y - c[1]) - h[1] + r, qz = Math.abs(z - c[2]) - h[2] + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
export const turn = (x, y, a) => [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)];
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k);
  const l = (a, b, t) => a + (b - a) * t, h = (a, b, c) => hash(i + a, j + b, k + c);
  return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w) * 2 - 1;
}

/* ---------- a distance, turned into a skin ---------- */

// f(x, y, z) < 0 inside. lo and hi bound it, step is the size of a cell.
export function carve(f, lo, hi, step, tris) {
  const n = lo.map((a, i) => Math.ceil((hi[i] - a) / step) + 1), [X, Y, Z] = n, val = new Float32Array(X * Y * Z);
  const id = (i, j, k) => i + X * (j + Y * k);
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) val[id(i, j, k)] = f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
  const cell = new Int32Array(X * Y * Z).fill(-1), pos = [], idx = [];
  const EDGES = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    const v = []; let m = 0;
    for (let c = 0; c < 8; c++) { v[c] = val[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (v[c] < 0) m |= 1 << c; }
    if (!m || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, q = 0;
    for (const [a, b] of EDGES) if ((v[a] < 0) !== (v[b] < 0)) {
      const t = v[a] / (v[a] - v[b]);
      sx += mix(a & 1, b & 1, t); sy += mix(a >> 1 & 1, b >> 1 & 1, t); sz += mix(a >> 2, b >> 2, t); q++;
    }
    cell[id(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / q) * step, lo[1] + (j + sy / q) * step, lo[2] + (k + sz / q) * step);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
    const a = val[id(i, j, k)] < 0;
    if (a !== val[id(i + 1, j, k)] < 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !a);
    if (a !== val[id(i, j + 1, k)] < 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !a);
    if (a !== val[id(i, j, k + 1)] < 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !a);
  }
  const e = step * .35, nor = new Float32Array(pos.length), P = new Float32Array(pos);
  for (let i = 0; i < P.length; i += 3) for (let r = 0; r < 3; r++) {
    const [x, y, z] = [P[i], P[i + 1], P[i + 2]];
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1, s = clamp(f(x, y, z) / (l / (2 * e)), -step * .5, step * .5); gx /= l; gy /= l; gz /= l;
    if (r < 2) { P[i] -= gx * s; P[i + 1] -= gy * s; P[i + 2] -= gz * s; }
    nor[i] = gx; nor[i + 1] = gy; nor[i + 2] = gz;
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(P, 3)); g.setAttribute("normal", new T.BufferAttribute(nor, 3)); g.setIndex(idx);
  return tris ? thin(g, tris) : g;
}

// Fewer triangles, same shape.
export function thin(g, tris, err = .02) {
  if (!g.index) g = mergeVertices(g);
  const src = new Uint32Array(g.index.array), pos = new Float32Array(g.attributes.position.array), nor = new Float32Array(g.attributes.normal.array);
  const [out] = MeshoptSimplifier.simplifyWithAttributes(src, pos, 3, nor, 3, [.6, .6, .6], null, Math.round(tris) * 3, err, []);
  g = g.clone(); g.setIndex([...out]);
  return pack(g);
}
export function pack(g) {                                   // drop what nothing points to
  const map = new Map(), old = g.index.array, idx = [];
  for (const i of old) { if (!map.has(i)) map.set(i, map.size); idx.push(map.get(i)); }
  const n = new T.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) {
    const s = a.itemSize, v = new Float32Array(map.size * s);
    for (const [from, to] of map) for (let c = 0; c < s; c++) v[to * s + c] = a.getComponent(from, c);
    n.setAttribute(k, new T.BufferAttribute(v, s));
  }
  n.setIndex(idx); return n;
}

/* ---------- parts ---------- */

// A part is one thing that moves as one: many pieces, each with a role.
export class Part {
  constructor(name) { this.name = name; this.list = []; }
  // o: at [x,y,z], turn [x,y,z], scale, crease (degrees: sharper than this stays an edge), wear (0..1 or f(x,y,z,n))
  add(g, role, o = {}) {
    g = g.clone(); for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
    if (o.crease !== undefined) g = crease(g, o.crease);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.index) g = mergeVertices(g, 1e-4);
    const m = new T.Matrix4().compose(new T.Vector3(...(o.at || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(o.turn || [0, 0, 0]))), new T.Vector3().setScalar(1).multiply(new T.Vector3(...[].concat(o.scale ?? 1, o.scale ?? 1, o.scale ?? 1).slice(0, 3))));
    g.applyMatrix4(m);
    const n = g.attributes.position.count, look = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const p = g.attributes.position, q = g.attributes.normal;
      look[i * 4] = ROLE[role]; look[i * 4 + 1] = 1;
      look[i * 4 + 2] = typeof o.wear === "function" ? clamp(o.wear(p.getX(i), p.getY(i), p.getZ(i), [q.getX(i), q.getY(i), q.getZ(i)])) : o.wear || 0;
    }
    g.setAttribute("look", new T.BufferAttribute(look, 4));
    this.list.push(g); return this;
  }
  geometry() { return this.done ||= mergeGeometries(this.list); }
}
function crease(g, deg) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute("normal"); g.computeVertexNormals();
  const p = g.attributes.position, f = g.attributes.normal, at = new Map(), cos = Math.cos(deg * Math.PI / 180);
  const key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 2e3)).join();
  for (let i = 0; i < p.count; i++) { const k = key(i); at.has(k) ? at.get(k).push(i) : at.set(k, [i]); }
  const area = i => { const t = i - i % 3, a = new T.Vector3().fromBufferAttribute(p, t), b = new T.Vector3().fromBufferAttribute(p, t + 1), c = new T.Vector3().fromBufferAttribute(p, t + 2); return b.sub(a).cross(c.sub(a)).length(); };
  const out = new Float32Array(p.count * 3), a = new T.Vector3(), b = new T.Vector3(), s = new T.Vector3();
  for (const l of at.values()) for (const i of l) {
    a.fromBufferAttribute(f, i); s.set(0, 0, 0);
    for (const j of l) { b.fromBufferAttribute(f, j); if (a.dot(b) >= cos) s.addScaledVector(b, area(j)); }
    s.normalize(); out.set([s.x, s.y, s.z], i * 3);
  }
  g.setAttribute("normal", new T.BufferAttribute(out, 3));
  return g;
}

/* ---------- how much sky each point sees ---------- */

const dirs = Array.from({ length: 72 }, (_, i) => { const y = 1 - (i + .5) / 72, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
// parts: [part, matrix]. Each part is shaded as it stands among the others, on a floor.
export function shade(parts, reach = 8, floor = true) {
  const all = mergeGeometries(parts.map(([p, m]) => { const g = p.geometry().clone(); g.deleteAttribute("look"); return m ? g.applyMatrix4(m) : g; }));
  const bvh = new MeshBVH(all), ray = new T.Ray(), n = new T.Vector3(), t = new T.Vector3(), b = new T.Vector3();
  for (const [p, m] of parts) {
    const g = p.geometry(), P = g.attributes.position, N = g.attributes.normal, L = g.attributes.look, nm = m ? new T.Matrix3().getNormalMatrix(m) : null;
    for (let i = 0; i < P.count; i++) {
      n.fromBufferAttribute(N, i); if (nm) n.applyMatrix3(nm); n.normalize();
      ray.origin.fromBufferAttribute(P, i); if (m) ray.origin.applyMatrix4(m); ray.origin.addScaledVector(n, .03);
      t.set(Math.abs(n.y) > .9 ? 1 : 0, Math.abs(n.y) > .9 ? 0 : 1, 0).cross(n).normalize(); b.crossVectors(n, t);
      let open = 0, sum = 0;
      for (const d of dirs) {
        const w = d[1]; sum += w;
        ray.direction.set(0, 0, 0).addScaledVector(t, d[0]).addScaledVector(n, d[1]).addScaledVector(b, d[2]);
        let far = reach;
        const h = bvh.raycastFirst(ray, T.DoubleSide, 0, reach); if (h) far = h.distance;
        if (floor && ray.direction.y < 0) far = Math.min(far, Math.max(0, ray.origin.y / -ray.direction.y) + reach * .25);
        open += w * Math.sqrt(clamp(far / reach));
      }
      L.setY(i, clamp(open / sum));
    }
  }
}

/* ---------- plain solids ---------- */

export const lathe = (pts, seg = 48) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), seg);
export const shapeOf = pts => new T.Shape(pts.map(p => new T.Vector2(...p)));
export function plate(shape, depth, bevel = .04, seg = 3, curve = 10) {   // a cut sheet with soft edges, middle at z = 0
  const g = new T.ExtrudeGeometry(shape, { depth: Math.max(.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: seg, curveSegments: curve });
  return g.translate(0, 0, -depth / 2 + bevel);
}
export function round(w, h, r) {                            // a rounded rectangle around 0,0
  const s = new T.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s;
}
export const tube = (pts, r, seg = 40, side = 10) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), seg, r, side);
export const bend = (g, f) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i))); g.deleteAttribute("normal"); g.computeVertexNormals(); return g; };
export { T };
