// What everything is made of, and the light it stands in. One material for the whole
// room: each corner of a model says which surface it is, the palette says what colour
// that is, and the numbers below say how it takes the light.
import {
  Color, DataTexture, DirectionalLight, HemisphereLight, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, PMREMGenerator, RedFormat, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3, Vector4
} from "three";

/* ---------- small sums ---------- */

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const span = (t, a, b) => clamp((t - a) / (b - a));       // where t is between a and b
export const over = (t, k = 1.6) => { t = clamp(t) - 1; return 1 + t * t * ((k + 1) * t + k); }; // lands a little past, settles

/* ---------- surfaces ---------- */

//            roughness, metal, how much the grain shows, how much it glows
const SURFACE = {
  pale: [.55, 0, .35, 0], dark: [.46, 0, .3, 0], metal: [.3, 1, .25, 0], cloth: [.62, 0, .5, 0],
  stone: [.86, 0, .9, 0], clay: [.78, 0, .8, 0], wood: [.52, 0, .7, 0], paper: [.88, 0, .3, 0],
  ink: [.7, 0, 0, 0], paint: [.16, 0, 0, 0], glow: [.4, 0, 0, 1], sea: [.14, 0, .1, 0],
  moss: [.95, 0, 1, 0], wall: [.6, 0, 0, 0], sheet: [.6, 0, 0, 0], gloss: [.2, 0, .1, 0], desk: [.7, 0, .6, 0]
};
export const ROLES = Object.keys(SURFACE), N = ROLES.length;
const colours = () => ROLES.map(() => new Color());

export const shared = {
  uOld: { value: colours() }, uNew: { value: colours() },
  uSurface: { value: ROLES.map(r => new Vector4(...SURFACE[r])) },
  uSpill: { value: new Vector3(0, 0, 1e6) },     // where new paint started, and how far it has got
  uFlat: { value: 0 },                            // 1: a drawing
  uWall: { value: new Color() }, uWallOld: { value: new Color() }, uGlow: { value: 0 }, uNight: { value: 1 },
  uScreen: { value: new Vector2(1, 1) }, uPool: { value: new Vector3(.5, .5, .5) },
  uHaze: { value: new Vector2(1e4, 1e5) },        // where the air starts to thicken, and where nothing is left
  uGrain: { value: null }, uFloor: { value: 0 }
};

const AIR = /* glsl */`
uniform vec3 uWall, uWallOld, uPool; uniform vec2 uScreen, uHaze; uniform float uGlow, uFlat, uNight;
float dither() { return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; }
// The air behind everything: the wall, a little lighter where the lamp points. uGlow is
// as far as that may go before words on it get hard to read.
vec3 air(float k) {
  vec2 p = (gl_FragCoord.xy / uScreen - uPool.xy) * vec2(uScreen.x / uScreen.y, 1.) / uPool.z;
  float d = dot(p, p), pool = exp(-d * 1.4);
  vec3 c = mix(uWallOld, uWall, k);
  vec3 lit = uNight > .5 ? c * (1. + pool * uGlow) * mix(.82, 1., exp(-d * .25)) : c * mix(1. - uGlow, 1., exp(-d * .5));
  return mix(lit, c, uFlat);
}`;

let grain;
function noiseMap() {
  if (grain) return grain;
  const S = 256, d = new Uint8Array(S * S), v = [];
  for (const n of [8, 16, 32, 64, 128]) { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) { const s = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; a[i] = s - Math.floor(s); } v.push([n, a]); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let sum = 0, w = 0;
    v.forEach(([n, a], o) => { const u = x / S * n, q = y / S * n, i = Math.floor(u), j = Math.floor(q), f = ease(u - i), g = ease(q - j), at = (p, r) => a[p % n + (r % n) * n], k = .62 ** o; sum += k * mix(mix(at(i, j), at(i + 1, j), f), mix(at(i, j + 1), at(i + 1, j + 1), f), g); w += k; });
    d[y * S + x] = 255 * clamp((sum / w - .5) * 1.7 + .5);
  }
  grain = new DataTexture(d, S, S, RedFormat);
  grain.wrapS = grain.wrapT = RepeatWrapping; grain.magFilter = LinearFilter; grain.minFilter = LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.needsUpdate = true;
  return grain;
}

// bones: extra vertex code that bends the shape (the raven's neck). floor: this is the desk itself.
export function surface({ floor = false, side = 0 } = {}) {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, side });
  shared.uGrain.value = noiseMap(); m.userData.uSeen = { value: 1 };
  m.defines = { ...m.defines, ...(floor ? { FLOOR: 1 } : {}) };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, { uSeen: m.userData.uSeen });
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 _look; flat varying int vRole; varying vec2 vLook; varying vec3 vAt; varying vec3 vOwn; varying vec3 vOwnN;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      vRole = int(_look.x + .5); vLook = _look.yz / 255.; vOwn = (modelMatrix * vec4(position, 0.)).xyz; vOwnN = normal; vAt = (modelMatrix * vec4(position, 1.)).xyz; vOwn = position;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      uniform vec3 uOld[${N}]; uniform vec3 uNew[${N}]; uniform vec4 uSurface[${N}]; uniform vec3 uSpill; uniform sampler2D uGrain; uniform float uSeen;
      flat varying int vRole; varying vec2 vLook; varying vec3 vAt; varying vec3 vOwn; varying vec3 vOwnN; ${AIR}
      float grainAt(vec3 p, vec3 n) { vec3 a = abs(n); return texture2D(uGrain, a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy).r; }
      float gGrain; float gSpill; vec4 gSurface; vec3 gTone;`)
      .replace("#include <color_fragment>", `
      gSurface = uSurface[vRole];
      gSpill = uSpill.z > 9e5 ? 1. : 1. - smoothstep(uSpill.z - 9., uSpill.z, distance(vAt, vec3(uSpill.x, 0., uSpill.y)) + sin(vAt.x * .31) * 1.6 + sin(vAt.z * .43 + 1.) * 1.6);
      gTone = mix(uOld[vRole], uNew[vRole], gSpill);
      if (vRole == 4) gTone = mix(gTone, mix(uOld[12], uNew[12], gSpill), smoothstep(.35, .65, vLook.y));
      if (vRole == 7) gTone *= 1. - .22 * vLook.y;
      #ifdef FLOOR
        gGrain = texture2D(uGrain, vAt.xz * vec2(.0035, .055)).r * .7 + texture2D(uGrain, vAt.xz * vec2(.013, .21)).r * .3;
      #else
        vec3 q = vRole == 6 ? vOwn * vec3(.02, .12, .12) : vOwn * .085;
        gGrain = grainAt(q, normalize(vOwnN)) * .6 + grainAt(q * 3.7, normalize(vOwnN)) * .4;
      #endif
      diffuseColor.rgb = gTone * (1. + (gGrain - .5) * .42 * gSurface.z);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(gSurface.x + (gGrain - .5) * .5 * gSurface.z, .06, 1.);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = gSurface.y;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      #ifndef FLOOR
        { vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); float hx = dFdx(gGrain), hy = dFdy(gGrain); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
          normal = normalize(abs(det) * normal - .035 * gSurface.z * sign(det) * (hx * r1 + hy * r2)); }
      #endif`)
      .replace("#include <aomap_fragment>", `float open = vLook.x; reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= mix(open * open, 1., .1);
      reflectedLight.directDiffuse *= mix(1., open, .45); reflectedLight.directSpecular *= smoothstep(.1, .6, open);
      #ifdef FLOOR
        reflectedLight.directSpecular *= .12; reflectedLight.indirectSpecular *= .5;
      #endif`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = gTone * gSurface.w * 1.1;")
      .replace("#include <dithering_fragment>", `
      #ifndef FLOOR
      if (uFlat > 0.) {                                 // what is left when the light goes out: two tones each, as in the drawings
        float n = dot(normalize(vFlatN()), normalize(vec3(-.5, .72, .62)));
        vec3 two = mix(gTone * .56, gTone, step(.22, n * mix(1., vLook.x, .5)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, sRGBTransferOETF(vec4(two, 1.)).rgb, uFlat);
      }
      #endif
      // into the air behind, last of all, so that air is the same air everywhere
      vec3 behind = sRGBTransferOETF(vec4(air(1.), 1.)).rgb;
      float far = smoothstep(uHaze.x, uHaze.y, length(vViewPosition));
      #ifdef FLOOR
        gl_FragColor.rgb = mix(gl_FragColor.rgb, behind, max(far, uFlat));
      #else
        gl_FragColor.rgb = mix(behind, gl_FragColor.rgb, uSeen * (1. - far));
      #endif
      gl_FragColor.rgb += dither();`)
      .replace("void main() {", `vec3 vFlatN() { return inverseTransformDirection(normalize(vNormal), viewMatrix); }
      void main() {`);
  };
  return m;
}

// The wall itself.
export const backdrop = new ShaderMaterial({
  uniforms: { ...shared }, depthTest: false, depthWrite: false,
  vertexShader: "void main() { gl_Position = vec4(position.xy, 1., 1.); }",
  fragmentShader: `${AIR} void main() { gl_FragColor = vec4(air(1.), 1.); 
    #include <colorspace_fragment>
    gl_FragColor.rgb += dither(); }`
});

/* ---------- light ---------- */

// A small dark studio with two soft boxes and a strip, for things to be reflected in.
function studio(gl) {
  const s = new Scene(), box = (w, h, x, y, z, k) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(k, k * .97, k * .92), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  const room = new Mesh(new SphereGeometry(20, 24, 16), new ShaderMaterial({ side: 1, vertexShader: "varying float y; void main() { y = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying float y; void main() { gl_FragColor = vec4(vec3(mix(.05, .32, smoothstep(-.3, 1., y))), 1.); }" }));
  s.add(room);
  box(7, 5, -7, 8, 6, 7); box(2.2, 9, 10, 4, -3, 6); box(8, 1.2, 0, 3, 12, 1.6); box(3, 6, -11, 3, -5, 1.4);
  const g = new PMREMGenerator(gl), t = g.fromScene(s, .035).texture; g.dispose();
  return t;
}
export function lights(scene, gl, small) {
  scene.environment = studio(gl);
  const key = new DirectionalLight(0xfff1df, 2.6), rim = new DirectionalLight(0xdfeaff, 1.5), fill = new HemisphereLight(0xffffff, 0x8a7a6a, .28);
  key.castShadow = true; key.shadow.mapSize.setScalar(small ? 1024 : 2048); key.shadow.radius = small ? 3 : 5; key.shadow.bias = -.0006; key.shadow.normalBias = .12;
  scene.add(key, key.target, rim, rim.target, fill);
  return { key, rim, fill };
}
