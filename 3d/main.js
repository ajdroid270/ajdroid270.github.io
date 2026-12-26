// The desk as one walk. The page scrolls like any page; `S` says where on the
// walk that is, and everything you see is worked out from S, never remembered.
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
let wide = true, intro = new Spring(1, 14, 7.5);
const look = { x: new Spring(0, 70, 15), y: new Spring(0, 70, 15) }, tilt = new Spring(0, 70, 15);

const cards = IDS.map(id => document.getElementById(id));
const probe = document.createElement("i");
probe.className = "probe";

function measure() {
  box.w = root.clientWidth; box.h = probe.offsetHeight; box.full = canvas.clientHeight;
  wide = box.w >= 900;
  const phone = box.w < 600 || box.w <= 760 && box.h > 520, bar = 44, strip = $(".trail").offsetHeight;
  box.phone = phone;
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
  box.end = top(endText);
  stops = [[0, 1]];
  cards.forEach((c, i) => {
    const t = top(c), h = c.firstElementChild.offsetHeight, pin = parseFloat(c.style.getPropertyValue("--pin")), d = parseFloat(c.style.getPropertyValue("--from"));
    stops.push([t - d, 2 * i + 2], [t + c.offsetHeight - h - pin, 2 * i + 3]);
  });
  stops.push([Math.min(top($(".close")), root.scrollHeight - innerHeight), END]);

  box.said = $(".ways").getBoundingClientRect().bottom - $(".close").getBoundingClientRect().top;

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
    const base = last ? Math.min(box.base, box.h - $(".trail").offsetHeight - 26) : box.base;
    const x = box.w / 2 + side + look.x.x * box.w * .5, y = (last ? box.h * .52 : box.h * .34) * q + look.y.x * 260;
    return { eye: [x, y, box.F + D], to: [x, y, 0], f: D, px: x - side * box.F / (D + box.F), py: base - y, near: Math.max(20, D - 1500) };
  }
  // Tall and narrow: from one end, looking down its length.
  const r = { x: 14, w: box.w - 28, y: last ? box.said + 12 : box.hero + 10, b: box.h - $(".trail").offsetHeight - 12 };
  r.y = Math.min(r.y, r.b - 76);
  const flat = span(r.w / (r.b - r.y), 1, 4.4);      // the shorter the space, the more from the front
  const s = last ? 1 : -1, mid = box.len / 2, a = s * (mix(1, .34, flat) - .35 * look.x.x * s), D = 1500;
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
  for (let i = 1; i < stops.length; i++) if (px <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], span(px, stops[i - 1][0], stops[i][0]));
  return END;
};
const pxOf = s => {
  if (s <= 1) return 0;
  for (let i = 1; i < stops.length; i++) if (s <= stops[i][1]) return mix(stops[i - 1][0], stops[i][0], (s - stops[i - 1][1]) / (stops[i][1] - stops[i - 1][1]));
  return stops[stops.length - 1][0];
};
const stopAt = s => clamp(Math.round((s - .5) / 2), 0, N + 1);

/* ---------- one picture, from one number ---------- */

let S = 1, aim = 1, held = 0, blink = 0;
const from = new Vector3(), to = new Vector3(), v = new Vector3();
const gaze = { x: new Spring(0, 90, 15), y: new Spring(0, 90, 15) };
const sunset = new Spring(0, 26, 8), web = new Spring(0, 30, 7);

// The things stand a little behind the desk's edge; this makes up for the distance.
const grow = q => 1 + box.F * q / (box.w * 1.05);

function pose() {
  // things
  const squeeze = wide ? grow(clamp(intro.x, .05, 1.2)) / grow(1) : 1;
  const apart = ease(span(S, 1, 1.9)) * (1 - ease(span(S, END - .9, END)));
  things.forEach((t, i) => {
    const p = place[i], a = span(S, 2 * i + 2, 2 * i + 3), near = span(S, 2 * i + 1, 2 * i + 2);
    const u = p.u * squeeze, hop = t.hop.x;
    t.turn.position.set(wide && !apart ? box.w / 2 + (p.x - box.w / 2) * squeeze : mix(p.x, p.far, apart), Math.max(0, hop) * 16, 0);
    t.turn.scale.set(u * (1 - hop * .03), u * (1 + hop * .05), u * (1 - hop * .03));
    t.turn.rotation.y = t.yaw.x;
    t.set(a, near, { front: box.F / u, drop: web.x });
  });
  // seen from one end the desk is finite; seen from the front it fills the wall
  const half = wide ? 2600 : mix(box.len / 2 + 46, box.len / 2 * SPREAD + 240, apart);
  const long = wide ? half : half + 5e3, a = S < 9 ? long : half, b = S < 9 ? half : long;
  front.position.x = box.mid - a; front.scale.x = a + b;
  things[ISLAND].sun.position.y = 182 - 118 * sunset.x;
  scene.updateMatrixWorld();
  fly();

  // camera
  const k = Math.floor((S - 1) / 2), t = ease(S - 1 - 2 * k), rest = S - 2 * k - 2;   // on the way from k to k + 1
  const A = pick(k), B = rest >= 0 ? pick(k + 1) : pick(Math.min(k + 1, N + 1));
  const w = rest >= 0 ? 1 : t, m = i => mix(A.eye[i], B.eye[i], w), n = i => mix(A.to[i], B.to[i], w);
  const between = k >= 1 && k < N ? Math.sin(w * Math.PI) : 0, lift = (B.eye[2] + A.eye[2]) / 2;
  const x = m(0), y = m(1) + between * lift * .16, z = m(2) + between * lift * .42;
  camera.position.set(x, y + tilt.x * lift * .5, z);
  camera.lookAt(n(0), n(1), n(2));
  const f = Math.exp(mix(Math.log(A.f), Math.log(B.f), w)) * (box.phone ? 1 + between * .25 : 1), px = mix(A.px, B.px, w);
  let py = mix(A.py, B.py, w);
  if (box.phone && k >= 1 && k < N && w < 1) {     // on a phone the picture rides up in the gap between two cards
    const go = S - 1 - 2 * k, len = stops[2 * k + 1][0] - stops[2 * k][0];
    const lo = Math.max(44, ends[k - 1] - go * len), hi = Math.min(box.h - 56, ends.from + (1 - go) * len);
    py = mix(py, Math.max(lo, (lo + hi) / 2), ease(span(go, 0, .2)));
  }
  const near = mix(A.near || 60, B.near || 60, w), far = near + 9000;
  camera.projectionMatrix.makePerspective(-px / f * near, (box.w - px) / f * near, py / f * near, (py - box.full) / f * near, near, far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
const pick = i => i <= 0 ? whole(false) : i > N ? whole(true) : poses[i];

// The raven: home on its books, then one stop ahead of you all the way along.
const perchOf = (i, out) => { const [o, x, y, z] = things[i].perch; return o.localToWorld(out.set(x, y, z)); };
function fly() {
  const guest = .33, home = things[RAVEN], u = home.turn.scale.x, big = place[RAVEN].u;
  let open = 0, flap = 0, yaw = 0, crouch = 0, size = u;
  const stop = RAVEN + 1, away = Math.PI - .5;
  const lift = t => span(t, 0, .1) * (1 - span(t, .86, 1));
  if (S <= 2 * stop + 1) {
    perchOf(RAVEN, from);
    const a = span(S, 2 * stop, 2 * stop + 1), t = span(a, .14, .9);
    yaw = home.yaw.x;
    crouch = Math.sin(span(a, .02, .16) * Math.PI) + .6 * Math.sin(span(a, .88, 1) * Math.PI);
    if (t > 0 && t < 1) {                      // once round the desk lamp that is not there
      const e = ease(t), th = e * 2 * Math.PI;
      from.x += (Math.sin(th) * -92) * big; from.z += (Math.cos(th) - 1) * 120 * big;
      from.y += Math.sin(t * Math.PI) * 62 * big;
      yaw += th; open = lift(t); flap = t * 7;
      size = u * (1 - .28 * Math.sin(t * Math.PI));
    }
  } else {
    const k = clamp(Math.floor((S - 1) / 2), stop, N), t = span(S - 1 - 2 * k, .02, k === N ? .94 : .74), e = ease(t);
    const last = k === N;
    perchOf(k - 1, from); perchOf(last ? RAVEN : k, to);
    const far = from.distanceTo(to);
    from.lerp(to, e);
    from.y += Math.sin(e * Math.PI) * (last ? far * .16 : 90 * big);
    from.z += Math.sin(e * Math.PI) * (last ? far * .2 : 70 * big);
    size = mix(k === stop ? u : u * guest, last ? u : u * guest, e);
    const a = k === stop ? 0 : away, z = last ? 0 : away;
    yaw = k === stop ? mix(a, z, ease(span(t, 0, .25))) : last ? mix(a, z, ease(span(t, 0, .2))) : a + .45 * Math.sin(t * Math.PI);
    if (t > 0 && t < 1) { open = lift(t); flap = t * (last ? 11 : 5); }
    crouch = Math.sin(span(t, .94, 1) * Math.PI) * .7;
  }
  bird.root.position.copy(from);
  bird.root.scale.setScalar(size);
  bird.pose({ open, flap, yaw, crouch, look: gaze.x.x * (1 - open), nod: gaze.y.x * (1 - open), blink });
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
  // follow the scroll: soft on the camera, never on the page
  aim = at(scrollY);
  const d = aim - S;
  S = Math.abs(d) < .0006 ? aim : S + d * (1 - Math.exp(-dt * 8.5));
  let busy = S !== aim;
  const k = stopAt(S);
  things.forEach((t, i) => { if (t.yaw.to && !drag && Math.abs(S - (2 * i + 2.5)) > .8) t.yaw.to = 0; });
  if (S > 1.4 && !drag) { look.x.to = look.y.to = 0; }
  if (k !== ISLAND + 1) sunset.to = 0;
  if (k !== FOLDER + 1) web.to = 0;
  if (tilt.to && !drag && Math.abs(S - 2 * k - .5) > .7) tilt.to = 0;
  for (const s of springs()) if (s.step(dt)) busy = true;
  if (pouring(dt)) busy = true;
  pose();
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
function page(k) {
  const fade = clamp(1 - scrollY / (box.h * .2));
  if (wide) {
    held = Math.min(scrollY, box.h * .4);
    deskList.style.transform = held ? `translateY(${held}px)` : "";
    deskList.style.opacity = fade;
    deskList.style.pointerEvents = fade < .5 ? "none" : "";
  } else { held = 0; deskList.style.cssText = ""; }
  const said = clamp((.2 - (box.end - scrollY) / box.h) / .15);   // not on top of things still going past
  endText.style.opacity = said;
  endText.style.pointerEvents = said < .5 ? "none" : "";
  root.classList.toggle("walking", fade < .5 || !wide);
  marker.style.transform = `translateX(${clamp((S - 2.5) / 2, -.5, N - .5) * 100}%)`;
  marker.style.opacity = S < 1.6 || S > END - .4 ? 0 : 1;
  if (k !== shown) {
    shown = k;
    links.forEach((a, i) => i + 1 === k ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
  }
  things.forEach((t, i) => {
    const on = S > 2 * i + 2 + (i === GOLEM ? .83 : .5);
    if (played[i] === on) return;
    played[i] = on;
    const b = document.querySelector(`[data-play="${IDS[i]}"]`);
    if (b) b.textContent = on ? b.dataset.back : b.dataset.go;
    if (i === GOLEM) desk.golem(on);
  });
}

let idle, wanted = null;
let stale = false;
function settled() {
  if (stale) relayout();
  wanted = null;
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
// Every way of getting anywhere ends here, or in a plain link: it scrolls the page.
function go(s, focus) {
  const k = stopAt(s);
  wanted = k;
  scrollTo({ top: Math.ceil(pxOf(s)), behavior: "smooth" });
  if (focus) (k >= 1 && k <= N ? cards[k - 1] : k ? $(".close") : $(".name")).focus({ preventScroll: true });
  clearTimeout(idle); idle = setTimeout(settled, 1200);
}
const start = k => k <= 0 ? 1 : k > N ? END : 2 * k;
const goStop = k => go(start(k), true);
function goDropped() {
  const id = desk.dropped()[0];
  if (id) goStop(IDS.indexOf(id) + 1); else things[RAVEN].hop.v = 9;
  wake();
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
const SKIP = "button, textarea, input, .card, .bar, .trail, .hero h1 span, .hero p:not(.hint), .hero a, .close a, .close button, .close h2, .close p";
function down(e) {
  if (!live || e.button || !e.isPrimary || e.target.closest(SKIP)) return;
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
  if (!live || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.target.closest("textarea, input")) return;
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key], s = at(scrollY), k = wanted ?? stopAt(s);
  if (d) { e.preventDefault(); goStop(clamp(k + d, 0, N + 1)); }
  else if (e.key === "Escape" && scrollY > 0) {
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
  const s = wanted === null ? aim : start(wanted);
  measure();
  scrollTo({ top: Math.ceil(pxOf(s)), behavior: "instant" });
  sizeW = innerWidth; sizeH = box.h;
  aim = at(scrollY);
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
  S = aim = at(scrollY);
  sizeW = innerWidth; sizeH = box.h;
  shown = -1; played = {};
  pose(); gl.render(scene, camera); page(stopAt(S));
  settled(); wake();
}
function leave() {
  if (!live) return;
  live = false; drag = null;
  clearTimeout(idle);
  if (paint) { if (paint.back) put(shared.uNew, shared.uOld.value); put(shared.uOld, shared.uNew.value); paint = null; shared.uPour.value = 9; wallMesh.visible = false; }
  root.classList.remove("deep", "walking", "held");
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
  endText.addEventListener("focusin", () => { if (live && at(scrollY) < END - .02) go(END); });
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
    const i = IDS.indexOf(b.dataset.play);
    go(played[i] ? 2 * i + 2 : 2 * i + 3);
  }));
  $("#word").addEventListener("click", () => { if (live) go(played[GOLEM] ? 2 * GOLEM + 2 : 2 * GOLEM + 3); });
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
    const id = a.getAttribute("href").slice(1);
    wanted = id === "top" ? 0 : id === "end" ? N + 1 : IDS.indexOf(id) + 1;
    clearTimeout(idle); idle = setTimeout(settled, 1200);
  }));
  if (document.fonts) document.fonts.ready.then(() => { if (live) relayout(); });
  desk.arrived({ enter, leave, wear, refuse });
}).catch(e => { console.warn("The 3D desk did not start:", e); desk.failed(""); });
