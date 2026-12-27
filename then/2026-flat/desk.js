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
    var win = document.getElementById(id);
    if (!win || !win.classList.contains("win")) return;
    var fresh = stack.indexOf(win) < 0;
    if (fresh && isSheet.matches) stack.slice().forEach(hide);
    remember(id);
    openers[id] = from || $('.thing[href="#' + id + '"]');
    win.classList.add("on");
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
    a.setAttribute("role", "button");
    a.setAttribute("aria-haspopup", "dialog");
    a.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      open(a.getAttribute("href").slice(1), a);
    });
    a.addEventListener("keydown", function (e) {
      if (e.key === " ") { e.preventDefault(); a.click(); }
    });
  });

  $$(".win").forEach(function (win) {
    var grip = $(".grip", win), drag = null;
    win.setAttribute("role", "dialog");
    win.tabIndex = -1;
    $(".shut-btn", win).addEventListener("click", function () { close(win); });
    win.addEventListener("pointerdown", function () { raise(win); });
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
      if (!d || !e.shiftKey || isSheet.matches || e.target.tagName === "TEXTAREA") return;
      e.preventDefault();
      move(win, win.offsetLeft + d[0] * 24, win.offsetTop + d[1] * 24);
    });
  });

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
  function remember(id) {
    if (seen.indexOf(id) < 0) seen.push(id);
    var name = function (t) { return t.name; };
    var been = things.filter(function (t) { return t.id !== "muninn" && seen.indexOf(t.id) >= 0; }).map(name);
    var not = things.filter(function (t) { return t.id !== "muninn" && seen.indexOf(t.id) < 0; }).map(name);
    $("#memory").textContent =
      !been.length ? "This raven is watching too. So far you have opened nothing but the raven."
      : !not.length ? "This raven is watching too. You have opened everything. Nothing got dropped."
      : "This raven is watching too. You have opened " + list(been) + ". Dropped so far: " + list(not) + ".";
  }

  var raven = $('.thing[href="#muninn"] svg'), queued = false;
  addEventListener("pointermove", function (e) {
    if (queued || calm.matches || e.pointerType === "touch") return;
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
  word.addEventListener("click", function () {
    var up = root.classList.toggle("awake");
    asleep.textContent = up ? "It is awake, and waiting for instructions." : "This one is asleep. Golems start when you give them the word.";
    word.textContent = up ? "Take the word back" : "Give it the word";
  });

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
  var good = "wallpaper-2021.json", timer;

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
      return;
    }
    good = name;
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
      load(name, editor.value);
      verdict.scrollIntoView({ block: "nearest" });
    });
    files.appendChild(b);
  });
  editor.value = write(FILES[good]);
  editor.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { load("yours.json", editor.value); }, 500);
  });

  /* ---------- arriving at a link such as /#golem ---------- */

  if (location.hash.length > 1) open(location.hash.slice(1));
})();
