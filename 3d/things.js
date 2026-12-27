// The eight things. Sizes and silhouettes follow the drawings in index.html.
// Each has set(a, near): a is how far its scene has played (0 to 1), near is how
// far the camera has come on its way in. Same numbers in, same pose out, except
// for what sails: that takes its own time, and says so by returning true.
import { BoxGeometry, BufferGeometry, BufferAttribute, CircleGeometry, Group, TorusGeometry, Vector3 } from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import {
  Block, drawing, slab, turned, rod, loft, skin, poly, clamp, mix, ease, span, over,
  WALL, INK, PAPER, ACCENT, SECOND
} from "./print.js";

const PI = Math.PI;
const box = (w, h, d) => new BoxGeometry(w, h, d);
const disc = (r, n = 18) => new CircleGeometry(r, n);
const lens = (w, h) => { const s = poly([[-w, 0]]); s.quadraticCurveTo(0, h, w, 0); s.quadraticCurveTo(0, -h, -w, 0); return s; };
function part(parent, block, x = 0, y = 0, z = 0, cast = true) {
  const m = block.mesh(cast);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
const pivot = (parent, x, y, z) => { const g = new Group(); g.position.set(x, y, z); parent.add(g); return g; };

function within(p, x, y) {
  let k = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i].y > y) !== (p[j].y > y) && x < (p[j].x - p[i].x) * (y - p[i].y) / (p[j].y - p[i].y) + p[i].x) k = !k;
  return k;
}

/* ---------- AlterEgo: a mask with somebody else on the back ---------- */

export function mask() {
  const W = 190, H = 236, art = drawing("art-mask", W, H), root = new Group();
  const c = [0, H - 96], edge = art.at(3)[0].getPoints();
  // how far out along its ray a point is: 0 in the middle, 1 at the edge
  const reach = a => {
    let far = 1;
    const dx = Math.cos(a), dy = Math.sin(a);
    for (let i = 0; i < edge.length; i++) {
      const p = edge[i], q = edge[(i + 1) % edge.length];
      const ex = q.x - p.x, ey = q.y - p.y, d = dx * ey - dy * ex;
      if (Math.abs(d) < 1e-9) continue;
      const t = ((p.x - c[0]) * ey - (p.y - c[1]) * ex) / d, s = ((p.x - c[0]) * dy - (p.y - c[1]) * dx) / d;
      if (t > 0 && s >= 0 && s <= 1) far = Math.max(far, t);
    }
    return far;
  };
  const z = side => (x, y) => {
    const dx = x - c[0], dy = y - c[1], r = Math.min(1, Math.hypot(dx, dy) / reach(Math.atan2(dy, dx)));
    const nose = 15 * Math.exp(-((dx / 10) ** 2)) * Math.exp(-(((y - (H - 116)) / 24) ** 2));
    return side * (6 + 34 * Math.pow(1 - Math.pow(r, 2.4), .7) + nose);
  };
  const dome = side => {
    const f = z(side), N = 48, M = 12, v = [], idx = [];
    for (let i = 0; i <= M; i++) for (let j = 0; j < N; j++) {
      const a = j / N * 2 * PI, r = reach(a) * Math.pow(i / M, .8), x = c[0] + Math.cos(a) * r, y = c[1] + Math.sin(a) * r;
      v.push(x, y, i === M ? side * 5 : f(x, y));
    }
    for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) {
      const a = i * N + j, b = i * N + (j + 1) % N, p = a + N, q = b + N;
      side > 0 ? idx.push(a, p, q, a, q, b) : idx.push(a, q, p, a, b, q);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(v), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  // lifted off the skin, and more so where the skin is steep
  const steep = (x, y) => { const f = z(1), a = f(x, y); return Math.min(4.5, Math.hypot(1, f(x + 1, y) - a, f(x, y + 1) - a, f(x - 1, y) - a)); };
  const on = lift => (x, y) => z(1)(x, y) + lift * steep(x, y), under = lift => (x, y) => z(-1)(x, y) - lift * steep(x, y);
  const face = new Block();
  // one side of the face is printed paper, the other solid ink; the overlay only tidies the line between
  const half = art.at(5)[0].getPoints(), skinned = dome(1).toNonIndexed(), sides = [[[], []], [[], []]];
  const P = skinned.attributes.position.array, Nn = skinned.attributes.normal.array;
  for (let i = 0; i < P.length; i += 9) {
    const all = [0, 3, 6].every(k => within(half, P[i + k] * .995, c[1] + (P[i + k + 1] - c[1]) * .985)), o = sides[all ? 1 : 0];
    for (let k = 0; k < 9; k++) { o[0].push(P[i + k]); o[1].push(Nn[i + k]); }
  }
  sides.forEach(([p, n], i) => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(p), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(n), 3));
    face.add(g, { ink: i ? INK : PAPER, cut: i ? 0 : 1, smooth: true });
  });
  face.add(dome(-1), { ink: ACCENT, cut: 1, smooth: true });
  face.add(slab(art.at(3), 11), { ink: ACCENT });
  face.mark(art.at(5), on(1.4), INK, { step: 5 });
  [[6, INK], [8, ACCENT], [9, PAPER], [10, INK], [11, PAPER], [12, INK], [13, PAPER], [14, SECOND], [15, ACCENT], [16, INK], [17, PAPER]]
    .forEach(([i, ink]) => face.mark(art.at(i), on(2.2), ink));
  face.mark(art.at(7), on(2.8), PAPER);
  // the other one: wide awake, and writing it all down
  const m = { back: true };
  const both = d => art.of(d).concat(art.of(d).map(s => { const p = s.getPoints(5).map(q => [-q.x, q.y]); return poly(p.reverse()); }));
  face.mark(both("M24 98Q50 62 80 92Q52 120 24 98Z"), under(1), INK, m);
  face.mark(both("M41 93a12 12 0 1 0 24 0a12 12 0 1 0-24 0z"), under(1.8), PAPER, m);
  face.mark(both("M48 93a5 5 0 1 0 10 0a5 5 0 1 0-10 0z"), under(2.6), INK, m);
  face.mark(both("M20 74Q46 40 82 66Q50 54 20 74Z"), under(1), INK, m);
  face.mark(art.of("M48 142Q95 166 142 142Q95 204 48 142Z"), under(1), INK, m);
  face.mark(art.of("M62 151Q95 164 128 151Q95 176 62 151Z"), under(1.8), PAPER, m);
  face.mark(art.of("M52 28Q95 23 138 28Q95 33 52 28ZM60 39Q95 34 130 39Q95 44 60 39ZM68 50Q88 46 108 50Q88 54 68 50Z"), under(1), PAPER, m);
  face.mark(both("M26 112Q24 124 34 130Q32 120 26 112ZM37 114Q35 126 45 132Q43 122 37 114Z"), under(1), SECOND, m);
  // ribbons, and the pencil behind the ear
  face.add(slab(art.at(1), 5, 0, -2), { ink: SECOND });
  face.add(slab(art.at(2), 5, 0, -2), { ink: ACCENT });
  const head = pivot(root, 0, 0, 0);
  part(head, face);
  const pen = new Block();
  pen.add(rod(4.6, 78, 6), { ink: SECOND });
  pen.add(rod(4.6, 9, 6, 1.2), { ink: PAPER, at: [0, 43.5, 0] });
  pen.add(rod(1.6, 5, 6, .2), { at: [0, 49, 0] });
  pen.add(rod(4.8, 8, 6), { ink: WALL, at: [0, -42, 0] });
  const p = part(head, pen, 88, 166, -20);
  p.rotation.set(.1, 0, -.3);
  part(root, new Block().add(turned([[0, 0], [54, 0], [50, 11], [30, 17], [8, 22], [7, 92], [0, 92]], 14)));
  return {
    root, w: W, h: H, perch: [root, 4, 209, 0],
    set(a) { head.rotation.y = PI * over(span(a, .08, .92), .9); }
  };
}

/* ---------- Muninn ---------- */

export function books() {
  const g = new Group(), b = new Block();
  b.add(box(192, 9, 96), { ink: PAPER, at: [13, 4.5, 0] });
  b.add(box(184, 9, 90), { ink: PAPER, at: new Group().rotateY(.07).translateX(12).translateY(13.5) });
  b.add(box(164, 9, 84), { ink: ACCENT, at: [14, 22.5, 0] });
  b.mark([lens(80, 1.2)], 48.6, INK, { at: [12, 5, 0] });
  b.mark([lens(70, 1.1)], 46.4, INK, { at: [14, 14, 0] });
  part(g, b);
  return { root: g, w: 250, h: 272, fh: 300, perch: [g, 16, 27, 0], set() {} };
}

export function raven() {
  const W = 250, H = 272, art = drawing("art-raven", W, H), root = new Group();
  const F = [16, 27];                                     // feet
  const X = x => x - W / 2 - F[0], Y = y => H - y - F[1];
  const run = pts => pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    return [X(p[0]), Y(p[1]), 0, p[2], p[3], Math.atan2(a[1] - b[1], b[0] - a[0])];
  });
  const at = [-F[0], -F[1], 0];
  const place = d => art.of(d).map(s => shift(s, at));
  const marks = i => art.at(i).map(s => shift(s, at));
  const body = pivot(root, 0, 0, 0);

  const trunk = loft(run([[90, 66, 27, 24], [100, 82, 43, 36], [116, 112, 55, 46], [136, 146, 56, 47], [164, 176, 46, 38], [190, 194, 30, 26], [214, 211, 17, 19]]), 14);
  const front = skin(trunk, 1, 1), rear = skin(trunk, -1, 1);
  const b = new Block().add(trunk);
  b.add(slab(place("M188 178L242 210l-15-4 7 18-21-13 2 16-35-26z"), 30), {});
  b.add(slab(place("M206 196L250 236l-16-4 4 14-40-34z"), 22), { ink: SECOND });
  for (const [s, o] of [[front, {}], [rear, { back: true }]]) {
    b.mark(marks(11), s, SECOND, o);
    b.mark(marks(12), s, PAPER, o);
  }
  const tail = marks(13);
  b.mark(tail, 16, PAPER); b.mark(tail, -16, PAPER, { back: true });
  part(body, b);

  // The head turns on its own.
  const neck = pivot(body, X(96), Y(72), 0), n = [-neck.position.x, -neck.position.y, 0];
  const skull = loft(run([[58, 66, 14, 15], [66, 60, 26, 24], [82, 56, 35, 31], [102, 60, 38, 33], [118, 72, 30, 28], [126, 84, 14, 14]]), 14);
  const h = new Block();
  h.add(loft(run([[4, 80, 1, 1], [20, 72, 8, 6], [42, 67, 15, 12], [64, 66, 19, 16]]), 10), { at: n });
  h.add(slab(place("M64 104L47 110l8-10-13-1 14-10 26 0z"), 18), { at: n });
  skull.translate(...n);
  h.add(skull);
  const hf = skin(skull, 1, .9), hr = skin(skull, -1, .9), hs = l => l.map(s => shift(s, n));
  for (const [s, o, k] of [[hf, {}, 1], [hr, { back: true }, -1]]) {
    h.mark(hs(marks(14)), s, SECOND, o);
    h.mark(hs(marks(10)), s, PAPER, o);
    h.mark(hs(place("M72 54a10 10 0 1 0 20 0a10 10 0 1 0-20 0z")), (x, y) => s(x, y) + k * .7, PAPER, o);
    h.mark(hs(marks(8)), (x, y) => k * (3 + (x - n[0] - X(12)) * .27), PAPER, o);
  }
  part(neck, h);
  const eyes = [1, -1].map(k => {
    const e = new Block().mark([dot(4.8)], 0, INK, k < 0 ? { back: true } : {});
    const [ex, ey] = [X(82) + n[0], Y(54) + n[1]];
    return part(neck, e, ex, ey, (k > 0 ? hf : hr)(ex, ey) + k * 1.4, false);
  });
  const lids = [1, -1].map(k => {
    const e = new Block().mark([dot(10.6)], 0, INK, k < 0 ? { back: true } : {});
    const [ex, ey] = [X(82) + n[0], Y(54) + n[1]];
    return part(neck, e, ex, ey, (k > 0 ? hf : hr)(ex, ey) + k * 2, false);
  });

  const legs = pivot(root, 0, 0, 0), l = new Block();
  for (const [x, z] of [[-9, 15], [22, -15]]) {
    l.add(loft([[x + 6, 62, z, 11, 9], [x + 2, 30, z, 5, 4.5], [x, 0, z, 3.6, 3.6]].map(r => [...r, -PI / 2]), 7));
    for (const a of [-.5, 0, .5, PI]) l.add(box(20, 4, 5), { at: new Group().translateX(x).translateY(2).translateZ(z).rotateY(a).translateX(-9) });
  }
  part(legs, l);

  // Wings: only there when they are open. Spread along z, feathers trailing towards +x.
  const wings = [1, -1].map(k => {
    const arm = pivot(body, X(118), Y(104), k * 34);
    const inner = [[-26, 0], [-30, 70], [-14, 92], [60, 88], [52, 66], [74, 60], [60, 38], [78, 30], [62, 0]];
    const outer = [[-14, 0], [-6, 60], [24, 128], [30, 100], [52, 116], [48, 84], [72, 92], [62, 58], [84, 58], [70, 24], [74, -4]];
    const make = (pts, stripes) => {
      const f = k > 0 ? pts : pts.map(p => [p[0], -p[1]]).reverse(), w = new Block();
      const flat = new Group().rotateX(PI / 2);
      w.add(slab([poly(f)], 5), { at: flat });
      for (const [x, y, len, t] of stripes) for (const s of [1, -1]) {
        const o = new Group().rotateX(PI / 2).translateX(x).translateY(k * y).translateZ(s * 3.2).rotateZ(k * t);
        w.mark([lens(len, 5)], 0, y > 80 && s < 0 ? SECOND : PAPER, { at: o, back: s < 0 });
      }
      return w;
    };
    part(arm, make(inner, [[20, 18, 32, .02], [22, 38, 30, .05], [20, 58, 28, .08], [14, 76, 26, .1]]));
    const hand = pivot(arm, 0, 0, k * 86);
    part(hand, make(outer, [[36, 14, 28, .1], [38, 36, 26, .3], [36, 58, 24, .5], [30, 80, 22, .75], [18, 88, 26, 1.1]]));
    return { arm, hand, k };
  });

  return {
    root, body, neck,
    // open: 0 perched, 1 flying. flap: where in the beat. look: head turn and nod. blink 0..1
    pose({ open = 0, flap = 0, yaw = 0, look = 0, nod = 0, blink = 0, crouch = 0, climb = 0, bank = 0 }) {
      root.rotation.y = yaw;
      body.rotation.set(bank, 0, (.62 - .4 * climb) * open - .12 * crouch);
      body.position.y = -14 * crouch + 8 * open;
      neck.rotation.set(0, look, nod - .55 * open);
      const tuck = mix(1, .5, open) * (1 - .2 * crouch), hip = 62 * (1 - tuck) * open;
      legs.scale.set(1, tuck, 1);
      legs.rotation.z = body.rotation.z * open;
      legs.position.set(-Math.sin(legs.rotation.z) * hip, Math.cos(legs.rotation.z) * hip + 8 * open, 0);
      for (const w of wings) {
        const up = Math.sin(flap * 2 * PI), late = Math.sin(flap * 2 * PI - 1);
        w.arm.visible = open > .02;
        w.arm.scale.setScalar(Math.max(.01, open));
        w.arm.rotation.set(-w.k * (.18 + up * .72), w.k * .15 * (1 - open), -.5 * open);
        w.hand.rotation.x = -w.k * (late * .55 - .08);
      }
      for (const e of eyes) { e.visible = blink < .5; e.position.x = X(82) + n[0] + clamp(-look * 6, -3.6, 3.6); }
      for (const e of lids) e.visible = blink >= .5;
    }
  };
}
function shift(s, by) {
  const p = poly(s.getPoints().map(q => [q.x + by[0], q.y + by[1]]));
  p.holes = s.holes.map(h => poly(h.getPoints().map(q => [q.x + by[0], q.y + by[1]])));
  return p;
}
const dot = (r, x = 0, y = 0) => poly(Array.from({ length: 16 }, (_, i) => [x + Math.cos(i * PI / 8) * r, y + Math.sin(i * PI / 8) * r]));

/* ---------- theme-engine: a tin that gets tipped over ---------- */

export function tin() {
  const W = 160, H = 214, art = drawing("art-tin", W, H), root = new Group();
  const can = pivot(root, 0, 0, 0), b = new Block(), R = y => 56 + y * .03;
  const curve = lift => (x, y) => Math.sqrt(Math.max(0, R(y) ** 2 - x * x)) + lift;
  b.add(turned([[0, 0], [56, 0], [59.5, 118]], 28), { ink: PAPER, cut: 1, smooth: true });
  b.add(turned([[57.5, 0], [58.5, 0], [58.6, 7], [57, 7]], 28), {});
  b.add(turned([[58, 116], [67, 116], [67, 130], [58, 130], [57, 116]], 28), {});
  b.add(disc(58.5, 28), { ink: ACCENT, dark: ACCENT, line: 0, at: new Group().translateY(126).rotateX(-PI / 2) });
  const lay = (i, lift, ink) => {
    b.mark(art.at(i), curve(lift), ink, { step: 6 });
    b.mark(art.at(i), (x, y) => curve(lift)(x, y), ink, { step: 6, at: new Group().rotateY(PI) });
  };
  lay(7, .8, ACCENT); lay(8, 1.5, PAPER); lay(9, .8, SECOND); lay(10, .8, WALL); lay(11, .8, INK);
  part(can, b);
  const bail = part(can, new Block().add(new TorusGeometry(67, 2.6, 6, 26, PI), {}), 0, 122, 0);
  bail.rotation.set(PI - .5, 0, 0);
  const brush = pivot(can, 14, 96, -10), s = new Block();
  s.add(rod(8.5, 104, 7, 6.5), { at: [0, 56, 0] });
  s.add(box(5, 74, 1.4), { ink: PAPER, dark: PAPER, line: 0, at: [-1, 62, 8] });
  part(brush, s);

  // what gets spilled
  const spill = part(root, new Block().mark([blob(78, 7)], 0, ACCENT), 6, .9, 74, false);
  spill.rotation.x = -PI / 2;
  const fall = part(root, new Block().add(rod(1, 1, 7), { ink: ACCENT, dark: ACCENT, line: 0 }), 0, 0, 0, false);
  const runs = [[-34, 52, 9], [-4, 84, 12], [30, 38, 8]].map(([x, len, w]) => {
    const g = pivot(root, x, 0, 0);
    const s = poly([[-w, 0], [-w * .8, -len + w], [-w * .4, -len], [w * .4, -len], [w * .8, -len + w], [w, 0]]);
    part(g, new Block().mark([s], 0, ACCENT), 0, .9, 0, false);
    return g;
  });
  const lip = new Vector3();
  return {
    root, w: W, h: H, perch: [can, -50, 130, 22],
    set(a, near, { front = 120 } = {}) {
      const up = ease(span(a, 0, .2)) * (1 - ease(span(a, .72, 1))), tip = ease(span(a, .1, .34)) * (1 - ease(span(a, .62, .85)));
      can.position.set(0, 62 * up, -34 * up);
      can.rotation.set(1.02 * tip, 0, -.1 * tip);
      brush.rotation.set(-.35 * tip, 0, -.1 + .12 * Math.sin(a * 24) * tip);
      const pour = span(a, .3, .4), stop = span(a, .62, .72);
      can.updateMatrix();
      lip.set(0, 128, 62).applyMatrix4(can.matrix);
      fall.visible = pour > 0 && stop < 1;
      const top = mix(lip.y, 0, stop * stop), bottom = mix(lip.y, 0, pour * pour);
      fall.position.set(lip.x, (top + bottom) / 2, lip.z + 4);
      fall.scale.set(9 * (1 - stop * .7), Math.max(.1, top - bottom), 6 * (1 - stop * .7));
      const g = ease(span(a, .38, .8));
      spill.visible = g > 0;
      spill.scale.setScalar(Math.max(.01, g));
      runs.forEach((r, i) => {
        r.position.z = front;
        const k = ease(span(a, .58 + i * .05, .95));
        r.visible = k > 0;
        r.scale.y = Math.max(.01, k);
      });
    }
  };
}
function blob(r, seed) {
  const p = [];
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * 2 * PI, k = r * (1 + .1 * Math.sin(a * 3 + seed) + .07 * Math.sin(a * 5 + seed * 2));
    p.push([Math.cos(a) * k * 1.12, Math.sin(a) * k * .78]);
  }
  return poly(p);
}

/* ---------- Berk: an island with boats that need telling ---------- */

export function island() {
  const W = 280, H = 240, art = drawing("art-isle", W, H), root = new Group();
  const wave = (a, k = 10, p = 0) => Math.cos(a * k + p);
  // the sea, as a thick round plate
  const N = 60, sea = [], deep = [];
  const pt = (r, a, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
  const quad = (o, a, b, c, d) => o.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < N; i++) {
    const a = i / N * 2 * PI, b = (i + 1) / N * 2 * PI, ha = 36 + 5 * wave(a), hb = 36 + 5 * wave(b);
    quad(sea, pt(136, a, 0), pt(136, b, 0), pt(139, b, hb), pt(139, a, ha));
    quad(sea, pt(139, a, ha), pt(139, b, hb), pt(126, b, 32), pt(126, a, 32));
    sea.push(...pt(126, a, 32), ...pt(126, b, 32), 0, 32, 0);
    quad(deep, pt(138, a, 0), pt(138, b, 0), pt(139.6, b, 13 + 6 * wave(b, 10, 1.6)), pt(139.6, a, 13 + 6 * wave(a, 10, 1.6)));
  }
  const geo = v => { const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(v), 3)); g.computeVertexNormals(); return g; };
  const b = new Block();
  b.add(geo(sea), { ink: SECOND, cut: 0 });
  b.add(geo(deep), {});
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * 2 * PI + .1;
    b.mark([lens(9, 3)], 0, PAPER, { at: new Group().rotateY(a).translateY(i % 2 ? 25 : 7).translateZ(i % 2 ? 139.2 : 140.4) });
    const r = 100 + (i * 37 % 26);
    b.mark([lens(8, 3.4)], 0, i % 3 ? INK : PAPER, { at: new Group().rotateY(a * 3.1).translateY(32.8).translateZ(r).rotateX(-PI / 2) });
  }
  // the rock
  const prof = [[84, 26], [78, 44], [66, 70], [52, 96], [42, 112], [33, 140], [26, 160], [19, 173]], S = 12, rock = [];
  const rp = (i, j) => { const [r, y] = prof[i], a = (j % S) / S * 2 * PI, k = 1 + .1 * Math.sin(j * 2.4 + i * 1.7) + .05 * Math.cos(j * 5.1 - i); return [Math.sin(a) * r * k, y + 3 * Math.sin(j * 3 + i), Math.cos(a) * r * k * .92]; };
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < prof.length - 1; i++) quad(rock, rp(i, j), rp(i, j + 1), rp(i + 1, j + 1), rp(i + 1, j));
    rock.push(...rp(prof.length - 1, j), ...rp(prof.length - 1, j + 1), 0, 176, 0);
  }
  const RX = -14, rg = geo(rock);
  b.add(rg.clone(), { at: [RX, 0, 0] });
  for (let k = 0; k < 4; k++) {
    const t = rg.clone().rotateY(-k * PI / 2), f = skin(t, 1, 1.2);
    const at = new Group().translateX(RX).rotateY(k * PI / 2);
    const fit = l => l.flatMap(s => {
      const q = s.getPoints(), m = q.reduce((t, p) => t + p.x, 0) / q.length - RX;
      if (Math.abs(m) > (k ? 34 : 60)) return [];                      // keep strokes off the turn of the rock
      return poly(q.map(p => [m * (k % 2 ? -.8 : .8) + (p.x - RX - m) * .62, p.y]));
    });
    b.mark(fit(art.at(2)), f, PAPER, { at }); b.mark(fit(art.at(3)), f, SECOND, { at });
  }
  // huts
  const hut = (x, y, z, w, h, d, roof, rise, turn = 0) => {
    const M = (dx, dy, dz) => { const g = new Group(); g.position.set(x, y, z); g.rotation.y = turn; return g.translateX(dx).translateY(dy).translateZ(dz); };
    b.add(box(w, h, d), { ink: PAPER, at: M(0, h / 2, 0) });
    b.mark([poly([[-w * .2, 0], [w * .2, 0], [w * .2, h * .74], [-w * .2, h * .74]])], 0, INK, { at: M(0, 0, d / 2 + .6) });
    const o = 9, e = w / 2 + o, r = [[-e, 0], [e, 0], [w * .16, rise], [-w * .16, rise]];
    b.add(slab([poly(r)], d + 14, 1), { ink: roof, at: M(0, h - 4, 0) });
    for (const s of [1, -1]) {
      for (const q of [-.5, 0, .5]) b.mark([lens(rise * .38, 3)], 0, INK, { back: s < 0, at: M(q * w * .8, h + rise * .38, s * (d / 2 + 7.8)).rotateZ(PI / 2 - q * .5) });
      for (const c of [-1, 1]) {
        b.add(box(5, Math.hypot(rise, e - w * .16) + 24, 4), { at: M(c * (w * .16 + e) / 2, h + rise / 2, s * (d / 2 + 7)).rotateZ(c * Math.atan2(e - w * .16, rise)) });
      }
    }
  };
  hut(-20, 168, 0, 38, 26, 32, ACCENT, 34, .25);
  hut(42, 108, 14, 24, 18, 22, SECOND, 20, -.3);
  part(root, b);
  // a stage sun, on a stick
  const sun = pivot(root, 60, 182, -70), sb = new Block();
  sb.add(slab([dot2(50)], 8, 1), { ink: ACCENT });
  part(sun, sb);
  part(root, new Block().add(rod(3, 170, 6), {}), 60, 85, -74);
  // boats
  const boat = new Block(), bx = l => l.map(s => shift(s, [-101, -33, 0]));
  boat.add(slab(bx(art.of("M214 196c14 10 40 10 54-2 0 16-10 24-26 24s-28-8-28-22z")), 17, 3), {});
  boat.add(box(4, 52, 4), { at: [0, 28, 0] });
  const sail = bx(art.at(15)), full = (x, y) => 11 - (x * x) / 40;
  boat.mark(sail, (x, y) => full(x, y), PAPER, { step: 6 }); boat.mark(sail, (x, y) => full(x, y) - 1.2, PAPER, { step: 6, back: true });
  boat.mark(bx(art.at(16)), (x, y) => full(x, y) + .7, WALL, { step: 6 }); boat.mark(bx(art.at(16)), (x, y) => full(x, y) - 1.9, WALL, { step: 6, back: true });
  const first = part(root, boat);
  const boats = [first, 1, 2, 3].map(q => { if (q === first) return first; const m = first.clone(); root.add(m); return m; });
  // angle on the water, how many times round, how much it wanders off
  const route = [[1.35, 0, .35, 1], [-2.3, 1, .8, .74], [2.7, -1, 1.1, .74], [-1.2, 1, .6, .74]];
  const at = (i, a) => {
    const [begin, round, stray] = route[i], slot = [.98, -.72, .42, -.14][i];
    const e = ease(a), th = mix(begin, slot + round * 2 * PI, e), w = Math.sin(a * PI) * stray;
    return [th + w * Math.sin(a * 9 + i), 111 + 9 * Math.sin(a * 13 + i * 2) * Math.sin(a * PI)];
  };
  const spot = (i, a) => { const [t, r] = at(i, clamp(a)); return [Math.sin(t) * r, Math.cos(t) * r]; };
  // the way the bows point when it sails from here, on with the scene or back again
  const course = (i, a, way) => { const p = spot(i, a), q = spot(i, a + .012 * way); return Math.atan2(p[1] - q[1], q[0] - p[0]); };
  const near = a => a - 2 * PI * Math.round(a / (2 * PI));
  // at anchor: scattered before they are called, in line after, and in between the way they were going
  const anchor = (i, a) => a < .02 ? [-.1, .5, -.5, .3][i] : a > .98 ? at(i, a)[0] : course(i, a, 1);
  const crew = boats.map(() => ({ a: 0, yaw: 0 }));
  let fresh = true;
  return {
    root, w: W, h: H, tall: 296, perch: [root, -20, 206, 0], sun,
    reset() { fresh = true; },
    // A boat turns first and sails second: it only makes way once its bows point there.
    set(a, _, { dt = 0 } = {}) {
      const jump = fresh || !dt;
      let busy = false;
      if (dt) fresh = false;
      boats.forEach((m, i) => {
        const c = crew[i], left = a - c.a, way = Math.sign(left);
        if (jump) { c.a = a; c.yaw = anchor(i, a); }
        else {
          const off = near((way ? course(i, c.a, way) : anchor(i, a)) - c.yaw);
          c.yaw += clamp(off * (1 - Math.exp(-dt * 8)), -4.5 * dt, 4.5 * dt);
          if (way) { const go = dt / 1.7 * clamp((Math.cos(off) - .6) / .3); c.a = Math.abs(left) <= go ? a : c.a + way * go; }
          else if (Math.abs(off) < .003) c.yaw += off;
          if (way || Math.abs(off) >= .003) busy = true;
        }
        const s = Math.sin(c.a * PI), [x, z] = spot(i, c.a);
        m.position.set(x, 33 + 1.5 * Math.sin(c.a * 30 + i * 2) * s, z);
        m.rotation.set(0, c.yaw, .07 * Math.sin(c.a * 26 + i) * s);
        m.scale.setScalar(mix(route[i][3], .74, ease(c.a)));
      });
      return busy;
    }
  };
}
const dot2 = r => poly(Array.from({ length: 28 }, (_, i) => [Math.cos(i * PI / 14) * r, Math.sin(i * PI / 14) * r]));

/* ---------- Golem ---------- */

export function golem() {
  const W = 232, H = 300, art = drawing("art-golem", W, H), root = new Group();
  // name, outline, depth, z, and where it lies when it is only clay: x y z, turned rx ry rz
  const cut = [
    ["legL", "M60 222l42 0-2 70 2 8-54 0 8-40z", 74, 0, [-62, 34, 62, -1.45, .3, .1]],
    ["legR", "M112 222l44-2 4 40 8 40-56 0z", 74, 0, [48, 35, 66, -1.5, -.35, -.06]],
    ["belt", "M66 180l86-2 4 42-94 2z", 82, 0, [4, 22, -8, 0, .2, .03]],
    ["torso", "M48 72l22-6 80 0 38 8-6 58-10 46-108 2-16-46z", 104, -4, [2, 92, -14, -.12, -.12, .07]],
    ["armUL", "M42 74l6 46-8 48-36 4-2-54 12-32z", 66, 0, [-92, 66, 6, .1, .3, .42]],
    ["armLL", "M4 174l36-2 2 38-4 44-26 0-10-14z", 60, 4, [-104, 30, 64, -1.35, .5, .2]],
    ["armUR", "M186 78l24 12 10 34-4 52-36-6-4-42z", 66, 0, [92, 62, 0, .1, -.4, -.5]],
    ["armLR", "M180 172l36 4 2 60-10 18-26-2-6-40z", 60, 4, [106, 29, 58, -1.4, -.7, -.2]],
    ["head", "M66 24l40-14 42 8 12 26-4 42-24 18-38 0-26-18-6-36z", 92, 12, [8, 158, 66, .16, -.2, -.13]]
  ];
  const parts = {}, list = [];
  const marks = [...art.at(14).map(s => [s, INK]), ...art.at(15).map(s => [s, PAPER])];
  for (const [name, d, depth, z, lie] of cut) {
    const shape = art.of(d), pts = shape[0].getPoints();
    const lo = [Math.min(...pts.map(p => p.x)), Math.min(...pts.map(p => p.y))], hi = [Math.max(...pts.map(p => p.x)), Math.max(...pts.map(p => p.y))];
    const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], by = [-c[0], -c[1], 0];
    const b = new Block().add(slab(shape.map(s => shift(s, by)), depth, 7), { ink: ACCENT });
    const near = shape[0].getPoints(), inside = (x, y) => within(near, x, y);
    for (const m of marks) {
      const q = m[0].getPoints(), mx = q.reduce((s, p) => s + p.x, 0) / q.length, my = q.reduce((s, p) => s + p.y, 0) / q.length;
      if (m.used || !inside(mx, my) || (name === "torso" && my > H - 66)) continue;
      m.used = true;
      const s = [shift(m[0], by)];
      b.mark(s, depth / 2 + .8, m[1]);
      b.mark(s, -depth / 2 - .8, m[1], { back: true });
    }
    // a few chisel strokes on the cheeks, so the sides are not blank
    for (const s of [1, -1]) for (const [y, zz] of [[.2, .1], [-.22, -.18]])
      b.mark([lens(9, 4)], 0, PAPER, { at: new Group().rotateY(s * PI / 2).translateX(-s * zz * depth).translateY(y * (hi[1] - lo[1])).translateZ((hi[0] - lo[0]) / 2 + .2).rotateZ(1.3) });
    const g = pivot(root, c[0], c[1], z);
    const mesh = part(g, b);
    parts[name] = { g, c: [c[0], c[1], z], lie, mesh, by, depth };
    list.push(parts[name]);
  }
  // the face
  const hd = parts.head, hz = hd.depth / 2, on = (l) => l.map(s => shift(s, hd.by));
  const face = new Block();
  face.add(slab(on(art.at(10)), 6, 1, hz + 2), {});
  part(hd.g, face);
  const shut = part(hd.g, new Block().mark(on(art.at(11)), hz + 5.4, INK), 0, 0, 0, false);
  const open = new Block();
  for (const x of [87, 134]) {
    const [ex, ey] = [x - W / 2 + hd.by[0], H - 91.5 + hd.by[1]];
    open.mark([dot(10.5, ex, ey)], hz + 5.6, INK); open.mark([dot(6, ex, ey)], hz + 6.2, PAPER);
  }
  const awake = part(hd.g, open, 0, 0, 0, false);
  // the word: a slip of paper with ~ on it
  const slip = new Block();
  slip.add(slab(on(art.at(12)), 2, 0, 0), { ink: PAPER });
  slip.mark(on(art.at(13)), 1.5, INK);
  const word = part(hd.g, slip, 0, 0, hz + 1.6);

  const order = { legL: 0, legR: 1, belt: 2.1, torso: 3, armUL: 4.3, armUR: 4.7, armLL: 5.3, armLR: 5.7, head: 6.6 };
  for (const k in order) parts[k].n = order[k] / 6.6;
  return {
    root, w: W, h: H, fh: 330, tall: 374, perch: [hd.g, 0, 57, 0],
    // near: it comes apart as you walk up. a: it puts itself together again.
    set(a, near) {
      const fall = span(near, .12, .8), wake = span(a, .8, .86);
      for (const p of list) {
        const rise = span(a, .1 + p.n * .44, .28 + p.n * .44);
        const down = a > 0 ? 1 : span(fall, (1 - p.n) * .45, (1 - p.n) * .45 + .5);
        const lie = a > 0 ? 1 - ease(rise) : down * down;
        const hop = Math.sin(clamp(rise) * PI) * (a > 0 ? 44 : 0);
        const shake = a > 0 ? Math.sin(a * 190 + p.n * 20) * .03 * span(a, .01, .08) * (1 - span(rise, 0, .2)) : 0;
        const settle = rise >= 1 ? 0 : over(rise, 1.2) - ease(rise);
        const [x, y, z, rx, ry, rz] = p.lie;
        p.g.position.set(mix(p.c[0], x, lie), mix(p.c[1], y, lie) + hop + settle * 6, mix(p.c[2], z, lie) + hop * (p === hd ? 1.3 : .5));
        p.g.rotation.set(rx * lie, ry * lie, rz * lie + shake);
      }
      // the last beat: arms out, a deep breath, back to attention
      const yawn = Math.sin(span(a, .84, 1) * PI);
      for (const [u, l, s] of [["armUL", "armLL", -1], ["armUR", "armLR", 1]]) {
        const swing = s * yawn * .75, U = parts[u], L = parts[l], px = U.c[0] - s * 14, py = U.c[1] + 40;
        for (const q of [U, L]) if (yawn > 0) {
          const dx = q.c[0] - px, dy = q.c[1] - py;
          q.g.position.set(px + dx * Math.cos(swing) - dy * Math.sin(swing), py + dx * Math.sin(swing) + dy * Math.cos(swing), q.c[2]);
          q.g.rotation.z = swing;
        }
      }
      if (yawn > 0) { hd.g.position.y += 7 * yawn; hd.g.rotation.x = -.2 * yawn; }
      const eyes = wake >= .5 && !(a > .92 && a < .93);
      awake.visible = eyes; shut.visible = !eyes;
      // the word drops out as it crumbles, and is handed back
      const out = a > 0 ? 1 - ease(span(a, 0, .1)) : ease(span(near, .3, .6));
      word.position.z = hz + 1.6 + out * 60;
      word.position.y = -out * 6;
      word.rotation.set(-.5 * out, .6 * out, .4 * out);
    }
  };
}

/* ---------- a scroll, which is a wheel picker ---------- */

export function scroll() {
  const W = 142, H = 196, root = new Group(), spin = pivot(root, 0, 0, 0);
  const roll = () => {
    const b = new Block(), side = new Group().rotateZ(PI / 2);
    b.add(rod(16, 104, 16), { ink: PAPER, cut: .5, at: side });
    for (const s of [1, -1]) {
      b.add(rod(17.5, 11, 16), { at: new Group().translateX(s * 57).rotateZ(PI / 2) });
      b.add(rod(6, 10, 10), { ink: ACCENT, at: new Group().translateX(s * 66).rotateZ(PI / 2) });
      const curl = [];
      for (let i = 0; i <= 26; i++) { const a = i / 26 * 4 * PI, r = 3 + i / 26 * 10; curl.push([Math.cos(a) * r, Math.sin(a) * r]); }
      const rib = poly([...curl.map(p => [p[0] * 1.13, p[1] * 1.13]), ...curl.slice().reverse()]);
      b.mark([rib], 0, PAPER, { back: false, at: new Group().translateX(s * 62.8).rotateY(s * PI / 2) });
    }
    for (const a of [0, 1.6, 3.2, 4.7]) b.mark([lens(36, 2.4)], 16.8, INK, { at: new Group().rotateX(a) });
    return b;
  };
  const low = part(spin, roll(), 0, 17.5, 0), high = part(spin, roll(), 0, 178.5, 0);
  const sheet = part(spin, new Block().add(box(98, 1, 3), { ink: PAPER, line: 0 }).add(box(103, 1, 1.4), { line: 0 }), 0, 98, 0);
  const pick = new Block().add(box(118, 34, 7), { ink: ACCENT });
  for (const s of [1, -1]) pick.mark([poly([[-59, -1], [59, -1], [59, 1], [-59, 1]])], 3.7, ACCENT, { at: [0, s * 15, 0] });
  const band = part(spin, pick, 0, 98, 0);
  const wide = [40, 30, 36, 24, 38, 28, 34, 22, 40];
  const rows = wide.map((w, i) => {
    const b = new Block();
    b.mark([lens(w, 6)], 0, INK); b.mark([lens(w, 6)], -8.2, INK, { back: true });
    return part(spin, b, 0, 0, 0, false);
  });
  return {
    root, w: W, h: H, fh: 300, tall: 386, perch: [high, 0, 16, 0],
    set(a) {
      const out = ease(span(a, .04, .5)), top = mix(178.5, 285, out), mid = (top + 17.5) / 2, half = (top - 17.5) / 2;
      high.position.y = top; high.rotation.x = -out * 7;
      sheet.position.y = mid; sheet.scale.y = half * 2;
      band.position.y = mid;
      const turn = span(a, .12, 1) * 7, e = turn - Math.sin(turn * 2 * PI) / (2 * PI) * .8;
      rows.forEach((m, i) => {
        let k = ((i - e + 4.5) % 9 + 9) % 9 - 4.5;                     // which side of the middle, wrapping round
        const th = k * mix(.44, .37, out), y = Math.sin(th) * (half - 14);
        m.visible = Math.abs(th) < 1.4;
        m.position.set(0, mid + y, Math.abs(y) < 14 ? 4.4 : 2.3);
        m.scale.set(1, Math.max(.05, Math.cos(th)), 1);
      });
    }
  };
}

/* ---------- a fork: one messy message in, three neat pieces out ---------- */

export function fork() {
  const W = 118, H = 214, art = drawing("art-fork", W, H), root = new Group();
  const b = new Block().add(slab(art.at(0), 11, 2.5), {});
  b.mark(art.at(1), 6.2, PAPER); b.mark(art.at(1), -6.2, PAPER, { back: true });
  part(root, b);
  part(root, new Block().add(turned([[0, 0], [20, 0], [17, 5], [7, 8], [0, 8]], 12), {}), 1, 0, 0);
  // the card, already cut in three if you look closely
  const cuts = [
    ["M4 34l106-6 1.4 20-105.8 5z", ACCENT],
    ["M5.6 53l105.8-5 1.3 19-106 6z", SECOND],
    ["M6.7 73l106-6 1.3 17-54 4-16 20-4-19-32 2z", PAPER]
  ];
  const scrawl = [
    "M18 46Q56 49 94 40Q56 37 18 46Z", "M18 62Q45 66 72 57Q45 53 18 62ZM86 54l16-1 1 11-16 1z", "M20 80Q36 83 50 77Q36 75 20 80ZM66 76Q84 78 100 71Q84 70 66 76Z"
  ];
  const strips = cuts.map(([d, ink], i) => {
    const s = art.of(d), cy = [H - 40.5, H - 60, H - 80][i], cx = -1;
    const by = [-cx, -cy, 0], g = pivot(root, cx, cy, 12), k = new Block();
    k.add(slab(s.map(q => shift(q, by)), 4, 0, 2), { ink: PAPER });
    k.add(slab(s.map(q => shift(q, by)), 3, 0, -1.5), { ink });
    k.mark(art.of(scrawl[i]).map(q => shift(q, by)), 4.7, INK);
    const tidy = [[lens(34, 5)], [poly([[-8, -5.5], [8, -5.5], [8, 5.5], [-8, 5.5]]), lens(12, 3)], [dot(4, -20), dot(4, 0), dot(4, 20)]][i];
    if (i === 1) k.mark([shift(tidy[0], [26, 0]), shift(tidy[1], [-18, 0])], -3.7, INK, { back: true });
    else k.mark(tidy, -3.7, INK, { back: true });
    part(g, k);
    return { g, y: cy };
  });
  return {
    root, w: W, h: H, fh: 230, tall: 296, perch: [root, 1, 210, 0],
    set(a) {
      const shake = Math.sin(a * 90) * .05 * span(a, .02, .1) * (1 - span(a, .16, .24));
      root.children[0].rotation.z = shake * .5;
      strips.forEach((s, i) => {
        const t = span(a, .18 + i * .13, .56 + i * .13), e = over(t, 1.1);
        s.g.position.y = mix(s.y, [182, 142, 102][i], ease(span(a, .14, .4)));
        s.g.position.z = 12 + Math.sin(t * PI) * 34;
        s.g.position.x = -1 + [-9, 11, -5][i] * ease(t);
        s.g.rotation.set(0, PI * e, shake + [.05, -.04, .03][i] * ease(t));
      });
    }
  };
}

/* ---------- 2021 ---------- */

const YEAR = "M44.2 103.2L44.3 101.1L46.0 101.1L46.0 112.1L23.3 112L23.8 104.6Q31.7 101.8 35.9 98.1Q40.1 94.3 40.1 90.4Q40.1 88.2 38.5 86.9Q36.9 85.6 34.3 85.6Q32.2 85.6 30.0 86.2Q27.9 86.8 26.1 87.8L26.2 90.0L24.5 90.3L23.1 80.1Q25.5 78.5 29.3 77.4Q33.0 76.4 36.4 76.4Q41.3 76.4 44.4 78.7Q47.4 81.1 47.4 85.4Q47.4 89.7 44.5 93.7Q41.7 97.8 37.3 100.8Q32.9 103.8 28.3 105.2ZM65.3 76.4Q68.9 76.4 71.9 78.4Q74.9 80.3 76.7 84.0Q78.4 87.7 78.4 92.7Q78.4 96.9 77.4 100.6Q76.4 104.4 74.3 107.2Q72.3 109.8 69.4 111.3Q66.4 112.8 62.6 112.8Q58.9 112.8 55.9 110.8Q52.9 108.8 51.1 105.1Q49.4 101.4 49.4 96.5Q49.4 92.3 50.4 88.5Q51.4 84.8 53.5 82.0Q55.5 79.3 58.5 77.9Q61.4 76.4 65.3 76.4ZM56.0 90.2Q56.0 98.4 60.0 102.3Q64.0 106.2 71.0 106.5Q71.8 101.8 71.8 98.9Q71.8 90.7 67.8 86.9Q63.8 83.0 56.8 82.6Q56.0 87.4 56.0 90.2ZM101.7 103.2L101.9 101.1L103.5 101.1L103.5 112.1L80.9 112L81.3 104.6Q89.2 101.8 93.4 98.1Q97.7 94.3 97.7 90.4Q97.7 88.2 96.0 86.9Q94.4 85.6 91.8 85.6Q89.8 85.6 87.6 86.2Q85.4 86.8 83.6 87.8L83.8 90.0L82.1 90.3L80.7 80.1Q83.0 78.5 86.8 77.4Q90.6 76.4 94.0 76.4Q98.9 76.4 101.9 78.7Q104.9 81.1 104.9 85.4Q104.9 89.7 102.1 93.7Q99.2 97.8 94.8 100.8Q90.4 103.8 85.9 105.2ZM107.5 112L107.5 110.2L110.5 110.0L110.2 81.5L107.2 82.2L106.7 80.3L118.7 77.2L119.4 78.4L119.1 110.0L122.1 110.2L122.1 112Z";

export function folder() {
  const W = 176, H = 140, art = drawing("art-folder", W, H), root = new Group();
  part(root, new Block().add(slab(art.of("M10 22l8-14h50l12 14h86l4 114H8z"), 4, 0, -14), {})
    .add(box(156, 5, 30), { at: [-1, 3.5, 0] })
    .mark([lens(44, 3)], -17, PAPER, { back: true, at: [0, 78, 0] }).mark([lens(30, 3)], -17, PAPER, { back: true, at: [0, 62, 0] }));
  part(root, new Block().add(slab(art.at(1), 2, 0, -8), { ink: PAPER }));
  // the flap folds down towards you
  const flap = pivot(root, 0, 4, 12), f = new Block(), low = l => l.map(s => shift(s, [0, -4, 0]));
  f.add(slab(low(art.at(2)), 4, 0, 0), { ink: SECOND });
  f.mark(low(art.at(3)), 2.7, INK);
  f.mark(low(art.at(4)), 2.7, PAPER);
  f.mark(low(art.of(YEAR)), 3.4, INK, { at: new Group().translateX(-28).translateY(36).rotateZ(.052).translateX(28).translateY(-36) });
  web(f, art.d[5], W, H, [0, -4, 3.2]);
  part(flap, f);
  // what is in it: a desktop, with a menu bar, an icon, and the outline of another
  const seat = pivot(root, -46, 132, -14), pop = pivot(root, 0, 0, -1), d = new Block();
  const torn = poly([[-62, 0], [40, 0], [36, 12], [46, 20], [42, 34], [54, 44], [62, 50], [62, 92], [-62, 92]]);
  d.add(slab([torn], 3), { ink: ACCENT });
  d.mark([poly([[-62, 82], [62, 82], [62, 92], [-62, 92]])], 2.1, INK);
  d.mark([dot(2.4, -54, 87), dot(2.4, -46, 87)], 2.7, PAPER);
  const icon = (x, y) => poly([[x, y], [x + 26, y], [x + 26, y + 17], [x + 13, y + 17], [x + 10, y + 21], [x, y + 21]]);
  d.mark([icon(-48, 48)], 2.2, PAPER); d.mark([poly([[-48, 44], [-22, 44], [-22, 46], [-48, 46]])], 2.2, INK);
  const edge = icon(-6, 48).getPoints(), dash = [];
  for (let i = 0; i < edge.length; i++) {
    const p = edge[i], q = edge[(i + 1) % edge.length], len = p.distanceTo(q), n = Math.max(1, Math.round(len / 7)), ux = (q.x - p.x) / len, uy = (q.y - p.y) / len;
    for (let k = 0; k < n; k++) {
      const s = k * len / n, e = s + len / n * .58, w = .9;
      dash.push(poly([[p.x + ux * s + uy * w, p.y + uy * s - ux * w], [p.x + ux * e + uy * w, p.y + uy * e - ux * w], [p.x + ux * e - uy * w, p.y + uy * e + ux * w], [p.x + ux * s - uy * w, p.y + uy * s + ux * w]]));
    }
  }
  d.mark(dash, 2.2, INK);
  part(pop, d);
  // somebody moved in
  const spider = pivot(root, 70, 0, 24), s = new Block();
  s.add(loft([[0, 6, 0, 1, 1], [0, 3, 0, 5, 5], [0, -3, 0, 7, 7], [0, -9, 0, 2, 2]].map(r => [...r, PI / 2]), 8));
  for (const k of [1, -1]) for (let i = 0; i < 4; i++) {
    const g = new Group(); g.translateX(k * 4); g.translateY(2 - i * 2); g.rotateZ(k * (-1 + i * .5)); g.translateX(k * 6); 
    s.add(box(13, 1.6, 1.6), { at: g });
  }
  s.mark([dot(1.5, -2.2, 2), dot(1.5, 2.2, 2)], 6, PAPER);
  part(spider, s);
  const line = part(root, new Block().add(box(1.2, 1, 1.2), { line: 0 }), 70, 0, 24, false);
  return {
    root, w: W, h: H, fh: 190, tall: 258, perch: [seat, 0, 0, 0],
    set(a, near, { drop = 0 } = {}) {
      flap.rotation.x = 1.12 * over(span(a, .05, .5), 1.2);
      const up = over(span(a, .35, .85), 1.4);
      pop.position.y = mix(6, 84, up);
      pop.scale.setScalar(mix(.86, 1, up));
      pop.rotation.z = .05 * up;
      seat.position.set(-46, Math.max(132, pop.position.y + 90 * pop.scale.y), mix(-14, -1, span(a, .35, .5)));
      const top = 84 + 84, y = mix(top, 74, drop);
      spider.visible = line.visible = drop > .001 && a > .8;
      spider.position.set(52, y, 9); spider.rotation.y = drop * 6.28;
      line.position.set(52, (top + y) / 2, 9); line.scale.y = Math.max(.1, top - y);
    }
  };
}
const loader = new SVGLoader();
function web(block, d, w, h, at) {
  const { paths } = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`);
  const style = SVGLoader.getStrokeStyle(2, "#000", "miter", "butt", 4);
  for (const p of paths[0].subPaths) {
    const g = SVGLoader.pointsToStroke(p.getPoints(6), style, 6);
    if (!g) continue;
    const v = g.attributes.position, out = new Float32Array(v.count * 3);
    for (let i = 0; i < v.count; i++) { out[i * 3] = v.getX(i) - w / 2 + at[0]; out[i * 3 + 1] = h - v.getY(i) + at[1]; out[i * 3 + 2] = at[2]; }
    for (let i = 0; i < out.length; i += 9) {     // make every triangle face forward
      const area = (out[i + 3] - out[i]) * (out[i + 7] - out[i + 1]) - (out[i + 6] - out[i]) * (out[i + 4] - out[i + 1]);
      if (area < 0) for (let k = 0; k < 3; k++) { const t = out[i + 3 + k]; out[i + 3 + k] = out[i + 6 + k]; out[i + 6 + k] = t; }
    }
    const n = new BufferGeometry();
    n.setAttribute("position", new BufferAttribute(out, 3));
    block.add(n, { ink: PAPER, dark: PAPER, line: 0 });
  }
}
