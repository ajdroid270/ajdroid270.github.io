// The desk, earlier. To add a version: node then/keep.mjs <commit> <folder>, put a 640 x 400
// picture next to it as <folder>.jpg, and add a line here.
(function () {
  "use strict";
  var LIST = [
    ["2021", "2021", "a desktop, unfinished"],
    ["2026-flat", "26 December 2026", "flat"],
    ["2026-3d", "27 December 2026, early", "the third dimension"],
    ["2026-print", "27 December 2026, later", "orange, with outlines"]
  ];
  var here = document.currentScript.src.replace(/[^/]*$/, "");
  var css = ".then{border:0;padding:0;margin:0;width:100vw;height:100dvh;max-width:none;max-height:none;background:none;color:var(--ink);overflow:auto;overscroll-behavior:contain}.then::backdrop{background:var(--wall);opacity:.93}" +
    ".then ol{min-height:100%;display:flex;flex-wrap:wrap;gap:clamp(1rem,3vw,2.4rem);align-content:center;justify-content:center;padding:4.5rem 1.2rem}.then li{width:min(17rem,40vw)}" +
    ".then a{display:block;text-decoration:none}.then img{display:block;width:100%;height:auto;aspect-ratio:8/5;object-fit:cover;border-radius:.35rem;box-shadow:0 1.2rem 2.4rem #0007;margin-bottom:.7rem;transition:transform .35s cubic-bezier(.2,.7,.2,1)}.then a:hover img,.then a:focus-visible img{transform:translateY(-.4rem)}" +
    ".then b{display:block;font:400 1.15rem/1.2 var(--serif)}.then span{color:var(--soft);font-size:.92rem}.then button{position:fixed;top:.3rem;right:1.2rem}@media(max-width:540px){.then li{width:41vw}.then b{font-size:1rem}}";

  // o.from(): where the folder is on the screen.  o.done(): called when all is put away.
  window.then2021 = function (o) {
    if (!document.getElementById("then-css")) { var s = document.createElement("style"); s.id = "then-css"; s.textContent = css; document.head.append(s); }
    var d = document.createElement("dialog"), list = document.createElement("ol"), shut = document.createElement("button"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    d.className = "then"; d.setAttribute("aria-label", "Earlier versions of this site");
    shut.type = "button"; shut.className = "btn plain"; shut.textContent = "Put them back"; shut.addEventListener("click", function () { d.close(); });
    LIST.forEach(function (v) {
      var li = document.createElement("li"), a = document.createElement("a"), img = document.createElement("img"), b = document.createElement("b"), t = document.createElement("span");
      a.href = here + v[0] + "/"; img.src = here + v[0] + ".jpg"; img.alt = ""; img.width = 640; img.height = 400; b.textContent = v[1]; t.textContent = v[2];
      a.append(img, b, t); li.append(a); list.append(li);
    });
    d.append(list, shut); document.body.append(d);
    // the finger that opened it is still down: letting go of that is not a tap on anything
    var fresh = false;
    d.addEventListener("pointerdown", function () { fresh = true; });
    d.addEventListener("click", function (e) { if (!fresh && e.detail) { e.preventDefault(); return; } if (e.target === d || e.target === list) d.close(); });
    d.addEventListener("close", function () { d.remove(); o.done(); });
    d.showModal();
    if (!calm) {
      var f = o.from(), x = (f.x + f.r) / 2, y = (f.y + f.b) / 2;
      list.childNodes.forEach(function (li, i) {
        var r = li.getBoundingClientRect(), dx = x - r.left - r.width / 2, dy = y - r.top - r.height / 2;
        li.animate([{ transform: "translate(" + dx + "px," + dy + "px) scale(.08) rotate(" + (i - 1.5) * 14 + "deg)", opacity: 0 }, { opacity: 1, offset: .3 }, { transform: "none", opacity: 1 }], { duration: 760, delay: 250 + i * 110, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
      });
    }
  };
})();
