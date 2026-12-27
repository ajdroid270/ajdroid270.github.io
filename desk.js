// The desk as one walk. The page scrolls like any page; `S` says where on the walk that is.
//   0..1  the start         2k-1..2k  on the way to stop k
//   2k..2k+1  at stop k     18        the end
// Everything below is in centimetres, and there is one camera path. The room (desk3d.js)
// and the drawings are two ways to look down the same path, so they always agree, and
// changing from one to the other is only a matter of pressing the depth out.
// Without this file the page is a plain list of eight things. Without WebGL it is flat.
(function () {
  "use strict";
  const root = document.documentElement, $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const pal = window.palette, NS = "http://www.w3.org/2000/svg";
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- small sums ---------- */

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
  const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); }, span = (t, a, b) => clamp((t - a) / (b - a));
  const swell = t => 16 * t * t * (1 - t) * (1 - t);        // up and back down, gently at both ends
  // Leaves with the speed it had, arrives with none.
  const glide = (a, speed, b, t) => a * (1 + t * t * (2 * t - 3)) + speed * t * (1 - t) * (1 - t) + b * t * t * (3 - 2 * t);
  class Spring {
    constructor(x, k, c) { this.x = this.to = x; this.v = 0; this.k = k; this.c = c; }
    step(dt) {
      for (let n = Math.ceil(dt / .012), h = dt / n; n--;) { this.v += (this.k * (this.to - this.x) - this.c * this.v) * h; this.x += this.v * h; }
      if (Math.abs(this.v) < .002 && Math.abs(this.to - this.x) < .0005) { this.x = this.to; this.v = 0; return false; }
      return true;
    }
  }

  /* ---------- the one scale ---------- */

  // How big things are, in centimetres: wide, high with the raven on top, deep. The raven
  // is 14 cm and the same bird everywhere. low: the height before its scene has played, where
  // that differs. own: without the raven. turn and tip: where you stand to look at it.
  const RAVEN_IS = 14.4, GAP = 20;
  const ROOM = [
    { art: "mask", own: 35.6, w: 18, h: 35.6, d: 17, turn: .3, tip: .1 },
    { art: "books", w: 27, h: 24.3, d: 20, turn: .34, tip: .2 },
    { art: "tin", own: 30, w: 22, h: 32.4, d: 17, turn: .3, tip: .24 },
    { art: "berk", own: 30, w: 42.2, h: 36, d: 42, turn: .26, tip: .3 },
    { art: "golem", own: 31.5, w: 33, h: 45.6, low: 37, d: 20, turn: .26, tip: .1 },
    { art: "scroll", own: 21.5, w: 19, h: 46.7, low: 37.4, d: 7, turn: .34, tip: .1 },
    { art: "fork", own: 22, w: 14, h: 36, d: 11, turn: .32, tip: .12 },
    { art: "folder", own: 21.5, w: 29.5, h: 41.5, low: 36, d: 17, turn: .3, tip: .14 }
  ];
  let at0 = 0;
  ROOM.forEach((t, i) => { t.x = at0 += i ? ROOM[i - 1].w / 2 + GAP + t.w / 2 : 0; });
  const SHARE = .84;              // of the space that is free, whatever it is, every thing takes this much
  const PUSH = 16;                // the neighbours make room for the one you are looking at
  // Before the walk and after it they stand together, as for a photograph: x and z from the
  // middle of the group. One order for a wide window, one for a narrow one.
  const GROUP = {
    wide: [[-52, 12], [-24, 23], [4, 22], [-17, -16], [19, -18], [30, 23], [49, 21], [55, -16]],
    tall: [[-39, 12], [-15, 26], [8, 25], [-12, -15], [22, -19], [27, 23], [59, 18], [51, -14]]
  };

  const stops = $$(".stop"), hero = $("#top"), endText = $("#end"), N = stops.length, END = 2 * N + 2;
  const things = stops.map((s, i) => Object.assign(ROOM[i], { id: s.id, name: s.dataset.name })), IDS = things.map(t => t.id);
  const RAVEN = IDS.indexOf("muninn"), TIN = IDS.indexOf("theme-engine"), ISLAND = IDS.indexOf("berk"), GOLEM = IDS.indexOf("golem"), FOLDER = IDS.indexOf("first-try");
  const places = [hero, ...stops, endText], panels = places.map(s => $(".words", s));

  /* ---------- what kind of window is this ---------- */

  const box = {}, probe = document.createElement("i"), full = document.createElement("i");
  probe.className = "probe"; full.className = "probe tall"; document.body.append(probe, full);
  let marks = [], deepAt = [], flatAt = [], pages = [];
  const keyboard = () => window.visualViewport && visualViewport.scale < 1.05 && document.activeElement && document.activeElement.matches("textarea, input:not([type=range])") ? Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) : 0;

  // side: words on the left, the thing on the right.  stack: the thing above, words below.
  function measure() {
    box.w = root.clientWidth; box.h = probe.offsetHeight; box.full = Math.max(full.offsetHeight, innerHeight);
    box.kb = keyboard() > 80 ? keyboard() : 0;
    const side = box.side = box.w >= 540 && box.w > box.h * 1.05, low = box.low = side && box.h < 480;
    root.dataset.shape = side ? low ? "side low" : "side" : "stack";
    root.style.setProperty("--kb", box.kb + "px");
    root.classList.toggle("typing", !!box.kb);
    const bar = $(".bar").offsetHeight, busy = box.kb || $("#studio").dataset.view === "sheet" && (low || !side && box.h < 700);
    root.classList.toggle("hushed", !!busy);
    const strip = busy ? 0 : $(".trail").offsetHeight, floor = box.h - box.kb;
    box.bar = bar; box.strip = strip;
    remind(true);
    pages = panels.map((p, i) => fold(p, side ? floor - bar - strip - (low ? 8 : 40) : Math.round(floor * .45 + (box.kb ? floor * .12 : 0))));
    remind();
    const free = panels.map((p, i) => {
      const h = p.offsetHeight, r = side
        ? { x: p.offsetLeft + p.offsetWidth + (low ? 14 : 28), y: bar + 4, r: box.w - (low ? 14 : Math.max(24, box.w * .04)), b: floor - strip - 10 }
        : { x: 14, y: bar + 2, r: box.w - 14, b: floor - strip - h - 12 };
      p.style.setProperty("--h", h + "px");
      return { ...r, w: r.r - r.x, h: Math.max(60, r.b - r.y) };
    });
    box.free = free;
    box.all = { x: 14, y: bar, w: box.w - 28, h: floor - bar - strip };
    deepAt = places.map((_, k) => [0, 1].map(late => station(k, free[k], false, late)));
    flatAt = places.map((_, k) => [0, 1].map(late => station(k, free[k], true, late)));

    // how far you scroll: a little less than a screen between things, and time to read at each
    const u = Math.max(420, box.h), road = Math.round(u * .85);
    let y = 0; marks = [[0, 0]];
    places.forEach((s, k) => {
      const n = pages[k].length, stay = k === 0 ? n > 1 ? .45 * (n - 1) * u : 0 : k > N ? 0 : u * Math.max(.62, .4 * n);
      if (k) { y += road; if (k > N) { marks.push([y, END]); return; } marks.push([y, 2 * k]); }
      y += Math.round(stay); marks.push([y, 2 * k + 1]);
      s.style.height = "";
    });
    if (marks[1][0] === 0) marks.shift();
    $("main").style.height = y + box.full + "px";
    // each section covers its stretch of the page, so a plain link or a search lands in the right place
    places.forEach((s, k) => { const a = marks.find(m => m[1] >= 2 * k)[0]; s.style.top = a + "px"; });
    box.end = y; box.tall = y + box.full;
  }

  // Words get as much room as is left, and no more. What does not fit is shown a page
  // at a time as you scroll on: the text is all there, nothing scrolls inside anything.
  function fold(p, limit) {
    const cell = $(".beats", p), beats = $$(".beats > p", p);
    p.classList.remove("folded", "tight", "snug"); cell.style.height = ""; beats.forEach(b => { b.style.transform = ""; });
    if (p.offsetHeight <= limit) return [null];
    p.classList.add("folded");
    const line = parseFloat(getComputedStyle(cell).lineHeight) || 24;
    cell.style.height = "0px";
    for (const c of ["tight", "snug"]) if (limit - p.offsetHeight < 2 * line) p.classList.add(c);
    const room = Math.max(2, Math.floor((limit - p.offsetHeight) / line)), tall = beats.map(b => Math.round(b.offsetHeight / line)), show = Math.min(room, Math.max(...tall));
    cell.style.height = Math.ceil(show * line) + "px";
    const out = [];
    beats.forEach((b, i) => { if (b.offsetHeight) for (let l = 0; l < tall[i]; l += show) out.push([i, Math.min(l, Math.max(0, tall[i] - show)) * line]); });
    return out.length ? out : [null];
  }

  /* ---------- where the camera stands ---------- */

  // The view as a list of numbers: the point it looks at, from what side and height, how many
  // pixels a centimetre is there, how far away the eye is (both as logarithms, so that twice
  // as near feels like twice as near), and where on the screen that point is.
  const TX = 0, TY = 1, YAW = 3, TIP = 4, SIZE = 5, FAR = 6, PX = 7, PY = 8, REST = 9, TEAM = 10;
  function station(k, r, flat, late) {
    if (k === 0) return whole(r, flat, false);
    if (k > N) return whole(r, flat, true);
    const t = things[k - 1], tall = late ? t.h : t.low || t.h, a = flat ? 0 : t.turn, b = flat ? 0 : t.tip;
    const w = t.w * Math.cos(a) + t.d * Math.sin(a), h = tall * Math.cos(b) + t.d * Math.sin(b) * .8;
    const size = SHARE * Math.min(r.w / w, r.h / h);
    return [t.x, tall / 2, 0, a, b, Math.log(size), Math.log(flat ? 1500 : Math.max(w, h) * 3.6), r.x + r.w / 2, r.y + r.h / 2, 1, 0];
  }
  // The start and the end: everything at once.
  function whole(r, flat, last) {
    const L = things[N - 1].x, x = last ? L - 30 : 30, tall = r.w / r.h < 1.25;
    box.team = tall ? GROUP.tall : GROUP.wide;
    const c = [x, 14, 0, flat ? 0 : last ? .22 : -.22, flat ? 0 : tall ? .4 : .3, 0, Math.log(flat ? 1500 : tall ? 190 : 200), 0, 0, 0, 1];
    return fitted(c, r, flat);
  }
  const spot = {};
  // where a point of the room is on the screen
  function project(c, x, y, z) {
    const sa = Math.sin(c[YAW]), ca = Math.cos(c[YAW]), sb = Math.sin(c[TIP]), cb = Math.cos(c[TIP]), D = Math.exp(c[FAR]), f = Math.exp(c[SIZE]) * D;
    const X = x - c[0], Yy = y - c[1], Z = z - c[2], fwd = X * sa + Z * ca, depth = D - (fwd * cb + Yy * sb), q = f / Math.max(depth, 1);
    spot.x = c[PX] + (X * ca - Z * sa) * q; spot.y = c[PY] - (Yy * cb - fwd * sb) * q; spot.q = q; return spot;
  }
  // In a drawing there is no behind, so there the back row stands a little higher instead.
  const RISE = .42, rise = i => -zs[i] * RISE * flatness;
  function bounds(c, t, x = t.x, z = 0, y = 0) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const a of [-.5, .5]) for (const h of [0, 1]) for (const d of [-.5, .5]) { const p = project(c, x + a * t.w * (h ? .8 : 1), y + h * t.h, z + d * t.d * (h ? .6 : 1)); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    return { x: x0, y: y0, r: x1, b: y1 };
  }
  function fitted(c, r, flat) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    things.forEach((t, i) => { const [x, z] = box.team[i], b = bounds(c, i === RAVEN ? t : { ...t, h: Math.min(t.h, t.own || t.h) }, c[0] + x, flat ? 0 : z, flat ? -z * RISE : 0); x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.r); y0 = Math.min(y0, b.y); y1 = Math.max(y1, b.b); });
    const k = Math.min(r.w * .98 / (x1 - x0), r.h * .94 / (y1 - y0));
    c[SIZE] = Math.log(k); c[PX] = r.x + r.w / 2 - k * (x0 + x1) / 2; c[PY] = r.y + r.h * .5 - k * (y0 + y1) / 2;
    return c;
  }

  // Between two things: step back until both fit, cross over, step in again.
  function view(s) {
    const k = clamp(Math.floor((s - 1) / 2), 0, N), go = s - 1 - 2 * k, t = ease(span(go, .06, .94)), m = flatness;
    const e = ease(span(go, 1.08, 1.85)), A = deepAt[k][1], B = deepAt[k + 1], a = flatAt[k][1], b = flatAt[k + 1];
    const c = A.map((x, i) => mix(mix(x, mix(B[0][i], B[1][i], e), t), mix(a[i], mix(b[0][i], b[1][i], e), t), m));
    if (go > 0 && go < 1) {
      const up = swell(span(go, .02, .98));
      if (k > 0 && k < N) {
        const p = things[k - 1], q = things[k], both = Math.min(box.all.w * .86 / (q.x - p.x + (p.w + q.w) / 2), box.all.h * .62 / Math.max(p.h, q.h));
        const back = Math.max(.12, Math.min(c[SIZE], c[SIZE]) - Math.log(both)) * up;
        c[SIZE] -= back; c[FAR] += back * (1 - m);
      }
      aside(c, up * (k > 0 && k < N ? .9 : .5));
      c[REST] = clamp(k > 0 && k < N ? Math.abs(go - .5) * 2.6 - .3 : c[REST]);
    }
    return c;
  }
  // No words on the way, so the picture may have the middle.
  function aside(c, up) { c[PX] = mix(c[PX], box.all.x + box.all.w / 2, up); c[PY] = mix(c[PY], box.all.y + box.all.h * .54, up); }

  const at = px => {
    if (px >= box.end - 1) return END;
    for (let i = 1; i < marks.length; i++) if (px <= marks[i][0]) return mix(marks[i - 1][1], marks[i][1], span(px, marks[i - 1][0], marks[i][0]));
    return END;
  };
  const pxOf = s => {
    for (let i = 1; i < marks.length; i++) if (s <= marks[i][1]) return mix(marks[i - 1][0], marks[i][0], span(s, marks[i - 1][1], marks[i][1]));
    return marks[marks.length - 1][0];
  };
  const begin = k => k <= 0 ? 1 : k > N ? END : 2 * k;      // the S of a stop
  const home = () => marks[0][1];
  const stopAt = s => clamp(Math.round((s - .5) / 2), 0, N + 1);
  const stopOf = id => id === "end" ? N + 1 : IDS.indexOf(id) + 1;

  /* ---------- where the camera is ---------- */

  let S = 1, aim = 1, lastY = 0, cam = null, pace = null, lag = null, seat = 1, trip = null;
  function film(dt) {
    let c;
    if (trip) {
      const to = view(trip.s), up = swell(trip.u) * trip.lift;
      c = to.map((x, i) => glide(trip.cam[i], trip.pace[i] * trip.T, x, trip.u));
      c[SIZE] -= up; c[FAR] += up * (1 - flatness);
      aside(c, Math.min(1, up * 1.4));
      if (trip.lift) c[TEAM] *= 1 - Math.min(1, up);          // from group to group they pass through the line
      if (trip.lift) c[REST] = Math.min(c[REST], Math.abs(trip.u - .5) * 2.6 - .3);
    } else {
      c = view(aim);
      if (seat !== aim) {
        const was = view(seat);
        lag = lag || { x: c.map(() => 0), v: c.map(() => 0) };
        lag.x = lag.x.map((x, i) => x + was[i] - c[i]);
        seat = aim;
      }
      if (lag) {                  // a heavy camera on a good arm: close by it keeps up, far off it takes a moment
        const off = Math.abs(lag.x[TX]) / 60 + Math.abs(lag.x[SIZE]) * .4, k = mix(14, 5, ease((off - .1) / .7)), e = Math.exp(-k * dt);
        let left = 0;
        lag = { x: lag.x.slice(), v: lag.v.slice() };
        for (let i = 0; i < c.length; i++) {
          const q = lag.v[i] + k * lag.x[i], x = lag.x[i] + q * dt;
          lag.x[i] = x * e; lag.v[i] = (q - k * x) * e;
          left = Math.max(left, (Math.abs(lag.x[i]) + Math.abs(lag.v[i]) * .1) * (i >= YAW && i <= FAR || i === REST ? 300 : i >= PX ? 1 : 8));
        }
        if (left < .15) lag = null; else c = c.map((x, i) => x + lag.x[i]);
      }
    }
    pace = lag && !trip ? lag.v : cam && dt ? c.map((x, i) => (x - cam[i]) / dt) : c.map(() => 0);
    cam = c;
  }
  // From here on the camera belongs to the scroll again, with the place and speed it has now.
  function handOver() { const to = view(seat = aim); lag = { x: cam.map((x, i) => x - to[i]), v: pace }; }

  // How far each thing's scene has come: 0 before you get there, 1 when you arrive, 2 when
  // it has played. It follows the scroll, but never faster than looks right.
  let acts = things.map(() => 0);
  const PACE = [1.8, 1, 2.4, 2.8, 2.6, 2.2, 2.2, 1.7];
  function advance(dt) {
    let busy = false;
    acts = acts.map((now, i) => {
      let goal = clamp((trip ? trip.s : S) - (2 * i + 1), 0, 2);
      if (goal > 1) goal = 1 + span(goal, 1.12, 1.9);                 // a moment to look first, and the end is really the end
      if (trip && trip.k === i + 1 && now < 1) goal = trip.u < .35 ? now : Math.min(goal, 1);
      // on a flight that only passes by, the golem need not fall apart to wake up
      if (trip && i === GOLEM && trip.k !== i + 1 && Math.abs(goal - now) > 1.9) return goal;
      const d = goal - now, step = Math.max(1 / (now < 1 || goal < 1 && now <= 1 ? 1 : PACE[i]), Math.abs(d) / 1.6) * dt;
      const next = Math.abs(d) <= step || !dt ? goal : now + Math.sign(d) * step;
      if (next !== goal) busy = true;
      return next;
    });
    return busy;
  }
  // Which perch the raven wants: home on its books, then one stop ahead of you all the way.
  function roost(s) {
    const h = RAVEN + 1, k = Math.floor((s - 1) / 2), next = s - 1 - 2 * k > .42;
    if (k < h || k === h && !next) return { on: RAVEN, lap: s > 2 * h + .4 };
    return k === N && next ? { on: RAVEN, lap: true } : { on: next ? k : k - 1, lap: true };
  }

  /* ---------- the drawings ---------- */

  const stage = $("#stage"), row = $("#row"), ART = { a: {}, b: {}, m: {} };
  let extra = false;
  const make = (n, attrs, parent) => { const e = document.createElementNS(NS, n); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
  // act two of every drawing is in its own file, and comes when the page is done
  const drawn = things.map(t => {
    const g = make("g", {}, row), shade = make("ellipse", { class: "shade", rx: t.w * .56, ry: 1.1, cy: .3 }, g);
    const a = make("use", { href: "#art-" + t.art }, g), b = make("use", { href: `#art-${t.art}-b` }, g), m = t.art === "golem" ? make("use", { href: "#art-golem-m" }, g) : null;
    return { g, shade, a, b, m };
  });
  const birdG = make("g", {}, row), bird = make("use", { href: "#art-raven" }, birdG), birdUp = make("use", { href: "#art-raven-b" }, birdG);
  const flown = { on: RAVEN, t: 1, x0: 0, y0: 0, x: 0, y: 0, flip: 1 };
  // where the raven sits on each drawing, before and after its scene
  const PERCH = /* perch */[[[0,35.4],[0,35.4]],[[1,9.92],[1,9.92]],[[-6.4,17.45],[-6.4,17.45]],[[-7,21.35],[-7,21.35]],[[1.5,22.23],[0,31.35]],[[0,21.12],[0,32.42]],[[0,21.7],[0,21.7]],[[-5.5,21],[-5.5,26.5]]]/* /perch */;
  let order = "";
  function sketch(dt) {
    let busy = false;
    const now = things.map((_, i) => i).sort((a, b) => zs[a] - zs[b] || a - b);
    if (now.join() !== order) { order = now.join(); row.append(...now.map(i => drawn[i].g), birdG); }
    const c = cam, q = Math.exp(c[SIZE]);
    stage.style.opacity = "";
    drawn.forEach((d, i) => {
      const x = c[PX] + (xs[i] - c[TX]) * q, y = c[PY] + (c[TY] - rise(i)) * q, t = things[i];
      const off = x + t.w * q * .8 < 0 || x - t.w * q * .8 > box.w;
      d.g.style.display = off ? "none" : "";
      if (off) return;
      d.g.setAttribute("transform", `translate(${x.toFixed(2)} ${(y - Math.max(0, hops[i].x) * 2.2 * q).toFixed(2)}) scale(${(q * (1 - hops[i].x * .02)).toFixed(4)} ${(q * (1 + hops[i].x * .04)).toFixed(4)})`);
      d.g.style.opacity = seen[i] < .995 ? seen[i].toFixed(3) : "";
      const act = acts[i], b = extra && t.art !== "books" ? span(act, 1.35, 1.6) : 0, m = d.m && extra ? Math.min(span(act, .45, .7), 1 - b) : 0;
      show(d.b, b); if (d.m) show(d.m, m); show(d.a, 1 - Math.max(b, m) > .5 ? 1 : (1 - Math.max(b, m)) * 2);
    });
    // the raven: hops off, crosses in an arc, lands
    const goal = roost(trip ? trip.s : aim).on, on = i => { const p = PERCH[i] || PERCH[0], e = span(acts[i], 1.35, 1.6); return [xs[i] + mix(p[0][0], p[1][0], e), mix(p[0][1], p[1][1], e) + rise(i)]; };
    if (goal !== flown.on) { flown.x0 = flown.x; flown.y0 = flown.y; flown.on = goal; flown.t = 0; }
    const [px, py] = on(flown.on);
    if (flown.t < 1) {
      flown.t = Math.min(1, flown.t + dt / clamp(.9 + Math.abs(px - flown.x0) / 200, 1, 2.2)); busy = true;
      const e = ease(flown.t); flown.x = mix(flown.x0, px, e); flown.y = mix(flown.y0, py, e) + Math.sin(e * Math.PI) * (6 + Math.abs(px - flown.x0) * .1);
      flown.flip = px > flown.x0 ? -1 : 1;
    } else { flown.x = px; flown.y = py; flown.flip = flown.on === RAVEN ? 1 : -1; }
    const up = flown.t > .04 && flown.t < .97, beat = up ? Math.sin(flown.t * 34) : 0, k = q * birdK;
    show(bird, up && extra ? 0 : 1); show(birdUp, up && extra ? 1 : 0);
    birdG.setAttribute("transform", `translate(${(c[PX] + (flown.x - c[TX]) * q).toFixed(2)} ${(c[PY] - (flown.y - c[TY]) * q).toFixed(2)}) scale(${(k * flown.flip).toFixed(4)} ${(k * (1 + beat * .16)).toFixed(4)})`);
    birdG.style.opacity = seen[flown.on] < .995 && flown.t === 1 ? seen[flown.on].toFixed(3) : "";
    return busy;
  }
  const birdK = 1, show = (e, o) => { e.style.display = o <= 0 ? "none" : ""; e.style.opacity = o >= 1 ? "" : o; };

  /* ---------- one picture ---------- */

  const spring = (k, c) => things.map(() => new Spring(0, k, c));
  const yaws = spring(60, 13), hops = spring(260, 13), look = { x: new Spring(0, 70, 15), y: new Spring(0, 70, 15) }, tilt = new Spring(0, 70, 15), sunset = new Spring(0, 26, 8), web = new Spring(0, 30, 7);
  const springs = () => [look.x, look.y, tilt, sunset, web, ...yaws, ...hops];
  let xs = things.map(t => t.x), zs = things.map(() => 0), seen = things.map(() => 1), deep = null, live = false, running = false, last = 0;

  // flat: 0 the room, 1 the drawings. It takes a second and a bit, and can turn round on the way.
  let flat = 1, flatTo = 1, flatness = 1;
  const MORPH = 1.25;

  function spread() {
    const c = cam, rest = clamp(c[REST]), here = c[TX];
    things.forEach((t, i) => {
      const d = t.x - here, away = ease(Math.abs(d) / (t.w / 2 + 14));
      const g = ease(c[TEAM]), [gx, gz] = box.team[i];
      xs[i] = mix(t.x + Math.sign(d) * PUSH * rest * away, here + gx, g); zs[i] = gz * g;
      seen[i] = 1 - ease(rest) * away;
    });
  }
  const state = { get S() { return S; }, get aim() { return aim; }, get trip() { return trip; }, get cam() { return cam; }, get acts() { return acts; }, get xs() { return xs; }, get zs() { return zs; }, rise, get seen() { return seen; }, get flat() { return flat; }, yaws, hops, look, tilt, sunset, web, box, pointer: null, still: true, blink: 0 };
  function paint(dt) {
    film(dt); spread();
    let busy = false;
    const inRoom = deep && deep.ready && flat < 1;
    if (inRoom) {
      if (deep.draw(state, dt)) busy = true;
      deep.canvas.style.opacity = flat > .9 ? clamp((1 - flat) * 10) : 1;
    }
    if (deep && deep.canvas) deep.canvas.style.visibility = inRoom ? "" : "hidden";
    stage.style.visibility = flat > .86 || !inRoom ? "" : "hidden";
    if (flat > .86 || !inRoom) { if (sketch(dt)) busy = true; }
    state.still = false;
    return busy;
  }

  let slow = 0, quick = 0;
  function wake() { if (running || !live || document.hidden) return; running = true; last = 0; requestAnimationFrame(frame); }
  function frame(now) {
    if (!live || document.hidden) { running = false; return; }
    const gap = last ? now - last : 16, dt = clamp(gap / 1000, .001, .05);
    last = now;
    if (resized()) relayout();
    travel(dt);
    aim = at(lastY = scrollY);
    const d = aim - S;
    S = Math.abs(d) < .0006 ? aim : S + d * (1 - Math.exp(-dt * 8.5));
    let busy = S !== aim || !!trip || !!lag;
    const k = current();
    yaws.forEach((y, i) => { if (y.to && !drag && Math.abs(S - (2 * i + 2.5)) > .8) y.to = 0; });
    if (S > 1.4 && S < END - .4 && !drag) look.x.to = look.y.to = 0;
    if (k !== ISLAND + 1) sunset.to = 0;
    if (k !== FOLDER + 1) web.to = 0;
    if (tilt.to && !drag && Math.abs(S - 2 * k - .5) > .7) tilt.to = 0;
    for (const s of springs()) if (s.step(dt)) busy = true;
    if (flat !== flatTo) { flat = flatTo > flat ? Math.min(1, flat + dt / MORPH) : Math.max(0, flat - dt / MORPH); flatness = ease(span(flat, 0, .82)); lag = null; seat = aim; busy = true; if (flat === flatTo) label(); }
    if (dyeing(dt)) busy = true;
    if (advance(dt)) busy = true;
    if (paint(dt)) busy = true;
    page(k);
    // a device that cannot keep up gets fewer pixels, not fewer frames
    if (busy && gap < 200 && flat < .9) { gap > 30 ? slow++ : quick++; if (slow > 40 && slow > quick * .6) { if (deep) deep.easier(); slow = quick = 0; } if (quick > 300) slow = quick = 0; }
    if (busy || !last) requestAnimationFrame(frame); else running = false;
  }
  // a blink is two frames, one shut and one open
  setInterval(() => { if (live && !running && flat < 1 && !document.hidden) { state.blink = 1; wake(); setTimeout(() => { state.blink = 0; wake(); }, 130); } }, 5200);

  /* ---------- the parts of the page that follow ---------- */

  const links = $$(".trail a");
  let shown = -1; const played = [], turned = [];
  // The stop you are at. On a journey: the one you left, then the one you are going to.
  const current = () => !trip || !trip.lift ? stopAt(S) : trip.u < .5 ? trip.left : trip.k;
  function page(k) {
    panels.forEach((p, i) => {
      const s = trip && trip.lift ? trip.u > .8 && trip.k === i ? trip.s : trip.u < .06 && trip.left === i ? S : -9 : S;
      const on = i === 0 ? s >= 0 && s < 1.12 : i > N ? s > END - .12 : s > 2 * i - .12 && s < 2 * i + 1.12;
      p.classList.toggle("on", on);
      const list = pages[i], n = !on || list[0] === null ? 0 : clamp(Math.floor(clamp(s - 2 * i) * list.length), 0, list.length - 1);
      if (on && turned[i] !== n || pages.fresh) {
        turned[i] = n;
        if (list[0] !== null) $$(".beats > p", p).forEach((b, j) => { b.classList.toggle("now", j === list[n][0]); if (j === list[n][0]) b.style.transform = `translateY(${-list[n][1]}px)`; });
        ticks(p, n, list.length);
      }
    });
    pages.fresh = false;
    if (k !== shown) {
      shown = k;
      links.forEach((a, i) => i + 1 === k ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
      root.dataset.at = k < 1 ? "top" : k > N ? "end" : IDS[k - 1];
    }
    things.forEach((t, i) => {
      const on = acts[i] > 1 + (i === GOLEM ? .83 : .5);
      if (played[i] === on) return;
      played[i] = on;
      const b = $(`[data-play="${t.id}"]`);
      if (b) b.textContent = on ? b.dataset.back : b.dataset.go;
      if (i === GOLEM) $("#asleep").textContent = on ? "It is awake, and waiting for instructions." : "This one is asleep. Golems start when you give them the word.";
    });
  }
  function ticks(p, n, of) {
    let t = $(".ticks", p);
    if (!t) { t = document.createElement("i"); t.className = "ticks"; t.setAttribute("aria-hidden", "true"); $(".beats", p).after(t); }
    if (t.children.length !== of) t.replaceChildren(...Array.from({ length: of > 1 ? of : 0 }, () => document.createElement("i")));
    [...t.children].forEach((e, i) => e.classList.toggle("now", i === n));
  }

  let idle, stale = false;
  function settled() {
    if (trip) return;
    if (stale) relayout();
    const s = at(scrollY), k = stopAt(s), id = k >= 1 && k <= N ? IDS[k - 1] : "";
    if (id && s > 2 * k - .15 && s < 2 * k + 1.15) remember(id);
    const url = id ? "#" + id : location.pathname + location.search;
    if ((id ? location.hash !== url : location.hash) || !history.state || history.state.s !== s) history.replaceState({ s }, "", url);
  }
  function onScroll() { clearTimeout(idle); idle = setTimeout(settled, 160); wake(); }

  /* ---------- journeys ---------- */

  // Every way of getting anywhere without scrolling there yourself ends here. The page
  // really scrolls, at a pace set by what there is to see; the camera steps back, goes
  // over, and steps in. Touch anything and it is yours again.
  const along = s => { const k = Math.floor(s / 2); return s <= 1 ? 0 : k + clamp(s - 2 * k - 1); };
  const HOP = 2.3, LONGEST = 3.8;
  function go(s, y = scrollY) {
    const here = at(y), k = stopAt(s), left = trip ? current() : stopAt(here);
    const n = Math.abs(along(s) - along(here)), scenes = n < .02 && !(trip && trip.lift);
    if (Math.abs(pxOf(s) - y) < 2 && !trip) return;
    if (calm.matches) { scrollTo({ top: Math.ceil(pxOf(s)), behavior: "instant" }); aim = S = at(lastY = scrollY); rest(); settled(); wake(); return; }
    const T = scenes ? Math.max(.7, PACE[clamp(k - 1, 0, N - 1)] * Math.min(1, Math.abs(s - here))) : n < 1 ? mix(1.1, HOP, n) : Math.min(LONGEST, HOP + .25 * (n - 1));
    if (!cam) film(0);
    const to = view(s), both = box.all.w * .86 / (Math.abs(to[TX] - cam[TX]) + 40), lift = Math.min(1.5, Math.max(.35 * Math.min(1, n), Math.min(1, n) * (Math.min(to[SIZE], cam[SIZE]) - Math.log(Math.max(both, .8)))));
    trip = { s, k, left, T, t: 0, u: 0, y, vy: trip && trip.v || 0, now: y, seen: null, born: performance.now(), cam, pace: pace.map(x => x), lift: scenes ? 0 : lift };
    lag = null;
    clearTimeout(idle); wake();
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
    if (j.u === 1) { land(); settled(); }
  }
  function land() { trip = null; aim = at(scrollY); S = aim; if (cam) handOver(); }
  function halt() { if (!trip) return; land(); clearTimeout(idle); idle = setTimeout(settled, 160); wake(); }
  let press = { x: -99, y: -99 };
  const echo = e => performance.now() - trip.born < 450 && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 12;
  function goStop(k, s = begin(k)) {
    go(s);
    const p = k < 1 ? $(".name") : places[k];
    if (k >= 1) p.tabIndex = -1;
    p.focus({ preventScroll: true });
  }
  function play(i) { const back = trip && !trip.lift ? trip.s > 2 * i + 2.5 : played[i]; go(back ? 2 * i + 2 : 2 * i + 3); }
  function goDropped() { const t = dropped()[0]; if (t) goStop(IDS.indexOf(t.id) + 1); else hops[RAVEN].v = 9; wake(); }
  addEventListener("popstate", e => {
    const s = e.state && e.state.s || begin(stopOf(location.hash.slice(1)));
    if (Math.abs(scrollY - lastY) > 1) scrollTo({ top: lastY, behavior: "instant" });
    go(s, lastY);
  });
  // Tab can lead to something further along. The words stand still, so the page has to follow.
  addEventListener("focusin", e => {
    const s = e.target.closest(".hero, .stop, .end"), k = places.indexOf(s);
    if (k < 0 || e.target === s || (trip ? trip.k : stopAt(at(scrollY))) === k) return;
    go(begin(k));
  });

  /* ---------- hands ---------- */

  function hit(x, y) {
    if (flat < .5 && deep && deep.ready) return deep.hit(x, y);
    let best = null;
    things.forEach((t, i) => {
      if (seen[i] < .5) return;
      const b = bounds(cam, t, xs[i], zs[i], rise(i));
      if (x > b.x && x < b.r && y > b.y && y < b.b) best = { stop: i, raven: flown.on === i && y < b.b - (t.h - RAVEN_IS) * Math.exp(cam[SIZE]) };
    });
    return best;
  }
  let drag = null, ate = 0, hold = null;
  const CONTROL = "a, button", SKIP = "a, button, textarea, input, label, .bar, .trail, .disc, .sheet, h1, h2, .words p";
  addEventListener("pointerdown", e => {
    if (e.button || !e.isPrimary) return;
    if (trip && echo(e)) return;                     // the second half of a double click
    press = { x: e.clientX, y: e.clientY };
    if (!e.target.closest(CONTROL)) halt();
    if (e.target.closest(SKIP)) return;
    const k = stopAt(S), on = k >= 1 && k <= N;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, k, on: false, yaw: on ? yaws[k - 1].x : 0, look: look.x.x, up: look.y.x, tilt: tilt.x, mouse: e.pointerType === "mouse" };
    const h = hit(e.clientX, e.clientY);
    if (h && h.stop === FOLDER && !h.raven) { clearTimeout(hold); hold = setTimeout(() => { hold = null; if (drag && drag.far < 10) { drag = null; then(); } }, 1900); }
  });
  let over = -1;
  addEventListener("pointermove", e => {
    if (e.pointerType !== "touch") {
      state.pointer = { x: e.clientX, y: e.clientY };
      const h = !drag && !trip && !e.target.closest(SKIP) ? hit(e.clientX, e.clientY) : null, o = h ? h.stop : -1;
      if (o !== over) { over = o; root.classList.toggle("over", o >= 0); if (o >= 0 && S < 1.5) hops[o].v = 5; }
      wake();
    }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.far = Math.max(drag.far, Math.hypot(dx, dy));
    if (drag.far > 10) { clearTimeout(hold); hold = null; }
    if (drag.far < 7) return;
    if (!drag.on) { drag.on = true; root.classList.add("held"); getSelection().removeAllRanges(); }
    if (drag.k >= 1 && drag.k <= N) {
      yaws[drag.k - 1].to = drag.yaw + dx * .0105;
      if (drag.mouse) tilt.to = clamp(drag.tilt + dy * .0016, -.08, .5);
    } else {
      look.x.to = clamp(drag.look - dx / box.w * 1.5, -1, 1);
      if (drag.mouse) look.y.to = clamp(drag.up + dy / box.h * 1.4, -.5, 1);
    }
    wake();
  }, { passive: true });
  function up(e) {
    clearTimeout(hold); hold = null;
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null; root.classList.remove("held");
    if (e.type === "pointercancel") return;
    if (d.on) {
      ate = performance.now();
      if (d.k >= 1 && d.k <= N) {                    // let go near a half turn and it settles there
        const s = yaws[d.k - 1], turn = s.to + s.v * .12, near = Math.round(turn / Math.PI) * Math.PI;
        s.to = Math.abs(turn - near) < .5 ? near : turn;
      }
      wake(); return;
    }
    tap(e.clientX, e.clientY);
  }
  addEventListener("pointerup", up); addEventListener("pointercancel", up);
  addEventListener("contextmenu", e => { if (hold || opening) e.preventDefault(); });
  // a finger resting on the scene must not start selecting the nearest words
  addEventListener("selectstart", e => { const t = e.target.closest ? e.target : e.target.parentElement; if (drag && !(t && t.closest(".words, .bar"))) e.preventDefault(); });
  function tap(x, y) {
    const h = hit(x, y), k = stopAt(S);
    if (!h) return;
    if (h.raven) { if (k === 0) goStop(RAVEN + 1); else goDropped(); return; }
    if (h.stop + 1 !== k) return goStop(h.stop + 1);
    hops[h.stop].v = h.sun ? 0 : 11;
    if (h.sun) sunset.to = sunset.to ? 0 : 1;
    if (h.stop === FOLDER) web.to = web.to ? 0 : 1;
    if (flat === 1) play(h.stop);
    wake();
  }
  let typed = "", opening = false;
  // something in the old folder
  function then() {
    if (opening) return;
    opening = true;
    go(2 * FOLDER + 3);
    const s = document.createElement("script");
    s.src = "then/then.js"; s.onload = () => window.then2021({ from: () => bounds(cam, things[FOLDER], xs[FOLDER], zs[FOLDER], rise(FOLDER)), done: () => { opening = false; } });
    s.onerror = () => { opening = false; };
    document.body.append(s);
  }
  addEventListener("keydown", e => {
    const typing = e.target.closest && e.target.closest("textarea, input"), chord = e.metaKey || e.ctrlKey || e.altKey || e.shiftKey;
    if (opening) return;
    if (!typing && !chord && e.key.length === 1) { typed = (typed + e.key).slice(-4); if (typed === "2021") { typed = ""; then(); return; } }
    const wheel = e.target.closest && e.target.closest(".disc");
    const d = !typing && !chord && !wheel && { ArrowRight: 1, ArrowLeft: -1 }[e.key], s = trip ? trip.s : at(scrollY), k = stopAt(s), hits = e.key === "Enter" || e.key === " ";
    if (!d && e.key !== "Tab" && e.key !== "Escape" && !["Shift", "Control", "Alt", "Meta"].includes(e.key) && !(hits && e.target.closest(CONTROL))) halt();
    if (e.defaultPrevented || typing || chord || wheel) return;
    if (d) { e.preventDefault(); if (!e.repeat || !trip) goStop(clamp(k + d, 0, N + 1)); }
    else if (e.key === "Escape" && s > 1) { e.preventDefault(); goStop(0); }
  });

  /* ---------- the clock works this time ---------- */

  const clock = $("#clock");
  (function tick() { const d = new Date(); clock.textContent = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); setTimeout(tick, 60000 - d.getTime() % 60000 + 50); })();

  /* ---------- the raven's memory ---------- */

  const been = [];                // gone when you leave
  const list = n => n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " and " + n[n.length - 1];
  const others = things.filter(t => t.id !== "muninn"), dropped = () => others.filter(t => !been.includes(t.id));
  function remind(longest) {
    const not = dropped(), n = others.length - not.length, w = ["none", "one", "two", "three", "four", "five", "six", "all"];
    $("#memory").textContent = longest ? "This raven keeps count too. You have seen three of the seven other things. Next it would show you the clay figure."
      : !not.length ? "This raven keeps count too. You have seen everything. Nothing got dropped."
        : `This raven keeps count too. You have seen ${w[n]} of the seven other things. Next it would show you ${not[0].name}.`;
  }
  function remember(id) {
    if (id && !been.includes(id)) been.push(id);
    const not = dropped().map(t => t.name);
    $("#dropped").textContent = !not.length ? "The raven kept count. You stopped at everything, so nothing got dropped." : "The raven kept count. You went straight past " + list(not) + ".";
    $$("[data-dropped]").forEach(b => { b.hidden = !not.length; });
    remind();
  }

  /* ---------- wearing colours ---------- */

  const studio = $("#studio"), editor = $("#theme-file"), verdict = $("#verdict"), files = $("#files"), swatches = $("#swatches"), sheet = $("#sheet");
  let name = "lamp-black.json", worn = pal.FILES[name], dye = null, past = [], onPage = worn;
  let toned = 0, late = 0;
  function dress(c) {
    onPage = c;
    const s = root.style, t = pal.pack(c), tone = pal.tones(c), night = tone.night;
    pal.KEYS.forEach(k => s.setProperty("--" + k, t[k]));
    const soft = pal.blend(t.ink, t.wall, night ? .26 : .1);
    s.setProperty("--soft", Math.min(pal.ratio(soft, t.wall), pal.ratio(soft, t.paper)) >= 4.6 ? soft : t.ink);
    s.setProperty("--on", pal.on(tone.paint, c)); s.setProperty("--paint", tone.paint);
    s.setProperty("--line", pal.blend(t.wall, t.ink, night ? .2 : .24));
    root.classList.toggle("night", night);
    // while colours run, the little drawings follow ten times a second: enough to see, a lot less to draw
    clearTimeout(late);
    if (flat || !live || performance.now() - toned > 100) draw(c, tone); else late = setTimeout(() => draw(onPage, pal.tones(onPage)), 110);
  }
  // the drawings have two tones of everything, like the room when its light is out
  function draw(c, tone) {
    toned = performance.now();
    for (const k in tone) if (typeof tone[k] === "string") {
      const lift = tone.night && (k === "dark" || k === "gloss") ? 5 : 1, two = f => "#" + pal.linear(tone[k]).map(v => pal.byte(v * f * lift)).join("");
      root.style.setProperty("--t-" + k, two(1)); root.style.setProperty("--d-" + k, two(.56));      // black things on a black wall need a little more
    }
    $('meta[name="theme-color"]').content = pal.pack(c).wall;
  }
  // how: "spill" pours new paint over the room, "live" follows a finger, "" is simply so
  function wear(c, how) {
    const flip = pal.light(c[1]) > pal.light(c[0]) !== pal.light(onPage[1]) > pal.light(onPage[0]);
    if (how === "spill" && !calm.matches) dye = { from: onPage, to: c, t: 0, flip };
    else { dye = null; dress(c); }
    if (deep) deep.wear(c, how, onPage);
    worn = c; wake();
  }
  // Light rooms and dark rooms never meet halfway: words would drown there. Those change fast, at the middle.
  function dyeing(dt) {
    if (!dye) return false;
    dye.t += dt;
    const { from, to, flip } = dye;
    if (flip) { if (dye.t > .22) { dress(to); dye = null; } return true; }
    const t = clamp(dye.t / .7);
    dress(t < 1 ? from.map((c, i) => pal.blend(c, to[i], ease(t))) : to);
    if (t === 1) dye = null;
    return true;
  }
  const same = (a, b) => a.every((x, i) => x.toLowerCase() === b[i].toLowerCase());
  let quiet = true;               // nothing has been touched yet
  const say = s => { verdict.textContent = s; if (!quiet && !verdict.classList.contains("said")) { verdict.classList.add("said"); if (live && (!box.side || box.low || verdict.closest(".snug"))) relayout(true); } };
  function tell(n, c) { say(`${n} loaded. Ink on wall ${pal.show(pal.ratio(c[1], c[0]))}, ink on paper ${pal.show(pal.ratio(c[1], c[2]))}.`); }
  function called(n) {
    name = n; $("#current").textContent = n; $(".worn").setAttribute("aria-label", "Themes. Wearing " + n); $("#sheet-name").textContent = n;
    $$("button", files).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.file === n)));
  }
  const keep = () => { const p = past[past.length - 1]; if (!p || p.name !== name || !same(p.colours, worn)) past.push({ name, colours: worn }); if (past.length > 40) past.shift(); $("#undo").disabled = false; };
  function put(n, c, how = "spill") {
    called(n); editor.value = pal.write(c); swatch(c); wear(c, how); hops[TIN].v = 8; tell(n, c);
    if (location.search) history.replaceState(history.state, "", location.pathname + location.hash);
  }
  function read(text) { let t, wrong; try { t = JSON.parse(text); wrong = pal.fault(t); } catch (e) { wrong = "that is not valid JSON"; } return { t, wrong, colours: t && pal.KEYS.map(k => t[k]) }; }
  function load(n, text) {
    const { wrong, colours } = read(text);
    if (wrong) {
      say(`${n} refused: ${wrong}. Nothing crashed. Still wearing ${name}.`);
      hops[TIN].v = -9;
      if (deep && colours && colours.every(c => pal.HEX.test(c))) deep.refuse(colours);
      wake(); return false;
    }
    if (n === name && same(colours, worn)) return true;
    keep(); put(n, colours.map(c => c.toLowerCase())); return true;
  }
  Object.keys(pal.FILES).forEach(n => {
    const b = document.createElement("button"), chip = document.createElement("span"), label = document.createElement("span");
    b.type = "button"; b.dataset.file = n; b.setAttribute("aria-pressed", String(n === name)); b.title = n;
    chip.className = "chip"; label.className = "file"; label.textContent = n;
    pal.FILES[n].forEach(c => { const i = document.createElement("i"); i.style.background = c; chip.append(i); });
    b.append(chip, label);
    b.addEventListener("click", () => { if (!load(n, pal.write(pal.FILES[n]))) return; });
    files.append(b);
  });
  $("#random").addEventListener("click", () => {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0], r = pal.random(seed);
    keep(); put("random.json", r.colours);
    say(`Random: ${r.mood}, ${r.harmony}. Ink on wall ${pal.show(pal.ratio(r.colours[1], r.colours[0]))}. Undo brings back the one before.`);
  });
  $("#undo").addEventListener("click", () => { const p = past.pop(); if (p) put(p.name, p.colours); $("#undo").disabled = !past.length; if (!past.length) $("#random").focus({ preventScroll: true }); });

  /* ---------- the file, its swatches and the wheel ---------- */

  let pane = "", role = 0, before = null;
  function open(which) {
    pane = which; studio.dataset.view = which ? "sheet" : "files"; studio.dataset.pane = which;
    $("#edit").setAttribute("aria-expanded", String(which === "edit" || which === "wheel")); $("#suggest").setAttribute("aria-expanded", String(which === "suggest"));
    $("#sheet-back").hidden = which !== "wheel";
    $("#sheet-name").textContent = which === "suggest" ? "Suggest it to AJ" : which === "wheel" ? pal.KEYS[role] : name;
    relayout(true);
  }
  $("#edit").addEventListener("click", () => { swatch(worn); open("edit"); $("#sheet-close").focus({ preventScroll: true }); });
  $("#suggest").addEventListener("click", () => { open("suggest"); $("#palette-name").focus({ preventScroll: true }); });
  $("#sheet-close").addEventListener("click", () => { const back = pane === "suggest" ? "#suggest" : "#edit"; open(""); $(back).focus({ preventScroll: true }); });
  $("#sheet-back").addEventListener("click", () => { open("edit"); swatches.children[role].focus({ preventScroll: true }); });
  sheet.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); $(pane === "wheel" ? "#sheet-back" : "#sheet-close").click(); } });
  pal.KEYS.forEach((k, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "swatch"; b.append(document.createElement("i"));
    b.addEventListener("click", () => { role = i; turn(); open("wheel"); disc.focus({ preventScroll: true }); });
    swatches.append(b);
  });
  function swatch(c) { [...swatches.children].forEach((b, i) => { const ok = pal.HEX.test(c[i]); b.hidden = !ok; if (ok) { b.style.setProperty("--c", c[i]); b.setAttribute("aria-label", `Change ${pal.KEYS[i]}, ${c[i]}`); } }); }
  editor.value = pal.write(worn); swatch(worn);
  let timer;
  editor.addEventListener("input", () => {
    clearTimeout(timer);
    const { colours } = read(editor.value); if (colours) swatch(colours.map(String));
    timer = setTimeout(() => { const caret = editor.selectionStart, text = editor.value; if (load("yours.json", text)) { editor.value = text; editor.setSelectionRange(caret, caret); } }, 450);
  });

  const disc = $("#disc"), dot = $("i", disc), slider = $("#lightness"), says = $("#wheel-says");
  let L = 0, C = 0, H = 0, held = "";
  const RIM = .2;                 // the strongest colour on the rim
  function turn() { [L, C, H] = pal.lch(worn[role]); slider.value = L * 100; dial(); }
  function dial() {
    const c = Math.min(C, pal.reach(L, H)), a = H * Math.PI / 180, r = Math.min(1, Math.sqrt(c / RIM)) * 50;
    dot.style.left = 50 + Math.cos(a) * r + "%"; dot.style.top = 50 - Math.sin(a) * r + "%";
    const hex = pal.hex(L, C, H);
    disc.style.setProperty("--c", hex); slider.style.setProperty("--c", hex); slider.style.setProperty("--a", pal.hex(.12, C, H)); slider.style.setProperty("--b", pal.hex(.55, C, H)); slider.style.setProperty("--d", pal.hex(.96, C, H));
    disc.setAttribute("aria-valuetext", hex);
    return hex;
  }
  // Every frame of a drag repaints everything. If the words would drown, they keep the last
  // ink that could be read, and the page says so; letting go writes that ink into the file.
  let due = false, base = null;
  function mixing() {
    if (due) return;
    due = true;
    requestAnimationFrame(() => {
      due = false;
      base = base || (keep(), worn.slice());
      const hex = dial(), want = base.slice(); want[role] = hex;
      const safe = c => pal.ratio(c[1], c[0]) >= 4.5 && pal.ratio(c[1], c[2]) >= 4.5;
      held = "";
      let wearing = want;
      if (!safe(want)) {
        wearing = want.slice(); wearing[1] = role === 1 ? worn[1] : worn[1];
        if (!safe(wearing)) wearing[1] = [base[1], "#f4efe6", "#141518", "#ffffff", "#000000"].find(k => safe([wearing[0], k, wearing[2]])) || worn[1];
        if (!safe(wearing)) wearing = worn;                   // wall and paper so far apart that no ink suits both
        held = wearing === worn ? `No ink can be read on both wall and paper there, so the room stays as it was.` : role === 1 ? `That ink is ${pal.show(Math.min(pal.ratio(hex, want[0]), pal.ratio(hex, want[2])))} and needs 4.5:1, so the words keep their last readable one.` : `The ink was too close to that, so the words took one you can read.`;
      }
      called("yours.json"); $("#sheet-name").textContent = pal.KEYS[role];
      wear(wearing, "live"); swatch(want); editor.value = pal.write(want);
      says.textContent = held || `${hex}. Ink on wall ${pal.show(pal.ratio(wearing[1], wearing[0]))}.`; says.classList.toggle("warn", !!held);
      if (loose) letGo();
    });
  }
  let loose = false;
  function letGo() {
    if (due) { loose = true; return; }
    loose = false; base = null;
    editor.value = pal.write(worn); swatch(worn);
    if (held && role === 1 || held && worn[role] !== pal.hex(L, C, H)) turn();
    tell("yours.json", worn);
    if (location.search) history.replaceState(history.state, "", location.pathname + location.hash);
  }
  const aimAt = e => {
    const r = disc.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2;
    H = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; const d = Math.min(1, Math.hypot(x, y)); C = d * d * RIM; mixing();
  };
  disc.addEventListener("pointerdown", e => { if (e.button) return; disc.setPointerCapture(e.pointerId); disc.focus({ preventScroll: true }); aimAt(e); e.preventDefault(); });
  disc.addEventListener("pointermove", e => { if (disc.hasPointerCapture(e.pointerId)) aimAt(e); });
  for (const t of ["pointerup", "pointercancel"]) disc.addEventListener(t, () => { if (base || due) letGo(); });
  disc.addEventListener("keydown", e => {
    const k = { ArrowLeft: [4, 0], ArrowRight: [-4, 0], ArrowUp: [0, .008], ArrowDown: [0, -.008] }[e.key];
    if (!k) return;
    e.preventDefault(); C = Math.min(C, pal.reach(L, H)); const f = e.shiftKey ? 4 : 1; H = (H + k[0] * f + 360) % 360; C = clamp(C + k[1] * f, 0, RIM); mixing(); letGo();
  });
  slider.addEventListener("input", () => { L = slider.value / 100; mixing(); });
  slider.addEventListener("change", () => letGo());

  /* ---------- passing a palette on ---------- */

  const HERE = "https://ajdroid270.github.io/", REPO = "https://github.com/ajdroid270/ajdroid270.github.io";
  const nameIt = $("#palette-name"), called2 = () => pal.name(nameIt.value).toLowerCase().replace(/ /g, "-") || "no-name-yet";
  const linkTo = () => (/^http/.test(location.protocol) ? location.origin + location.pathname : HERE) + pal.link(called2(), worn);
  function issue() {
    const n = called2(), body = `A palette for your list.\n\n\`\`\`json\n${pal.write(worn)}\n\`\`\`\n\nWear it: ${linkTo()}\n\nThe line for palette.js:\n\n\`\`\`js\n"${n}.json": ${JSON.stringify(worn).replace(/,/g, ", ")},\n\`\`\`\n`;
    return `${REPO}/issues/new?title=${encodeURIComponent("Palette: " + n)}&body=${encodeURIComponent(body)}`;
  }
  $("#suggest-form").addEventListener("submit", e => { e.preventDefault(); window.open(issue(), "_blank", "noopener"); });
  $("#share").addEventListener("click", async () => {
    const url = linkTo(), b = $("#share"), done = t => { b.textContent = t; setTimeout(() => { b.textContent = "Share a link"; }, 2200); };
    if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title: called2(), url }); return; } catch (e) { if (e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(url); done("Link copied"); } catch (e) { $("#suggest-says").textContent = url; done("Copy it above"); }
  });

  /* ---------- flat, or not ---------- */

  const KEEP = "desk", mode = $("#mode");
  let asked = false;
  const choice = () => { try { return localStorage.getItem(KEEP); } catch (e) { return null; } };
  const choose = v => { try { localStorage.setItem(KEEP, v); } catch (e) { /* private window: it just will not be remembered */ } };
  function able(fussy) {
    try {
      const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: fussy });
      if (!gl) return false;
      const end = gl.getExtension("WEBGL_lose_context"); if (end) end.loseContext();
      return true;
    } catch (e) { return false; }
  }
  function label() { const f = flatTo === 1; mode.textContent = f ? "3D" : "Flat"; mode.setAttribute("aria-label", f ? "Switch to the 3D desk" : "Switch to the flat desk"); root.classList.toggle("flat", f); }
  function fetch3d() {
    if (asked) return;
    asked = true;
    const s = document.createElement("script"); s.src = "desk3d.js?2"; s.onerror = () => failed(); document.body.append(s);
  }
  function to(f) { flatTo = f; if (!f && !(deep && deep.ready)) { fetch3d(); label(); return; } if (calm.matches) { flat = flatTo; flatness = flat; } label(); wake(); }
  function failed() { asked = false; deep = null; mode.hidden = true; flat = flatTo = flatness = 1; label(); wake(); }
  mode.addEventListener("click", () => { choose(flatTo ? "3d" : "flat"); to(flatTo ? 0 : 1); });
  calm.addEventListener("change", () => { mode.hidden = calm.matches || !able(false); if (calm.matches) { flat = flatTo = flatness = 1; label(); wake(); } else if (choice() !== "flat" && !mode.hidden) to(0); });
  window.desk = {
    things, state, Spring, roost, IDS, wake, project, tones: () => pal.tones(worn), wall: () => onPage[0], linear: pal.linear,
    order() { const k = clamp(stopAt(S), 1, N) - 1; return things.map((_, i) => i).sort((a, b) => Math.abs(a - k) - Math.abs(b - k)); },
    arrived(d) { deep = d; stage.after(d.canvas); d.wear(worn, "", onPage); },
    ready() { if (flatTo === 0) { state.still = true; if (calm.matches) return; label(); } relayout(true); wake(); },
    lost() { flat = flatTo = flatness = 1; mode.hidden = true; label(); wake(); }, found() { mode.hidden = calm.matches; }, failed
  };

  /* ---------- arriving, and changing size ---------- */

  let sizeW = 0, sizeH = 0, sizeK = 0;
  const resized = () => root.clientWidth !== sizeW || probe.offsetHeight !== sizeH || keyboard() > 80 !== sizeK > 80;
  function rest() { S = seat = aim; lag = cam = null; acts = things.map((_, i) => { const g = clamp(S - (2 * i + 1), 0, 2); return g > 1 ? 1 + span(g, 1.12, 1.9) : g; }); state.still = true; flown.on = roost(S).on; flown.t = 1; }
  // The place on the walk is kept, whatever happens to the pixels.
  function relayout(soft) {
    stale = false;
    const s = trip ? trip.s : aim, was = cam, fresh = resized();
    if (trip) land();
    measure(); pages.fresh = true;
    scrollTo({ top: Math.ceil(pxOf(s)), behavior: "instant" });
    sizeW = root.clientWidth; sizeH = probe.offsetHeight; sizeK = keyboard();
    aim = at(lastY = scrollY);
    if (deep) deep.size(box);
    if (fresh && !soft || !was || calm.matches) rest();         // a new window is a new picture, not a movement
    else { seat = aim; const to2 = view(aim); lag = { x: was.map((x, i) => x - to2[i]), v: was.map(() => 0) }; }
    wake();
  }

  $$('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const id = a.getAttribute("href").slice(1), k = stopOf(id);
    if (location.hash !== "#" + id && (k || location.hash)) history.pushState({ s: begin(k) }, "", k ? "#" + id : location.pathname + location.search);
    goStop(k, k ? begin(k) : home());
  }));
  $$("[data-play]").forEach(b => b.addEventListener("click", () => play(IDS.indexOf(b.dataset.play))));
  $$("[data-dropped]").forEach(b => b.addEventListener("click", goDropped));

  history.scrollRestoration = "manual";
  root.classList.add("walk");
  const gift = pal.read(location.search);
  if (gift) {
    const wrong = pal.fault(pal.pack(gift.colours));
    if (wrong) say(`${gift.name}.json refused: ${wrong}. Nothing crashed. Still wearing ${name}.`);
    else { worn = gift.colours; called(gift.name + ".json"); editor.value = pal.write(worn); swatch(worn); tell(gift.name + ".json", worn); }
  } else tell(name, worn);
  dress(worn); remember(""); quiet = false;
  const kept = history.state && history.state.s, hash = location.hash.slice(1);
  live = true;
  const s0 = kept !== undefined && kept !== null ? kept : stopOf(hash) ? begin(stopOf(hash)) : 0;
  measure(); pages.fresh = true;
  scrollTo({ top: Math.ceil(pxOf(Math.max(s0, home()))), behavior: "instant" });
  sizeW = root.clientWidth; sizeH = probe.offsetHeight; aim = at(lastY = scrollY); rest(); paint(0); page(stopAt(S)); label(); settled();
  requestAnimationFrame(() => root.classList.add("set"));

  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", () => { if (resized()) relayout(); wake(); });
  if (window.visualViewport) visualViewport.addEventListener("resize", () => { if (resized()) relayout(true); });
  addEventListener("wheel", halt, { passive: true });
  addEventListener("touchmove", halt, { passive: true });
  addEventListener("touchstart", e => { if (trip && !e.target.closest(CONTROL) && !echo(e.touches[0])) halt(); }, { passive: true });
  addEventListener("dragstart", e => e.preventDefault());
  document.addEventListener("visibilitychange", wake);
  if (document.fonts) document.fonts.ready.then(() => relayout(true));

  const want = choice(), saving = navigator.connection && navigator.connection.saveData, later = f => { const g = () => (window.requestIdleCallback || setTimeout)(f); if (document.readyState === "complete") g(); else addEventListener("load", g); };
  later(() => { const s = document.createElement("script"); s.src = "art.js?2"; s.onload = () => { extra = true; wake(); }; document.body.append(s); });
  // models cannot be read straight from a disk, so there the desk stays flat
  mode.hidden = calm.matches || !/^http/.test(location.protocol) || !able(false);
  if (!mode.hidden && want !== "flat" && (want === "3d" || !saving && able(true))) { flatTo = 0; label(); later(fetch3d); }
})();
