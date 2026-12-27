// The room. desk.js decides where you are, what plays and where everything stands;
// this only builds it, lights it and draws it. One file, fetched after the page is done.
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Raycaster, RepeatWrapping, ShaderMaterial, TextureLoader, Scene, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, OrthographicCamera } from "three";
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
// the desk: one long board of walnut, 70 cm deep, with a rounded edge and two ends
const DESK = { a: -64, b: desk.things[N - 1].x + 62, back: -38, front: 33, thick: 4.2 };
function board({ a, b, back, front, thick }) {
  const edge = [[back, 0, 0, 1], [back, 0, 0, 1]], R = 1.3, pos = [], nor = [], idx = [];       // z, y, and which way it faces
  for (let i = 0; i <= 8; i++) { const t = i / 8 * PI / 2; edge.push([front - R + R * Math.sin(t), -R + R * Math.cos(t), Math.sin(t), Math.cos(t)]); }
  for (let i = 0; i <= 8; i++) { const t = i / 8 * PI / 2; edge.push([front - R + R * Math.cos(t), R - thick - R * Math.sin(t), Math.cos(t), -Math.sin(t)]); }
  edge.push([back, -thick, 0, -1]);
  for (const [z, y, nz, ny] of edge) for (const x of [a, b]) { pos.push(x, y, z); nor.push(0, ny, nz); }
  for (let i = 0; i < edge.length - 1; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  for (const [x, n] of [[a, -1], [b, 1]]) { const c = pos.length / 3; for (const [z, y] of edge) { pos.push(x, y, z); nor.push(n, 0, 0); } for (let i = 1; i < edge.length - 1; i++) idx.push(c, c + i, c + i + 1); }
  const g = new BufferGeometry(), look4 = new Float32Array(pos.length / 3 * 4);
  for (let i = 0; i < look4.length; i += 4) { look4[i] = ROLES.indexOf("desk"); look4[i + 1] = 255; }
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute("_look", new BufferAttribute(look4, 4)); g.setIndex(idx);
  return g;
}
const table = new Mesh(board(DESK), surface({ floor: true, side: DoubleSide })); table.receiveShadow = true; table.raycast = () => {}; table.renderOrder = -5; scene.add(table);

/* ---------- where things touch the desk ---------- */

// Looks up at each thing from under the board and keeps, softened, what is close to it.
const SOLE = 128, under = new Scene(), upward = new OrthographicCamera(), quad = new Mesh(new PlaneGeometry(2, 2)), flatCam = new OrthographicCamera(-1, 1, 1, -1, 0, 2), spare = new WebGLRenderTarget(SOLE, SOLE);
flatCam.position.z = 1; upward.up.set(0, 0, 1); upward.position.set(0, -.5, 0); upward.lookAt(0, 9, 0);
under.overrideMaterial = new ShaderMaterial({ side: DoubleSide, vertexShader: "varying float y; void main() { vec4 p = modelMatrix * vec4(position, 1.); y = p.y; gl_Position = projectionMatrix * viewMatrix * p; }", fragmentShader: "varying float y; void main() { float k = clamp(1. - y / 5., 0., 1.); gl_FragColor = vec4(k * k, 0., 0., 1.); }" });
const soften = new ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new Vector2() } }, depthTest: false, vertexShader: "varying vec2 q; void main() { q = uv; gl_Position = vec4(position.xy, 0., 1.); }",
  fragmentShader: "varying vec2 q; uniform sampler2D t; uniform vec2 d; void main() { float s = 0., w = 0.; for (float i = -6.; i <= 6.; i++) { float k = exp(-i * i / 14.); s += texture2D(t, q + d * i).r * k; w += k; } gl_FragColor = vec4(s / w, 0., 0., 1.); }" });
function sole(t) {
  const { w, d } = desk.things[t.i], W = w + 14, D = d + 14, rt = new WebGLRenderTarget(SOLE, SOLE);
  const mat = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: rt.texture }, k: { value: 1 } }, vertexShader: "varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 q; uniform sampler2D t; uniform float k; void main() { float a = texture2D(t, q).r; gl_FragColor = vec4(0., 0., 0., a * (2. - a) * k); }" });
  const m = new Mesh(new PlaneGeometry(W, D).rotateX(-PI / 2), mat), uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  m.raycast = () => {}; m.position.y = .03; m.renderOrder = 1; scene.add(m); t.sole = { m, rt, W, D, at: -1 };
}
function press(t) {
  const { rt, W, D } = t.sole, o = t.turn, p = o.position.clone(), r = o.rotation.y, was = gl.getRenderTarget(), v0 = o.visible;
  o.position.set(0, 0, 0); o.rotation.y = 0; o.visible = true; under.add(o); under.updateMatrixWorld(true);
  upward.left = -W / 2; upward.right = W / 2; upward.top = D / 2; upward.bottom = -D / 2; upward.near = 0; upward.far = 6; upward.updateProjectionMatrix(); upward.updateMatrixWorld();
  gl.setClearColor(0, 1); const tm = gl.toneMapping, sh = gl.shadowMap.enabled; gl.toneMapping = 0;
  gl.setRenderTarget(rt); gl.clear(); gl.render(under, upward); quad.material = soften;
  for (let n = 0; n < 2; n++) {
    soften.uniforms.t.value = rt.texture; soften.uniforms.d.value.set((n ? .45 : .22) / W, 0); gl.setRenderTarget(spare); gl.render(quad, flatCam);
    soften.uniforms.t.value = spare.texture; soften.uniforms.d.value.set(0, (n ? .45 : .22) / D); gl.setRenderTarget(rt); gl.render(quad, flatCam);
  }
  gl.setRenderTarget(was); gl.toneMapping = tm; gl.shadowMap.enabled = sh;
  scene.add(o); o.position.copy(p); o.rotation.y = r; o.visible = v0;
}

const things = desk.things.map((t, i) => { const turn = new Group(); turn.visible = false; scene.add(turn); return { turn, made: null, here: 0, i }; });
let bird = null, ready = false;

async function fetchThing(i) {
  const m = await open(desk.things[i].art, `${base}${desk.things[i].art}.glb`), t = things[i];
  m.root.traverse(o => { o.userData.stop = i; }); t.turn.add(m.root); t.made = m; t.here = ready ? 0 : 1; t.turn.visible = true;
  sole(t); await gl.compileAsync(scene, camera); desk.wake();
}
async function build() {
  const order = desk.order(), first = order.slice(0, 3), rest = order.slice(3);
  const birdUp = open("raven", base + "raven.glb").then(b => { bird = b; b.root.scale.setScalar(SCALE); b.root.traverse(o => { o.userData.raven = true; }); scene.add(b.root); });
  const wood = new TextureLoader().loadAsync(base + "walnut.webp").then(t => { t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); shared.uWood.value = t; });
  await Promise.all([...first.map(fetchThing), birdUp, wood]);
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
    t.turn.position.set(st.xs[i], Math.max(0, hop) * 2.2 + st.rise(i), st.zs[i]);
    t.turn.scale.set(1 - hop * .02, 1 + hop * .04, 1 - hop * .02);
    t.turn.rotation.y = st.yaws[i].x * (1 - m);
    if (t.made.sunset) t.made.sunset(st.sunset.x);
    if (t.made.reset && st.still) t.made.reset();
    if (t.made.set(clamp(a - 1), clamp(a), { drop: st.web.x, dt }) === true) busy = true;
    t.made.skin.userData.uSeen.value = seen; t.turn.visible = seen > .01;
    t.turn.traverse(o => { if (o.isMesh) o.castShadow = seen > .5; });
    const s = t.sole;
    if (s) {
      if (seen > .01 && s.at !== a) { press(t); s.at = a; }
      s.m.visible = seen > .01 && m < 1; s.m.position.x = st.xs[i]; s.m.position.z = st.zs[i]; s.m.rotation.y = t.turn.rotation.y; s.m.material.uniforms.k.value = .85 * seen * (1 - m) * (1 - clamp(hop) * .5);
    }
  });
  scene.updateMatrixWorld();
  if (st.still && camera.matrixWorldInverse) aimCamera(c, st, D, f, m);
  if (bird && fly(st, dt)) busy = true;
  aimCamera(c, st, D, f, m);

  const wall = desk.linear(desk.wall()); shared.uWall.value.setRGB(...wall); shared.uWallOld.value.setRGB(...wall);
  const night = .2126 * wall[0] + .7152 * wall[1] + .0722 * wall[2] < .18;
  shared.uNight.value = +night; shared.uGlow.value = night ? 1.7 : .06; shared.uFlat.value = ease(span(st.flat, .3, .82));
  shared.uPool.value.set(c[7] / st.box.w, 1 - c[8] / st.box.full, st.box.side ? .62 : .5);
  shared.uHaze.value.set(D + 50 + m * 4e3, D + 330 + m * 9e3);
  scene.environmentIntensity = night ? .5 : .8; light.fill.intensity = night ? .2 : .7; light.key.intensity = night ? 4 : 2.1; light.rim.intensity = night ? 5 : 1.2;
  // the lamp goes with you: from the upper left, in front
  const g = c[10], reach = mix(46, 96, g);
  shared.uLamp.value.set(c[0] - 3 * (1 - g), 2, mix(38, 78, g), mix(30, 42, g));
  light.key.target.position.set(c[0], 8, 0); light.key.position.set(c[0] - 78, 96, 58);
  light.rim.target.position.set(c[0], 14, 0); light.rim.position.set(c[0] + 70, 58, -70);
  const s = light.key.shadow.camera;
  if (Math.abs(s.right - reach) > 2) { s.left = -reach; s.right = reach; s.top = reach * .8; s.bottom = -reach * .8; s.near = 10; s.far = 320; s.updateProjectionMatrix(); }
  table.material.depthWrite = m === 0;           // on the way to flat the front row sinks below the board; it must not be cut off
  fit();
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

// Changing its size wipes the canvas, so that waits for the next picture, and only happens if it must.
let sized = "";
function size(b) { box = b; }
function fit() {
  const cap = Math.sqrt((small ? 1.5e6 : 4.4e6) / (box.w * box.full)), ratio = Math.min(devicePixelRatio || 1, 2, Math.max(1, cap)) * slack, key = [box.w, box.full, ratio].join();
  if (key === sized) return;
  sized = key;
  if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio);
  gl.setSize(box.w, box.full, false); canvas.style.height = box.full + "px";
  shared.uScreen.value.set(canvas.width, canvas.height);
}

/* ---------- paint ---------- */

let paint = null;
const put = (u, tone) => ROLES.forEach((r, i) => u.value[i].setRGB(...desk.linear(tone[r] || tone.pale))), copy = (a, b) => a.value.forEach((c, i) => c.copy(b.value[i]));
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
if (/[?&]look\b/.test(location.search)) window.room = { T: { Vector3, WebGLRenderTarget, OrthographicCamera }, gl, scene, camera, light, shared, things, get bird() { return bird; }, w };
desk.arrived(api); size(desk.state.box);
build().catch(e => { console.warn("The 3D desk did not start:", e); desk.failed(); });
