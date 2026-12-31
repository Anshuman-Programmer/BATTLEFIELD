// The palette, the weather and the light. Every material uses the same GLSL from here, so mud, stone
// and timber all stand under the same sky.
import { Color, DataTexture, Vector3, Vector4, Matrix4 } from 'three'
import { DEEP, RIM, WIDE } from './field.js'

export const PALETTE = {
  mud: new Color('#5A4A3C'), wetMud: new Color('#3B3029'), grass: new Color('#7C8456'), dryGrass: new Color('#A39A6B'), stone: new Color('#A8A297'),
}

/** Towards the sun: low in the west-north-west, seen through a gap in the clouds. */
export const SUN = new Vector3(-0.8, 0.43, -0.42).normalize()

const blank = new DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1)

/** Shared by all materials. Whoever owns a texture puts it here once it exists. */
export const shared = {
  time: { value: 0 },
  levels: { value: blank }, ground: { value: blank }, scars: { value: blank }, paving: { value: null }, detail: { value: blank },
  shadowFar: { value: null }, shadowNear: { value: null },
  shadowFarMatrix: { value: new Matrix4() }, shadowNearMatrix: { value: new Matrix4() },
  /** Metres per texel of each shadow map, for the bias. */
  shadowTexels: { value: new Vector4(0.25, 0.05, 1 / 4096, 1 / 2048) },
  /** How often a shadow map is read for each pixel, and 1 for ground without its finest bumps: see src/quality.js. */
  shadowTaps: { value: 9 }, plain: { value: 0 },
}
for (const [name, value] of Object.entries(PALETTE)) shared[`c_${name}`] = { value }

const v3 = (v) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`

export const COMMON = /* glsl */ `
  precision highp float;
  precision highp sampler2DShadow;
  uniform float time;
  uniform sampler2D levels, ground, scars, detail;
  uniform highp sampler2D paving;
  uniform vec3 c_mud, c_wetMud, c_grass, c_dryGrass, c_stone;
  const vec3 SUN = ${v3(SUN)};
  const vec2 FIELD = vec2(${WIDE.toFixed(1)}, ${DEEP.toFixed(1)});
  // Metres from here to the rim of the round field, less than 0 outside it.
  float toRim(vec2 p) { return ${RIM.toFixed(1)} - distance(p, FIELD * 0.5); }

  float hash1(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float hash1(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash1(i), hash1(i + vec3(1,0,0)), f.x), mix(hash1(i + vec3(0,1,0)), hash1(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash1(i + vec3(0,0,1)), hash1(i + vec3(1,0,1)), f.x), mix(hash1(i + vec3(0,1,1)), hash1(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }

  // How much of the sun gets through the clouds here. Bright patches drift slowly over the field.
  float sunGap(vec2 p) {
    vec2 q = (p + vec2(-1.6, 0.5) * time) / 620.0;
    float n = texture2D(detail, q).a * 0.65 + texture2D(detail, q * 2.3 + 0.37).a * 0.35;
    // The gap stands over the town more often than not.
    vec2 c = (p - vec2(564.0, 417.0)) / vec2(320.0, 185.0);
    n += 0.10 * exp(-dot(c, c));
    // The widest gap stands over the town.
    vec2 gap = (p - vec2(577.0, 397.0)) / vec2(180.0, 120.0);
    n += 0.20 * exp(-dot(gap, gap));
    return mix(0.32, 1.12, smoothstep(0.40, 0.60, n));
  }

  // The sky: a heavy grey lid, paler near the horizon, with one warm gap round the sun.
  vec3 skyColor(vec3 d) {
    float up = max(d.y, 0.0);
    vec3 c = mix(vec3(0.60, 0.585, 0.55), vec3(0.27, 0.295, 0.325), pow(up, 0.5));
    vec2 q = d.xz / (up + 0.22);
    float clouds = texture2D(detail, q * 0.075 + time * 0.0004).a * 0.6 + texture2D(detail, q * 0.19 + 0.3 + time * 0.0007).a * 0.4;
    c *= 0.66 + 0.68 * smoothstep(0.3, 0.7, clouds);
    vec3 off = d - SUN;
    float gap = exp(-dot(off.xz, off.xz) * 1.6 - pow(abs(d.y - SUN.y) * 2.8, 2.0));
    gap *= smoothstep(0.28, 0.62, clouds + gap * 0.3);
    return c + vec3(1.25, 0.86, 0.48) * gap * 0.95;
  }
  // The same without detail, for what wet ground mirrors.
  vec3 softSky(vec3 d) {
    float up = max(d.y, 0.0);
    vec3 c = mix(vec3(0.60, 0.585, 0.55), vec3(0.27, 0.295, 0.325), pow(up, 0.5));
    vec3 off = d - SUN;
    return c + vec3(1.25, 0.86, 0.48) * 0.8 * exp(-dot(off.xz, off.xz) * 1.6 - pow(abs(d.y - SUN.y) * 2.4, 2.0));
  }`

export const LIGHT = /* glsl */ `
  uniform sampler2DShadow shadowFar, shadowNear;
  uniform mat4 shadowFarMatrix, shadowNearMatrix;
  uniform vec4 shadowTexels;
  uniform float shadowTaps;
  float tapShadow(sampler2DShadow map, vec3 q, float texel, float wide, float turn) {
    float s = sin(turn), c = cos(turn);
    mat2 m = mat2(c, s, -s, c) * (texel * wide);
    float sum = texture(map, q);
    sum += texture(map, q + vec3(m * vec2(0.9, 0.3), 0.0)) + texture(map, q + vec3(m * vec2(-0.3, 0.9), 0.0));
    sum += texture(map, q + vec3(m * vec2(-0.9, -0.3), 0.0)) + texture(map, q + vec3(m * vec2(0.3, -0.9), 0.0));
    if (shadowTaps < 9.0) return sum / 5.0;
    sum += texture(map, q + vec3(m * vec2(1.5, -1.3), 0.0)) + texture(map, q + vec3(m * vec2(1.3, 1.5), 0.0));
    sum += texture(map, q + vec3(m * vec2(-1.5, 1.3), 0.0)) + texture(map, q + vec3(m * vec2(-1.3, -1.5), 0.0));
    return sum / 9.0;
  }
  float sunlight(vec3 p, vec3 n) {
    float turn = hash1(floor(gl_FragCoord.xy)) * 6.2831;
    vec3 near = (shadowNearMatrix * vec4(p + n * shadowTexels.y * 1.6, 1.0)).xyz;
    vec3 far = (shadowFarMatrix * vec4(p + n * shadowTexels.x * 1.3, 1.0)).xyz;
    float lit = 1.0;
    vec2 edge = min(near.xy, 1.0 - near.xy);
    float inside = clamp(min(edge.x, edge.y) * 12.0, 0.0, 1.0);
    // The wide map only counts where the close one does not reach.
    if (inside < 1.0 && all(greaterThan(far.xy, vec2(0.0))) && all(lessThan(far.xy, vec2(1.0))) && far.z < 1.0) lit = tapShadow(shadowFar, vec3(far.xy, far.z - 0.0002), shadowTexels.z, 1.2, turn);
    if (inside > 0.0) lit = mix(lit, tapShadow(shadowNear, vec3(near.xy, near.z - 0.0002), shadowTexels.w, 1.9, turn), inside);
    return lit;
  }
  const vec3 SUN_LIGHT = vec3(1.78, 1.62, 1.40);
  // Level ground in the sun gets about 1, so paint keeps its palette colour.
  vec3 light(vec3 n, vec3 p, float sun) {
    vec3 ambient = mix(vec3(0.25, 0.235, 0.215), vec3(0.60, 0.62, 0.645), n.y * 0.5 + 0.5);
    return ambient + SUN_LIGHT * max(dot(n, SUN), 0.0) * sun * sunGap(p.xz);
  }`

/** Quarter-metre noise that every surface borrows from. Drawn once at the start, on the GPU. */
export const DETAIL_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  vec2 wrap(vec2 p, float n) { return mod(p, n); }
  vec2 rnd(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
  }
  float perlin(vec2 p, float n) {
    vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    #define G(o) dot(normalize(rnd(wrap(i + o, n)) * 2.0 - 1.0 + 1e-4), f - o)
    return mix(mix(G(vec2(0,0)), G(vec2(1,0)), u.x), mix(G(vec2(0,1)), G(vec2(1,1)), u.x), u.y) * 1.4;
  }
  float fbm(vec2 p, float n, int layers) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < layers; i++) { s += a * perlin(p * n, n); n *= 2.0; a *= 0.5; }
    return s;
  }
  float cells(vec2 p, float n) {
    p *= n;
    vec2 i = floor(p);
    float best = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = i + vec2(x, y);
      best = min(best, length(o + rnd(wrap(o, n) + 7.0) - p));
    }
    return best;
  }
  void main() {
    vec2 p = vUv;
    // Red: clods of churned mud. Green: clumps and blades of grass. Blue: grit. Alpha: broad clouds.
    float warp = fbm(p, 6.0, 3);
    vec2 q = p + 0.03 * vec2(warp, fbm(p + 0.5, 6.0, 3));
    float clods = 1.0 - cells(q, 14.0);
    clods = max(clods, 0.8 - cells(q + 0.37, 31.0) * 0.9);
    float mud = 0.5 + 0.42 * (clods - 0.55) + 0.5 * fbm(p, 9.0, 5);
    float tufts = 1.0 - cells(q, 26.0);
    float blades = perlin(vec2(p.x * 160.0 + 9.0 * warp, p.y * 40.0), 160.0) * 0.5 + perlin(vec2(p.x * 48.0, p.y * 176.0 + 7.0 * warp), 176.0) * 0.5;
    float grass = 0.5 + 0.45 * (tufts - 0.55) + 0.35 * blades + 0.3 * fbm(p, 12.0, 4);
    float grit = 0.5 + 0.6 * fbm(p, 64.0, 3) + 0.25 * (0.4 - cells(p, 90.0));
    float broad = 0.5 + 0.75 * fbm(p, 4.0, 6);
    gl_FragColor = clamp(vec4(mud, grass, grit, broad), 0.0, 1.0);
  }`
