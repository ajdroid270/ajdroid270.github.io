// node forge/make.mjs [name...]   sculpts, shades and packs the things into ../models/
import { mkdirSync } from "node:fs";
import { T, shade } from "./kit.mjs";
import { save } from "./save.mjs";
import * as living from "./living.mjs";

const out = new URL("../../models/", import.meta.url).pathname, at = (x, y, z) => new T.Matrix4().makeTranslation(x, y, z);
mkdirSync(out, { recursive: true });

const JOBS = {
  raven() {
    const r = living.raven(), all = [r.body, r.head, r.eyes, r.lids, r.legs];
    shade([[r.body], [r.head], [r.legs]], 5);
    r.wings.forEach(w => shade([[w]], 4, false));
    return [...all, ...r.wings];
  },
  mask() { const m = living.mask(); shade([[m.face, at(0, 23.5, 0)], [m.stand]], 7); return [m.face, m.stand]; },
  golem() {
    const g = living.golem(), names = Object.keys(living.BODY);
    shade(names.map(k => [g[k], at(...living.BODY[k][0])]), 7);
    return [...names.map(k => g[k]), g.eyes, g.word];
  }
};
try { Object.assign(JOBS, (await import("./still.mjs")).JOBS); } catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }
for (const n of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(JOBS)) await save(`${out}${n}.glb`, await JOBS[n]());
