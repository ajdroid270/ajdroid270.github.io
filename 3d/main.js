// The desk as one walk. The page scrolls like any page; `S` says where on the
// walk that is. Position decides where everything comes to rest, so the same
// place always ends up as the same picture. Time decides how it gets there:
// the raven flies, the boats sail and the scenes play at their own pace.
//   S 0..1   the whole desk        2k-1..2k  on the way to stop k
//   2k..2k+1 at stop k, its scene playing            18  the whole desk again
import { BoxGeometry, BufferGeometry, BufferAttribute, Group, Mesh, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from "three";
import { Block, shadow, wall, shared, Spring, poly, clamp, mix, ease, span, INK, WALL } from "./print.js";
import * as make from "./things.js";

const desk = window.desk, root = document.documentElement, $ = s => document.querySelector(s);
const IDS = desk.things.map(t => t.id), N = IDS.length, END = 2 * N + 2;
const MAKERS = [make.mask, make.books, make.tin, make.island, make.golem, make.scroll, make.fork, make.folder];
const RAVEN = IDS.indexOf("muninn"), TIN = IDS.indexOf("theme-engine"), ISLAND = IDS.indexOf("berk"), GOLEM = IDS.indexOf("golem"), FOLDER = IDS.indexOf("first-try");

const canvas = document.createElement("canvas");
canvas.className = "stage";
canvas.setAttribute("aria-hidden", "true");

let gl, scene, camera, things = [], bird, wallMesh, front, live = false, lost = false;

/* ---------- building it, a piece at a time ---------- */

const breathe = () => new Promise(r => setTimeout(r, 0));

async function build() {
  gl = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  gl.setClearColor(0, 0);
  scene = new Scene();
  camera = new PerspectiveCamera();
  for (const f of MAKERS) {
    const t = f(), turn = new Group();
    turn.add(t.root); scene.add(turn);
    t.turn = turn; t.yaw = new Spring(0, 60, 13); t.hop = new Spring(0, 260, 13); t.fh ||= t.h;
    turn.traverse(o => { o.userData.stop = things.length; });
    things.push(t);
    await breathe();
  }
  bird = make.raven();
  bird.root.traverse(o => { o.userData.raven = true; });
  scene.add(bird.root);
  await breathe();

  // the desk: an ink front edge with two ends, one unit long, and the grain of the wood
  const b = new Block();
  b.add(new BoxGeometry(1, 3000, 420).translate(.5, -1500, -210), { line: 0 });
  front = new Group();
  const edge = b.mesh(false), g = new Block();
  edge.position.y = -.4;
  for (let i = 0; i < 90; i++) {
    const r = k => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5; return x - Math.floor(x); };
    const w = .008 + r(1) * .03, h = .8 + r(2) * 1.6, s = poly([[-w, 0]]);
    s.quadraticCurveTo(0, h, w, 0); s.quadraticCurveTo(0, -h, -w, 0);
    g.mark([s], 0, INK, { at: new Group().translateX(.04 + .92 * r(3)).translateZ(-8 - r(4) * 330).rotateX(-Math.PI / 2) });
  }
  const top = new Block().add(new BoxGeometry(1, .1, 420).translate(.5, 0, -210), { ink: WALL, dark: WALL, line: 0 }).mesh(false);
  const grain = g.mesh(false); grain.position.y = .3;
  for (const m of [edge, top, grain]) { m.raycast = () => {}; front.add(m); }
  scene.add(front);

  const full = new BufferGeometry();
  full.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  wallMesh = new Mesh(full, wall);
  wallMesh.frustumCulled = false; wallMesh.renderOrder = -9; wallMesh.visible = false; wallMesh.raycast = () => {};
  scene.add(wallMesh);

  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; const at = here(); leave(); desk.failed(at); });
  canvas.addEventListener("webglcontextrestored", () => { lost = false; desk.ready(); });
}

/* ---------- where everything stands ---------- */

const box = {};                 // viewport, in css px
let stops = [];                 // [scroll px, S]
let poses = [];                 // one camera pose per stop, home first, the end last
let ends = [];                  // where each card's bottom edge rests
let place = [];                 // x and scale of each thing
let shape = "wide", wide = true, intro = new Spring(1, 14, 7.5);
const look = { x: new Spring(0, 70, 15), y: new Spring(0, 70, 15) }, tilt = new Spring(0, 70, 15);

const cards = IDS.map(id => document.getElementById(id));
const probe = document.createElement("i");
probe.className = "probe";

// The one place that decides what kind of window this is. style.css reads it from
// data-shape, so the page and the picture always agree.
//   wide   room for the headline above eight labelled things
//   low    wider than tall, and not tall: words on one side, the desk on the other
//   phone  narrow: picture on top, words below     mid  whatever is left
const shapeOf = (w, h) => h < 560 && w >= 540 && w > h * 1.2 ? "low" : w >= 900 ? "wide" : w <= 760 ? "phone" : "mid";
function measure() {
  box.w = root.clientWidth; box.h = probe.offsetHeight; box.full = canvas.clientHeight;
  root.dataset.shape = shape = shapeOf(box.w, box.h);
  wide = shape === "wide";
  const phone = box.phone = shape === "phone", low = shape === "low", bar = 44, strip = box.strip = $(".trail").offsetHeight;
  desk.fit();
  // room for the longest thing the raven can say, so its card never changes height
  const memory = $("#memory"), said = memory.textContent;
  memory.style.minHeight = ""; memory.textContent = desk.longest;
  const tallest = memory.offsetHeight;
  memory.textContent = said; memory.style.minHeight = tallest + "px";
  const D = i => {
    const h = cards[i].firstElementChild.offsetHeight;
    return phone ? Math.round(bar + (box.h - bar - strip) * .43) : Math.max(bar + 22, Math.round((box.h - strip + bar - h) / 2));
  };
  cards.forEach((c, i) => {
    const h = c.firstElementChild.offsetHeight, d = D(i), pin = Math.round(Math.min(d, box.h - strip - h - (phone ? 0 : 16)));
    c.style.setProperty("--from", d + "px");
    c.style.setProperty("--pin", pin + "px");
    // by the time a card settles, the one before it has left the picture
    if (i) cards[i - 1].style.marginBottom = d - bar + "px";
    c.style.height = h + (d - pin) + Math.round(box.h * (phone ? .8 : .9)) + "px";
  });
  ends = cards.map(c => c.firstElementChild.offsetHeight + parseFloat(c.style.getPropertyValue("--pin")));
  ends.from = D(0);
  // scroll positions
  const y = scrollY; box.hero = $(".hero").getBoundingClientRect().bottom + y;
  const top = e => e.getBoundingClientRect().top + y;
  stops = [[0, 1]];
  cards.forEach((c, i) => {
    const t = top(c), h = c.firstElementChild.offsetHeight, pin = parseFloat(c.style.getPropertyValue("--pin")), d = parseFloat(c.style.getPropertyValue("--from"));
    stops.push([t - d, 2 * i + 2], [t + c.offsetHeight - h - pin, 2 * i + 3]);
  });
  // the last stop is as far as the page can go with the browser's own bars out of the way
  box.tall = root.scrollHeight;
  stops.push([Math.min(top(endText), box.tall - box.full), END]);

  box.said = $(".ways").getBoundingClientRect().bottom - endText.getBoundingClientRect().top;
  // on a low window the desk gets what the words leave free beside them
  const right = (...all) => Math.max(...all.map(e => e.getBoundingClientRect().right));
  box.beside = low && [right($(".intro p"), $(".hero h1"), $(".hero .cta")), right($("#end-h"), $("#dropped"), ...$(".ways").children)].map(x => Math.min(x + 12, box.w * .7));

  // the things, on one long desk
  const F = wide ? 120 : 110;
  box.F = F;
  if (wide) {
    place = [...document.querySelectorAll(".desk li")].map(li => {
      const s = li.querySelector("svg"), r = li.getBoundingClientRect(), w = parseFloat(getComputedStyle(s).width);
      box.base = li.querySelector(".label").getBoundingClientRect().top + scrollY - held;
      return { x: box.w / 2 + (r.left + r.width / 2 - box.w / 2) * grow(1), u: w / parseFloat(s.style.getPropertyValue("--w")) * grow(1) };
    });
  } else {
    let x = 0;
    place = things.map(t => { const p = { x: x + t.w / 2 + 14, u: 1 }; x += t.w + 28; return p; });
  }
  box.len = place[N - 1].x + things[N - 1].w / 2;
  front.position.z = F;
  shadow.uniforms.uFront.value = F;

  const stage = phone ? { x: 0, y: bar, w: box.w, h: D(0) - bar }
    : { x: 0, y: bar, w: box.w - cards[0].firstElementChild.offsetWidth - Math.max(20, box.w * .034) - 10, h: box.h - bar - strip };
  const mid = box.mid = wide ? box.w / 2 : box.len / 2;
  place.forEach(p => { p.far = mid + (p.x - mid) * SPREAD; });
  poses = [null, ...things.map((t, i) => stand(t, place[i], i === TIN && !phone ? { ...stage, w: box.w - cards[i].firstElementChild.offsetWidth - Math.max(20, box.w * .034) - 10 } : stage)), null];
  const d2 = Math.min(devicePixelRatio || 1, 2), cap = Math.sqrt((phone ? 1.6e6 : 4.2e6) / (box.w * box.full));
  const ratio = Math.min(d2, Math.max(1, cap)) * slack;
  if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio);
  gl.setSize(box.w, box.full, false);
  shared.uScreen.value.set(canvas.width, canvas.height);
}
let slack = 1;                  // drops if this device cannot keep up

// A camera in front of one thing, with the thing in the middle of `r`.
const SPREAD = 1.42;            // up close, the neighbours stand back a bit
const LEAN = [.32, .34, .3, .18, .3, .34, .36, .34], HIGH = [.2, .2, .34, .36, .16, .16, .2, .26];
function stand(t, p, r) {
  const i = things.indexOf(t), h = (t.tall || t.fh) * p.u, w = Math.max(t.w, t.fh * .8) * p.u, size = Math.max(h, w), d = size * 3.1;
  const c = [p.far, h * .47, 0], a = LEAN[i], b = HIGH[i];
  const f = d * Math.min(r.h * .82 / h, r.w * .84 / w);
  return { eye: [c[0] + Math.sin(a) * Math.cos(b) * d, c[1] + Math.sin(b) * d, Math.cos(a) * Math.cos(b) * d], to: c, f, px: r.x + r.w / 2, py: r.y + r.h / 2 };
}
// The whole desk. Wide: exactly over the drawings, which is why the change does not show.
function whole(last) {
  if (wide) {
    const q = last ? 1 : clamp(intro.x, .05, 1.2), D = box.w * 1.05 / q, side = last ? box.w * .3 : 0;
    const base = last ? Math.min(box.base, box.h - box.strip - 26) : box.base;
    const x = box.w / 2 + side + look.x.x * box.w * .5, y = (last ? box.h * .52 : box.h * .34) * q + look.y.x * 260;
    return { eye: [x, y, box.F + D], to: [x, y, 0], f: D, px: x - side * box.F / (D + box.F), py: base - y, near: Math.max(20, D - 1500) };
  }
  // Otherwise: from one end, looking down its length.
  const low = shape === "low", r = low
    ? { x: box.beside[+last], w: box.w - 14 - box.beside[+last], y: 58, b: box.h - 14 }
    : { x: 14, w: box.w - 28, y: last ? box.said + 12 : box.hero + 10, b: box.h - box.strip - 12 };
  r.y = Math.min(r.y, r.b - 76);
  const flat = span(r.w / (r.b - r.y), 1, 4.4);      // the shorter the space, the more from the front
  const s = last && !low ? 1 : -1, mid = box.len / 2, a = s * (mix(1, .34, flat) - .35 * look.x.x * s), D = 1500;
  const eye = [mid + Math.sin(a) * D, mix(760, 420, flat), Math.cos(a) * D], to = [mid + s * 130, 60, 0];
  return fit({ eye, to }, r);
}
const tmp = new Vector3();
function fit(p, r) {
  camera.position.set(...p.eye); camera.lookAt(...p.to); camera.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  things.forEach((t, i) => {
    for (const x of [-.46, .46]) for (const y of [0, .94]) {
      tmp.set(place[i].x + x * t.w, y * t.h, 0).applyMatrix4(camera.matrixWorldInverse);
      const X = tmp.x / -tmp.z, Y = tmp.y / -tmp.z;
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
  });
  const f = Math.min(r.w / (x1 - x0), (r.b - r.y) / (y1 - y0));
  return { ...p, f, px: r.x + r.w / 2 - f * (x0 + x1) / 2, py: r.b + f * y0 };
}

const at = px => {
  if (px > 0 && px >= box.tall - innerHeight - 1) return END;      // as far as it goes is the end, whatever the sums say
  for (let i = 1; i < stops.length; i++) if (px <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], span(px, stops[i - 1][0], stops[i][0]));
  return END;
};
const pxOf = s => {
  if (s <= 1) return 0;
  for (let i = 1; i < stops.length; i++) if (s <= stops[i][1]) return mix(stops[i - 1][0], stops[i][0], (s - stops[i - 1][1]) / (stops[i][1] - stops[i - 1][1]));
  return stops[stops.length - 1][0];
};
const stopAt = s => clamp(Math.round((s - .5) / 2), 0, N + 1);

/* ---------- where the camera wants to be ---------- */

let S = 1, aim = 1, held = 0, blink = 0, lastY = 0;
const from = new Vector3(), v = new Vector3();
const gaze = { x: new Spring(0, 90, 15), y: new Spring(0, 90, 15) };
const sunset = new Spring(0, 26, 8), web = new Spring(0, 30, 7);

// The things stand a little behind the desk's edge; this makes up for the distance.
const grow = q => 1 + box.F * q / (box.w * 1.05);
const pick = i => i <= 0 ? whole(false) : i > N ? whole(true) : poses[i];

// Everything about the view at one place on the walk, as a list of numbers: eye,
// looking at, log of the focal length, where the middle goes, near plane, how far
// the things stand apart, and whether the desk runs on to the left and right.
const Y = 1, Z = 2, FOCUS = 6, PY = 8, APART = 10, LEFT = 11, RIGHT = 12;
function view(s) {
  const k = Math.floor((s - 1) / 2), t = ease(s - 1 - 2 * k), rest = s - 2 * k - 2;   // on the way from k to k + 1
  const A = pick(k), B = pick(Math.min(k + 1, N + 1));
  const w = rest >= 0 ? 1 : t, m = i => mix(A.eye[i], B.eye[i], w), n = i => mix(A.to[i], B.to[i], w);
  const between = k >= 1 && k < N ? Math.sin(w * Math.PI) : 0, lift = (B.eye[2] + A.eye[2]) / 2;
  let py = mix(A.py, B.py, w);
  if (box.phone && k >= 1 && k < N && w < 1) {     // on a phone the picture rides up in the gap between two cards
    const go = s - 1 - 2 * k, len = stops[2 * k + 1][0] - stops[2 * k][0];
    const lo = Math.max(44, ends[k - 1] - go * len), hi = Math.min(box.h - 56, ends.from + (1 - go) * len);
    py = mix(py, Math.max(lo, (lo + hi) / 2), ease(span(go, 0, .2)));
  }
  const far = ease(span(s, N, N + 2));
  return [
    m(0), m(1) + between * lift * .16, m(2) + between * lift * .42, n(0), n(1), n(2),
    mix(Math.log(A.f), Math.log(B.f), w) + (box.phone ? Math.log(1 + between * .25) : 0),
    mix(A.px, B.px, w), py, mix(A.near || 60, B.near || 60, w),
    ease(span(s, 1, 1.9)) * (1 - ease(span(s, END - .9, END))),
    shape === "low" ? 1 : 1 - far, shape === "low" ? far * (1 - ease(span(s, END - 1, END))) : far
  ];
}

/* ---------- where the camera is ---------- */

// Leaves with the speed it had, arrives with none.
const glide = (a, speed, b, t) => a * (1 + t * t * (2 * t - 3)) + speed * t * (1 - t) * (1 - t) + b * t * t * (3 - 2 * t);
const swell = t => 16 * t * t * (1 - t) * (1 - t);        // up and back down, gently at both ends

let cam = null, pace = null;    // the view on screen, and how fast it is changing
let lag = null, seat = 1;       // how far it still is from where the scroll wants it, and that place
// From here on the camera belongs to the scroll again, with the place and speed it has now.
function handOver() {
  const to = view(seat = aim);
  lag = { x: cam.map((x, i) => x - to[i]), v: pace };
}
function film(dt) {
  let c;
  if (trip) {
    const to = view(trip.s), u = trip.u, up = swell(u) * trip.lift, near = Math.min(1, trip.lift) * swell(u);
    c = to.map((x, i) => glide(trip.cam[i], trip.pace[i] * trip.T, x, u));
    c[Y] += up * .16; c[Z] += up * .42;
    if (box.phone) { c[PY] += box.h * .17 * near; c[FOCUS] += Math.log(1 + .25 * near); }   // no words for now: the picture gets the middle
  } else {
    c = view(aim);
    if (seat !== aim) {
      const was = view(seat);
      lag ||= { x: c.map(() => 0), v: c.map(() => 0) };
      lag.x = lag.x.map((x, i) => x + was[i] - c[i]);
      seat = aim;
    }
    if (lag) {                  // a heavy camera on a good arm: close by it keeps up, far off it takes a moment
      const off = Math.hypot(lag.x[0], lag.x[Y], lag.x[Z]) / c[Z], k = mix(14, 4.5, ease((off - .12) / .7)), e = Math.exp(-k * dt);
      let left = 0;
      lag = { x: lag.x.slice(), v: lag.v.slice() };
      for (let i = 0; i < c.length; i++) {
        const q = lag.v[i] + k * lag.x[i], x = lag.x[i] + q * dt;
        lag.x[i] = x * e; lag.v[i] = (q - k * x) * e;
        left = Math.max(left, Math.abs(lag.x[i]), Math.abs(lag.v[i]) * .1);
      }
      if (left < .002) lag = null; else c = c.map((x, i) => x + lag.x[i]);
    }
  }
  pace = lag && !trip ? lag.v : cam && dt ? c.map((x, i) => (x - cam[i]) / dt) : c.map(() => 0);
  cam = c;
}

/* ---------- one picture ---------- */

// How far each thing's scene has come: 0 before you get there, 1 when you arrive,
// 2 when it has played. It follows the scroll, but never faster than looks right.
let acts = [];
const PACE = [1.7, 1, 2.4, 2.6, 2.6, 2, 2, 1.7], NEAR = 1;
function advance(dt) {
  let busy = false;
  things.forEach((t, i) => {
    const now = acts[i];
    let goal = clamp((trip ? trip.s : S) - (2 * i + 1), 0, 2);
    if (trip && trip.k === i + 1 && now < 1) goal = trip.u < .35 ? now : Math.min(goal, 1);
    // on a flight that only passes by, the golem need not fall apart to wake up
    if (trip && i === GOLEM && trip.k !== i + 1 && Math.abs(goal - now) > 1.98) { acts[i] = goal; return; }
    const d = goal - now, step = Math.max(1 / (now < 1 || goal < 1 && now <= 1 ? NEAR : PACE[i]), Math.abs(d) / 1.6) * dt;
    acts[i] = Math.abs(d) <= step || !dt ? goal : now + Math.sign(d) * step;
    if (acts[i] !== goal) busy = true;
  });
  return busy;
}

// Puts everything where the scroll says it should end up, without moving there.
function still() {
  S = seat = aim; lag = cam = null;
  acts = things.map((t, i) => clamp(S - (2 * i + 1), 0, 2));
  Object.assign(wings, roost(S), { state: "perched", open: 0, turn: 0 });
  things[ISLAND].reset();
}

function pose(dt) {
  film(dt);
  const apart = clamp(cam[APART]), squeeze = wide ? mix(grow(clamp(intro.x, .05, 1.2)) / grow(1), 1, apart) : 1;
  let busy = false;
  things.forEach((t, i) => {
    const p = place[i], u = p.u * squeeze, hop = t.hop.x;
    t.turn.position.set(box.mid + (mix(p.x, p.far, apart) - box.mid) * squeeze, Math.max(0, hop) * 16, 0);
    t.turn.scale.set(u * (1 - hop * .03), u * (1 + hop * .05), u * (1 - hop * .03));
    t.turn.rotation.y = t.yaw.x;
    if (t.set(clamp(acts[i] - 1), clamp(acts[i]), { front: box.F / u, drop: web.x, dt })) busy = true;
  });
  // seen from one end the desk is finite; seen from the front it fills the wall
  const half = wide ? 2600 : mix(box.len / 2 + 46, box.len / 2 * SPREAD + 240, apart), more = wide ? 0 : 5e3;
  const a = half + more * cam[LEFT], b = half + more * cam[RIGHT];
  front.position.x = box.mid - a; front.scale.x = a + b;
  things[ISLAND].sun.position.y = 182 - 118 * sunset.x;
  scene.updateMatrixWorld();
  if (fly(dt)) busy = true;

  camera.position.set(cam[0], cam[1] + tilt.x * cam[2] * .5, cam[2]);
  camera.lookAt(cam[3], cam[4], cam[5]);
  const f = Math.exp(cam[FOCUS]), px = cam[7], py = cam[PY], near = cam[9], far = near + 9000;
  camera.projectionMatrix.makePerspective(-px / f * near, (box.w - px) / f * near, py / f * near, (py - box.full) / f * near, near, far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  return busy;
}

/* ---------- the raven ---------- */

// It is at home on its books, then one stop ahead of you all the way along. The
// scroll only says which perch is next. The flight is its own: it takes the time
// it takes, always goes beak first, and can change its mind in mid-air.
const AWAY = Math.PI - .5, GUEST = .33, LAP = 2.3;
const perchOf = (i, out) => { const [o, x, y, z] = things[i].perch; return o.localToWorld(out.set(x, y, z)); };
function roost(s) {
  const home = RAVEN + 1, k = Math.floor((s - 1) / 2), next = s - 1 - 2 * k > .42;
  if (k < home || k === home && !next) return { on: RAVEN, lap: s > 2 * home + .4 };
  return k === N && next ? { on: RAVEN, lap: true } : { on: next ? k : k - 1, lap: true };
}
const wings = { on: RAVEN, lap: false, state: "perched", t: 0, T: 1, p: new Vector3(), v: new Vector3(), a: new Vector3(), av: new Vector3(), yaw: 0, turn: 0, open: 0, flap: 0, size: 1, size0: 1, round: false, up: 0, out: 0 };
const nearest = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const course = (x, z) => Math.atan2(z, -x);                // the yaw that points the beak along (x, z)

function fly(dt) {
  const w = wings, goal = roost(trip ? trip.s : aim), big = place[RAVEN].u;
  const sizeOn = i => things[i].turn.scale.x / place[i].u * big * (i === RAVEN ? 1 : GUEST);
  const restYaw = i => things[i].yaw.x + (i === RAVEN ? 0 : AWAY);
  let crouch = 0, hop = 0, climb = 0, target = w.yaw, quick = 11;
  w.t += dt;

  if (w.state === "perched" || w.state === "landed") {
    if (goal.on !== w.on) { w.state = "ready"; w.t = 0; w.round = false; }
    else if (goal.lap !== w.lap) {
      w.lap = goal.lap;
      if (!trip && w.on === RAVEN) { w.state = "ready"; w.t = 0; w.round = true; }   // once round the desk lamp that is not there
    }
  }
  if (w.state === "ready") {
    if (goal.on !== w.on) w.round = false;
    if (!w.round && goal.on === w.on) { w.state = "landed"; w.t = 0; }
    else {
      perchOf(goal.on, from); perchOf(w.on, w.p);
      if (!w.round) target = course(from.x - w.p.x, from.z - w.p.z); else target = restYaw(RAVEN);
      w.size = sizeOn(w.on); w.v.set(0, 0, 0);
      const T = w.round ? .22 : .3;
      crouch = Math.sin(clamp(w.t / T) * Math.PI);
      if (w.t >= T) { w.flap = 0; setOff(goal.on, big, dt); if (w.round) w.T = LAP; }
    }
  } else if (w.state === "air" && goal.on !== w.on && (trip || w.t > .3)) setOff(goal.on, big, dt);

  if (w.state === "air") {
    const t = clamp(w.t / w.T);
    v.copy(w.p);
    perchOf(w.on, from);
    if (w.round) {
      const e = ease(t), th = e * 2 * Math.PI, s = Math.sin(t * Math.PI);
      w.p.set(from.x - Math.sin(th) * 92 * big, from.y + s * s * 62 * big, from.z + (Math.cos(th) - 1) * 120 * big);
      w.size = sizeOn(RAVEN) * (1 - .28 * s * s);
    } else {
      const g = c => glide(w.a[c], w.av[c] * w.T, from[c], t);
      w.p.set(g("x"), g("y") + swell(t) * w.up, g("z") + swell(t) * w.out);
      w.size = mix(w.size0, sizeOn(w.on), ease(t));
    }
    if (dt) {
      v.subVectors(w.p, v);
      const flat = Math.hypot(v.x, v.z);
      if (flat > dt * 12 * big && t < .96) target = course(v.x, v.z);
      climb = clamp(v.y / (flat + Math.abs(v.y) + .001), -1, 1);
      w.v.copy(v).divideScalar(dt);
      quick = 16;
    }
    const open = t > .84 ? 1 - span(t, .84, .99) : 1;
    w.open += clamp(open - w.open, -dt * 8, dt * 8);
    w.flap += dt * (3 + 1.6 * climb + 1.4 * (1 - span(t, 0, .25)));
    crouch = .5 * span(t, .9, 1);
    if (t >= 1) { w.state = "landed"; w.t = 0; w.v.set(0, 0, 0); w.lap = goal.lap; w.round = false; }
  }
  let busy = w.state !== "perched";
  if (w.state === "landed") {
    // it lands the way it came, then shuffles round to where it likes to look
    perchOf(w.on, w.p); w.size = sizeOn(w.on);
    target = restYaw(w.on);
    crouch = .5 * (1 - span(w.t, 0, .3));
    hop = Math.min(1, Math.abs(nearest(target - w.yaw))) * Math.abs(Math.sin(w.t * 11)) * 7;
    w.open = Math.max(0, w.open - dt * 9);
    if (w.t > .3 && Math.abs(nearest(target - w.yaw)) < .004 && !w.open) w.state = "perched";
  }
  if (w.state === "perched") {
    perchOf(w.on, w.p); w.size = sizeOn(w.on);
    w.yaw = restYaw(w.on); w.open = w.turn = crouch = hop = 0;
  } else if (dt) {
    const d = nearest(target - w.yaw), step = clamp(d * (1 - Math.exp(-dt * quick)), -14 * dt, 14 * dt);
    w.yaw += step;
    w.turn += (clamp(step / dt * .12, -.5, .5) * w.open - w.turn) * (1 - Math.exp(-dt * 9));
  }
  bird.root.position.copy(w.p);
  bird.root.position.y += hop * w.size;
  bird.root.scale.setScalar(w.size);
  bird.pose({ open: w.open, flap: w.flap, yaw: w.yaw, crouch, climb, bank: w.turn, look: gaze.x.x * (1 - w.open), nod: gaze.y.x * (1 - w.open), blink });
  return busy;
}
// A new flight, from wherever it is and however fast it is going.
function setOff(to, big, dt) {
  const w = wings, turning = w.state === "air";
  perchOf(to, from);
  const d = Math.hypot(from.x - w.p.x, from.z - w.p.z), back = turning && (from.x - w.p.x) * w.v.x < 0;
  w.a.copy(w.p); w.av.copy(w.v); w.size0 = w.size;
  w.on = to; w.t = turning ? dt : 0; w.state = "air";
  w.T = clamp(.95 + d / big / 1500, 1, 2.6);
  if (trip) w.T = Math.max(w.T, (trip.T - trip.t) * .8);
  w.up = Math.min(big * 45 + d * .13, big * 120); w.out = Math.min(big * (back ? 150 : 40) + d * .13, big * 230);
  if (turning) { w.round = false; w.up *= .6; }
}

/* ---------- keeping time ---------- */

let running = false, last = 0, slow = 0, quick = 0;
const springs = () => [intro, look.x, look.y, tilt, gaze.x, gaze.y, sunset, web, ...things.flatMap(t => [t.yaw, t.hop])];

function wake() {
  if (running || !live || document.hidden) return;
  running = true; last = 0;
  requestAnimationFrame(frame);
}
function frame(now) {
  if (!live || document.hidden) { running = false; return; }
  const gap = last ? now - last : 16, dt = clamp(gap / 1000, .001, .05);
  last = now;
  if (resized()) relayout();
  followFocus();
  travel(dt);
  // follow the scroll: softly for the scene, never on the page
  aim = at(lastY = scrollY);
  const d = aim - S;
  S = Math.abs(d) < .0006 ? aim : S + d * (1 - Math.exp(-dt * 8.5));
  let busy = S !== aim || !!trip || !!lag;
  const k = current();
  things.forEach((t, i) => { if (t.yaw.to && !drag && Math.abs(S - (2 * i + 2.5)) > .8) t.yaw.to = 0; });
  if (S > 1.4 && !drag) { look.x.to = look.y.to = 0; }
  if (k !== ISLAND + 1) sunset.to = 0;
  if (k !== FOLDER + 1) web.to = 0;
  if (tilt.to && !drag && Math.abs(S - 2 * k - .5) > .7) tilt.to = 0;
  for (const s of springs()) if (s.step(dt)) busy = true;
  if (pouring(dt)) busy = true;
  if (advance(dt)) busy = true;
  if (pose(dt)) busy = true;
  gl.render(scene, camera);
  page(k);
  // a device that cannot keep up gets fewer pixels, not fewer frames
  if (busy && gap < 200) { gap > 30 ? slow++ : quick++; if (slow > 40 && slow > quick && slack > .55) { slack *= .8; slow = quick = 0; measure(); } if (quick > 300) slow = quick = 0; }
  if (busy) requestAnimationFrame(frame); else running = false;
}
// a blink is two frames, one shut and one open
setInterval(() => { if (live && !running && !document.hidden) { blink = 1; wake(); setTimeout(() => { blink = 0; wake(); }, 130); } }, 5200);

/* ---------- the parts of the page that follow ---------- */

const links = [...document.querySelectorAll(".trail a")], marker = $(".trail i"), deskList = $(".desk"), endText = $("#end");
let shown = -1, played = {};
// The stop you are at. On a journey: the one you left, then the one you are going to.
const current = () => !trip || !trip.lift ? stopAt(S) : trip.u < .5 ? trip.left : trip.k;
function page(k) {
  const fade = clamp(1 - scrollY / (box.h * .2));
  if (wide) {
    held = Math.min(scrollY, box.h * .4);
    deskList.style.transform = held ? `translateY(${held}px)` : "";
    deskList.style.opacity = fade;
    deskList.style.pointerEvents = fade < .5 ? "none" : "";
  } else { held = 0; deskList.style.cssText = ""; }
  const said = span(S, END - .2, END - .04);       // not on top of things still going past
  endText.style.opacity = said;
  endText.style.pointerEvents = said < .5 ? "none" : "";
  // a low window has no room for the icons beside its first and last words
  root.classList.toggle("walking", shape === "low" ? fade < .5 && said < .5 : fade < .5 || shape === "phone" || shape === "mid");
  marker.style.transform = `translateX(${clamp((S - 2.5) / 2, -.5, N - .5) * 100}%)`;
  marker.style.opacity = S < 1.6 || S > END - .4 ? 0 : 1;
  if (k !== shown) {
    shown = k;
    links.forEach((a, i) => i + 1 === k ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
  }
  things.forEach((t, i) => {
    const on = acts[i] > 1 + (i === GOLEM ? .83 : .5);
    if (played[i] === on) return;
    played[i] = on;
    const b = document.querySelector(`[data-play="${IDS[i]}"]`);
    if (b) b.textContent = on ? b.dataset.back : b.dataset.go;
    if (i === GOLEM) desk.golem(on);
  });
}

let idle, stale = false;
function settled() {
  if (trip) return;
  if (stale) relayout();
  const s = at(scrollY), k = stopAt(s), id = k >= 1 && k <= N ? IDS[k - 1] : "";
  if (id && s > 2 * k - .15 && s < 2 * k + 1.15) desk.remember(id);
  const url = id ? "#" + id : location.pathname + location.search;
  if ((id ? location.hash !== url : location.hash) || !history.state || history.state.s !== s) history.replaceState({ s }, "", url);
}
function onScroll() {
  if (!live) return;
  clearTimeout(idle); idle = setTimeout(settled, 160);
  wake();
}

/* ---------- journeys ---------- */

// Every way of getting anywhere without scrolling there yourself ends here. The
// page really scrolls, at a pace set by what there is to see; the camera takes
// the straight way over. Touch anything and it is yours again.
let trip = null;
const start = k => k <= 0 ? 1 : k > N ? END : 2 * k;
const stopOf = id => id === "end" ? N + 1 : IDS.indexOf(id) + 1;
// how many stops along: a scene played at a stop does not count as distance
const along = s => { const k = Math.floor(s / 2); return s <= 1 ? 0 : k + clamp(s - 2 * k - 1); };
const section = k => k < 1 ? $(".room-main") : k > N ? endText : cards[k - 1];
const HOP = 2.3, LONGEST = 3.8;

function go(s, y = scrollY) {
  const here = at(y), k = stopAt(s), left = trip ? current() : stopAt(here);
  const n = Math.abs(along(s) - along(here)), scenes = n < .02 && !(trip && trip.lift);
  const T = scenes ? Math.max(.7, PACE[clamp(k - 1, 0, N - 1)] * Math.min(1, Math.abs(s - here)))
    : n < 1 ? mix(1.1, HOP, n) : Math.min(LONGEST, HOP + .25 * (n - 1));
  if (Math.abs(pxOf(s) - y) < 2 && !trip) return;
  if (!cam) film(0);
  const deep = (view(s)[Z] + cam[Z]) / 2;
  trip = {
    s, k, left, T, t: 0, u: 0, y, vy: trip && trip.v || 0, now: y, seen: null, born: performance.now(),
    cam, pace: pace.map(x => x), lift: scenes ? 0 : deep * Math.min(1, n) * (1 + .16 * Math.max(0, n - 1))
  };
  document.querySelectorAll(".near").forEach(e => e.classList.remove("near"));
  lag = null;
  root.classList.toggle("flying", !scenes);
  clearTimeout(idle);
  wake();
}
function travel(dt) {
  if (!trip) return;
  const j = trip;
  if (j.seen !== null && Math.abs(scrollY - j.seen) > 1.5) return halt();     // somebody else moved the page
  j.t += dt; j.u = clamp(j.t / j.T);
  const y1 = pxOf(j.s), y = glide(j.y, j.vy * j.T, y1, j.u);
  j.v = (y - j.now) / dt; j.now = y;
  scrollTo({ top: j.u < 1 ? y : Math.ceil(y1), behavior: "instant" });
  j.seen = scrollY;
  if (Math.abs(y1 - y) < box.h * .3) section(j.k).classList.add("near");
  if (j.u === 1) { land(); settled(); }
}
function land() {
  section(trip.k).classList.remove("near");
  trip = null;
  root.classList.remove("flying");
  aim = at(scrollY);
  if (cam) handOver();
}
function halt() {
  if (!trip) return;
  land();
  clearTimeout(idle); idle = setTimeout(settled, 160);
  wake();
}
// the second click of a double click is not a change of mind
let press = { x: -99, y: -99 };
const echo = e => performance.now() - trip.born < 450 && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 12;

function goStop(k) {
  go(start(k));
  (k >= 1 && k <= N ? cards[k - 1] : k > N ? endText : $(".name")).focus({ preventScroll: true });
}
function play(i) {
  const back = trip && !trip.lift ? trip.s > 2 * i + 2.5 : played[i];
  go(back ? 2 * i + 2 : 2 * i + 3);
}
function goDropped() {
  const id = desk.dropped()[0];
  if (id) goStop(IDS.indexOf(id) + 1); else things[RAVEN].hop.v = 9;
  wake();
}
function onHistory(e) {
  if (!live) return;
  const s = e.state && e.state.s || start(stopOf(location.hash.slice(1)));
  if (Math.abs(scrollY - lastY) > 1) scrollTo({ top: lastY, behavior: "instant" });
  go(s, lastY);
}
// Tab can lead to something further along. The browser leaps to it; we take it back and walk.
let tabbed = null;
function onFocus(e) {
  if (!live) return;
  const c = e.target.closest(".win, .close, .hero, .desk");
  if (!c) return;
  const k = c === endText ? N + 1 : stopOf(c.id || "");
  if (k > N) { if ((trip ? trip.s : at(scrollY)) < END - .02) go(END, lastY); }
  else if (!trip || trip.k !== k) { if (performance.now() - tabKey < 200) { tabbed = { k, y: lastY, until: performance.now() + 150 }; wake(); } }
}
let tabKey = -1e9;
function followFocus() {
  if (!tabbed) return;
  const { k, y, until } = tabbed, now = scrollY;
  if (Math.abs(now - y) > 4) {
    tabbed = null;
    const s = k ? clamp(at(now), 2 * k, 2 * k + 1) : 1;
    scrollTo({ top: y, behavior: "instant" });
    go(s, y);
  } else if (performance.now() > until) tabbed = null;
}

/* ---------- hands ---------- */

const ray = new Raycaster(), m2 = new Vector2();
function hit(x, y) {
  m2.set(x / box.w * 2 - 1, 1 - y / box.full * 2);
  ray.setFromCamera(m2, camera);
  const h = ray.intersectObjects(scene.children, true)[0];
  if (!h) return null;
  let o = h.object;
  if (o.userData.raven) return { raven: true };
  const stop = o.userData.stop;
  return stop === undefined ? null : { stop, sun: stop === ISLAND && o.parent === things[ISLAND].sun };
}
let drag = null, ate = 0;
const CONTROL = "a, button";
const SKIP = "button, textarea, input, .card, .bar, .trail, .hero h1 span, .hero p:not(.hint), .hero a, .close a, .close button, .close h2, .close p";
function down(e) {
  if (!live || e.button || !e.isPrimary) return;
  if (trip && echo(e)) return;                     // the second half of a double click
  press = { x: e.clientX, y: e.clientY };
  if (!e.target.closest(CONTROL)) halt();
  if (e.target.closest(SKIP)) return;
  const k = stopAt(S);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, k, yaw: k >= 1 && k <= N ? things[k - 1].yaw.x : 0, look: look.x.x, up: look.y.x, tilt: tilt.x, mouse: e.pointerType === "mouse" };
}
function move(e) {
  if (!live) return;
  if (e.pointerType !== "touch" && box.w) {
    const b = bird.root.position.clone().project(camera), bx = (b.x + 1) / 2 * box.w, by = (1 - b.y) / 2 * box.full;
    const flip = Math.cos(bird.root.rotation.y);
    gaze.x.to = clamp((e.clientX - bx) / 420 * flip, -.35, 1.1);
    gaze.y.to = clamp((e.clientY - by) / 900, -.3, .3) * -.8;
    wake();
  }
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.far = Math.max(drag.far, Math.hypot(dx, dy));
  if (drag.far < 7) return;
  if (!drag.on) { drag.on = true; root.classList.add("held"); getSelection().removeAllRanges(); }
  if (drag.k >= 1 && drag.k <= N) {
    const s = things[drag.k - 1].yaw;
    s.to = drag.yaw + dx * .0105;
    if (drag.mouse) tilt.to = clamp(drag.tilt + dy * .0016, -.12, .5);
  } else {
    look.x.to = clamp(drag.look - dx / box.w * 1.5, -1, 1);
    if (drag.mouse) look.y.to = clamp(drag.up + dy / box.h * 1.4, -.8, 1);
  }
  wake();
}
function up(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null; root.classList.remove("held");
  if (e.type === "pointercancel") return;
  if (d.on) {
    ate = performance.now();
    if (d.k >= 1 && d.k <= N) {                    // let go near a half turn and it settles there
      const s = things[d.k - 1].yaw, turn = s.to + s.v * .12, near = Math.round(turn / Math.PI) * Math.PI;
      s.to = Math.abs(turn - near) < .5 ? near : turn;
    }
    wake(); return;
  }
  if (e.target.closest("a")) return;               // links look after themselves
  tap(e.clientX, e.clientY);
}
function tap(x, y) {
  const h = hit(x, y), k = stopAt(S);
  if (!h) return;
  if (h.raven) { if (k === 0) goStop(RAVEN + 1); else goDropped(); return; }
  if (h.stop + 1 !== k) return goStop(h.stop + 1);
  const t = things[h.stop];
  t.hop.v = 11;
  if (h.sun) { sunset.to = sunset.to ? 0 : 1; t.hop.v = 0; }
  if (h.stop === FOLDER) web.to = web.to ? 0 : 1;
  wake();
}
// On the whole desk the labels are links. If you have looked round, what you see is what you get.
function onLink(e) {
  if (!live) return;
  if (performance.now() - ate < 60) { e.preventDefault(); return; }
  if (!e.detail || Math.abs(look.x.x) < .08) return;
  const h = hit(e.clientX, e.clientY);
  if (h && !h.raven && "#" + IDS[h.stop] !== e.currentTarget.getAttribute("href")) { e.preventDefault(); goStop(h.stop + 1); }
}
function key(e) {
  if (!live) return;
  if (e.key === "Tab") { tabKey = performance.now(); return; }
  const typing = e.target.closest("textarea, input"), chord = e.metaKey || e.ctrlKey || e.altKey || e.shiftKey;
  const d = !typing && !chord && { ArrowRight: 1, ArrowLeft: -1 }[e.key], s = trip ? trip.s : at(scrollY), k = stopAt(s);
  const press = e.key === "Enter" || e.key === " ";
  if (!d && e.key !== "Escape" && !["Shift", "Control", "Alt", "Meta"].includes(e.key) && !(press && e.target.closest(CONTROL))) halt();
  if (e.defaultPrevented || typing || chord) return;
  if (d) { e.preventDefault(); if (!e.repeat || !trip) goStop(clamp(k + d, 0, N + 1)); }
  else if (e.key === "Escape" && s > 1) {
    e.preventDefault(); go(1);
    const back = wide && document.querySelector(`.thing[href="#${IDS[clamp(k - 1, 0, N - 1)]}"]`);
    (back || $(".name")).focus({ preventScroll: true });
  }
}

/* ---------- paint ---------- */

const rgb = c => [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16) / 255);
const put = (u, colours) => u.value.forEach((c, i) => c.set(...(typeof colours[i] === "string" ? rgb(colours[i]) : colours[i].toArray())));
let paint = null;
function wear(colours) {
  if (!live) { put(shared.uOld, colours); put(shared.uNew, colours); return; }
  if (paint && paint.back) put(shared.uNew, shared.uOld.value); else put(shared.uOld, shared.uNew.value);
  put(shared.uNew, colours);
  paint = { t: 0 }; things[TIN].hop.v = 8;
  shared.uPour.value = 0; wallMesh.visible = true;
  wake();
}
// A theme that fails its check gets as far as a few drips, then goes back up.
function refuse(colours) {
  things[TIN].hop.v = -9; wake();
  if (!live || !colours) return;
  if (!(paint && paint.back)) put(shared.uOld, shared.uNew.value);
  put(shared.uNew, colours);
  paint = { t: 0, back: true };
  shared.uPour.value = 0; wallMesh.visible = true;
}
function pouring(dt) {
  if (!paint) return false;
  paint.t += dt;
  if (paint.back) {
    shared.uPour.value = .2 * Math.sin(clamp(paint.t / 1.1) * Math.PI);
    if (paint.t < 1.1) return true;
    put(shared.uNew, shared.uOld.value);
  } else {
    const t = paint.t / 1.15;
    shared.uPour.value = 1.12 * t * (.45 + .55 * t);
    if (t < 1) return true;
    put(shared.uOld, shared.uNew.value);
  }
  paint = null; shared.uPour.value = 9; wallMesh.visible = false;
  return true;
}

/* ---------- arriving, leaving, changing size ---------- */

let sizeW = 0, sizeH = 0;
// The place on the walk is kept, whatever happens to the pixels. If a link was
// still taking you somewhere, you arrive.
function relayout() {
  stale = false;
  const s = trip ? trip.s : aim, fresh = resized();
  if (trip) land();
  measure();
  scrollTo({ top: Math.ceil(pxOf(s)), behavior: "instant" });
  sizeW = innerWidth; sizeH = box.h;
  aim = at(lastY = scrollY);
  if (fresh) still();                              // a new window is a new picture, not a movement
  wake();
}
// a phone's address bar sliding away is not a new layout
const resized = () => innerWidth !== sizeW || probe.offsetHeight !== sizeH || canvas.clientHeight !== box.full;
function onResize() { if (live && resized()) relayout(); }

function enter() {
  if (live || lost) return;
  const kept = history.state && history.state.s, hash = location.hash.slice(1), y = scrollY;
  let s = kept || (IDS.includes(hash) ? 2 * IDS.indexOf(hash) + 2 : 1);
  if (s === 1 && y > 60) {                          // already reading: carry on from the nearest thing
    let best = 1e9;
    document.querySelectorAll(".thing").forEach((a, i) => { const r = a.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - innerHeight / 2); if (d < best) { best = d; s = 2 * i + 2; } });
  }
  document.body.prepend(probe);
  $(".room").prepend(canvas);
  root.classList.add("deep");
  live = true; held = 0; deskList.style.cssText = "";
  scrollTo({ top: 0, behavior: "instant" });
  measure();
  intro.x = s === 1 && wide ? .05 : 1; intro.to = 1; intro.v = 0;
  scrollTo({ top: pxOf(s), behavior: "instant" });
  aim = at(lastY = scrollY);
  sizeW = innerWidth; sizeH = box.h;
  shown = -1; played = {};
  history.scrollRestoration = "manual";
  still(); pose(0); gl.render(scene, camera); page(stopAt(S));
  settled(); wake();
}
function leave() {
  if (!live) return;
  if (trip) land();
  live = false; drag = tabbed = null;
  clearTimeout(idle);
  history.scrollRestoration = "auto";
  if (paint) { if (paint.back) put(shared.uNew, shared.uOld.value); put(shared.uOld, shared.uNew.value); paint = null; shared.uPour.value = 9; wallMesh.visible = false; }
  root.classList.remove("deep", "walking", "held", "flying");
  delete root.dataset.shape;
  deskList.style.cssText = "";
  cards.forEach(c => { c.style.height = c.style.marginBottom = ""; });
  $("#memory").style.minHeight = endText.style.cssText = "";
  canvas.remove(); probe.remove();
  scrollTo({ top: 0, behavior: "instant" });
  history.replaceState(null, "", location.pathname + location.search);
}
function here() { const k = stopAt(at(scrollY)); return k >= 1 && k <= N ? IDS[k - 1] : ""; }

build().then(() => {
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onResize);
  addEventListener("keydown", key);
  addEventListener("focusin", onFocus);
  addEventListener("popstate", onHistory);
  addEventListener("wheel", halt, { passive: true });
  addEventListener("touchmove", halt, { passive: true });
  addEventListener("touchstart", e => { if (trip && !e.target.closest(CONTROL) && !echo(e.touches[0])) halt(); }, { passive: true });
  // a reload is the browser's to restore; anything within the page is ours
  addEventListener("pagehide", () => { history.scrollRestoration = "auto"; });
  addEventListener("pageshow", () => { if (live) history.scrollRestoration = "manual"; });
  addEventListener("pointerdown", down);
  addEventListener("pointermove", move, { passive: true });
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);
  addEventListener("dragstart", e => { if (live && e.target.closest(".thing")) e.preventDefault(); });
  document.addEventListener("visibilitychange", wake);
  document.querySelectorAll(".thing").forEach((a, i) => {
    a.addEventListener("click", onLink);
    for (const t of ["pointerenter", "focus"]) a.addEventListener(t, () => { if (live && S < 1.5) { things[i].hop.v = 7; wake(); } });
  });
  document.querySelectorAll("[data-play]").forEach(b => b.addEventListener("click", () => {
    play(IDS.indexOf(b.dataset.play));
  }));
  $("#word").addEventListener("click", () => { if (live) play(GOLEM); });
  document.querySelectorAll("[data-dropped]").forEach(b => b.addEventListener("click", goDropped));
  // a card can grow, when the raven or a refused theme has more to say
  const size = new Map(), watch = new ResizeObserver(all => {
    let changed = false;
    for (const e of all) { const h = e.target.offsetHeight; if (live && size.has(e.target) && size.get(e.target) !== h) changed = true; if (live) size.set(e.target, h); }
    if (changed && !resized()) { stale = true; clearTimeout(idle); idle = setTimeout(settled, 160); }   // not in the middle of a scroll
  });
  cards.forEach(c => watch.observe(c.firstElementChild));
  document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
    if (!live || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const id = a.getAttribute("href").slice(1), k = stopOf(id);
    if (location.hash !== "#" + id && (k || location.hash)) history.pushState({ s: start(k) }, "", k ? "#" + id : location.pathname + location.search);
    goStop(k);
  }));
  if (document.fonts) document.fonts.ready.then(() => { if (live) relayout(); });
  desk.arrived({ enter, leave, wear, refuse });
}).catch(e => { console.warn("The 3D desk did not start:", e); desk.failed(""); });
