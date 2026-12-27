// The things that were found, cut to size, and the ones that are turned, cut and folded here.
// Found models are not in the repo: CREDITS.md says where they are. FOUND points at a folder with
// boulder_01, book_encyclopedia_set_01 (Poly Haven), ship.glb, house.glb (Quaternius), brush.glb (Poly by Google).
import { readFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { T, Part, bend, brick, carve, clamp, cone, lathe, mix, noise, pack, plate, round, shade, shapeOf, smax, smin, smooth, thin, tube } from "./kit.mjs";

const FOUND = process.env.FOUND, at = (x, y, z, ry = 0, s = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(s, s, s));
await MeshoptDecoder.ready;
// geometry and material name of every piece in a file, textures left alone
async function found(file) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  let doc;
  if (file.endsWith(".gltf")) {
    const json = JSON.parse(readFileSync(`${FOUND}/${file}`)); delete json.images; delete json.textures; json.materials = json.materials.map(m => ({ name: m.name }));
    const dir = `${FOUND}/${file}`.replace(/[^/]*$/, "");
    doc = await io.readJSON({ json, resources: Object.fromEntries(json.buffers.map(b => [b.uri, new Uint8Array(readFileSync(dir + b.uri))])) });
  } else doc = await io.read(`${FOUND}/${file}`);
  const out = [];
  for (const n of doc.getRoot().listNodes()) for (const p of n.getMesh()?.listPrimitives() || []) {
    const g = new T.BufferGeometry(), a = p.getAttribute("POSITION"), v = new Float32Array(a.getCount() * 3), e = [];
    for (let i = 0; i < a.getCount(); i++) v.set(a.getElement(i, e), i * 3);
    g.setAttribute("position", new T.BufferAttribute(v, 3)); g.setIndex(p.getIndices() ? [...p.getIndices().getArray()] : [...v.keys()].slice(0, v.length / 3));
    g.applyMatrix4(new T.Matrix4().fromArray(n.getWorldMatrix()));
    out.push({ g, name: n.getName(), mat: p.getMaterial()?.getName() });
  }
  return out;
}
const bounds = l => l.reduce((b, { g }) => { g.computeBoundingBox(); return b.union(g.boundingBox); }, new T.Box3());
// bring a found thing to our size: middle at 0, feet on the floor, `size` cm along `axis`
function fit(l, axis, size, turn = 0) {
  if (turn) l.forEach(({ g }) => g.rotateY(turn));
  const b = bounds(l), c = b.getCenter(new T.Vector3()), s = size / b.getSize(new T.Vector3())[axis];
  l.forEach(({ g }) => g.translate(-c.x, -b.min.y, -c.z).scale(s, s, s)); return l;
}

export const JOBS = {
  /* ---------- three volumes of an encyclopedia, 24 cm tall, lying down ---------- */
  async books() {
    const all = await found("book_encyclopedia_set_01/book_encyclopedia_set_01.gltf"), one = {};
    all.forEach(x => (one[x.name] ||= []).push(x));
    const vol = Object.values(one).map(l => ({ l, b: bounds(l) })).sort((a, b) => (b.b.max.x - b.b.min.x) - (a.b.max.x - a.b.min.x));
    const p = new Part("books"), looks = ["cloth", "pale", "dark"];
    let y = 0;
    [0, 3, 6].forEach((k, i) => {
      const { l, b } = vol[k], c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3());
      for (const { g } of l) {
        const h = g.clone().translate(-c.x, -c.y, -c.z).scale(100, 100, 100).rotateZ(Math.PI / 2).rotateY(Math.PI / 2 + [.04, -.09, .16][i]).translate([0, .5, -.3][i], y + s.x * 50, [0, .2, -.2][i]);
        // the pages are what is set back between the covers
        const flat = h.index ? h.toNonIndexed() : h, P = flat.attributes.position, back = new T.Matrix4().makeRotationY(-[.04, -.09, .16][i]), box = new T.Box3(), v = new T.Vector3(), three = [];
        for (let j = 0; j < P.count; j++) { v.fromBufferAttribute(P, j).applyMatrix4(back); three.push(v.clone()); box.expandByPoint(v); }
        const cover = [], pages = [];
        for (let j = 0; j < P.count; j += 3) {
          const [A, B, C] = three.slice(j, j + 3), n = B.clone().sub(A).cross(C.clone().sub(A)).normalize(), m = A.clone().add(B).add(C).divideScalar(3);
          const set = Math.min(m.x - box.min.x, box.max.x - m.x, m.z - box.min.z, box.max.z - m.z);
          (Math.abs(n.y) < .6 && set > .16 ? pages : cover).push(j, j + 1, j + 2);
        }
        for (const [tri, role] of [[cover, looks[i]], [pages, "paper"]]) if (tri.length) {
          const g2 = new T.BufferGeometry(); g2.setAttribute("position", new T.BufferAttribute(new Float32Array(tri.flatMap(j => [P.getX(j), P.getY(j), P.getZ(j)])), 3));
          p.add(thin(withNormals(mergeVertices(g2)), role === "paper" ? 300 : 900, .004), role, { crease: 32, wear: role === "paper" ? .35 : 0 });
        }
      }
      y += s.x * 100 + .02;
    });
    console.log("books are", y.toFixed(1), "high"); shade([[p]], 5); return [p];
  },

  /* ---------- a 2.5 litre tin: 17 cm across, 18 high ---------- */
  async tin() {
    const p = new Part("tin").add(lathe([[0, .15], [7.6, .15], [7.8, 0], [8.1, 0], [8.3, .2], [8.3, .5], [8.1, .7], [8.1, 16.3], [8.3, 16.5], [8.45, 16.9], [8.4, 17.3], [8.2, 17.45], [7.7, 17.45], [7.2, 17.3], [7, 17], [6.95, 16.2], [7.9, 16.1], [7.9, 12]], 72), "metal", { crease: 30 });
    const label = new T.CylinderGeometry(8.16, 8.16, 10.8, 72, 1, true); p.add(label, "pale", { at: [0, 8.4, 0] });
    for (const y of [3.35, 13.45]) p.add(new T.CylinderGeometry(8.18, 8.18, .16, 72, 1, true), "ink", { at: [0, y, 0] });
    // the five colours of the page, as five drops
    ["wall", "ink", "sheet", "paint", "cloth"].forEach((r, i) => { const a = (i - 2) * .27; p.add(new T.CircleGeometry(.86, 28).translate(0, 0, 8.2), r, { at: [0, 8.4, 0], turn: [0, a, 0] }); p.add(new T.RingGeometry(.86, .93, 28).translate(0, 0, 8.21), "ink", { at: [0, 8.4, 0], turn: [0, a, 0] }); });
    for (const s of [1, -1]) p.add(lathe([[0, .7], [.55, .62], [.8, .3], [1.05, 0]], 20), "metal", { at: [8.1 * s, 14.6, 0], turn: [0, 0, -s * Math.PI / 2], crease: 40 });
    const bail = new Part("bail").add(tube(Array.from({ length: 15 }, (_, i) => { const a = Math.PI * i / 14; return [Math.cos(a) * 8.9, -Math.sin(a) * 8.9, 0]; }), .13, 60, 8), "metal");
    const paint = new Part("paint").add(lathe([[0, 15.6], [6.4, 15.6], [6.9, 15.7], [7.05, 15.95]], 64), "paint");
    // what ran down the side
    const runs = [[-.95, 5.6, .75], [-.72, 2.6, .5], [-.35, 7.6, .6], [2.1, 4, .7]];
    paint.add(carve((x, y, z) => {
      const r = Math.hypot(x, z), a = Math.atan2(x, z); let d = 9;
      d = Math.hypot(r - 8.05, (y - 17.15) * .8) - .42 + 2.2 * smooth(.55, 1.3, Math.abs(a + .62));
      d = Math.min(d, Math.hypot(r - 8.05, (y - 17.15) * .8) - .4 + 2.2 * smooth(.25, .6, Math.abs(a - 2.1)));
      for (const [t, l, w] of runs) { const u = (a - t) * 8.2, e = 17 - l, q = clamp((y - e) / l), k = w * mix(.95, .72, q); d = smin(d, Math.max(Math.hypot(u, Math.max(0, e + k - y)) - k, Math.abs(r - 8.12) - mix(.42, .22, q), y - 17.3) * .8, .5); }
      return d;
    }, [-9.4, 8, -9.4], [9.4, 18, 9.4], .16, 3200), "paint");
    const brush = new Part("brush"), l = fit((await found("brush.glb")).map(x => ({ ...x, g: withNormals(x.g) })), "y", 23);
    for (const x of l) brush.add(x.g, x.mat?.startsWith("Mat.1_1") ? "paint" : x.mat === "Mat" ? "wood" : x.mat?.startsWith("Mat.1") ? "metal" : "wood", { crease: 35, turn: [Math.PI, 0, 0], at: [0, 23, 0] });
    shade([[p], [paint], [bail, at(0, 14.6, 0)]], 6); shade([[brush]], 3, false);
    return [p, bail, paint, brush];
  },

  /* ---------- an island on a desk: 42 cm across, 1 : 300 or so ---------- */
  async berk() {
    const sea = new Part("sea"), N = 128, R = 20, pos = [], idx = [], ring = 34;
    for (let i = 0; i <= ring; i++) for (let j = 0; j < N; j++) { const r = R * i / ring, a = j / N * 2 * Math.PI, x = Math.sin(a) * r, z = Math.cos(a) * r, k = smooth(1, .93, i / ring); pos.push(x, 3.2 + k * (.2 * noise(x * .33, 3, z * .33) + .09 * noise(x * .9, 7, z * .9)), z); }
    for (let i = 0; i < ring; i++) for (let j = 0; j < N; j++) { const a = i * N + j, b = i * N + (j + 1) % N; idx.push(a, a + N, b + N, a, b + N, b); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    sea.add(g, "sea").add(lathe([[20.02, 3.22], [20.1, 3.1], [20.1, 1.9]], 96), "sea").add(lathe([[20.05, 1.9], [21, 1.9], [21.1, 1.75], [21.1, .3], [20.8, 0], [0, 0]], 96), "wood", { crease: 35 }).add(lathe([[20.95, 1.92], [20.15, 1.92], [20.15, 2.02], [20.95, 2.02], [21, 1.97], [20.95, 1.92]], 96), "metal", { crease: 35 });
    // the rock: a scan of a real one
    const land = new Part("land"), [rock] = await found("boulder_01/boulder_01.gltf"), r = rock.g;
    fit([{ g: r }], "z", 26, 0); r.rotateY(-1.9);
    let q = thin(withNormals(mergeVertices(strip(r))), 8500, .05);
    const P = q.attributes.position; q.computeBoundingBox(); const H = q.boundingBox.max.y;
    for (let i = 0; i < P.count; i++) { const h = P.getY(i) / H, k = 1.04 - .3 * h; P.setXYZ(i, P.getX(i) * k, P.getY(i) * 1.18 + 1.6, P.getZ(i) * k); }
    q.computeVertexNormals();
    land.add(q, "stone", { at: [-1, 0, -1.5], wear: (x, y, z, n) => smooth(.52, .86, n[1]) * smooth(3.6, 6.4, y + noise(x * .4, y * .4, z * .4) * 2) });
    // houses, and where they can stand
    const mesh = new T.Mesh(land.geometry(), new T.MeshBasicMaterial({ side: 2 })), ray = new T.Raycaster(), high = (x, z) => { ray.set(new T.Vector3(x, 60, z), new T.Vector3(0, -1, 0)); return ray.intersectObject(mesh)[0]?.point.y ?? 3.2; };
    const spots = []; for (let x = -10; x <= 10; x += .5) for (let z = -10; z <= 10; z += .5) { const h = [[0, 0], [1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]].map(d => high(x + d[0], z + d[1])), lo = Math.min(...h), hi = Math.max(...h); if (hi > 4.5) spots.push({ x, z, lo, hi, d: hi - lo }); }
    const top = spots.filter(s => s.d < 1.7).sort((a, b) => b.hi - a.hi), picks = [];
    for (const s of [...top].sort((a, b) => (a.d - a.hi * .16 - a.z * .13) - (b.d - b.hi * .16 - b.z * .13))) if (picks.length < 5 && picks.every(p => Math.hypot(p.x - s.x, p.z - s.z) > 4.8)) picks.push(s);
    const house = (await found("house.glb")).filter(x => x), town = new Part("town");
    const roles = { Main: "clay", Walls: "pale", Stone: "stone", Wood: "wood", Wood_Light: "wood" };
    const hb = fit(house.map(x => ({ ...x, g: withNormals(x.g) })), "y", 1);
    picks.forEach((s, i) => { const k = [4.8, 3.9, 3.7, 3.6, 3.4][i], a = [.5, -.5, 1.2, .1, 2.2, -1][i]; for (const x of hb) town.add(x.mat === "Main" ? thin(mergeVertices(x.g), 260, .05) : x.g, i === 1 && x.mat === "Main" ? "cloth" : roles[x.mat] || "wood", { at: [s.x, s.lo - .1, s.z], turn: [0, a, 0], scale: k, crease: 30 }); });
    console.log("houses at", picks.map(s => [s.x, +s.hi.toFixed(1), s.z].join()).join(" | "), "peak", Math.max(...spots.map(s => s.hi)).toFixed(1), JSON.stringify(spots.sort((a, b) => b.hi - a.hi)[0]));
    const boat = new Part("boat"), ship = fit((await found("ship.glb")).map(x => ({ ...x, g: withNormals(x.g) })), "z", 7.4), sr = { DarkWood: "wood", Wood: "wood", LightWood: "wood", White: "pale", Red: "cloth" };
    for (const x of ship) boat.add(x.g.rotateY(Math.PI / 2), sr[x.mat], { crease: 38 });
    const sun = new Part("sun").add(lathe([[0, .22], [3.5, .22], [3.75, .1], [3.75, -.1], [3.5, -.22], [0, -.22]], 64).rotateX(Math.PI / 2), "glow", { crease: 30 }), pole = new Part("pole").add(new T.CylinderGeometry(.13, .13, 26, 12).translate(0, 13, 0), "metal");
    shade([[sea], [land], [town]], 6); shade([[boat]], 1.6); shade([[sun]], 3, false);
    return [sea, land, town, boat, sun, pole];
  },

  /* ---------- a scroll that is a wheel: 13 cm wide, 22 high, 34 when it is open ---------- */
  scroll() {
    const roll = new Part("roll"), spiral = new T.Shape(), turns = 3.2, a = [], b = [];
    for (let i = 0; i <= 90; i++) { const t = i / 90 * turns * 2 * Math.PI, r = .75 + i / 90 * 1.05; a.push([Math.cos(t) * r, Math.sin(t) * r]); b.push([Math.cos(t) * (r + .16), Math.sin(t) * (r + .16)]); }
    [...a, ...b.reverse()].forEach((p, i) => i ? spiral.lineTo(...p) : spiral.moveTo(...p));
    roll.add(plate(spiral, 12, .02, 1).rotateY(Math.PI / 2), "paper", { crease: 30, wear: .25 });
    roll.add(lathe([[0, -7.4], [.55, -7.4], [.62, -7.2], [.62, 7.2], [.55, 7.4], [0, 7.4]], 24).rotateZ(Math.PI / 2), "wood", { crease: 35 });
    for (const s of [1, -1]) roll.add(lathe([[0, 0], [1.05, 0], [1.2, .12], [1.2, .5], [1.05, .62], [.6, .7], [.55, 1.1], [.95, 1.5], [1, 1.9], [.7, 2.3], [0, 2.45]], 32).rotateZ(-s * Math.PI / 2), "metal", { at: [6.7 * s, 0, 0], crease: 40 });
    const sheet = new Part("sheet").add(plate(round(11.9, 1, .02), .1, .02), "paper", { wear: .25 });
    const band = new Part("band").add(plate(round(13.2, 3.5, .3), .5, .12), "metal", { crease: 40 });
    const line = w => plate(round(w, .5, .24), .06, .02);
    const foot = new Part("cradle").add(plate(shapeOf([[-3, 0], [3, 0], [2.6, 1.1], [2, 1.35], [1.9, 2.2], [1.45, 1.35], [.7, .82], [0, .7], [-.7, .82], [-1.45, 1.35], [-1.9, 2.2], [-2, 1.35], [-2.6, 1.1]]), .8, .12).rotateY(Math.PI / 2), "wood", { at: [5, 0, 0], crease: 30 }).add(plate(shapeOf([[-3, 0], [3, 0], [2.6, 1.1], [2, 1.35], [1.9, 2.2], [1.45, 1.35], [.7, .82], [0, .7], [-.7, .82], [-1.45, 1.35], [-1.9, 2.2], [-2, 1.35], [-2.6, 1.1]]), .8, .12).rotateY(Math.PI / 2), "wood", { at: [-5, 0, 0], crease: 30 }).add(plate(round(10, .7, .2), .7, .15), "wood", { at: [0, .4, 0] });
    shade([[roll, at(0, 2.8, 0)], [foot]], 4); shade([[band]], 3, false);
    return [roll, sheet, band, foot, ...[8.6, 6.4, 7.8, 5.2, 8.2, 6, 7.4, 4.8, 8.8].slice(0, 3).map((w, i) => new Part("line" + i).add(line(w), "ink"))];
  },

  /* ---------- a fork, 21 cm, holding a message ---------- */
  fork() {
    const f = (x, y, z) => {
      const a = Math.abs(x), t = (y - 14) / 8, bow = .55 * Math.sin(clamp((y - 9) / 13) * Math.PI) - .1;
      let d = cone(x, y, (z - bow * .4) * 1.15, [0, 1, 0], [0, 9.5, 0], .62, .34);
      d = smin(d, cone(x, y, z - bow, [0, 9, 0], [0, 12.6, 0], .32, .5), .8);
      d = smin(d, Math.max(brick(a, y, z - bow, [0, 14, 0], [1.75, 1.75, .2], .18), 0 - 9), 1.3);
      for (const c of [.52, 1.56]) d = smin(d, cone(a, y, z - bow - .1 * Math.max(0, t), [c, 14.5, 0], [c, 21.6, 0], .235, .13), .16);
      return d;
    };
    const fork = new Part("fork").add(carve(f, [-2.8, .2, -1.4], [2.8, 22.4, 1.8], .1, 5200), "metal")
      .add(lathe([[0, 0], [4.3, 0], [4.5, .15], [4.5, 1], [4.3, 1.2], [1.1, 1.35], [.85, 1.7], [.75, 2.1], [0, 2.1]], 56), "wood", { crease: 35 });
    const strips = [["wideA", 1.75], ["wideB", 1.75], ["wideC", 1.75]].map(([n, h], i) => {
      const p = new Part(n).add(plate(round(9.6, h * 1.02, .06), .07, .02), "paper", { wear: .12 * i });
      const bar = (x, w, k = .34, role = "ink") => p.add(plate(round(w, k, .15), .05, .015), role, { at: [x, 0, .04] }), rear = (x, w, k, role = "ink") => p.add(plate(round(w, k, Math.min(.16, k / 2 - .01)), .05, .015), role, { at: [x, 0, -.05] });
      if (i === 0) { bar(-1.4, 5.4); bar(2.9, 2); } else if (i === 1) { bar(-2.9, 2.4); bar(.6, 3.4); bar(3.5, 1.2); } else { bar(-.9, 6.4); }
      if (i === 0) rear(1.4, 5, .42); if (i === 1) { rear(2.6, 2.4, .7, "metal"); rear(-1.4, 3, .42); } if (i === 2) for (const x of [-2.4, 0, 2.4]) p.add(new T.CylinderGeometry(.42, .42, .06, 20).rotateX(Math.PI / 2), i ? "cloth" : "ink", { at: [x, 0, -.05] });
      return p;
    });
    shade([[fork]], 5); return [fork, ...strips];
  },

  /* ---------- the folder from 2021: 30 cm by 21 ---------- */
  folder() {
    const { YEAR } = letters, W = 29, tab = () => { const s = new T.Shape(), x = W / 2; s.moveTo(-x + .6, 0); s.lineTo(x - .6, 0); s.quadraticCurveTo(x, 0, x, .6); s.lineTo(x, 18.6); s.quadraticCurveTo(x, 19.4, x - .8, 19.4); s.lineTo(-2.6, 19.4); s.quadraticCurveTo(-3.6, 19.4, -4.1, 20.2); s.quadraticCurveTo(-4.6, 21, -5.6, 21); s.lineTo(-x + .9, 21); s.quadraticCurveTo(-x, 21, -x, 20.1); s.lineTo(-x, .6); s.quadraticCurveTo(-x, 0, -x + .6, 0); return s; };
    const back = new Part("back").add(plate(tab(), .22, .07, 2), "cloth", { at: [0, 0, -2.1] }).add(plate(round(W - .3, 4.1, .1), .2, .05).rotateX(Math.PI / 2), "cloth", { at: [0, .12, 0] });
    const papers = new Part("papers"); [[.1, -.02, 18.6], [-.3, .015, 18.9], [.35, .03, 18.2]].forEach(([x, r, h], i) => papers.add(plate(round(W - 2, h, .1), .07, .02), "paper", { at: [x, h / 2 + .4, -1.4 + i * .35], turn: [0, 0, r], wear: .12 * i }));
    const flap = new Part("flap").add(plate((() => { const s = new T.Shape(), x = W / 2; s.moveTo(-x + .6, 0); s.lineTo(x - .6, 0); s.quadraticCurveTo(x, 0, x, .6); s.lineTo(x, 16.4); s.quadraticCurveTo(x, 17.2, x - .8, 17.2); s.lineTo(-x + .8, 17.2); s.quadraticCurveTo(-x, 17.2, -x, 16.4); s.lineTo(-x, .6); s.quadraticCurveTo(-x, 0, -x + .6, 0); return s; })(), .22, .07, 2), "cloth");
    flap.add(plate(round(15.5, 7.4, .35), .08, .025), "paper", { at: [-3, 8.8, .16] }).add(plate(YEAR(4), .06, .015, 1, 6), "ink", { at: [-3, 8.8, .22] });
    const page = new Part("page").add(plate(round(20.5, 14.4, .5), .3, .08), "pale").add(plate(round(20.5, 1.35, .3), .32, .05), "ink", { at: [0, 6.5, .02] });
    for (const x of [-9.3, -8.4, -7.5]) page.add(new T.CylinderGeometry(.26, .26, .1, 20).rotateX(Math.PI / 2), "metal", { at: [x, 6.5, .2] });
    const icon = () => { const s = new T.Shape(); s.moveTo(-1.9, -1.4); s.lineTo(1.9, -1.4); s.lineTo(1.9, 1.1); s.lineTo(.2, 1.1); s.lineTo(-.3, 1.6); s.lineTo(-1.9, 1.6); s.closePath(); return s; };
    page.add(plate(icon(), .14, .04), "metal", { at: [6.6, 2.7, .18] });
    const e = icon().getPoints(); for (let i = 0; i < e.length - 1; i++) { const p = e[i], q = e[i + 1], l = p.distanceTo(q), n = Math.max(1, Math.round(l / .6)); for (let k = 0; k < n; k++) { const c = p.clone().lerp(q, (k + .5) / n); page.add(new T.BoxGeometry(l / n * .55, .09, .06), "ink", { at: [6.6 + c.x, -2 + c.y, .17], turn: [0, 0, Math.atan2(q.y - p.y, q.x - p.x)] }); } }
    const spider = new Part("spider").add(new T.SphereGeometry(.55, 18, 12), "gloss", { scale: [1, 1.2, 1] }).add(new T.SphereGeometry(.34, 14, 10), "gloss", { at: [0, -.75, 0] });
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const a = -.9 + i * .55; spider.add(tube([[s * .2, -.3, 0], [s * .95, -.2 + a * .7, .3], [s * 1.45, -.75 + a * 1.35, 0]], .045, 10, 6), "gloss"); }
    shade([[back], [papers], [flap, at(0, .2, 1.9)]], 5); shade([[page]], 3, false);
    return [back, papers, flap, page, spider];
  }
};
function withNormals(g) { g = g.clone(); g.computeVertexNormals(); return g; }
function strip(g) { const n = new T.BufferGeometry(); n.setAttribute("position", g.attributes.position); n.setIndex(g.index); return n; }

/* the year, drawn with a round-nosed pen */
const letters = {
  YEAR(h) {
    const w = .62, out = [], s = h / 2;
    const pen = (pts, close) => { const l = [], r = []; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d; l.push([p[0] + nx * w / 2, p[1] + ny * w / 2]); r.push([p[0] - nx * w / 2, p[1] - ny * w / 2]); }); out.push(shapeOf([...l, ...r.reverse()].reverse())); };
    const two = x => { const p = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * (1 - i / 14 * 1.22); p.push([x + Math.cos(a) * s * .54, s * .46 + Math.sin(a) * s * .54 - w * .3 + .1]); } p.push([x - s * .56, -s + w / 2]); pen(p); pen([[x - s * .56, -s + w / 2], [x + s * .6, -s + w / 2]]); };
    two(-s * 2.3); two(s * 1.02);
    const o = new T.Shape(), c = -s * .68; o.absellipse(c, 0, s * .66, s, 0, Math.PI * 2); const hole = new T.Path(); hole.absellipse(c, 0, s * .66 - w, s - w, 0, Math.PI * 2); o.holes.push(hole); out.push(o);
    pen([[s * 2.05, s * .62], [s * 2.42, s - w * .3], [s * 2.42, -s]]); return out;
  }
};
