// node forge/flat.mjs      draws the flat desk: looks at every model straight from the front,
// with its light pressed to two tones, and traces what it sees. Writes the drawings into
// ../index.html, their second act into ../art.js and the raven's perches into ../desk.js.
// Needs Chrome (CHROME=/path/to/it if it is somewhere else). Run `npm run build` first.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("../../", import.meta.url).pathname, ROLES = ["pale", "dark", "metal", "cloth", "stone", "clay", "wood", "paper", "ink", "paint", "glow", "sea", "moss", "wall", "sheet", "gloss", "desk"];
const zz = ms => new Promise(r => setTimeout(r, ms));

/* ---------- a browser to look with ---------- */

const type = { html: "text/html", css: "text/css", js: "text/javascript", glb: "model/gltf-binary", woff2: "font/woff2" };
const server = createServer((q, r) => { let f = q.url.split("?")[0]; if (f === "/") f = "/index.html"; if (f.includes("..") || !existsSync(root + f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": type[f.split(".").pop()] || "application/octet-stream" }); r.end(readFileSync(root + f)); }).listen(0, "127.0.0.1");
await new Promise(r => server.on("listening", r));
const dir = mkdtempSync(join(tmpdir(), "forge-")), chrome = spawn(process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--user-data-dir=" + dir, "--remote-debugging-port=0", "--no-first-run", "about:blank"], { stdio: "ignore" });
let port; for (let i = 0; i < 100 && !port; i++) { await zz(100); try { port = readFileSync(join(dir, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch { /* not yet */ } }
const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json(), ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
let id = 0; const wait = {}; ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) wait[m.id](m.result); };
const send = (method, params = {}) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const run = async x => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception.description); return r.result.value; };
await send("Page.enable"); await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/?look` });
for (let i = 0; i < 200 && !await run("!!(window.room && room.things.every(t => t.here >= 1) && room.bird)"); i++) await zz(100);
await run("window.desk.wake = () => {}; 1");

/* ---------- looking ---------- */

// Every surface gets a colour of its own, so what was seen can be told apart afterwards.
const look = (what, w, h, low, px) => run(`(async () => {
  const { gl, scene, camera, shared, things, bird, T } = room, W = ${w * px}, H = ${(h + low) * px};
  const all = things.map(t => t.turn).concat(bird.root); all.forEach(o => { o.visible = false; });
  shared.uFlat.value = 1; shared.uNight.value = 0; shared.uSpill.value.z = 1e6; shared.uHaze.value.set(1e6, 2e6);
  shared.uNew.value.forEach((c, i) => c.setRGB(.9, .9 * (i % 5) / 4, .9 * Math.floor(i / 5) / 3));
  const state = ${JSON.stringify(what)}; let o, perch = null;
  if (state.bird) { o = bird.root; bird.pose(state.bird); o.position.set(0, 0, 0); bird.skin.userData.uSeen.value = 1; }
  else { const t = things[state.i]; o = t.turn; o.position.set(0, 0, 0); o.rotation.y = 0; o.scale.setScalar(1); if (t.made.reset) t.made.reset(); if (t.made.sunset) t.made.sunset(0); t.made.set(state.a, state.near, { drop: 0, dt: 0 }); t.made.skin.userData.uSeen.value = 1;
    o.updateMatrixWorld(true); const [p, x, y, z, more = 0] = t.made.perch, v = p.localToWorld(new T.Vector3(x, y, z)); perch = [v.x, v.y + more]; }
  o.visible = true;
  const cam = new T.OrthographicCamera(${-w / 2}, ${w / 2}, ${h}, ${-low}, 1, 4000); cam.position.set(0, 0, 1500); cam.updateMatrixWorld();
  const hide = scene.children.filter(c => c.isMesh); hide.forEach(c => { c.visible = false; });
  const rt = new T.WebGLRenderTarget(W, H, { samples: 0 }), px = new Uint8Array(W * H * 4);
  gl.setClearColor(0, 0); gl.setRenderTarget(rt); gl.clear(); gl.render(scene, cam); gl.readRenderTargetPixels(rt, 0, 0, W, H, px); gl.setRenderTarget(null); rt.dispose();
  const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  let s = ""; for (let y = H - 1; y >= 0; y--) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (px[i + 3] < 128) { s += "\\0"; continue; }
    const r = lin(px[i]), g = Math.round(lin(px[i + 1]) / r * 4), b = Math.round(lin(px[i + 2]) / r * 3); s += String.fromCharCode(1 + 2 * Math.min(16, b * 5 + g) + (r < .62 ? 1 : 0)); }
  return { s, perch }; })()`);

/* ---------- tracing ---------- */

function trace(s, W, H, px, w, low, h, { eps = .045, speck = .1 } = {}) {
  let a = Uint8Array.from(s, c => c.charCodeAt(0));
  // rub out what is too small to be drawn
  for (let pass = 0; pass < 2; pass++) {
    const b = a.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const n = {}; let best = 0, k = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const v = a[(y + j) * W + x + i]; n[v] = (n[v] || 0) + 1; if (n[v] > best) { best = n[v]; k = v; } } if (best > 5) b[y * W + x] = k; }
    a = b;
  }
  const seen = new Uint8Array(W * H), min = speck * px * px;
  for (let i = 0; i < W * H; i++) if (!seen[i]) {
    const v = a[i], stack = [i], part = []; seen[i] = 1; const rim = {};
    while (stack.length) { const p = stack.pop(); part.push(p); const x = p % W; for (const q of [x && p - 1, x < W - 1 && p + 1, p >= W && p - W, p < W * (H - 1) && p + W]) if (q !== false && q !== 0) { if (a[q] === v) { if (!seen[q]) { seen[q] = 1; stack.push(q); } } else rim[a[q]] = (rim[a[q]] || 0) + 1; } }
    if (part.length < min) { const to = +Object.entries(rim).sort((p, q) => q[1] - p[1])[0]?.[0] || 0; for (const p of part) a[p] = to; }
  }
  const area = {}; for (const v of a) if (v) area[v] = (area[v] || 0) + 1;
  const S = 40;                                    // whole numbers, forty to the centimetre
  const out = Object.keys(area).map(Number).sort((p, q) => area[q] - area[p]).map(v => {
    // walk round the edges, the inside always on the right
    const next = new Map(), at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && a[y * W + x] === v, add = (p, q) => { const l = next.get(p); l ? l.push(q) : next.set(p, [q]); }, K = W + 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[y * W + x] === v) {
      if (!at(x, y - 1)) add(y * K + x, y * K + x + 1); if (!at(x + 1, y)) add(y * K + x + 1, (y + 1) * K + x + 1); if (!at(x, y + 1)) add((y + 1) * K + x + 1, (y + 1) * K + x); if (!at(x - 1, y)) add((y + 1) * K + x, y * K + x);
    }
    let d = "";
    while (next.size) {
      const start = next.keys().next().value, ring = []; let p = start;
      do { ring.push([p % K, Math.floor(p / K)]); const l = next.get(p), q = l.pop(); if (!l.length) next.delete(p); p = q; } while (p !== start);
      // stairs to slopes: the middles of the steps, then as few points as will do
      const mid = ring.map((q, i) => { const r = ring[(i + 1) % ring.length]; return [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2]; });
      const soft = mid.map((q, i) => { const l = mid[(i + mid.length - 1) % mid.length], r = mid[(i + 1) % mid.length]; return [(l[0] + 2 * q[0] + r[0]) / 4, (l[1] + 2 * q[1] + r[1]) / 4]; });
      const far = Math.floor(soft.length / 2), few = (l, e) => { let m = 0, k = 0; const [A, B] = [l[0], l[l.length - 1]], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1e-9; for (let i = 1; i < l.length - 1; i++) { const q = Math.abs((B[0] - A[0]) * (A[1] - l[i][1]) - (A[0] - l[i][0]) * (B[1] - A[1])) / L; if (q > m) { m = q; k = i; } } return m > e ? [...few(l.slice(0, k + 1), e).slice(0, -1), ...few(l.slice(k), e)] : [A, B]; };
      const pts = [...few(soft.slice(0, far + 1), eps * px).slice(0, -1), ...few([...soft.slice(far), soft[0]], eps * px).slice(0, -1)].map(([x, y]) => [Math.round((x / px - w / 2) * S), Math.round((y / px - h) * S)]);
      if (pts.length < 3) continue;
      d += `M${pts[0].join(" ")}l`; for (let i = 1; i < pts.length; i++) { const x = pts[i][0] - pts[i - 1][0], y = pts[i][1] - pts[i - 1][1]; d += (i > 1 && x >= 0 ? " " : "") + x + (y < 0 ? "" : " ") + y; } d += "z";
    }
    return d && `<path class="${ROLES[v - 1 >> 1]}${(v - 1) % 2 ? " d" : ""}" d="${d}"/>`;
  }).join("");
  return `<g transform="scale(${1 / S})">${out}</g>`;
}

const PX = 20, things = ["mask", "books", "tin", "berk", "golem", "scroll", "fork", "folder"], a = {}, b = {}, perches = [];
const see = async (what, w, h, low, more) => { const { s, perch } = await look(what, w, h, low, PX); return { art: trace(s, w * PX, (h + low) * PX, PX, w, low, h, more), perch }; };
for (const [i, n] of things.entries()) {
  const rough = n === "berk" ? { eps: .06, speck: .12 } : {}, W = n === "berk" ? 48 : 40;
  const A = await see({ i, a: 0, near: 0 }, W, 38, 2, rough), B = n === "books" ? null : await see({ i, a: 1, near: 1 }, W, 38, 2, rough);
  a[n] = A.art; if (B) b[n + "-b"] = B.art;
  if (n === "golem") { const M = await see({ i, a: 0, near: 1 }, W, 38, 2); b["golem-m"] = M.art; perches.push([M.perch, B.perch]); }
  else perches.push([A.perch, (B || A).perch]);
}
a.raven = (await see({ bird: {} }, 30, 18, 2, { speck: .03 })).art;
b["raven-b"] = (await see({ bird: { open: 1, flap: .2 } }, 44, 28, 14, { speck: .03 })).art;

/* ---------- writing it down ---------- */

const g = ([n, s]) => `<g id="art-${n}">${s}</g>`, seat = perches[1][0].map(x => +x.toFixed(2));
let html = readFileSync(root + "index.html", "utf8");
html = html.replace(/(<!-- art:[^\n]*-->)[\s\S]*?(<!-- \/art -->)/, (_, p, q) => `${p}\n${Object.entries(a).map(g).join("\n")}\n<g id="art-muninn"><use href="#art-books"/><use href="#art-raven" transform="translate(${seat[0]} ${-seat[1]})"/></g>\n${q}`);
writeFileSync(root + "index.html", html);
writeFileSync(root + "art.js", `// The second act of every drawing, made by 3d/forge/flat.mjs.\ndocument.querySelector(".defs").insertAdjacentHTML("beforeend", ${JSON.stringify(Object.entries(b).map(g).join(""))});\n`);
const js = readFileSync(root + "desk.js", "utf8");
writeFileSync(root + "desk.js", js.replace(/\/\* perch \*\/[\s\S]*?\/\* \/perch \*\//, `/* perch */${JSON.stringify(perches.map(p => p.map(q => q.map(x => +x.toFixed(2)))))}/* /perch */`));
for (const [n, s] of Object.entries({ ...a, ...b })) console.log(n.padEnd(10), (s.length / 1024).toFixed(1) + " KB");
chrome.kill(); server.close(); await zz(300); rmSync(dir, { recursive: true, force: true }); process.exit();
