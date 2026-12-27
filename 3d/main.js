// The room. desk.js decides where you are, what plays and where everything stands;
// this only builds it, lights it and draws it. One file, fetched after the page is done.
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from "three";
import { surface, shared, backdrop, lights, ROLES, clamp, mix, ease, span } from "./look.js";
import { open } from "./things.js";

const desk = window.desk, N = desk.things.length, IDS = desk.IDS, PI = Math.PI;
const RAVEN = IDS.indexOf("muninn"), TIN = IDS.indexOf("theme-engine"), GOLEM = IDS.indexOf("golem"), ISLAND = IDS.indexOf("berk");
const SCALE = .72;                // the raven was carved 20 cm high and stands 14.4
const base = new URL("models/", document.baseURI).href;

const canvas = document.createElement("canvas");
canvas.className = "room"; canvas.setAttribute("aria-hidden", "true");
const gl = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
gl.toneMapping = NeutralToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap; gl.shadowMap.autoUpdate = false; gl.info.autoReset = true;
const small = Math.min(screen.width, screen.height) < 700;
const scene = new Scene(), camera = new PerspectiveCamera(), light = lights(scene, gl, small);

/* ---------- the room itself ---------- */

const full = new BufferGeometry(); full.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const back = new Mesh(full, backdrop); back.frustumCulled = false; back.renderOrder = -9; back.raycast = () => {}; scene.add(back);
const top = new PlaneGeometry(2400, 1400).rotateX(-PI / 2), look4 = new Float32Array(top.attributes.position.count * 4);
for (let i = 0; i < look4.length; i += 4) { look4[i] = ROLES.indexOf("desk"); look4[i + 1] = 255; }
top.setAttribute("_look", new BufferAttribute(look4, 4));
const table = new Mesh(top, surface({ floor: true })); table.receiveShadow = true; table.raycast = () => {}; scene.add(table);

const things = desk.things.map((t, i) => { const turn = new Group(); turn.visible = false; scene.add(turn); return { turn, made: null, here: 0, i }; });
let bird = null, ready = false;

async function fetchThing(i) {
  const m = await open(desk.things[i].art, `${base}${desk.things[i].art}.glb`), t = things[i];
  m.root.traverse(o => { o.userData.stop = i; }); t.turn.add(m.root); t.made = m; t.here = ready ? 0 : 1; t.turn.visible = true;
  await gl.compileAsync(scene, camera); desk.wake();
}
async function build() {
  const order = desk.order(), first = order.slice(0, 3), rest = order.slice(3);
  const birdUp = open("raven", base + "raven.glb").then(b => { bird = b; b.root.scale.setScalar(SCALE); b.root.traverse(o => { o.userData.raven = true; }); scene.add(b.root); });
  await Promise.all([...first.map(fetchThing), birdUp]);
  ready = api.ready = true; desk.ready();
  // the rest comes up out of the dark, nearest first
  for (const i of rest) await fetchThing(i);
}

/* ---------- the raven ---------- */

// The scroll only says which perch is next. The flight is its own: it takes the time it
// takes, always goes beak first, and can change its mind in mid-air.
const AWAY = PI - .5, UNIT = .144, LAP = 2.3;
const glide = (a, speed, b, t) => a * (1 + t * t * (2 * t - 3)) + speed * t * (1 - t) * (1 - t) + b * t * t * (3 - 2 * t), swell = t => 16 * t * t * (1 - t) * (1 - t);
const nearest = a => a - 2 * PI * Math.round(a / (2 * PI)), course = (x, z) => Math.atan2(z, -x);
const from = new Vector3(), v = new Vector3();
const lastPerch = desk.things.map(t => new Vector3(t.x, t.h - 14, 0));
function perchOf(i, out) {
  const m = things[i].made;
  if (!m) return out.copy(lastPerch[i]);
  const [o, x, y, z, more = 0] = m.perch; o.localToWorld(out.set(x, y, z)); out.y += more; return out;
}
const w = { on: RAVEN, lap: false, state: "perched", t: 0, T: 1, p: new Vector3(), v: new Vector3(), a: new Vector3(), av: new Vector3(), yaw: 0, turn: 0, open: 0, flap: 0, round: false, up: 0, out: 0 };
const gaze = { x: new desk.Spring(0, 90, 15), y: new desk.Spring(0, 90, 15) };

function setOff(to, trip, dt) {
  const turning = w.state === "air";
  perchOf(to, from);
  const d = Math.hypot(from.x - w.p.x, from.z - w.p.z), again = turning && (from.x - w.p.x) * w.v.x < 0;
  w.a.copy(w.p); w.av.copy(w.v); w.on = to; w.t = turning ? dt : 0; w.state = "air";
  w.T = clamp(.95 + d / 216, 1, 2.6);
  if (trip) w.T = Math.max(w.T, (trip.T - trip.t) * .8);
  w.up = Math.min(6.5 + d * .13, 17); w.out = Math.min((again ? 21 : 6) + d * .13, 33);
  if (turning) { w.round = false; w.up *= .6; }
}
function fly(st, dt) {
  const trip = st.trip, goal = desk.roost(trip ? trip.s : st.aim), restYaw = i => st.yaws[i].x * (1 - st.flat) + (i === RAVEN ? 0 : AWAY);
  let crouch = 0, hop = 0, climb = 0, target = w.yaw, quick = 11;
  if (st.still) { Object.assign(w, goal, { state: "perched", open: 0, turn: 0 }); }
  w.t += dt;
  if (w.state === "perched" || w.state === "landed") {
    if (goal.on !== w.on) { w.state = "ready"; w.t = 0; w.round = false; }
    else if (goal.lap !== w.lap) { w.lap = goal.lap; if (!trip && w.on === RAVEN && st.flat < .5) { w.state = "ready"; w.t = 0; w.round = true; } }
  }
  if (w.state === "ready") {
    if (goal.on !== w.on) w.round = false;
    if (!w.round && goal.on === w.on) { w.state = "landed"; w.t = 0; }
    else {
      perchOf(goal.on, from); perchOf(w.on, w.p);
      target = w.round ? restYaw(RAVEN) : course(from.x - w.p.x, from.z - w.p.z); w.v.set(0, 0, 0);
      const T = w.round ? .22 : .3;
      crouch = Math.sin(clamp(w.t / T) * PI);
      if (w.t >= T) { w.flap = 0; setOff(goal.on, trip, dt); if (w.round) w.T = LAP; }
    }
  } else if (w.state === "air" && goal.on !== w.on && (trip || w.t > .3)) setOff(goal.on, trip, dt);
  if (w.state === "air") {
    const t = clamp(w.t / w.T);
    v.copy(w.p); perchOf(w.on, from);
    if (w.round) {
      const th = ease(t) * 2 * PI, s = Math.sin(t * PI);
      w.p.set(from.x - Math.sin(th) * 14, from.y + s * s * 9, from.z + (Math.cos(th) - 1) * 17);
    } else { const g = c => glide(w.a[c], w.av[c] * w.T, from[c], t); w.p.set(g("x"), g("y") + swell(t) * w.up, g("z") + swell(t) * w.out); }
    if (dt) {
      v.subVectors(w.p, v);
      const far = Math.hypot(v.x, v.z);
      if (far > dt * 1.7 && t < .96) target = course(v.x, v.z);
      climb = clamp(v.y / (far + Math.abs(v.y) + .001), -1, 1); w.v.copy(v).divideScalar(dt); quick = 16;
    }
    w.open += clamp((t > .84 ? 1 - span(t, .84, .99) : 1) - w.open, -dt * 8, dt * 8);
    w.flap += dt * (3 + 1.6 * climb + 1.4 * (1 - span(t, 0, .25)));
    crouch = .5 * span(t, .9, 1);
    if (t >= 1) { w.state = "landed"; w.t = 0; w.v.set(0, 0, 0); w.lap = goal.lap; w.round = false; }
  }
  const busy = w.state !== "perched";
  if (w.state === "landed") {             // it lands the way it came, then shuffles round to where it likes to look
    perchOf(w.on, w.p); target = restYaw(w.on);
    crouch = .5 * (1 - span(w.t, 0, .3)); hop = Math.min(1, Math.abs(nearest(target - w.yaw))) * Math.abs(Math.sin(w.t * 11));
    w.open = Math.max(0, w.open - dt * 9);
    if (w.t > .3 && Math.abs(nearest(target - w.yaw)) < .004 && !w.open) w.state = "perched";
  }
  if (w.state === "perched") { perchOf(w.on, w.p); w.yaw = restYaw(w.on); w.open = w.turn = crouch = hop = 0; }
  else if (dt) {
    const d = nearest(target - w.yaw), step = clamp(d * (1 - Math.exp(-dt * quick)), -14 * dt, 14 * dt);
    w.yaw += step; w.turn += (clamp(step / dt * .12, -.5, .5) * w.open - w.turn) * (1 - Math.exp(-dt * 9));
  }
  let look = false;
  if (st.pointer) {
    v.copy(w.p); v.y += 12; v.project(camera);
    const bx = (v.x + 1) / 2 * st.box.w, by = (1 - v.y) / 2 * st.box.full;
    gaze.x.to = clamp((st.pointer.x - bx) / 420 * Math.cos(w.yaw), -.35, 1.1); gaze.y.to = clamp((st.pointer.y - by) / 900, -.3, .3) * -.8;
  }
  for (const g of [gaze.x, gaze.y]) if (g.step(dt || .001)) look = true;
  const k = (1 - w.open) * (1 - st.flat);
  bird.root.position.copy(w.p); bird.root.position.y += hop;
  bird.pose({ open: w.open, flap: w.flap, yaw: w.yaw, crouch, climb, bank: w.turn, look: gaze.x.x * k, nod: gaze.y.x * k, blink: st.blink });
  bird.skin.userData.uSeen.value = busy ? 1 : st.seen[w.on];
  return busy || look;
}

/* ---------- one picture ---------- */

let slack = 1, box = { w: 1, full: 1 }, moved = true;
function draw(st, dt) {
  const c = st.cam, m = ease(st.flat), D = Math.exp(c[6]), f = Math.exp(c[5]) * D;
  let busy = pouring(dt);
  things.forEach((t, i) => {
    if (!t.made) return;
    if (t.here < 1) { t.here = Math.min(1, t.here + dt / 1.1); busy = true; }
    const hop = st.hops[i].x * (1 - m), a = st.acts[i], seen = st.seen[i] * ease(t.here);
    t.turn.position.set(st.xs[i], Math.max(0, hop) * 2.2, 0);
    t.turn.scale.set(1 - hop * .02, 1 + hop * .04, 1 - hop * .02);
    t.turn.rotation.y = st.yaws[i].x * (1 - m);
    if (t.made.sunset) t.made.sunset(st.sunset.x);
    if (t.made.reset && st.still) t.made.reset();
    if (t.made.set(clamp(a - 1), clamp(a), { drop: st.web.x, dt }) === true) busy = true;
    t.made.skin.userData.uSeen.value = seen; t.turn.visible = seen > .01;
    t.turn.traverse(o => { if (o.isMesh) o.castShadow = seen > .5; });
  });
  scene.updateMatrixWorld();
  if (st.still && camera.matrixWorldInverse) aimCamera(c, st, D, f, m);
  if (bird && fly(st, dt)) busy = true;
  aimCamera(c, st, D, f, m);

  const wall = desk.linear(desk.wall()); shared.uWall.value.setRGB(...wall); shared.uWallOld.value.setRGB(...wall);
  const night = .2126 * wall[0] + .7152 * wall[1] + .0722 * wall[2] < .18;
  shared.uNight.value = +night; shared.uGlow.value = night ? 1.9 : .06; shared.uFlat.value = ease(span(st.flat, .3, .82));
  shared.uPool.value.set(c[7] / st.box.w, 1 - c[8] / st.box.full, st.box.side ? .62 : .5);
  shared.uHaze.value.set(D + 50 + m * 4e3, D + 330 + m * 9e3);
  scene.environmentIntensity = night ? .5 : .95; light.fill.intensity = night ? .2 : .9; light.key.intensity = night ? 4 : 2.7; light.rim.intensity = night ? 5 : 1.2;
  // the lamp goes with you: from the upper left, in front
  const reach = clamp(60 * Math.exp(-c[5]) * 9, 46, 150);
  light.key.target.position.set(c[0], 8, 0); light.key.position.set(c[0] - 78, 96, 58);
  light.rim.target.position.set(c[0], 14, 0); light.rim.position.set(c[0] + 70, 58, -70);
  const s = light.key.shadow.camera;
  if (Math.abs(s.right - reach) > 2) { s.left = -reach; s.right = reach; s.top = reach * .8; s.bottom = -reach * .8; s.near = 10; s.far = 320; s.updateProjectionMatrix(); }
  gl.shadowMap.needsUpdate = shared.uFlat.value < 1;
  gl.render(scene, camera);
  return busy;
}
function aimCamera(c, st, D, f, m) {
  const rest = 1 - m, yaw = c[3] + st.look.x.x * -.42 * rest, tip = clamp(c[4] + (st.look.y.x * .3 + st.tilt.x) * rest, .015, 1.2);
  camera.position.set(c[0] + D * Math.sin(yaw) * Math.cos(tip), c[1] + D * Math.sin(tip), c[2] + D * Math.cos(yaw) * Math.cos(tip));
  camera.lookAt(c[0], c[1], c[2]);
  const near = Math.max(4, D * .25), far = D + 1500 + m * 2000, px = c[7], py = c[8];
  camera.projectionMatrix.makePerspective(-px / f * near, (st.box.w - px) / f * near, py / f * near, (py - st.box.full) / f * near, near, far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); camera.updateMatrixWorld();
}

function size(b) {
  box = b;
  const cap = Math.sqrt((small ? 1.5e6 : 4.4e6) / (b.w * b.full)), ratio = Math.min(devicePixelRatio || 1, 2, Math.max(1, cap)) * slack;
  if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio);
  gl.setSize(b.w, b.full, false); canvas.style.height = b.full + "px";
  shared.uScreen.value.set(canvas.width, canvas.height);
}

/* ---------- paint ---------- */

let paint = null;
const put = (u, tone) => ROLES.forEach((r, i) => u.value[i].setRGB(...desk.linear(tone[r]))), copy = (a, b) => a.value.forEach((c, i) => c.copy(b.value[i]));
const FULL = 1e6;
function wear(c, how) {
  const tone = window.palette.tones(c);
  if (how !== "spill") { put(shared.uNew, tone); copy(shared.uOld, shared.uNew); paint = null; shared.uSpill.value.z = FULL; return; }
  if (paint && paint.back) copy(shared.uNew, shared.uOld); else copy(shared.uOld, shared.uNew);
  put(shared.uNew, tone); paint = { t: 0 }; shared.uSpill.value.z = 0;
}
// A theme that fails its check gets as far as a puddle, then goes back into the tin.
function refuse(c) {
  if (!paint || !paint.back) copy(shared.uOld, shared.uNew);
  put(shared.uNew, window.palette.tones(c)); paint = { t: 0, back: true }; shared.uSpill.value.z = 0;
}
function pouring(dt) {
  if (!paint) return false;
  paint.t += dt;
  shared.uSpill.value.x = things[TIN].turn.position.x; shared.uSpill.value.y = 0;
  if (paint.back) {
    shared.uSpill.value.z = 24 * Math.sin(clamp(paint.t / 1.2) * PI);
    if (paint.t < 1.2) return true;
    copy(shared.uNew, shared.uOld);
  } else {
    const t = paint.t / 1.4; shared.uSpill.value.z = 8 + 60 * t + 480 * t * t * t;
    if (t < 1) return true;
    copy(shared.uOld, shared.uNew);
  }
  paint = null; shared.uSpill.value.z = FULL; return true;
}

/* ---------- hands ---------- */

const ray = new Raycaster(), m2 = new Vector2();
function hit(x, y) {
  m2.set(x / box.w * 2 - 1, 1 - y / box.full * 2); ray.setFromCamera(m2, camera);
  const h = ray.intersectObjects([...things.filter(t => t.turn.visible && t.made && t.made.skin.userData.uSeen.value > .5).map(t => t.turn), ...(bird ? [bird.root] : [])], true)[0];
  if (!h) return null;
  if (h.object.userData.raven) return { stop: w.on, raven: true };
  return { stop: h.object.userData.stop, sun: h.object.name === "sun" };
}

canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); api.ready = false; desk.lost(); });
canvas.addEventListener("webglcontextrestored", () => { api.ready = true; desk.found(); });
const api = { canvas, ready: false, draw, hit, size, wear, refuse, easier() { if (slack > .55) { slack *= .82; size(box); } } };
if (/[?&]look\b/.test(location.search)) window.room = { gl, scene, camera, light, shared, things, get bird() { return bird; }, w };
desk.arrived(api); size(desk.state.box);
build().catch(e => { console.warn("The 3D desk did not start:", e); desk.failed(); });
