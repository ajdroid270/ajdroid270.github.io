(function () {
  "use strict";
  var root = document.documentElement;
  var body = document.body;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var isSheet = matchMedia("(max-width: 760px), (max-height: 520px)");
  var calm = matchMedia("(prefers-reduced-motion: reduce)");
  var behind = $(".room");
  var stack = [];      // open windows, topmost last
  var openers = {};    // window id -> what to focus after closing
  var seen = [];       // what the raven remembers; gone when you leave
  var pushed = false;  // did a sheet add a history entry?

  // Two ways to see the desk. "Deep" is the 3D walk in desk3d.js, where the page
  // scrolls and none of the window code below runs.
  var isDeep = function () { return root.classList.contains("deep"); };

  /* ---------- windows ---------- */

  function place(win, from) {
    var w = win.offsetWidth, h = win.offsetHeight;
    var r = from.getBoundingClientRect();
    var x = r.right + 8;
    if (x + w > innerWidth - 12) x = r.left - w - 8;
    var nudge = (stack.length - 1) * 30;
    move(win, x, Math.max(60, Math.min(r.top - 40, innerHeight - h - 28) - nudge));
  }

  function move(win, x, y) {
    x = Math.max(12, Math.min(x, innerWidth - win.offsetWidth - 12));
    y = Math.max(12, Math.min(y, innerHeight - 60));
    win.style.setProperty("--x", x + "px");
    win.style.setProperty("--y", y + "px");
  }

  function raise(win) {
    stack = stack.filter(function (w) { return w !== win; });
    stack.push(win);
    stack.forEach(function (w, i) { w.style.zIndex = isSheet.matches ? "" : 10 + i; });
  }

  function syncSheet() {
    var on = isSheet.matches && stack.length > 0;
    body.classList.toggle("sheet", on);
    behind.inert = on;
    stack.forEach(function (w) {
      if (on) w.setAttribute("aria-modal", "true"); else w.removeAttribute("aria-modal");
    });
  }

  function open(id, from) {
    if (isDeep()) return;
    var win = document.getElementById(id);
    if (!win || !win.classList.contains("win")) return;
    var fresh = stack.indexOf(win) < 0;
    if (fresh && isSheet.matches) stack.slice().forEach(hide);
    remember(id);
    openers[id] = from || $('.thing[href="#' + id + '"]');
    win.classList.add("on");
    if (win.contains(editor)) fit();
    raise(win);
    if (fresh) {
      win.scrollTop = 0;
      place(win, $('.thing[href="#' + id + '"]'));
      if (isSheet.matches && location.hash !== "#" + id) {
        history.pushState(null, "", "#" + id);
        pushed = true;
      }
    }
    syncSheet();
    win.focus({ preventScroll: true });
  }

  function hide(win) {
    win.classList.remove("on");
    stack = stack.filter(function (w) { return w !== win; });
    syncSheet();
  }

  function close(win) {
    hide(win);
    var back = openers[win.id];
    if (back) back.focus({ preventScroll: !isSheet.matches });
    if (pushed) { pushed = false; history.back(); }
    else if (location.hash === "#" + win.id) history.replaceState(null, "", location.pathname + location.search);
  }

  // The back gesture closes a sheet, as it should.
  addEventListener("popstate", function () {
    var top = stack[stack.length - 1];
    if (pushed && top && location.hash !== "#" + top.id) { pushed = false; close(top); }
  });
  addEventListener("hashchange", function () {
    if (isDeep()) return;
    var id = location.hash.slice(1);
    if (id && !(stack.length && stack[stack.length - 1].id === id)) open(id);
  });
  isSheet.addEventListener("change", function () {
    if (isSheet.matches) stack.slice(0, -1).forEach(hide);
    stack.forEach(function (w) { move(w, w.offsetLeft, w.offsetTop); });
    syncSheet();
  });
  addEventListener("resize", function () {
    if (!isSheet.matches) stack.forEach(function (w) { move(w, w.offsetLeft, w.offsetTop); });
  });

  $$("[data-open]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (isDeep() || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      open(a.getAttribute("href").slice(1), a);
    });
    a.addEventListener("keydown", function (e) {
      if (e.key === " " && !isDeep()) { e.preventDefault(); a.click(); }
    });
  });

  $$(".win").forEach(function (win) {
    var grip = $(".grip", win), drag = null;
    win.tabIndex = -1;
    $(".shut-btn", win).addEventListener("click", function () { close(win); });
    win.addEventListener("pointerdown", function () { if (!isDeep()) raise(win); });
    grip.addEventListener("pointerdown", function (e) {
      if (isSheet.matches || e.button || e.target.closest("button")) return;
      drag = { x: e.clientX - win.offsetLeft, y: e.clientY - win.offsetTop };
      grip.setPointerCapture(e.pointerId);
    });
    grip.addEventListener("pointermove", function (e) {
      if (drag) move(win, e.clientX - drag.x, e.clientY - drag.y);
    });
    ["pointerup", "pointercancel"].forEach(function (t) {
      grip.addEventListener(t, function () { drag = null; });
    });
    // Shift + arrows does what dragging does.
    win.addEventListener("keydown", function (e) {
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d || !e.shiftKey || isDeep() || isSheet.matches || e.target.tagName === "TEXTAREA") return;
      e.preventDefault();
      move(win, win.offsetLeft + d[0] * 24, win.offsetTop + d[1] * 24);
    });
  });

  // Links that open windows are buttons; links that scroll are links.
  function roles() {
    var deep = isDeep();
    $$("[data-open]").forEach(function (a) {
      if (deep) { a.removeAttribute("role"); a.removeAttribute("aria-haspopup"); }
      else { a.setAttribute("role", "button"); a.setAttribute("aria-haspopup", "dialog"); }
    });
    $$(".win").forEach(function (w) { if (deep) w.removeAttribute("role"); else w.setAttribute("role", "dialog"); });
  }
  roles();

  $(".veil").addEventListener("click", function () {
    if (stack.length) close(stack[stack.length - 1]);
  });
  addEventListener("keydown", function (e) {
    if (e.key === "Escape" && stack.length) { e.preventDefault(); close(stack[stack.length - 1]); }
  });

  /* ---------- the clock works this time ---------- */

  var clock = $("#clock");
  function tick() {
    var d = new Date();
    clock.textContent = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    setTimeout(tick, 60000 - d.getTime() % 60000 + 50);
  }
  tick();

  /* ---------- the raven ---------- */

  var things = $$(".thing").map(function (a) {
    return { id: a.getAttribute("href").slice(1), name: a.dataset.name };
  });
  function list(names) {
    return names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }
  var name = function (t) { return t.name; };
  function dropped() { return things.filter(function (t) { return t.id !== "muninn" && seen.indexOf(t.id) < 0; }); }
  function remember(id) {
    if (id && seen.indexOf(id) < 0) seen.push(id);
    var been = things.filter(function (t) { return t.id !== "muninn" && seen.indexOf(t.id) >= 0; }).map(name);
    var not = dropped().map(name);
    $("#dropped").textContent = !not.length ? "The raven kept count. You stopped at everything, so nothing got dropped."
      : "The raven kept count. You went straight past " + list(not) + ".";
    $$("[data-dropped]").forEach(function (b) { b.hidden = !not.length; });
    $("#memory").textContent =
      !been.length ? "This raven is watching too. So far you have opened nothing but the raven."
      : !not.length ? "This raven is watching too. You have opened everything. Nothing got dropped."
      : "This raven is watching too. You have opened " + list(been) + ". Dropped so far: " + list(not) + ".";
  }

  var raven = $('.thing[href="#muninn"] svg'), queued = false;
  addEventListener("pointermove", function (e) {
    if (queued || isDeep() || calm.matches || e.pointerType === "touch") return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      var r = raven.getBoundingClientRect();
      var dx = e.clientX - (r.left + r.width * .33), dy = e.clientY - (r.top + r.height * .2);
      var l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / 60) * 3.6;
      root.style.setProperty("--eye-x", (dx / l * k).toFixed(2) + "px");
      root.style.setProperty("--eye-y", (dy / l * k).toFixed(2) + "px");
    });
  }, { passive: true });

  /* ---------- the golem ---------- */

  var word = $("#word"), asleep = $("#asleep");
  word.addEventListener("click", function () { if (!isDeep()) golem(!root.classList.contains("awake")); });
  function golem(up) {
    if (up === root.classList.contains("awake")) return;
    root.classList.toggle("awake", up);
    asleep.textContent = up ? "It is awake, and waiting for instructions." : "This one is asleep. Golems start when you give them the word.";
    word.textContent = up ? "Take the word back" : "Give it the word";
  }

  /* ---------- the theme engine, toy edition ---------- */

  var KEYS = ["wall", "ink", "paper", "accent", "second"];
  var FILES = {
    "wallpaper-2021.json": ["#ff6a4d", "#1d1033", "#fff3e2", "#ffb52e", "#3fa9e0"],
    "white-raven.json": ["#1b2438", "#f3e7cf", "#0f1524", "#e39a35", "#5e8fc0"],
    "sea-fog.json": ["#c3d6d1", "#123338", "#f8faf4", "#ee6c3f", "#6ba5ae"],
    "moss.json": ["#94ab5c", "#18230f", "#f5f2dd", "#f4c64f", "#d9603b"],
    "marigold.json": ["#ffb52e", "#3a0f2b", "#fff6e0", "#f0563d", "#5aa79a"],
    "broken.json": ["#ffd9a0", "#ffc46b", "#fff3e2", "#ff6a4d", "#3fa9e0"]
  };
  var editor = $("#theme-file"), verdict = $("#verdict"), files = $("#files"), current = $("#current");
  var good = "wallpaper-2021.json", timer, worn = FILES[good], deep = null;

  // The box is always as tall as its text. A box that scrolls inside a page that
  // scrolls swallows the swipe that lands on it.
  function fit() {
    editor.style.height = "auto";
    if (editor.scrollHeight) editor.style.height = editor.scrollHeight + editor.offsetHeight - editor.clientHeight + 1 + "px";
    else editor.style.height = "";
  }
  new ResizeObserver(function (all) {
    var w = all[0].contentRect.width;
    if (w !== fit.w) { fit.w = w; fit(); }
  }).observe(editor);
  if (document.fonts) document.fonts.ready.then(fit);

  function write(c) {
    return "{\n" + KEYS.map(function (k, i) { return '  "' + k + '": "' + c[i] + '"'; }).join(",\n") + "\n}";
  }
  function light(hex) {
    var c = [1, 3, 5].map(function (i) {
      var v = parseInt(hex.substr(i, 2), 16) / 255;
      return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
    });
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  }
  function ratio(a, b) {
    var x = light(a), y = light(b);
    return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
  }
  // Rounded down, so 4.49 never passes itself off as 4.5.
  function show(n) { return (Math.floor(n * 10) / 10).toFixed(1) + ":1"; }

  // Returns what is wrong with a theme, or "" if it can be worn.
  function fault(t) {
    if (!t || typeof t !== "object") return "that is not a theme";
    for (var i = 0; i < KEYS.length; i++) {
      if (!/^#[0-9a-f]{6}$/i.test(t[KEYS[i]])) return '"' + KEYS[i] + '" should be a colour like #1d1033';
    }
    var pairs = ["wall", "paper"];
    for (i = 0; i < pairs.length; i++) {
      var n = ratio(t.ink, t[pairs[i]]);
      if (n < 4.5) return "ink on " + pairs[i] + " is " + show(n) + " and needs 4.5:1";
    }
    return "";
  }

  function load(name, text) {
    var t, wrong;
    try { t = JSON.parse(text); wrong = fault(t); } catch (e) { wrong = "that is not valid JSON"; }
    if (wrong) {
      verdict.textContent = name + " refused: " + wrong + ". Nothing crashed. Still wearing " + good + ".";
      if (deep) deep.refuse(t && KEYS.every(function (k) { return /^#[0-9a-f]{6}$/i.test(t[k]); }) ? KEYS.map(function (k) { return t[k]; }) : null);
      return;
    }
    good = name;
    worn = KEYS.map(function (k) { return t[k]; });
    if (deep) deep.wear(worn);
    KEYS.forEach(function (k) { root.style.setProperty("--" + k, t[k]); });
    $('meta[name="theme-color"]').content = t.ink;
    current.textContent = name;
    verdict.textContent = name + " loaded. Ink on wall " + show(ratio(t.ink, t.wall)) + ", ink on paper " + show(ratio(t.ink, t.paper)) + ".";
    $$("button", files).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.file === name)); });
  }

  Object.keys(FILES).forEach(function (name) {
    var b = document.createElement("button"), chip = document.createElement("span");
    b.type = "button";
    b.dataset.file = name;
    b.setAttribute("aria-pressed", String(name === good));
    chip.className = "chip";
    chip.setAttribute("aria-hidden", "true");
    FILES[name].forEach(function (c) {
      var i = document.createElement("i");
      i.style.background = c;
      chip.appendChild(i);
    });
    b.appendChild(chip);
    b.appendChild(document.createTextNode(name));
    b.addEventListener("click", function () {
      clearTimeout(timer);
      editor.value = write(FILES[name]);
      fit();
      load(name, editor.value);
      if (!isDeep()) verdict.scrollIntoView({ block: "nearest" });
    });
    files.appendChild(b);
  });
  editor.value = write(FILES[good]);
  editor.addEventListener("input", function () {
    fit();
    clearTimeout(timer);
    timer = setTimeout(function () { load("yours.json", editor.value); }, 500);
  });

  /* ---------- the third dimension ---------- */

  // The flat desk is always there first and always enough. desk3d.js is fetched
  // after the page has loaded, and only where it can run and is welcome.
  var KEY = "desk-2026-print", mode = $("#mode"), asked = false, waiting = false;
  function choice() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function choose(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* private window: it just will not be remembered */ } }
  function able(fussy) {
    try {
      var gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: fussy });
      if (!gl) return false;
      var end = gl.getExtension("WEBGL_lose_context");
      if (end) end.loseContext();
      return true;
    } catch (e) { return false; }
  }
  function openHash() { if (location.hash.length > 1) open(location.hash.slice(1)); }
  function label() {
    mode.textContent = isDeep() ? "Flat" : "3D";
    mode.setAttribute("aria-label", isDeep() ? "Switch to the flat desk" : "Switch to the 3D desk");
  }
  function fetch3d() {
    if (asked) return;
    asked = true;
    var s = document.createElement("script");
    s.src = "desk3d.js";
    s.onerror = function () { desk.failed(""); };
    document.body.appendChild(s);
  }
  function goDeep() {
    if (!deep) { waiting = true; fetch3d(); return; }
    waiting = false;
    stack.slice().forEach(hide);
    pushed = false;
    golem(false);
    deep.enter();
    roles(); label();
  }
  function goFlat() {
    waiting = false;
    if (deep && isDeep()) deep.leave();
    golem(false);
    roles(); label();
  }
  var desk = window.desk = {
    longest: "This raven is watching too. You have opened " + list(things.filter(function (t) { return t.id !== "muninn"; }).map(name)) + ". Dropped so far: the mask.",
    things: things, fit: fit, remember: remember, golem: golem,
    dropped: function () { return dropped().map(function (t) { return t.id; }); },
    arrived: function (d) { deep = d; deep.wear(worn); if (waiting && !calm.matches) goDeep(); },
    ready: function () { mode.hidden = calm.matches; },
    // Something went wrong: the flat desk, with whatever was being read still open.
    failed: function (id) {
      var was = waiting || id;
      mode.hidden = true;
      goFlat();
      if (id) open(id); else if (was) openHash();
    }
  };
  mode.addEventListener("click", function () {
    if (isDeep()) { choose("flat"); goFlat(); } else { choose("3d"); goDeep(); }
  });
  calm.addEventListener("change", function () {
    mode.hidden = calm.matches || !able(false);
    if (calm.matches) goFlat(); else if (choice() !== "flat" && !mode.hidden) goDeep();
  });

  remember("");
  var want = choice(), saving = navigator.connection && navigator.connection.saveData;
  if (!calm.matches && able(false)) mode.hidden = false;
  if (!mode.hidden && want !== "flat" && (want === "3d" || (!saving && able(true)))) {
    waiting = true;
    var later = function () { (window.requestIdleCallback || setTimeout)(fetch3d); };
    if (document.readyState === "complete") later(); else addEventListener("load", later);
  } else openHash();
  label();
})();
