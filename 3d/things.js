// The eight things, put together from their parts, and how they move.
// Everything is in centimetres and stands on y = 0. set(a, near): a is how far its scene has
// played (0 to 1), near is how far you have come on the way in. Same numbers, same pose, except
// for what sails: that takes its own time, and says so by returning true.
import { Group, Mesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { surface, clamp, mix, ease, span, over } from "./look.js";

const PI = Math.PI, loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const pivot = (parent, x = 0, y = 0, z = 0) => { const g = new Group(); g.position.set(x, y, z); parent.add(g); return g; };

// Loads a file and hands out its parts by name. A part can be used more than once.
export async function open(name, url) {
  const all = {};
  (await loader.loadAsync(url)).scene.traverse(o => { if (o.isMesh) all[o.name] = o; });
  const skin = surface(), root = new Group();
  const part = (n, parent = root, x = 0, y = 0, z = 0) => {
    const g = pivot(parent, x, y, z), m = new Mesh(all[n].geometry, skin), s = all[n];
    m.position.copy(s.position); m.scale.copy(s.scale); m.quaternion.copy(s.quaternion);
    m.castShadow = m.receiveShadow = true; m.name = n; g.add(m); return g;
  };
  return { root, part, skin, ...MAKE[name](root, part) };
}

const MAKE = {
  /* ---------- AlterEgo: a mask with somebody else on the back ---------- */
  mask(root, part) {
    part("stand"); const head = part("face", root, 0, 23.5, 0);
    return { perch: [head, 0, 11.9, 0], set(a) { head.rotation.y = PI * over(span(a, .08, .92), .9); } };
  },

  /* ---------- Muninn's perch ---------- */
  books(root, part) { part("books"); return { perch: [root, 1, 9.92, 0], set() {} }; },

  raven(root, part) {
    // it is a carved bird: the shoulders are hinged, the neck turns, the rest leans
    const body = pivot(root), trunk = part("body", body), neck = pivot(body, -4.6, 13.2, 0), legs = part("legs");
    const head = part("head", neck, 4.6, -13.2, 0), eyes = part("eyes", neck, 4.6, -13.2, 0), lids = part("lids", neck, 4.6, -13.2, 0);
    const wings = [1, -1].map(k => {
      const arm = pivot(body, -2.6, 12.4, k * 2.6), s = k > 0 ? "L" : "R"; part("inner" + s, arm);
      const hand = pivot(arm, 0, 0, k * 10.6); part("outer" + s, hand); return { arm, hand, k };
    });
    return {
      body, neck, perch: null,
      // open: 0 perched, 1 flying. flap: where in the beat. look: head turn and nod. blink 0..1
      pose({ open = 0, flap = 0, yaw = 0, look = 0, nod = 0, blink = 0, crouch = 0, climb = 0, bank = 0 }) {
        root.rotation.y = yaw;
        body.rotation.set(bank, 0, (.72 - .4 * climb) * open - .12 * crouch);
        body.position.y = -1 * crouch + .4 * open;
        neck.rotation.set(0, look, nod - .6 * open);
        const tuck = mix(1, .45, open) * (1 - .2 * crouch);
        legs.scale.set(1, tuck, 1); legs.rotation.z = body.rotation.z * open;
        legs.position.set(-Math.sin(legs.rotation.z) * 4 * (1 - tuck) * open, Math.cos(legs.rotation.z) * 4 * (1 - tuck) * open + .5 * open, 0);
        for (const w of wings) {
          const up = Math.sin(flap * 2 * PI), late = Math.sin(flap * 2 * PI - 1);
          w.arm.visible = open > .02; w.arm.scale.setScalar(Math.max(.01, open));
          w.arm.rotation.set(-w.k * (.16 + up * .62), w.k * .25 * (1 - open), -.55 * open);
          w.hand.rotation.x = -w.k * (late * .5 - .06);
        }
        eyes.visible = blink < .5; lids.visible = blink >= .5;
      },
      trunk
    };
  },

  /* ---------- theme-engine: a tin that gets tipped over ---------- */
  tin(root, part) {
    const can = pivot(root); part("tin", can); part("paint", can);
    const bail = part("bail", can, 0, 14.6, 0), brush = part("brush", can, 1.9, 5.2, -1.6); bail.rotation.x = -.42; 
    return {
      perch: [can, -6.4, 17.45, 3.6],
      set(a) {
        const stir = Math.sin(a * PI * 6) * Math.sin(clamp(a) * PI);
        // it leans on the rim, and only leaves it to stir
        brush.rotation.set(-.14 + stir * .16, -.5 + a * .4, -.4 + Math.abs(stir) * .22, "ZXY");
      }
    };
  },

  /* ---------- Berk: an island with boats that need telling ---------- */
  berk(root, part) {
    part("sea"); part("land"); part("town");
    part("pole", root, 11.5, 0, -9.5); const sun = part("sun", root, 11.5, 28, -9.5);
    const boats = [0, 1, 2, 3].map(() => part("boat"));
    // angle on the water, how many times round, how much it wanders off, how big
    const route = [[1.05, 0, .35, 1], [-2.3, 1, .7, .82], [2.7, -1, .9, .82], [-1.2, 1, .5, .82]];
    const at = (i, a) => {
      const [begin, round, stray] = route[i], slot = [1.02, -.98, .42, -.4][i];
      const e = ease(a), th = mix(begin, slot + round * 2 * PI, e), w = Math.sin(a * PI) * stray;
      return [th + w * Math.sin(a * 9 + i), 16.6 + .7 * Math.sin(a * 13 + i * 2) * Math.sin(a * PI)];
    };
    const spot = (i, a) => { const [t, r] = at(i, clamp(a)); return [Math.sin(t) * r, Math.cos(t) * r]; };
    // the way the bows point when it sails from here, on with the scene or back again
    const course = (i, a, way) => { const p = spot(i, a), q = spot(i, a + .012 * way); return Math.atan2(p[1] - q[1], q[0] - p[0]); };
    const near = a => a - 2 * PI * Math.round(a / (2 * PI));
    // at anchor: scattered before they are called, in line after, and in between the way they were going
    const anchor = (i, a) => a < .02 ? [-.5, .5, -.5, .3][i] : a > .98 ? at(i, a)[0] : course(i, a, 1);
    const crew = boats.map(() => ({ a: 0, yaw: 0 }));
    let fresh = true;
    return {
      perch: [root, -7, 21.35, -3], sun, sunset(x) { sun.position.y = 28 - 17 * x; }, reset() { fresh = true; },
      // A boat turns first and sails second: it only makes way once its bows point there.
      set(a, _, { dt = 0 } = {}) {
        const jump = fresh || !dt; let busy = false;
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
          m.position.set(x, 3 + .12 * Math.sin(c.a * 30 + i * 2) * s, z);
          m.rotation.set(0, c.yaw, .07 * Math.sin(c.a * 26 + i) * s);
          m.scale.setScalar(mix(route[i][3], .82, ease(c.a)));
        });
        return busy;
      }
    };
  },

  /* ---------- Golem ---------- */
  golem(root, part) {
    // where each piece stands, and where it lies when it is only clay: x y z, turned rx ry rz
    const cut = {
      legL: [[-4.3, 3.9, 0], [-6.6, 3.4, 7, -1.45, .3, .1], 0], legR: [[4.3, 3.9, 0], [5.2, 3.4, 7.3, -1.5, -.35, -.06], 1], belt: [[0, 9.2, 0], [.4, 2, -1, 0, .2, .03], 2.1],
      torso: [[0, 16.6, -.2], [.2, 9, -1.6, -.12, -.12, .07], 3], armUL: [[-11, 18.6, 0], [-10.4, 6.4, .8, .1, .3, .42], 4.3], armUR: [[11, 18.6, 0], [10.4, 6.1, 0, .1, -.4, -.5], 4.7],
      armLL: [[-12, 9.8, .6], [-11.6, 3.7, 7, -1.35, .5, .2], 5.3], armLR: [[12, 9.8, .6], [12, 3.7, 6.4, -1.4, -.7, -.2], 5.7], head: [[0, 26.6, .9], [.9, 17.6, 4.6, .16, -.2, -.13], 6.6]
    };
    const list = Object.entries(cut).map(([name, [c, lie, n]]) => ({ name, g: part(name, root, ...c), c, lie, n: n / 6.6 })), by = Object.fromEntries(list.map(p => [p.name, p])), hd = by.head;
    const eyes = part("golemEyes", hd.g), word = part("word", hd.g, 0, 2.9, 4.55);
    return {
      perch: [hd.g, 0, 4.75, 0],
      // near: it comes apart as you walk up. a: it puts itself together again.
      set(a, near) {
        const fall = span(near, .12, .8), wake = span(a, .8, .86);
        for (const p of list) {
          const rise = span(a, .1 + p.n * .44, .28 + p.n * .44), down = a > 0 ? 1 : span(fall, (1 - p.n) * .45, (1 - p.n) * .45 + .5);
          const lie = a > 0 ? 1 - ease(rise) : down * down, hop = Math.sin(clamp(rise) * PI) * (a > 0 ? 4 : 0);
          const shake = a > 0 ? Math.sin(a * 190 + p.n * 20) * .03 * span(a, .01, .08) * (1 - span(rise, 0, .2)) : 0, settle = rise >= 1 ? 0 : over(rise, 1.2) - ease(rise);
          const [x, y, z, rx, ry, rz] = p.lie;
          p.g.position.set(mix(p.c[0], x, lie), mix(p.c[1], y, lie) + hop + settle * .6, mix(p.c[2], z, lie) + hop * (p === hd ? 1.3 : .5));
          p.g.rotation.set(rx * lie, ry * lie, rz * lie + shake);
        }
        // the last beat: arms out, a deep breath, back to attention
        const yawn = Math.sin(span(a, .84, 1) * PI);
        for (const [u, l, s] of [["armUL", "armLL", -1], ["armUR", "armLR", 1]]) {
          const swing = s * yawn * .75, U = by[u], px = U.c[0] - s * 1.5, py = U.c[1] + 3.4;
          for (const q of [U, by[l]]) if (yawn > 0) {
            const dx = q.c[0] - px, dy = q.c[1] - py;
            q.g.position.set(px + dx * Math.cos(swing) - dy * Math.sin(swing), py + dx * Math.sin(swing) + dy * Math.cos(swing), q.c[2]); q.g.rotation.z = swing;
          }
        }
        if (yawn > 0) { hd.g.position.y += .7 * yawn; hd.g.rotation.x = -.2 * yawn; }
        eyes.visible = near > 0 && wake >= .5 && !(a > .92 && a < .93);
        // the word drops out as it crumbles, and is handed back
        const out = a > 0 ? 1 - ease(span(a, 0, .1)) : ease(span(near, .3, .6));
        word.position.set(0, 2.9 - out * 1.2, 4.55 + out * 4.6); word.rotation.set(-.12 - .5 * out, .6 * out, .4 * out);
      }
    };
  },

  /* ---------- a scroll, which is a wheel picker ---------- */
  scroll(root, part) {
    part("cradle"); const low = part("roll", root, 0, 3.3, 0), high = part("roll"), sheet = part("sheet"), band = part("band");
    const rows = [0, 1, 2, 0, 1, 2, 0, 1, 2].map(i => part("line" + i));
    return {
      perch: [high, 0, 0, 0, 1.92],
      set(a) {
        const out = ease(span(a, .04, .5)), top = mix(19.2, 30.5, out), mid = (top + 3.3) / 2, half = (top - 3.3) / 2;
        high.position.y = top; high.rotation.x = -out * 7; sheet.position.set(0, mid, .2); sheet.scale.y = half * 2; band.position.set(0, mid, .35);
        const turn = span(a, .12, 1) * 7, e = turn - Math.sin(turn * 2 * PI) / (2 * PI) * .8;
        rows.forEach((m, i) => {
          const k = ((i - e + 4.5) % 9 + 9) % 9 - 4.5, th = k * mix(.44, .37, out), y = Math.sin(th) * (half - 1.6);
          m.visible = Math.abs(th) < 1.4; m.position.set(0, mid + y, Math.abs(y) < 1.6 ? .62 : .28); m.scale.set(1, Math.max(.05, Math.cos(th)), 1);
        });
      }
    };
  },

  /* ---------- a fork: one messy message in, three neat pieces out ---------- */
  fork(root, part) {
    const tool = part("fork"), strips = ["wideA", "wideB", "wideC"].map((n, i) => ({ g: part(n, root, 0, 0, .95), y: [18.6, 16.82, 15.04][i] }));
    return {
      perch: [tool, 0, 21.7, .1],
      set(a) {
        const shake = Math.sin(a * 90) * .04 * span(a, .02, .1) * (1 - span(a, .16, .24));
        tool.rotation.z = shake * .4;
        strips.forEach((s, i) => {
          const t = span(a, .18 + i * .13, .56 + i * .13), e = over(t, 1.1), g = s.g;
          g.position.set([-.8, 1, -.5][i] * ease(t), mix(s.y, [18.8, 14.9, 11][i], ease(span(a, .14, .4))), .95 + Math.sin(t * PI) * 3.4);
          g.rotation.set(0, PI * e, shake + [.05, -.04, .03][i] * ease(t));
        });
      }
    };
  },

  /* ---------- 2021 ---------- */
  folder(root, part) {
    part("back"); part("papers"); const flap = part("flap", root, 0, .2, 1.9), seat = pivot(root, -5.5, 21, -2.1), page = part("page"), spider = part("spider");
    return {
      perch: [seat, 0, 0, 0], lines: [],
      set(a, near, { drop = 0 } = {}) {
        flap.rotation.x = .06 + 1.02 * over(span(a, .05, .5), 1.2);
        const up = over(span(a, .35, .85), 1.4);
        page.position.set(1, mix(9, 19.6, up), -.55); page.rotation.z = .04 * up; page.scale.setScalar(mix(.9, 1, up));
        seat.position.set(-5.5, Math.max(21, page.position.y + 6.9), mix(-2.1, -.55, span(a, .35, .5)));
        const y = mix(26.5, 15.5, drop);
        spider.visible = drop > .001 && a > .8; spider.position.set(7.6, y, .5); spider.rotation.y = drop * 6.28;
      }
    };
  }
};
