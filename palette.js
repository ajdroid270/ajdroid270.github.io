// Five colours, and everything that follows from them. No page in here, only sums:
// desk.js uses it to dress the page, desk3d.js the room, and the tests run it on its own.
(function (home) {
  "use strict";
  var KEYS = ["wall", "ink", "paper", "accent", "second"];
  var HEX = /^#[0-9a-f]{6}$/i;

  /* To add a theme, add a line. "Suggest it" in the paint tin writes the line for you. */
  var FILES = {
    "lamp-black.json": ["#16181c", "#ece4d6", "#22262b", "#d3a35c", "#5f7f86"],
    "low-tide.json": ["#13242c", "#dfe9e4", "#1d333d", "#e0ab78", "#4f8a8c"],
    "moss.json": ["#1b231e", "#e7e6d3", "#29332c", "#ccaa52", "#738e68"],
    "oxblood.json": ["#291619", "#f1e0d2", "#3a2125", "#d88d62", "#7f8ba1"],
    "sea-fog.json": ["#d3dbd8", "#1c2a2f", "#edf1ed", "#b06a34", "#587f89"],
    "bone.json": ["#e8e1d4", "#2b2421", "#f7f3ea", "#a5472f", "#75866d"],
    "broken.json": ["#cdb892", "#a08a66", "#efe6d2", "#b06a34", "#75866d"]
  };

  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var mix = function (a, b, t) { return a + (b - a) * t; };

  /* ---------- hex, light, and OKLCH ---------- */

  var toLinear = function (v) { return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
  var toGamma = function (v) { return v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055; };
  function linear(hex) { return [1, 3, 5].map(function (i) { return toLinear(parseInt(hex.substr(i, 2), 16) / 255); }); }
  function byte(v) { return ("0" + Math.round(clamp(toGamma(clamp(v, 0, 1)), 0, 1) * 255).toString(16)).slice(-2); }
  function hexOf(rgb) {
    return "#" + rgb.map(byte).join("");
  }
  function light(hex) { var c = linear(hex); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
  function ratio(a, b) { var x = light(a), y = light(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }

  function lch(hex) {
    var c = linear(hex), r = c[0], g = c[1], b = c[2];
    var l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
    var m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
    var s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    var A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
  }
  function rgbOf(L, C, H) {
    var a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
    var l = Math.pow(L + .3963377774 * a + .2158037573 * b, 3), m = Math.pow(L - .1055613458 * a - .0638541728 * b, 3), s = Math.pow(L - .0894841775 * a - 1.291485548 * b, 3);
    return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
  }
  var inside = function (c) { return c.every(function (v) { return v >= -.0005 && v <= 1.0005; }); };
  // The strongest colour of this lightness and hue that a screen can show.
  function reach(L, H) {
    var a = 0, b = .4;
    for (var i = 0; i < 18; i++) { var m = (a + b) / 2; if (inside(rgbOf(L, m, H))) a = m; else b = m; }
    return a;
  }
  // Out of range colours lose strength, never hue or lightness.
  function hex(L, C, H) {
    L = clamp(L, 0, 1);
    var c = rgbOf(L, C, H);
    return hexOf(inside(c) ? c : rgbOf(L, Math.min(C, reach(L, H)), H));
  }
  // Halfway between two colours, as the eye sees it.
  function blend(a, b, t) {
    var p = lch(a), q = lch(b), rad = Math.PI / 180;
    var x = mix(p[1] * Math.cos(p[2] * rad), q[1] * Math.cos(q[2] * rad), t), y = mix(p[1] * Math.sin(p[2] * rad), q[1] * Math.sin(q[2] * rad), t);
    return hex(mix(p[0], q[0], t), Math.hypot(x, y), (Math.atan2(y, x) / rad + 360) % 360);
  }
  function tone(h, f) { var c = lch(h); return hex(f(c)[0], f(c)[1], c[2]); }

  /* ---------- the rule ---------- */

  // Rounded down, so 4.49 never passes itself off as 4.5.
  function show(n) { return (Math.floor(n * 10) / 10).toFixed(1) + ":1"; }
  // What is wrong with a theme, or "" if it can be worn. t is { wall, ink, ... }.
  function fault(t) {
    if (!t || typeof t !== "object" || Array.isArray(t)) return "that is not a theme";
    for (var i = 0; i < KEYS.length; i++) if (typeof t[KEYS[i]] !== "string" || !HEX.test(t[KEYS[i]])) return '"' + KEYS[i] + '" should be a colour like #1c2a2f';
    var pairs = ["wall", "paper"];
    for (i = 0; i < 2; i++) { var n = ratio(t.ink, t[pairs[i]]); if (n < 4.5) return "ink on " + pairs[i] + " is " + show(n) + " and needs 4.5:1"; }
    return "";
  }
  var pack = function (list) { var t = {}; KEYS.forEach(function (k, i) { t[k] = list[i]; }); return t; };
  function write(list) { return "{ " + KEYS.map(function (k, i) { return '"' + k + '": "' + list[i] + '"'; }).join(",\n  ") + " }"; }

  /* ---------- what things are made of ---------- */

  // The room has more surfaces than a theme has colours, so the rest is mixed.
  function tones(list) {
    var t = pack(list), night = light(t.ink) > light(t.wall);
    var pale = night ? t.ink : t.paper, deep = night ? t.wall : t.ink;
    pale = tone(pale, function (c) { return [clamp(c[0], .8, .93), Math.min(c[1], .05)]; });
    deep = tone(deep, function (c) { return [clamp(c[0], .2, .3), Math.min(c[1], .05)]; });
    var accent = tone(t.accent, function (c) { return [clamp(c[0], .5, .86), c[1]]; });
    // metal keeps the hue of the accent, but no metal is pink: the reds become copper
    var m = lch(t.accent), metal = hex(clamp(m[0] + .04, night ? .7 : .58, night ? .84 : .74), Math.min(m[1], .125), m[2] < 60 ? mix(m[2], 60, .7) : m[2] > 330 ? 48 : m[2]);
    var cloth = tone(t.second, function (c) { return [clamp(c[0], .38, .74), Math.min(c[1], .14)]; });
    return {
      pale: pale, dark: deep, metal: metal, cloth: cloth,
      stone: tone(blend(deep, pale, .42), function (c) { return [c[0], c[1] * .8]; }),
      clay: (function () { var c = lch(blend(pale, accent, .5)); return hex(clamp(c[0] - .14, .54, .66), Math.min(c[1], .075), clamp(c[2] > 200 ? 40 : c[2] - 14, 40, 90)); })(),
      wood: tone(blend(deep, accent, .3), function (c) { return [clamp(c[0] - .02, .3, .4), Math.min(c[1], .06)]; }),
      paper: tone(pale, function (c) { return [Math.min(.95, c[0] + .02), c[1]]; }), ink: deep,
      paint: accent, glow: tone(accent, function (c) { return [Math.max(.74, c[0]), c[1]]; }),
      sea: tone(blend(cloth, deep, .5), function (c) { return [c[0], c[1] * 1.15]; }),
      moss: tone(blend(cloth, accent, .3), function (c) { return [clamp(c[0] - .1, .36, .5), Math.min(c[1], .07)]; }),
      wall: t.wall, sheet: t.paper, gloss: tone(deep, function (c) { return [.17, c[1] * .6]; }),
      desk: night ? tone(blend(t.wall, t.accent, .1), function (c) { return [clamp(c[0] + .035, .22, .4), c[1]]; }) : tone(blend(t.wall, t.accent, .05), function (c) { return [clamp(c[0] - .03, .5, .92), c[1]]; }),
      night: night
    };
  }
  // The words that go on a button of colour c.
  function on(c, list) { return [list[0], list[1], "#101114", "#ffffff"].reduce(function (best, x) { return best || (ratio(x, c) >= 4.5 ? x : ""); }, "") || (light(c) > .18 ? "#101114" : "#ffffff"); }

  /* ---------- a palette nobody has seen before ---------- */

  function dice(seed) { return function () { seed |= 0; seed = seed + 0x6d2b79f5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // Move the ink away from what it lies on until it can be read with room to spare.
  function solve(L, C, H, on, want) {
    var up = light(on[0]) < .18, best;
    for (var i = 0; i < 60; i++) { best = hex(L, C, H); if (on.every(function (o) { return ratio(best, o) >= want; })) return best; L = clamp(L + (up ? .012 : -.012), 0, 1); C *= .985; }
    return up ? "#ffffff" : "#000000";
  }
  // A mood says how light the room is and how much colour it can take. A harmony
  // says where the other two hues sit. The room stays quiet, the accent speaks.
  var MOODS = [
    { n: "night", p: 5, wall: [.19, .235, .006, .024], paper: .055, ink: [.9, .02], accent: [.72, .81, .08, .125], second: [.5, .62, .03, .07] },
    { n: "dusk", p: 4, wall: [.24, .3, .02, .045], paper: .055, ink: [.91, .022], accent: [.73, .82, .085, .13], second: [.55, .66, .035, .075] },
    { n: "fog", p: 3, wall: [.84, .9, .006, .022], paper: .05, ink: [.27, .025], accent: [.5, .6, .09, .135], second: [.5, .62, .03, .07] },
    { n: "linen", p: 3, wall: [.885, .925, .01, .022], paper: .04, ink: [.26, .025], accent: [.48, .58, .1, .145], second: [.5, .62, .035, .07] }
  ];
  // Hues people hang on walls, more often than the ones they do not.
  var ROOMS = { dark: [[255, 26, 4], [215, 22, 3], [160, 18, 3], [60, 18, 2], [18, 12, 2], [300, 14, 1]], pale: [[85, 16, 6], [62, 10, 2], [205, 22, 3], [145, 14, 2]] };
  var HARMONIES = [["analogous", 3, 38, -34], ["complementary", 4, 180, 150], ["split", 3, 154, 206], ["triad", 2, 122, 238], ["one hue", 2, 10, 24]];
  function pick(list, weight, r) { var sum = list.reduce(function (a, x) { return a + x[weight]; }, 0), at = r() * sum; for (var i = 0; i < list.length; i++) { at -= list[i][weight]; if (at <= 0) return list[i]; } return list[0]; }
  var bend = function (h) {                                  // olive drab and highlighter green do nobody any favours
    h = (h % 360 + 360) % 360;
    if (h > 98 && h < 150) return h < 122 ? mix(84, 97, (h - 98) / 24) : mix(150, 162, (h - 122) / 28);
    if (h > 285 && h < 345) return h < 312 ? mix(268, 284, (h - 285) / 27) : mix(346, 360, (h - 312) / 33);
    return h;
  };
  // The one that speaks: lamplight, clay and verdigris do; bubble gum and lavender do not.
  var speak = function (h) { h = bend(h); return h >= 262 || h < 24 ? mix(26, 58, ((h + 98) % 360) / 122) : h > 200 && h < 262 ? mix(196, 232, (h - 200) / 62) : h; };
  function random(seed) {
    var r = dice(seed), m = pick(MOODS, "p", r), dark = m.wall[0] < .5, room = pick(dark ? ROOMS.dark : ROOMS.pale, 2, r), har = pick(HARMONIES, 1, r);
    var H = (room[0] + (r() * 2 - 1) * room[1] + 360) % 360, way = r() < .5 ? 1 : -1, wob = function () { return (r() * 2 - 1) * 9; };
    var wall = hex(mix(m.wall[0], m.wall[1], r()), mix(m.wall[2], m.wall[3], r()), H), w = lch(wall);
    var paper = hex(w[0] + m.paper, w[1] * (dark ? 1.05 : .6), H);
    var ah = speak(H + way * har[2] + wob()), sh = bend(H + way * har[3] + wob());
    // in a dark room a warm accent reads as lamplight; cold ones are kept for some of the time
    if (dark && (ah > 170 && ah < 300) && r() < .7) { var q = ah; ah = bend(40 + r() * 45); sh = q; }
    var warm = ah > 50 && ah < 100 ? .02 : ah < 45 ? -.05 : 0, A = m.accent, B = m.second;
    var accent = hex(mix(A[0], A[1], r()) + (dark ? warm : -warm), mix(A[2], A[3], r()), ah), second = hex(mix(B[0], B[1], r()), mix(B[2], B[3], r()), sh);
    // two colours that nearly match look like a mistake
    if (Math.abs(((ah - sh) % 360 + 540) % 360 - 180) < 22) second = hex(lch(second)[0] - .06, .02, sh);
    for (var i = 0; i < 20 && ratio(accent, wall) < 3.1; i++) { var c = lch(accent); accent = hex(c[0] + (dark ? .015 : -.015), c[1], c[2]); }
    var ink = solve(m.ink[0], m.ink[1] * (.5 + r() * .6), dark ? mix(H, 80, .6) : H, [wall, paper], 7.5);
    return { colours: [wall, ink, paper, accent, second], mood: m.n, harmony: har[0] };
  }

  /* ---------- a palette in a link ---------- */

  // Links come from strangers. A short plain name, five colours, nothing else.
  function name(s) { return String(s == null ? "" : s).normalize("NFKC").replace(/[^\p{L}\p{N} ._'-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 24).trim(); }
  function read(search) {
    var q; try { q = new URLSearchParams(search); } catch (e) { return null; }
    var c = String(q.get("wear") || "");
    if (!/^[0-9a-f]{6}(-[0-9a-f]{6}){4}$/i.test(c)) return null;
    return { name: name(q.get("as")) || "yours", colours: c.toLowerCase().split("-").map(function (x) { return "#" + x; }) };
  }
  function link(n, list) { return "?wear=" + list.map(function (c) { return c.slice(1).toLowerCase(); }).join("-") + "&as=" + encodeURIComponent(name(n)); }

  home.palette = { KEYS: KEYS, HEX: HEX, FILES: FILES, light: light, ratio: ratio, lch: lch, hex: hex, reach: reach, blend: blend, linear: linear, byte: byte, show: show, fault: fault, pack: pack, write: write, tones: tones, on: on, random: random, name: name, read: read, link: link };
})(typeof window === "undefined" ? globalThis : window);
