// node then/keep.mjs <commit> <folder>   for example: node then/keep.mjs main 2027-studio
// Puts the site as it was at that commit in then/<folder>/, so that it stands on its own.
// Then add <folder>.jpg (640 x 400) next to it and a line to LIST in then.js.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [ref, name] = process.argv.slice(2);
if (!ref || !/^[\w-]+$/.test(name || "")) { console.error("node then/keep.mjs <commit> <folder>"); process.exit(1); }
const out = join(dirname(fileURLToPath(import.meta.url)), name);
const git = (...a) => execFileSync("git", a, { maxBuffer: 1e9 });
const SKIP = /^(3d\/(?!LICENSE)|then\/|README|CREDITS|\.|404|og\.png|robots|manifest|asset-manifest|publish_date|logo512)|\.map$/;
const BACK = '<a href="../../" aria-label="Back to now" style="position:fixed;left:0;top:50%;z-index:99;display:grid;place-items:center;width:44px;height:44px;margin-top:-22px;text-decoration:none"><span style="display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;font:15px/1 system-ui">↩</span></a>';

let n = 0;
for (const file of git("ls-tree", "-r", "--name-only", "-z", ref).toString().split("\0")) {
  if (!file || SKIP.test(file)) continue;
  let data = git("cat-file", "blob", `${ref}:${file}`);
  if (/\.(html|css|js)$/.test(file)) {
    let t = data.toString();
    if (file.endsWith(".html")) t = t
      .replace(/<link rel="canonical"[^>]*>\n?/g, "").replace(/<link rel="manifest"[^>]*>/g, "")
      .replace(/<meta (property="og:|name="twitter:)[^>]*>\n?/g, "")
      .replace("</title>", '</title><meta name="robots" content="noindex">')
      .replace(/(href|src)="\/(?!\/)/g, '$1="./')
      .replace('i.p="/"', 'i.p=""')                                   // the 2021 build asked for its files from the root
      .replace(/(<script src="desk\.js[^"]*"><\/script>\s*)?<\/body>/, BACK + "$&");
    if (file.endsWith(".css")) t = t.replace(/url\(\/static\//g, "url(../");
    if (file === "desk.js") t = t.replace('KEY = "desk"', `KEY = "desk-${name}"`).replace('KEEP = "desk"', `KEEP = "desk-${name}"`);
    data = Buffer.from(t.replace(/\n?(\/\/# sourceMappingURL=.*|\/\*# sourceMappingURL=.*?\*\/)\s*$/, "\n"));
  }
  mkdirSync(dirname(join(out, file)), { recursive: true });
  writeFileSync(join(out, file), data);
  n++;
}
console.log(`${n} files in then/${name}/`);
