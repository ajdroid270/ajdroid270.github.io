// The three that have to move: the raven, the mask and the golem. Sculpted here.
import { T, Part, ROLE, ball, bend, brick, carve, clamp, cone, lathe, mix, noise, plate, round, shapeOf, smax, smin, smooth, tube, turn } from "./kit.mjs";

/* ---------- the raven: 20 cm tall, beak towards -x ---------- */

const TILT = .66;                                           // how steeply it sits
export function raven() {
  // along the back, u runs from shoulder to tail, v across
  const back = (x, y) => { const [u, v] = turn(x - .6, y - 9.4, -TILT); return [u, v]; };
  const wing = (x, y, z, s) => {
    const [u, v] = back(x, y), w = z * s;
    const t = clamp((u + 6.5) / 19), out = mix(3.55, 1.5, t * t), half = mix(3.1, .9, t ** 1.6) * (1 - .55 * smooth(.12, 0, t));
    let d = ball(u, v - .5 + t * .4, w - out + .75, [2.4, 0, 0], [11, 3.5, 1.15]);
    d = smax(d, Math.abs(v - .5 + t * .5) - half, .7);
    // three layers, each lying on the next, with scalloped edges; then the long feathers
    const scal = k => .55 * Math.abs(Math.sin(v * k + .4)), step = (at, k) => .2 * (1 - smooth(at + scal(k) - .12, at + scal(k) + .12, u));
    const long = v * 1.35 + (u - 2) * .2 + 5, f = long - Math.floor(long);
    return d - step(-1.2, 1.7) - step(1.9, 1.3) - .2 * (f - .5) * smooth(1.6, 3.4, u);
  };
  const trunk = (x, y, z) => {
    let d = ball(...back(x, y), z, [.4, -.2, 0], [7.4, 4.1, 3.75]);
    d = smin(d, ball(x, y, z, [-3.6, 11.9, 0], [3.9, 4.3, 3.35]), 2.6);
    d = smin(d, ball(x, y, z, [2.2, 6.4, 0], [4.2, 2.6, 2.9]), 1.8);
    for (const s of [1, -1]) {
      d = smin(d, cone(x, y, z * s, [.6, 6.2, 1.75], [.5, 3.5, 1.95], 1.75, .55), 1);
      d = smin(d, wing(x, y, z, s), .22);
    }
    const [u, v] = back(x, y);
    return d - .06 * Math.max(0, Math.sin(u * 3.1 + Math.cos(z * 3.4) * 1.3) - .2) * smooth(3, 0, v + 2) * smooth(-1.5, -4, u);
  };
  const body = new Part("body").add(carve(trunk, [-9, 2, -5.6], [13, 18, 5.6], .17, 7000), "dark");
  // the tail: seven feathers, one over the other
  for (let i = -3; i <= 3; i++) {
    const s = shapeOf([[0, -.75], [7.6, -.95], [8.9 - Math.abs(i) * .12, -.6], [9.3 - Math.abs(i) * .22, 0], [8.9 - Math.abs(i) * .12, .6], [7.6, .95], [0, .75]]);
    const g = plate(s, .2, .07, 2).rotateX(Math.PI / 2).rotateX(i * .16).rotateY(-i * .075).translate(0, .16 * (3 - Math.abs(i)) - .2, i * .5);
    body.add(g, "dark", { at: [6.2, 5.3, 0], turn: [0, 0, -.5], crease: 40 });
  }
  const skull = (x, y, z) => {
    let d = ball(x, y, z, [-6.6, 15.9, 0], [3.4, 2.25, 2.15]);
    d = smin(d, ball(x, y, z, [-8.6, 15.5, 0], [2.1, 1.65, 1.5]), 1.2);
    d = smin(d, ball(x, y, z, [-4.3, 13.6, 0], [3.5, 3.5, 3]), 2.4);
    d = smin(d, ball(x, y, z, [-6.6, 13, 0], [1.9, 2.6, 1.8]), 1.4);                                   // the beard
    for (const s of [1, -1]) { d = smax(d, -ball(x, y, z * s, [-8.35, 16.15, 2.1], [.72, .55, .7]), .5); d = smin(d, cone(x, y, z * s, [-9.6, 16.65, 1.05], [-6.8, 17.1, 1.55], .26, .3), .7); }
    const h = (y - x * .55) * 2.7 + Math.cos(z * 3.1) * 1.3;                                          // a shaggy throat
    return d - .1 * Math.max(0, Math.sin(h)) * smooth(15, 12.8, y) * smooth(-3, -5, x);
  };
  const beak = (x, y, z) => {
    const t = clamp((-8.4 - x) / 6.4), top = 16.75 - t * .35 - t ** 3 * 2.1, lip = 15.1 - t * .2 - smooth(.8, 1, t) * .55, r = Math.max(.1, (top - lip) * .8), w = mix(1.22, .16, t ** .9);
    const c = top - r, up = Math.max((Math.hypot((y - c) / r, z / w) - 1) * Math.min(r, w), lip - y, x + 7.6, -14.95 - x);
    const t2 = clamp((-8.4 - x) / 5.5), w2 = mix(1.1, .12, t2), r2 = mix(1.15, .18, t2);
    const low = Math.max((Math.hypot((y - lip) / r2, z / w2) - 1) * Math.min(r2, w2), y - lip + .08, x + 7.6, -13.9 - x);
    return Math.min(up, low) * .7;
  };
  const head = new Part("head").add(carve(skull, [-11, 9, -4], [0, 20, 4], .14, 3000), "dark").add(carve(beak, [-15.2, 12.6, -2], [-7.2, 17.6, 2], .09, 1700), "gloss");
  const eyes = new Part("eyes"), lids = new Part("lids");
  for (const s of [1, -1]) {
    eyes.add(new T.SphereGeometry(.44, 20, 14), "metal", { at: [-8.3, 16.12, 1.36 * s] }).add(new T.SphereGeometry(.34, 16, 12), "gloss", { at: [-8.36, 16.14, 1.53 * s] });
    lids.add(new T.SphereGeometry(.5, 16, 12), "dark", { at: [-8.3, 16.12, 1.4 * s] });
  }
  const legs = new Part("legs"), foot = (x, y, z) => {
    let d = 9;
    for (const s of [1, -1]) {
      const w = z * s;
      d = smin(d, cone(x, y, w, [.5, 4.1, 1.95], [.95, 3.1, 2], .5, .4), .3); d = smin(d, cone(x, y, w, [.95, 3.1, 2], [.1, .5, 2.05], .36, .3), .25);
      for (const [a, l] of [[-.5, 2.5], [0, 2.9], [.5, 2.5], [Math.PI, 1.9]]) {
        const e = [.1 - Math.cos(a) * l * .72, .3, 2.05 + Math.sin(a) * l * .72], f = [.1 - Math.cos(a) * l, .1, 2.05 + Math.sin(a) * l];
        d = smin(d, cone(x, y, w, [.1, .45, 2.05], e, .29, .24), .18); d = smin(d, cone(x, y, w, e, f, .2, .05), .1);
      }
    }
    return Math.max(d, -y);
  };
  legs.add(carve(foot, [-3.4, -.2, -3.8], [2.8, 4.8, 3.8], .1, 2000), "gloss");
  // open wings: real feathers on two joints. Root at 0,0, tip towards +z (and mirrored), trailing edge +x
  const blade = (len, w) => { const s = new T.Shape(); s.moveTo(0, -.18); s.quadraticCurveTo(len * .3, -w, len * .8, -w * .8); s.quadraticCurveTo(len, -w * .4, len, 0); s.quadraticCurveTo(len * .9, w * .7, len * .6, w * .75); s.quadraticCurveTo(len * .2, w * .7, 0, .18); return plate(s, .11, .04, 1, 6).rotateX(Math.PI / 2); };
  const wings = [];
  for (const s of [1, -1]) {
    const inner = new Part(s > 0 ? "innerL" : "innerR"), outer = new Part(s > 0 ? "outerL" : "outerR");
    const flat = (x, y, z, L, W, X) => ball(x, y, z * s, [X, 0, L / 2], [W, .62, L * .62]);
    inner.add(carve((x, y, z) => smax(flat(x, y, z, 11, 2.5, 0), Math.max(-z * s - 1.2, z * s - 11.6), .4) - .06 * Math.sin(x * 4), [-4, -1.4, s > 0 ? -2 : -12.4], [4, 1.4, s > 0 ? 12.4 : 2], .22, 700), "dark");
    outer.add(carve((x, y, z) => smax(flat(x, y, z, 8, 1.9, -.3), -z * s - 1, .4), [-3.4, -1.2, s > 0 ? -1.6 : -10.4], [3.4, 1.2, s > 0 ? 10.4 : 1.6], .22, 500), "dark");
    for (let i = 0; i < 9; i++) inner.add(blade(8.4 + .12 * i, .98), "dark", { at: [.4, -.1 - i * .028, s * (.4 + i * 1.25)], turn: [0, -s * (.02 + i * .012), -.03], crease: 40 });
    for (let i = 0; i < 9; i++) outer.add(blade(9.6 + 4 * Math.sin((i + 1.5) / 9 * 2.2), .92), "dark", { at: [.1 - i * .04, -.36 - i * .03, s * (.7 + i * .82)], turn: [0, -s * (.14 + (i / 8) ** 1.25 * 1.12), -.02], crease: 40 });
    wings.push(inner, outer);
  }
  return { body, head, eyes, lids, legs, wings };
}

/* ---------- the mask: 24 cm of face, front and back ---------- */

export function mask() {
  // both faces share a skull; z is towards the viewer of that face
  const dome = (x, y, z) => { const n = 1 - .3 * smooth(1, -11.5, y) + .03 * smooth(4, 10, y); return ball(x / n, y, z, [0, 0, 0], [8.4, 12, 6.2]) * .8; };
  const calm = (x, y, z) => {
    const a = Math.abs(x);
    let d = dome(x, y, z);
    d = smin(d, ball(a, y, z, [3.9, -2.6, 3.7], [2.5, 2.2, 1.6]), 2);                                   // cheeks
    d = smax(d, -ball(a, y, z, [3.35, 2, 6.9], [2.9, 1.5, 2]), 1.5);                                    // eye sockets
    d = smin(d, cone(a, y, z, [.9, 4.1, 5.5], [5.6, 4.3, 3.4], .5, .3), 1.2);                           // brow
    d = smin(d, ball(a, y, z, [3.35, 1.5, 4.15], [2.15, 1.35, 1.35]), .35);                             // lids
    const c = 1.02 - .5 * (1 - ((a - 3.35) / 2.1) ** 2);
    d = smax(d, -(Math.hypot(y - c, (z - 5.35) * .35) - .13 + Math.max(0, Math.abs(a - 3.35) - 1.85)), .12);  // shut
    d = smin(d, cone(x, y, z, [0, 3.7, 5.5], [0, -1.5, 7.5], .5, .88), .9);                             // nose
    d = smin(d, ball(a, y, z, [.85, -1.75, 6.5], [.75, .6, .9]), .5);
    d = smin(d, ball(a, y, z, [.75, -4.75 - a * .04, 5.55], [1.7, .55, .9]), .35);                      // lips
    d = smin(d, ball(x, y, z, [0, -5.85, 5.4], [1.75, .68, .95]), .35);
    d = smax(d, -(Math.hypot(y + 5.25 - a * a * .055, (z - 6.3) * .3) - .12 + Math.max(0, a - 2.5)), .12);
    return smin(d, ball(x, y, z, [0, -9.3, 4], [1.8, 1.5, 1.5]), 1.6);
  };
  const awake = (x, y, z) => {
    const a = Math.abs(x);
    let d = dome(x, y, z);
    d = smin(d, ball(a, y, z, [4.1, -1.9, 3.9], [2.6, 1.9, 1.8]), 1.6);
    d = smin(d, cone(a, y, z, [1.1, 4.4 + (x > 0 ? .9 : 0), 5.6], [5.4, 5 + (x > 0 ? 1 : 0), 3.6], .62, .3), .9);
    d = smax(d, -ball(a, y, z, [3.35, 1.7, 5.9], [2.1, 1.3, 2.4]), .35);                              // wide open
    d = smin(d, cone(x, y, z, [0, 3.7, 5.5], [0, -1.5, 7.7], .55, 1), .8);
    d = smin(d, ball(a, y, z, [.95, -1.75, 6.6], [.85, .68, .9]), .5);
    const m = y + 5.6 - x * x * .085 - x * .06;                                                          // a crooked grin
    d = smin(d, Math.hypot(m, z - 5 + x * x * .06) * .8 - .95 + Math.max(0, a - 3.3) * .8, .7);
    d = smax(d, -Math.max(Math.hypot(m, 0) * .8 - .3 + Math.max(0, a - 2.9) * .7, 3.2 - z), .25);
    return smin(d, ball(x, y, z, [0, -9.5, 4], [1.9, 1.5, 1.5]), 1.6);
  };
  const seam = y => .55 * Math.sin(y * .42 + .6) + .28 * Math.sin(y * 1.13);
  const box = [[-9.6, -13, -.2], [9.6, 13, 9.4]];
  const front = new Part("face");
  // one skin; every corner knows how far it is from the seam, and look.js draws the line
  front.add(carve((x, y, z) => Math.max(calm(x, y, z), .3 - z), ...box, .16, 13000), "split", { wear: (x, y) => .5 + (x - seam(y)) / 2 });
  front.add(carve((x, y, z) => Math.max(awake(x, y, z), .35 - z), ...box, .17, 8000), "cloth", { turn: [0, Math.PI, 0] });
  for (const s of [1, -1]) front.add(new T.SphereGeometry(1.2, 24, 16), "metal", { at: [3.3 * s, 1.6, -3.75] }).add(new T.SphereGeometry(.62, 20, 12), "gloss", { at: [3.3 * s + .1, 1.65, -4.42] });
  front.add(plate(round(7, 3.4, .5), .3, .05), "pale", { at: [0, -5.1, -3.7] });                        // teeth
  // where the two halves meet: one smooth band all the way round
  const rim = Array.from({ length: 72 }, (_, i) => { const a = i / 72 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); let p = 4, q = 16; for (let n = 0; n < 24; n++) { const m = (p + q) / 2; if (dome(c * m, s * m, 0) < 0) p = m; else q = m; } return new T.Vector3(c * p, s * p, 0); });
  front.add(new T.TubeGeometry(new T.CatmullRomCurve3(rim, true), 180, .36, 10, true), "metal");
  const stand = new Part("stand")
    .add(lathe([[0, 0], [5.6, 0], [5.85, .16], [5.85, .8], [5.6, 1.02], [1.2, 1.25], [.62, 1.7], [.4, 2.4], [.36, 11], [0, 11]], 64), "metal", { crease: 35 });
  return { face: front, stand };
}

/* ---------- the golem: 32 cm of fired clay in nine pieces ---------- */

// name: middle, half size, and how it is shaped. Standing, feet at 0.
export const BODY = {
  legL: [[-4.3, 3.9, 0], [3.1, 4.1, 3.5]], legR: [[4.3, 3.9, 0], [3.1, 4.1, 3.5]], belt: [[0, 9.2, 0], [6, 2, 3.7]],
  torso: [[0, 16.6, -.2], [8.3, 6, 4.9]], armUL: [[-11, 18.6, 0], [3.2, 4.1, 3.5]], armUR: [[11, 18.6, 0], [3.2, 4.1, 3.5]],
  armLL: [[-12, 9.8, .6], [3.5, 5, 3.7]], armLR: [[12, 9.8, .6], [3.5, 5, 3.7]], head: [[0, 26.6, .9], [5.1, 4.7, 4.5]]
};
export function golem() {
  const out = {}, seed = { legL: 1, legR: 2, belt: 3, torso: 4, armUL: 5, armUR: 6, armLL: 7, armLR: 8, head: 9 };
  for (const [name, [, h]] of Object.entries(BODY)) {
    const s = seed[name] * 7.3, side = name.endsWith("L") ? -1 : name.endsWith("R") ? 1 : 0;
    const f = (x, y, z) => {
      const t = y / h[1];
      let w = 1;
      if (name === "torso") w = mix(.74, 1.02, smooth(-1, .35, t)); else if (name.startsWith("armU")) w = mix(.84, 1.04, smooth(-1, .6, t));
      else if (name.startsWith("armL")) w = mix(1.06, .76, smooth(-.7, 1, t)); else if (name.startsWith("leg")) w = mix(1.08, .86, smooth(-1, .8, t));
      else if (name === "head") w = mix(1.02, .9, smooth(-.2, 1, t));
      const px = x / w, pz = z / mix(1, w, .6), r = Math.min(...h) * (name === "belt" ? .5 : .62);
      let d = brick(px, y, pz, [0, 0, 0], h, r) * .85;
      d = smin(d, ball(px, y, pz, [0, 0, 0], h.map(v => v * 1.08)), 1.2);
      if (name === "head") {
        d = smax(d, -brick(x, y, z, [0, -.35, 5], [3.55, .92, 1.5], .8), .5);                            // a slot to look out of
        d = smin(d, cone(Math.abs(x), y, z, [.2, 1.05, 4.05], [3.6, .95, 3.2], .55, .45), .7);
        d = smax(d, -(Math.hypot(y + 2.75, (z - 4.6) * .4) - .16 + Math.max(0, Math.abs(x) - 1.5)), .3);
      }
      if (name === "torso") { d = smax(d, -(Math.hypot(x * .9, (z - 5.6) * .5) - .16), .6); d = smin(d, ball(Math.abs(x), y, z, [3.7, 1.7, 3.2], [3.4, 2.5, 1.9]), 1.4); }
      if (name.startsWith("armL")) for (const q of [-1.35, 0, 1.35]) d = smax(d, -(Math.hypot(x - q, (z - 3.7) * .45) - .2 + Math.max(0, y + 2.6)), .5);       // fingers
      if (name.startsWith("leg")) d = smax(d, -(Math.hypot(y + 2.6, (Math.hypot(x, z) - 3.8) * .35) - .12), .4);
      // hands made this
      d += .2 * noise(x * .42 + s, y * .42, z * .42) + .07 * noise(x * 1.5, y * 1.5 + s, z * 1.5);
      for (let i = 0; i < 4; i++) { const a = s + i * 2.4, c = [Math.sin(a) * h[0] * w, Math.sin(a * 1.7) * h[1] * .7, Math.cos(a * 1.3) * h[2]]; d = smax(d, -ball(x, y, z, [c[0] * 1.06, c[1], c[2] * 1.06], [1.25, .95, 1.1]), 1); }
      return d + side * 0;
    };
    const m = Math.max(...h) * 1.35;
    out[name] = new Part(name).add(carve(f, [-h[0] * 1.35, -m, -h[2] * 1.5], [h[0] * 1.35, m, h[2] * 1.5], .21, name === "torso" || name === "head" ? 3400 : 2000), "clay");
  }
  out.eyes = new Part("golemEyes");
  for (const s of [1, -1]) out.eyes.add(new T.SphereGeometry(.62, 20, 14), "glow", { at: [1.75 * s, -.4, 3.72], scale: [1, 1, .55] });
  // the word, on a slip of paper
  const wave = tube(Array.from({ length: 13 }, (_, i) => [(i - 6) * .22, Math.sin(i / 12 * Math.PI * 2) * .42, .09]), .13, 30, 8);
  out.word = new Part("word").add(plate(round(4.2, 2.7, .12), .06, .015), "paper", { wear: .2 }).add(wave, "ink", { scale: [1, 1, .3] });
  return out;
}
