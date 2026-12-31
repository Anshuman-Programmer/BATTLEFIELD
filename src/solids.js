// Everything built or grown: one material that knows stone, brick, timber, sacking and bark, a
// builder that makes shapes out of quads, and scatters that draw thousands of copies with detail levels.
import {
  BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, ShaderMaterial, Sphere, Vector3,
} from 'three'
import { COMMON, LIGHT, shared } from './look.js'
import { quality } from './quality.js'

export const STUFF = { STONE: 0, PLASTER: 1, BRICK: 2, TILE: 3, WOOD: 4, SACK: 5, IRON: 6, BARK: 7, LEAF: 8, DARK: 9, EARTH: 10, GLASS: 11, SLATE: 12, FIR: 13, CLOTH: 14, SKIN: 15, HELMET: 16, OLIVE: 17, STEEL: 18, GUNMETAL: 19, TRACK: 20, EYE: 21, LEATHER: 22, PLATE: 23, CANVAS: 24, EDGE: 25, HOSE: 26, ROD: 27, BELT: 28, LENS: 29, WEBBING: 30, WOOL: 31, FITTING: 32, RUBBER: 33, STOCK: 34, LINK: 35, SHIRT: 40, HAIR: 41, CAPE: 42 }

const body = (instanced) => /* glsl */ `
  attribute float stuff;
  attribute float shade;
  ${instanced ? 'attribute vec4 i0; attribute vec4 i1;' : ''}
  varying vec3 world, nrm, local;
  varying float vStuff, vShade, vLot;
  void place() {
    vec3 p = position, n = normal;
    local = position; vStuff = stuff; vShade = shade; vLot = 0.0;
    ${instanced ? /* glsl */ `
    // i0: place and turn. i1: size, lean, lot, stretch along x.
    p *= vec3(i1.x * i1.w, i1.x, i1.x);
    n = normalize(n / vec3(i1.w, 1.0, 1.0));
    vLot = i1.z;
    float ls = sin(i1.y), lc = cos(i1.y);
    p.xy = mat2(lc, ls, -ls, lc) * p.xy; n.xy = mat2(lc, ls, -ls, lc) * n.xy;
    float s = sin(i0.w), c = cos(i0.w);
    p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
    p += i0.xyz;
    local.x *= i1.w;` : 'local = position; vLot = fract(modelMatrix[3].x * 0.137 + modelMatrix[3].z * 0.071); p += modelMatrix[3].xyz;'}
    world = p; nrm = n;
  }`

/** `troops` adds uniforms, paint and bare metal, and the wear of battle. */
const fragment = (troops) => /* glsl */ `
  ${COMMON}
  ${LIGHT}
  ${troops ? 'varying float vScroll, vBurnt;' : ''}
  varying vec3 world, nrm, local;
  varying float vStuff, vShade, vLot;
  // Detail laid on from the side a surface faces.
  vec4 onFace(vec3 q, vec3 n, float size) {
    vec3 w = abs(n);
    vec2 uv = w.y > max(w.x, w.z) ? q.xz : (w.x > w.z ? q.zy : q.xy);
    return texture2D(detail, uv / size);
  }
  // The same without a seam where a round thing turns from one side to the next.
  vec4 allRound(vec3 q, vec3 n, float size) {
    vec3 w = pow(abs(n), vec3(3.0)); w /= w.x + w.y + w.z; q /= size;
    return texture2D(detail, q.zy) * w.x + texture2D(detail, q.xz) * w.y + texture2D(detail, q.xy) * w.z;
  }
  ${troops ? /* glsl */ `// People: an army that wears what it is given. Six dull dyes, each with lighter and darker lots; which one, k says.
  vec3 dye(float k) {
    k = fract(k) * 6.0;
    vec3 c = k < 1.0 ? vec3(0.143, 0.115, 0.074) : k < 2.0 ? vec3(0.106, 0.097, 0.062) : k < 3.0 ? vec3(0.102, 0.081, 0.060) : k < 4.0 ? vec3(0.118, 0.111, 0.073) : k < 5.0 ? vec3(0.200, 0.172, 0.121) : vec3(0.126, 0.110, 0.078);
    return c * (0.74 + 0.46 * fract(k));
  }` : ''}
  void main() {
    vec3 n = normalize(nrm);
    vec3 eye = normalize(world - cameraPosition);
    // Thin sheets are lit from the side one sees.
    if (dot(n, eye) > 0.3) n = -n;
    float px = max(length(dFdx(local)), length(dFdy(local)));
    float near = 1.0 - smoothstep(0.01, 0.06, px);
    float mid = 1.0 - smoothstep(0.06, 0.4, px);
    vec3 q = local + vLot * 17.0;
    vec4 a = onFace(q, n, 5.3), b = onFace(q.zyx + 0.4, n.zyx, 1.4);
    ${troops ? /* glsl */ `// Troops turn: what a surface faces must be asked of the model, not of the world, or its dirt is drawn out into stripes.
    vec3 facing = cross(dFdx(local), dFdy(local)); facing /= max(length(facing), 1e-15);
    a = allRound(q, facing, 5.3); b = onFace(q.zyx + 0.4, facing.zyx, 1.4);` : ''}
    float side = abs(n.x) > abs(n.z) ? q.z : q.x;
    int kind = int(vStuff + 0.5);
    vec3 paint = c_stone;
    float wetness = 0.35, lines = 0.0, metal = 0.0, shine = 30.0, glow = 0.0;
    if (kind == ${STUFF.STONE}) {
      // Rough blocks, weathered.
      vec2 k = vec2(side / 0.9 + 0.5 * floor(q.y / 0.42), q.y / 0.42);
      vec2 f = abs(fract(k) - 0.5);
      lines = abs(n.y) < 0.6 ? smoothstep(0.44, 0.49, max(f.x, f.y)) * mid : 0.0;
      paint = c_stone * (0.78 + 0.26 * hash1(floor(k)) * mid + 0.2 * (a.r - 0.5));
    } else if (kind == ${STUFF.PLASTER}) {
      // Old render over brick; where it has come off, the brick shows.
      float tone = fract(vLot * 7.31);
      vec3 coat = mix(c_stone * 0.88, mix(c_stone, c_mud, 0.22) * vec3(1.0, 0.95, 0.85), tone);
      coat = mix(coat, mix(c_stone, c_mud, 0.42), step(0.72, fract(vLot * 13.7)));
      vec4 big = onFace(q, n, 11.0);
      float off = smoothstep(0.60, 0.635, big.a * 0.62 + a.a * 0.25 + a.r * 0.18 + 0.10 * smoothstep(1.6, 0.0, local.y));
      vec2 k = vec2(side / 0.26 + 0.5 * floor(q.y / 0.085), q.y / 0.085);
      vec2 f = abs(fract(k) - 0.5);
      vec3 brick = mix(c_mud * 1.5, vec3(0.19, 0.125, 0.10), 0.5) * (0.75 + 0.5 * hash1(floor(k)) * near);
      brick = mix(brick, c_stone * 0.6, smoothstep(0.38, 0.46, f.y) * near * 0.7);
      paint = mix(coat * (0.86 + 0.24 * a.a), brick, off);
      paint *= 1.0 - 0.32 * smoothstep(0.50, 0.70, onFace(vec3(q.x, q.y * 0.15, q.z), n, 3.1).a);
    } else if (kind == ${STUFF.BRICK}) {
      vec2 k = vec2(side / 0.26 + 0.5 * floor(q.y / 0.085), q.y / 0.085);
      vec2 f = abs(fract(k) - 0.5);
      paint = mix(c_mud * 1.4, vec3(0.185, 0.115, 0.09), 0.55) * (0.72 + 0.5 * mix(0.5, hash1(floor(k)), near) + 0.3 * (a.a - 0.5));
      paint = mix(paint, c_stone * 0.55, smoothstep(0.38, 0.46, f.y) * near * 0.6);
    } else if (kind == ${STUFF.TILE} || kind == ${STUFF.SLATE}) {
      vec2 k = vec2(q.x / 0.32 + 0.5 * floor(q.y / 0.24), q.y / 0.24);
      lines = smoothstep(0.72, 0.98, fract(-k.y)) * mid * 0.8;
      paint = kind == ${STUFF.TILE} ? mix(c_mud * 1.15, vec3(0.165, 0.105, 0.082), 0.5) : vec3(0.108, 0.107, 0.105);
      paint *= 0.72 + 0.5 * mix(0.5, hash1(floor(k)), mid) + 0.45 * (a.a - 0.5);
      paint = mix(paint, c_grass * 0.55, smoothstep(0.58, 0.72, a.g) * 0.4);
      wetness = 0.8;
    } else if (kind == ${STUFF.WOOD}) {
      float grain = texture2D(detail, vec2(q.x * 0.22, (q.y + q.z) * 2.3)).b;
      paint = mix(vec3(0.090, 0.068, 0.050), vec3(0.185, 0.158, 0.128), fract(vLot * 5.3 + floor(q.y * 5.0) * 0.37) * 0.6 + 0.4 * grain);
      paint *= 0.72 + 0.5 * mix(0.5, grain, mid);
      wetness = 0.55;
    } else if (kind == ${STUFF.SACK}) {
      paint = mix(c_dryGrass, c_stone, 0.35) * mix(0.62, 0.9, fract(vLot * 9.7));
      paint = mix(paint, c_mud, 0.30 + 0.35 * smoothstep(0.4, 0.7, a.a) );
      paint *= 0.9 + 0.2 * sin(q.x * 150.0) * sin(q.y * 150.0) * near;
    } else if (kind == ${STUFF.IRON}) {
      paint = mix(vec3(0.06, 0.06, 0.063), vec3(0.112, 0.084, 0.066), smoothstep(0.42, 0.62, a.a)) * (0.7 + 0.6 * b.b);
      wetness = 0.7;
    } else if (kind == ${STUFF.BARK}) {
      paint = mix(vec3(0.045, 0.037, 0.030), vec3(0.115, 0.098, 0.080), smoothstep(0.35, 0.7, texture2D(detail, vec2(q.x * 1.7 + q.z * 1.3, q.y * 0.22)).r));
    } else if (kind == ${STUFF.LEAF}) {
      paint = mix(vec3(0.050, 0.050, 0.030), c_grass * vec3(0.50, 0.44, 0.50), smoothstep(0.3, 0.75, b.g * 0.7 + a.a * 0.4)) * (0.72 + 0.5 * fract(vLot * 3.7));
    } else if (kind == ${STUFF.FIR}) {
      paint = mix(vec3(0.030, 0.042, 0.028), vec3(0.105, 0.125, 0.070), smoothstep(0.3, 0.75, b.g)) * (0.8 + 0.4 * fract(vLot * 3.7));
    } else if (kind == ${STUFF.DARK}) {
      paint = vec3(0.018, 0.016, 0.014);
    } else if (kind == ${STUFF.EARTH}) {
      paint = mix(c_mud, c_wetMud, smoothstep(0.35, 0.65, a.a)) * (0.8 + 0.4 * b.r);
    } else if (kind == ${STUFF.GLASS}) {
      paint = vec3(0.045, 0.052, 0.058);
      wetness = 3.0;
    } else if (kind == ${STUFF.CANVAS}) {
      // Tarred tent cloth, darker where the rain runs down, each a little different.
      paint = mix(vec3(0.120, 0.118, 0.078), vec3(0.205, 0.188, 0.130), fract(vLot * 6.1)) * (0.75 + 0.5 * a.a);
      paint *= 1.0 - 0.35 * smoothstep(0.45, 0.65, onFace(vec3(q.x, q.y * 0.2, q.z), n, 3.7).a);
      wetness = 0.5;
    }
    ${troops ? /* glsl */ `
    else if (kind == ${STUFF.CLOTH}) {
      // Wool of many dyes, soaked and worn. Trousers (a fraction above the whole number) often come from another roll.
      n = normalize(n + (vec3(b.a, a.g, b.r) - 0.5) * 0.45 * mid);
      float roll = step(0.2, vStuff - ${STUFF.CLOTH.toFixed(1)}) * step(0.45, fract(vLot * 23.3));
      paint = dye(vLot * 7.7 + roll * (0.2 + 0.6 * fract(vLot * 31.7))) * (0.74 + 0.4 * a.a + 0.45 * near * (b.b - 0.5));
      // Mud rubbed in where they have lain in it, on some much more than on others.
      paint = mix(paint, c_mud * 0.55, smoothstep(0.52, 0.70, b.a * 0.55 + a.r * 0.45 + 0.10 * (fract(vLot * 41.3) - 0.5)) * 0.55);
      wetness = 0.12;
    } else if (kind == ${STUFF.SKIN}) {
      // From pale to dark, and never clean.
      float tan_ = fract(vLot * 3.3) * 4.0;
      paint = mix(vec3(0.335, 0.243, 0.188), vec3(0.285, 0.195, 0.146), min(tan_, 1.0));
      paint = mix(paint, vec3(0.205, 0.138, 0.099), clamp(tan_ - 1.0, 0.0, 1.0));
      paint = mix(paint, vec3(0.120, 0.078, 0.056), clamp(tan_ - 2.0, 0.0, 1.0));
      paint = mix(paint, vec3(0.062, 0.041, 0.031), clamp(tan_ - 3.0, 0.0, 1.0)) * (0.88 + 0.24 * b.r);
      paint = mix(paint, c_mud * 0.6, smoothstep(0.50, 0.72, b.a * 0.6 + b.b * 0.4) * 0.45);
    } else if (kind == ${STUFF.HELMET}) {
      // Matt paint with sand in it, worn to the steel in a few places: olive, brown, grey-green or the colour of dust.
      float coat = fract(vLot * 4.3) * 4.0;
      paint = (coat < 1.0 ? vec3(0.098, 0.092, 0.058) : coat < 2.0 ? vec3(0.094, 0.077, 0.055) : coat < 3.0 ? vec3(0.097, 0.092, 0.061) : vec3(0.138, 0.120, 0.086)) * (0.86 + 0.28 * fract(coat)) * (0.74 + 0.45 * a.a + 0.4 * near * (b.b - 0.5));
      float worn = smoothstep(0.70, 0.76, b.g * 0.65 + b.r * 0.4) * near;
      paint = mix(mix(paint, c_mud * 0.6, smoothstep(0.5, 0.7, b.a) * 0.4), vec3(0.20, 0.19, 0.175), worn * 0.6); metal = 0.10 + 0.4 * worn; shine = 14.0;
    } else if (kind == ${STUFF.OLIVE}) {
      // Drab paint over armour plate: chipped along the scratches, streaked with rust and dirt.
      // Bevelled edges carry a little more than the plain number, and there the paint has gone first.
      float edge = smoothstep(0.1, 0.3, vStuff - ${STUFF.OLIVE.toFixed(1)});
      paint = vec3(0.108, 0.101, 0.062) * (0.74 + 0.5 * a.a) * (0.92 + 0.16 * fract(vLot * 5.7));
      float chip = smoothstep(0.735, 0.775, b.g * 0.6 + a.r * 0.45 + edge * (0.10 + 0.12 * b.b));
      vec4 run = allRound(vec3(q.x, q.y * 0.18, q.z), facing, 2.7);
      paint = mix(paint, vec3(0.084, 0.062, 0.046), smoothstep(0.60, 0.74, run.a) * 0.6);
      // Dust lies on what faces up, and rain has washed it down the sides.
      paint = mix(paint, c_mud * 0.95, (0.42 * smoothstep(0.35, 0.65, a.a) * smoothstep(0.2, 0.9, n.y) + 0.30 * smoothstep(0.42, 0.62, run.r)));
      paint = mix(paint, vec3(0.185, 0.178, 0.168), chip * 0.75);
      metal = mix(0.12, 0.6, chip); shine = 16.0;
    } else if (kind == ${STUFF.STEEL}) {
      // Bare plate, brushed by use: dull where rain has stood, oily in the corners, scratched down to bright metal.
      // A machine is turned about, so the side of its own that a surface faces counts, not the side of the world.
      vec3 m = cross(dFdx(local), dFdy(local)) * vec3(1.06, 0.94, 1.0); a = onFace(q, m, 5.3); b = onFace(q.zyx + 0.4, m.zyx, 1.4);
      vec4 fine = onFace(q.zyx, m.zyx, 0.43);
      float brush = texture2D(detail, vec2(q.y * 2.6, (q.x + q.z) * 0.16)).b, scratch = smoothstep(0.64, 0.74, texture2D(detail, vec2(q.y * 0.9 + q.x * 0.35, (q.x + q.z) * 7.0 - q.y * 2.0)).b) * near;
      paint = mix(vec3(0.175, 0.173, 0.168), vec3(0.300, 0.296, 0.286), brush * 0.35 * near + 0.45 * a.r + 0.25 * b.b) * (0.84 + 0.28 * fract(vLot * 5.1));
      float stain = smoothstep(0.42, 0.76, a.a * 0.55 + fine.a * 0.3 * near + b.a * 0.25), oil = smoothstep(0.98, 0.6, vShade);
      paint = mix(paint, vec3(0.088, 0.070, 0.055), stain * 0.6);
      paint = mix(paint, vec3(0.036, 0.033, 0.030), oil * (0.35 + 0.5 * fine.r));
      paint = mix(paint, vec3(0.46, 0.455, 0.44), scratch * 0.55 * (1.0 - oil));
      metal = mix(0.88, 0.35, max(stain, oil * 0.7)); shine = mix(46.0, 12.0, stain);
      float dust = smoothstep(0.36, 0.80, a.r * 0.45 + fine.a * 0.3 + b.r * 0.3) * (0.22 + 0.5 * max(n.y, 0.0));
      paint = mix(paint, c_mud * 0.62, dust); metal *= 1.0 - dust;
      b = mix(vec4(0.5), b, 0.3); a.gb = mix(vec2(0.5), a.gb, 0.4);
    } else if (kind == ${STUFF.PLATE}) {
      // Thick rolled plate: dark from the mill, rust running down from the edges, soot, scars down to bright metal.
      vec3 m = cross(dFdx(local), dFdy(local)) * vec3(1.06, 0.94, 1.0); a = onFace(q, m, 5.3); b = onFace(q.zyx + 0.4, m.zyx, 1.4);
      vec4 fine = onFace(q.zyx, m.zyx, 0.61);
      paint = mix(vec3(0.078, 0.077, 0.075), vec3(0.150, 0.147, 0.141), a.r * 0.6 + b.b * 0.4) * (0.86 + 0.28 * fract(vLot * 5.1));
      float rust = smoothstep(0.50, 0.70, onFace(vec3(q.x, q.y * 0.2, q.z), m, 2.3).a * 0.7 + a.a * 0.2 + fine.a * 0.15), oil = smoothstep(0.98, 0.6, vShade);
      float scar = 0.7 * smoothstep(0.755, 0.80, b.g * 0.6 + fine.r * 0.47) * near + 0.5 * smoothstep(0.67, 0.75, texture2D(detail, vec2(q.y * 0.5 + q.x * 0.2, (q.x + q.z) * 4.0 - q.y)).b) * near;
      paint = mix(paint, vec3(0.082, 0.060, 0.045), rust * 0.65);
      paint = mix(paint, vec3(0.030, 0.028, 0.026), oil * (0.35 + 0.5 * fine.r));
      paint = mix(paint, vec3(0.36, 0.355, 0.34), min(scar, 1.0) * 0.6 * (1.0 - oil));
      metal = mix(0.72, 0.22, max(rust, oil * 0.6)); shine = mix(30.0, 11.0, rust);
      float dust = smoothstep(0.36, 0.80, a.r * 0.45 + fine.a * 0.3 + b.r * 0.3) * (0.22 + 0.5 * max(n.y, 0.0));
      paint = mix(paint, c_mud * 0.62, dust); metal *= 1.0 - dust;
      b = mix(vec4(0.5), b, 0.35); a.gb = mix(vec2(0.5), a.gb, 0.5);
    } else if (kind == ${STUFF.EDGE}) {
      // The edge of a plate, rubbed bright here and there.
      vec3 m = cross(dFdx(local), dFdy(local)) * vec3(1.06, 0.94, 1.0); a = onFace(q, m, 5.3); b = onFace(q.zyx + 0.4, m.zyx, 1.4);
      float worn = smoothstep(0.36, 0.68, a.r * 0.4 + b.r * 0.25 + mix(0.5, onFace(q.zyx, m.zyx, 0.29).b, near) * 0.35);
      paint = mix(vec3(0.125, 0.121, 0.115), vec3(0.37, 0.365, 0.35), worn);
      metal = mix(0.55, 0.88, worn); shine = 26.0;
      b = mix(vec4(0.5), b, 0.4);
    } else if (kind == ${STUFF.GUNMETAL}) {
      // Oiled machine parts, nearly black.
      vec3 m = cross(dFdx(local), dFdy(local)) * vec3(1.06, 0.94, 1.0); a = onFace(q, m, 5.3); b = onFace(q.zyx + 0.4, m.zyx, 1.4);
      paint = vec3(0.080, 0.079, 0.078) * (0.80 + 0.2 * b.b + 0.2 * a.r); metal = 0.7; shine = 34.0;
      paint = mix(paint, vec3(0.022, 0.020, 0.019), smoothstep(0.98, 0.6, vShade) * 0.6);
      paint = mix(paint, vec3(0.072, 0.058, 0.046), smoothstep(0.55, 0.7, a.a * 0.6 + b.a * 0.4) * 0.6);
      b = mix(vec4(0.5), b, 0.4);
    } else if (kind == ${STUFF.HOSE}) {
      // Rubber and woven cable, dusty.
      float weave = 1.0 - smoothstep(0.0009, 0.003, px);
      paint = mix(vec3(0.021, 0.020, 0.019), vec3(0.070, 0.062, 0.052), 0.5 * a.a) * (1.0 + 0.45 * weave * sin((q.x + q.z) * 700.0 + q.y * 520.0));
      wetness = 0.45;
    } else if (kind == ${STUFF.ROD}) {
      // Ground and polished, with a film of oil.
      paint = vec3(0.56, 0.555, 0.54) * (0.72 + 0.4 * a.r); metal = 0.95; shine = 90.0;
      b = mix(vec4(0.5), b, 0.12); a.gb = vec2(0.5);
    } else if (kind == ${STUFF.BELT}) {
      // Links of steel that run round with the crawler: counted along the track, over the ends as well.
      vec2 e = vec2(abs(local.x) - 2.5, local.y - 0.45);
      float turn = e.x > 0.0 ? atan(e.x, e.y * sign(local.x)) * 0.45 : 0.0;
      float along = local.x > 2.5 ? 2.5 + turn : local.x < -2.5 ? 8.914 + turn : e.y > 0.0 ? local.x : 6.4137 - local.x;
      float link = fract((along - vScroll) / 0.17815), wide = abs(abs(local.z) - 1.3);
      float pad = smoothstep(0.03, 0.10, link) * smoothstep(0.93, 0.86, link), bar = smoothstep(0.40, 0.47, link) * smoothstep(0.62, 0.55, link);
      float ends = smoothstep(0.225, 0.24, wide), hole = smoothstep(0.03, 0.022, length(vec2((link - 0.24) * 0.178, wide - 0.12)));
      float tall = mix(pad * 0.02 + bar * 0.03 * (1.0 - ends) - hole * 0.03, 0.022 * smoothstep(0.0, 0.08, link) * smoothstep(0.5, 0.42, link), ends) * mid;
      vec3 dx = dFdx(world), dy = dFdy(world), r1 = cross(dy, n), r2 = cross(n, dx);
      float det = dot(dx, r1), hx = dFdx(tall), hy = dFdy(tall);
      if (max(abs(hx), abs(hy)) < 0.05) n = normalize(abs(det) * n * 1.2 - sign(det) * (hx * r1 + hy * r2) + 1e-9);
      float up = clamp(tall / 0.03, 0.0, 1.0);
      paint = mix(vec3(0.014, 0.013, 0.012), mix(vec3(0.115, 0.108, 0.100), c_mud * 0.75, smoothstep(0.36, 0.6, a.a) * (1.0 - bar * 0.7)), mix(0.6, 0.25 + 0.75 * up, mid));
      paint = mix(paint, vec3(0.30, 0.295, 0.28), bar * (1.0 - ends) * mid * smoothstep(0.35, 0.6, b.g));
      metal = mix(0.1, 0.6, up) * (1.0 - 0.5 * smoothstep(0.36, 0.6, a.a)); shine = 24.0;
    } else if (kind == ${STUFF.LENS}) {
      // Ground glass over a dark tube, with the faintest light behind it.
      paint = vec3(0.012, 0.013, 0.014); wetness = 5.0; glow = 0.035 * (1.0 - vBurnt);
      b = vec4(0.5); a.rgb = vec3(0.5);
    } else if (kind == ${STUFF.TRACK}) {
      // Links that run round as the tank moves.
      float link = fract((local.x + vScroll * (local.y > 0.55 ? 1.0 : -1.0)) / 0.19);
      float gap = smoothstep(0.0, 0.12, link) * smoothstep(1.0, 0.8, link);
      paint = mix(vec3(0.016, 0.014, 0.013), mix(vec3(0.125, 0.112, 0.10), c_mud, smoothstep(0.4, 0.62, a.a) * 0.8), mix(0.6, gap, mid));
      metal = 0.4 * gap;
    } else if (kind == ${STUFF.EYE}) {
      // A pale, dim lamp behind thick glass, brightest straight on.
      paint = vec3(0.11, 0.11, 0.105); glow = (1.0 - vBurnt) * (0.06 + 0.17 * pow(max(dot(-eye, n), 0.0), 3.0)) * (0.7 + 0.6 * b.b); wetness = 2.0;
    } else if (kind == ${STUFF.LEATHER}) {
      // Cracked and greased, scuffed pale where it rubs. Some of it is nearly black.
      paint = mix(vec3(0.034, 0.028, 0.024), vec3(0.090, 0.066, 0.047), fract(vLot * 11.9)) * (0.7 + 0.5 * a.a + 0.4 * near * (b.r - 0.5));
      paint = mix(paint, vec3(0.135, 0.105, 0.078), smoothstep(0.62, 0.76, b.g * 0.7 + b.b * 0.35) * 0.55); wetness = 0.45;
    } else if (kind == ${STUFF.WEBBING}) {
      // Woven straps and bags, bleached by the rain, dark with grease where hands go: sand, drab or brown.
      float weave = fract(vLot * 9.1) * 3.0;
      paint = (weave < 1.0 ? vec3(0.172, 0.153, 0.109) : weave < 2.0 ? vec3(0.125, 0.115, 0.075) : vec3(0.134, 0.110, 0.076)) * (0.88 + 0.24 * fract(weave)) * (0.74 + 0.4 * a.a + 0.5 * near * (b.b - 0.5));
      paint = mix(paint, c_mud * 0.55, smoothstep(0.50, 0.68, b.a * 0.6 + a.r * 0.4) * 0.6); wetness = 0.1;
    } else if (kind == ${STUFF.WOOL}) {
      // The heavy cloth of greatcoats; blankets and scarves (a fraction above) are of any other colour.
      n = normalize(n + (vec3(b.a, a.g, b.r) - 0.5) * 0.4 * mid);
      paint = mix(dye(vLot * 5.9 + step(0.2, vStuff - ${STUFF.WOOL.toFixed(1)}) * (0.3 + 0.4 * fract(vLot * 27.1))) * 0.82, vec3(0.086, 0.073, 0.052), 0.35) * (0.72 + 0.4 * a.a + 0.6 * near * (b.b - 0.5));
      paint = mix(paint, c_mud * 0.5, smoothstep(0.50, 0.68, b.a * 0.5 + a.r * 0.5) * 0.6); wetness = 0.08;
    } else if (kind == ${STUFF.FITTING}) {
      // Below the whole number tarnished brass, above it the browned steel of guns.
      float gun = step(${STUFF.FITTING.toFixed(1)}, vStuff);
      paint = mix(vec3(0.165, 0.138, 0.078), vec3(0.066, 0.062, 0.057), gun) * (0.7 + 0.6 * b.b);
      paint = mix(paint, vec3(0.19, 0.18, 0.165), gun * smoothstep(0.66, 0.74, b.g * 0.65 + b.r * 0.4) * 0.6); metal = 0.45; shine = 26.0;
    } else if (kind == ${STUFF.RUBBER}) {
      paint = mix(vec3(0.030, 0.028, 0.026), c_mud * 0.7, 0.18 + 0.5 * smoothstep(0.42, 0.62, a.a * 0.6 + b.r * 0.4)); wetness = 0.2;
    } else if (kind == ${STUFF.STOCK}) {
      // Oiled walnut, bruised.
      float grain = texture2D(detail, vec2(q.x * 0.5, (q.y + q.z) * 4.5)).b;
      paint = mix(vec3(0.050, 0.038, 0.028), vec3(0.108, 0.084, 0.060), grain * 0.7 + 0.3 * a.a) * (0.85 + 0.3 * fract(vLot * 8.3)); wetness = 0.5;
    } else if (kind == ${STUFF.LINK}) {
      // Tank tracks: the fraction says how far round the run a point is, 20 metres to 0.8, so that links go round the ends too.
      float s = (vStuff - ${STUFF.LINK.toFixed(1)}) * 25.0 - vScroll, f = fract(s / 0.155), z = abs(abs(local.z) - 1.18);
      float gap = smoothstep(0.0, 0.07, f) * smoothstep(1.0, 0.93, f), bar = smoothstep(0.30, 0.36, f) * smoothstep(0.62, 0.56, f);
      float hole = smoothstep(0.075, 0.06, z) * smoothstep(0.66, 0.72, f) * smoothstep(0.93, 0.88, f);
      paint = mix(vec3(0.095, 0.084, 0.074), c_mud * 0.8, smoothstep(0.38, 0.6, a.a) * 0.7) * (0.75 + 0.5 * b.b);
      paint = mix(paint, vec3(0.21, 0.20, 0.185), bar * mid * 0.55 * smoothstep(0.35, 0.6, b.r));
      paint *= mix(0.62, mix(0.10, 1.0, gap) * (1.0 - 0.85 * hole) * (0.8 + 0.3 * bar), mid);
      metal = 0.30 * gap * bar;
    } else if (kind == ${STUFF.SHIRT}) {
      // Flannel and cotton shirts, washed thin, dark with sweat between the shoulders.
      n = normalize(n + (vec3(b.a, a.g, b.r) - 0.5) * 0.35 * mid);
      paint = mix(dye(vLot * 13.1), vec3(0.215, 0.192, 0.148), 0.52) * (0.80 + 0.3 * a.a + 0.3 * near * (b.b - 0.5));
      paint *= 1.0 - 0.30 * smoothstep(0.42, 0.66, a.r * 0.6 + b.a * 0.4) * smoothstep(1.0, 1.35, local.y);
      paint = mix(paint, c_mud * 0.6, smoothstep(0.52, 0.70, b.a * 0.55 + a.g * 0.45) * 0.5); wetness = 0.10;
    } else if (kind == ${STUFF.HAIR}) {
      // Black to dull fair, and grey on the old. A fraction above: sheepskin and other fur.
      float strand = texture2D(detail, vec2((local.x + local.z) * 2.9, local.y * 0.5)).b, tone = fract(vLot * 19.7) * 5.0;
      paint = tone < 1.0 ? vec3(0.016, 0.014, 0.012) : tone < 2.0 ? vec3(0.034, 0.025, 0.018) : tone < 3.0 ? vec3(0.066, 0.047, 0.032) : tone < 4.0 ? vec3(0.140, 0.108, 0.070) : vec3(0.150, 0.140, 0.122);
      paint = mix(paint, mix(vec3(0.070, 0.055, 0.042), vec3(0.190, 0.168, 0.130), fract(vLot * 17.3)), step(0.2, vStuff - ${STUFF.HAIR.toFixed(1)}));
      paint *= 0.65 + 0.7 * mix(0.5, strand, near); wetness = 0.25;
    } else if (kind == ${STUFF.CAPE}) {
      // Rubbered ground sheets: smooth, wet and a little shiny, stained along the folds.
      paint = mix(vec3(0.078, 0.074, 0.050), vec3(0.122, 0.105, 0.075), fract(vLot * 6.7)) * (0.80 + 0.4 * a.a);
      paint = mix(paint, c_mud * 0.7, smoothstep(0.48, 0.66, onFace(vec3(q.x, q.y * 0.25, q.z), facing, 2.9).a) * 0.45); wetness = 0.9;
    }` : ''}
    ${troops ? /* glsl */ `
    // Small robots carry a fifth on top of the number of each metal: no two left the same works or went through the same fire.
    float own = vStuff - float(kind);
    if (own > 0.1 && own < 0.4 && (kind == ${STUFF.STEEL} || kind == ${STUFF.PLATE} || kind == ${STUFF.EDGE} || kind == ${STUFF.GUNMETAL})) {
      float make = fract(vLot * 7.13 + 0.17), tone = fract(vLot * 13.7), odd = fract(vLot * 29.3), sheet = kind == ${STUFF.STEEL} || kind == ${STUFF.PLATE} ? 1.0 : 0.0;
      // Some have a shin or a shoulder that once belonged to another.
      if (odd < 0.30 && local.y < 0.5 && local.z * (tone - 0.5) > 0.0) make = fract(make + 0.41);
      if (odd > 0.72 && local.y > 1.47 && local.y < 1.8 && abs(local.z) > 0.188 && local.z * (tone - 0.5) > 0.0) make = fract(make + 0.37);
      vec4 w = allRound(local * vec3(1.0, 0.8, 1.0) + vLot * 31.0, facing, 1.7);
      float patches = w.a * 0.62 + a.a * 0.22 + w.r * 0.16;
      if (make < 0.24) {
        // Scraped down to pale steel.
        paint *= kind == ${STUFF.PLATE} ? 1.6 : kind == ${STUFF.GUNMETAL} ? 1.3 : 1.3; metal = min(metal * 1.08, 0.95);
      } else if (make < 0.46) {
        // Nearly black from the mill, bright only where it rubs.
        paint *= kind == ${STUFF.STEEL} ? 0.40 : kind == ${STUFF.EDGE} ? 0.80 : 0.62; shine *= 0.8;
      } else if (make < 0.64) {
        // Years of rain: a dull brown skin.
        float skin = 0.35 + 0.65 * smoothstep(0.42, 0.58, mix(patches, allRound(vec3(q.x, q.y * 0.2, q.z), facing, 1.9).a, 0.5));
        paint = mix(paint, paint * vec3(0.56, 0.465, 0.385), skin); metal *= 1.0 - 0.5 * skin * sheet; shine = mix(shine, 12.0, skin * sheet);
      } else if (make < 0.80) {
        // Burnt: soot in broad clouds, thickest above.
        float soot = smoothstep(0.42, 0.62, patches + 0.07 * (local.y - 0.9)) * (kind == ${STUFF.EDGE} ? 0.6 : 0.9);
        paint = mix(paint * 0.86, vec3(0.022, 0.020, 0.018), soot); metal *= 1.0 - 0.75 * soot; shine = mix(shine, 8.0, soot);
      } else {
        // What is left of the primer, grey-green or the colour of sand, gone from every edge.
        float left = smoothstep(0.515, 0.548, patches + 0.04 * (tone - 0.5)) * sheet;
        paint = mix(paint, (make < 0.91 ? vec3(0.098, 0.102, 0.088) : vec3(0.178, 0.157, 0.122)) * (0.80 + 0.4 * a.r), left * 0.88); metal *= 1.0 - 0.85 * left; shine = mix(shine, 9.0, left);
      }
      paint *= 0.86 + 0.28 * tone;
    }` : ''}
    paint *= 1.0 - lines * 0.4;
    // Rain and splashed mud: darker at the foot, streaked, and lit a little better on top.
    float foot = texture2D(levels, world.xz / FIELD).r;
    float splash = smoothstep(1.3, 0.0, world.y - foot + (a.r - 0.5) * 0.9) * step(vStuff, 6.5);
    paint = mix(paint, c_mud * 0.85, splash * 0.55);
    ${troops ? /* glsl */ `
    // Mud up to the knees, lighter tops so that they stand out from the ground, soot when they have burnt.
    float dirt = smoothstep(0.75, 0.0, local.y + (a.r - 0.5) * 0.9);
    paint = mix(paint, c_mud * 0.8, dirt * 0.75); metal *= 1.0 - dirt * 0.85;
    paint *= mix(0.86, 1.22, smoothstep(-0.2, 0.9, n.y));
    paint *= 1.0 - vBurnt * (0.70 + 0.2 * a.a); metal *= 1.0 - 0.7 * vBurnt;` : ''}
    paint *= 0.93 + 0.13 * smoothstep(0.3, 0.9, n.y);
    vec3 bump = (vec3(b.r, b.g, b.b) - 0.5) * 0.35 * near + (vec3(a.r, a.g, a.b) - 0.5) * 0.18 * mid;
    vec3 bn = normalize(n + bump * (kind == ${STUFF.GLASS} ? 0.1 : 1.0));
    float sun = vShade < 0.5 ? 0.0 : sunlight(world, n);
    vec3 color = paint * light(bn, world, sun) * vShade;
    vec3 r = reflect(eye, bn);
    float graze = pow(1.0 - max(dot(-eye, bn), 0.0), 5.0);
    color += softSky(normalize(vec3(r.x, abs(r.y) + 0.1, r.z))) * (0.012 + 0.16 * graze) * wetness * vShade;
    ${troops ? /* glsl */ `
    // Metal shows what is round it: sky above, mud below, and the low sun as a dull streak.
    vec3 seen = mix(c_mud * 0.42, softSky(normalize(vec3(r.x, abs(r.y) + 0.06, r.z))) * 1.15, smoothstep(-0.3, 0.3, r.y + (b.r - 0.5) * 0.3));
    vec3 hot = SUN_LIGHT * pow(max(dot(r, SUN), 0.0), shine) * sun * sunGap(world.xz) * 2.4;
    color = mix(color, paint * (seen * 1.4 + hot) * vShade, metal);
    color += vec3(1.05, 1.02, 0.92) * glow;` : ''}
    gl_FragColor = vec4(color, 1.0);
  }`

const fragmentShader = fragment(false)

/** Materials for things that move: `vertexShader` places them, `defines` tells the rigs apart. */
/** Some people are fat and some are thin. Shapes a point of a standing man, before any joint bends: `lot` tells who he is,
    so that he keeps his figure when he falls. What he wears on his body goes along with it; his hands stay on the weapon. */
export const FLESH = /* glsl */ `
  void flesh(inout vec3 p, inout vec3 n, float bone, float lot) {
    #ifdef PEOPLE
    // From -1, skin and bone, to 1, a big belly.
    float f = fract(lot * 57.31) * 2.0 - 1.0;
    f = sign(f) * pow(abs(f), 0.75);
    float fat = max(f, 0.0), y = p.y;
    if (bone > 10.5) p.xz *= 1.0 + 0.07 * f;
    else if (bone < 1.5) {
      float waist = exp(-pow((y - 1.04) / 0.20, 2.0)), under = 1.0 - smoothstep(1.38, 1.47, y);
      p.z *= 1.0 + f * under * (0.14 + 0.22 * waist);
      p.x *= 1.0 + f * under * 0.11;
      p.x += (fat * 0.17 * smoothstep(0.02, 0.12, p.x) - fat * 0.02 * smoothstep(0.0, -0.1, p.x)) * waist;
      n = normalize(n + vec3(0.0, fat * (y - 1.04) * 2.6 * waist * smoothstep(0.0, 0.1, p.x), 0.0));
    } else if (bone < 5.5) {
      // Thighs more than calves, and feet not at all.
      float side = bone < 3.5 ? -0.105 : 0.105, thick = f * smoothstep(0.10, 0.85, y);
      p.x *= 1.0 + 0.24 * thick;
      p.z = side + (p.z - side) * (1.0 + 0.24 * thick) + sign(side) * 0.022 * fat * smoothstep(0.3, 0.9, y);
    } else if (bone > 6.5) {
      float upper = step(abs(bone - 8.0), 1.5) * (1.0 - step(abs(bone - 8.0), 0.5));
      p += n * f * mix(0.007, 0.017, upper);
    }
    #endif
  }`

export const troopMaterials = (vertexShader, defines, more = {}) => ({
  paint: new ShaderMaterial({ uniforms: { ...shared, ...more }, vertexShader, defines, fragmentShader: fragment(true), side: DoubleSide }),
  depth: new ShaderMaterial({ uniforms: { ...shared, ...more }, vertexShader, defines, fragmentShader: 'void main() {}', colorWrite: false, side: DoubleSide }),
})

const make = (instanced) => {
  const vertexShader = /* glsl */ `
    ${body(instanced)}
    void main() { place(); gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0); }`
  return {
    paint: new ShaderMaterial({ uniforms: shared, vertexShader, fragmentShader, side: DoubleSide }),
    depth: new ShaderMaterial({ uniforms: shared, vertexShader, fragmentShader: 'void main() {}', colorWrite: false, side: DoubleSide }),
  }
}
export const FIXED = make(false)
export const COPIES = make(true)

/** A repeatable random number from 0 to 1. */
export function lot(seed) {
  let h = Math.imul(seed | 0, 0x9e3779b1) ^ 0x5bd1e995
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** A source of such numbers. */
export function lots(seed) {
  let n = seed * 7919
  return (lo = 0, hi = 1) => lo + (hi - lo) * lot(n++)
}

/** Collects quads. `frame` turns the builder's own directions into the shape's. */
export class Builder {
  constructor() {
    this.position = []; this.normal = []; this.stuff = []; this.shade = []
    this.frame = (x, y, z) => [x, y, z]
  }

  /** A flat piece with three or four corners, counter-clockwise seen from its front. */
  face(corners, stuff, shade = 1) {
    const c = corners.map((p) => this.frame(...p))
    const u = [c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]]
    const last = c[c.length - 1]
    const v = [last[0] - c[0][0], last[1] - c[0][1], last[2] - c[0][2]]
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const long = Math.hypot(...n)
    if (long < 1e-9) return
    n = n.map((k) => k / long)
    for (const i of c.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
      this.position.push(...c[i]); this.normal.push(...n)
      this.stuff.push(stuff); this.shade.push(shade)
    }
  }

  /** A box between two corners, or a bent one when `bend` moves its points. */
  box(x0, y0, z0, x1, y1, z1, stuff, shade = 1, bend = (p) => p) {
    const p = (i) => bend([i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0])
    for (const [a, b, c, d] of [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]]) this.face([p(a), p(b), p(c), p(d)], stuff, shade)
  }

  /** A square beam from one point to another. */
  beam(a, b, half, stuff, shade = 1) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1
    const up = Math.abs(d[1] / l) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
    const unit = (p) => { const k = Math.hypot(...p); return p.map((v) => v / k) }
    const s = unit(cross(d, up)), t = unit(cross(s, d))
    const at = (e, i, j) => [0, 1, 2].map((k) => (e ? b : a)[k] + (s[k] * i + t[k] * j) * half)
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    for (let k = 0; k < 4; k++) {
      const [p, q] = [ring[k], ring[(k + 1) % 4]]
      this.face([at(0, ...p), at(0, ...q), at(1, ...q), at(1, ...p)], stuff, shade)
    }
    this.face(ring.map((p) => at(1, ...p)), stuff, shade)
    this.face([...ring].reverse().map((p) => at(0, ...p)), stuff, shade)
  }

  /** A round, tapering stick with smooth sides. */
  stick(a, b, ra, rb, sides, stuff, shade = 1, cap = true) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1
    const up = Math.abs(d[1] / l) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
    const unit = (p) => { const k = Math.hypot(...p); return p.map((v) => v / k) }
    const s = unit(cross(d, up)), t = unit(cross(s, d))
    const dir = (k) => { const w = (k / sides) * Math.PI * 2; return [0, 1, 2].map((i) => s[i] * Math.cos(w) + t[i] * Math.sin(w)) }
    for (let k = 0; k < sides; k++) {
      const p = dir(k), q = dir(k + 1)
      const v = [[a, p, ra], [a, q, ra], [b, q, rb], [b, p, rb]].map(([o, r, w]) => [this.frame(...o.map((c, i) => c + r[i] * w)), r])
      for (const i of [0, 1, 2, 0, 2, 3]) {
        this.position.push(...v[i][0])
        const o = this.frame(0, 0, 0), e = this.frame(...v[i][1])
        this.normal.push(e[0] - o[0], e[1] - o[1], e[2] - o[2])
        this.stuff.push(stuff); this.shade.push(shade)
      }
    }
    const edge = (k) => dir(k).map((c, i) => b[i] + c * rb)
    if (cap && rb > 0.02 && sides > 6) for (let k = 0; k < sides; k++) this.face([b, edge(k), edge(k + 1)], stuff, shade)
    else if (cap && rb > 0.02) this.face(Array.from({ length: 4 }, (_, k) => dir((k * sides) / 4).map((c, i) => b[i] + c * rb)), stuff, shade)
  }

  /** A lump: a ball pushed about by noise. */
  lump(centre, radii, rows, sides, rough, stuff, seed, shade = 1, square = 1) {
    const blunt = (v) => Math.sign(v) * Math.pow(Math.abs(v), square)
    const point = (i, j) => {
      const v = (i / rows) * Math.PI, u = ((j % sides) / sides) * Math.PI * 2
      const r = 1 + (lot(seed + (i === 0 || i === rows ? i : i * 57 + (j % sides))) - 0.5) * rough
      return [centre[0] + blunt(Math.sin(v)) * blunt(Math.cos(u)) * radii[0] * r, centre[1] + blunt(Math.cos(v)) * radii[1] * r, centre[2] + blunt(Math.sin(v)) * blunt(Math.sin(u)) * radii[2] * r]
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < sides; j++) {
      const q = [point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j)]
      const v = q.map((p) => this.frame(...p)), o = this.frame(...centre)
      for (const k of i === 0 ? [0, 2, 3] : i === rows - 1 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) {
        const n = [0, 1, 2].map((a) => (v[k][a] - o[a]) / (radii[a] * radii[a])), l = Math.hypot(...n) || 1
        this.position.push(...v[k]); this.normal.push(...n.map((c) => c / l))
        this.stuff.push(stuff); this.shade.push(shade)
      }
    }
  }

  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3))
    g.setAttribute('stuff', new BufferAttribute(new Float32Array(this.stuff), 1))
    g.setAttribute('shade', new BufferAttribute(new Float32Array(this.shade), 1))
    return g
  }
}

/** One thing that stands where it was built. */
export function fixed(geometry, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, FIXED.paint)
  mesh.position.set(x, y, z)
  mesh.updateMatrixWorld()
  mesh.userData.depth = FIXED.depth
  geometry.computeBoundingSphere()
  return mesh
}

const SQUARE = 32
/**
 * Many copies of a few shapes. `shapes` is a list of variants, each a list of geometries from fine to
 * coarse; `reach` says how far from the camera each one is used, and nothing is drawn beyond the last.
 */
export class Scatter {
  constructor(shapes, reach) {
    this.reach = reach
    /** Metres from the middle of the largest shape to its rim. */
    this.size = Math.max(...shapes.map(([shape]) => { shape.computeBoundingSphere(); return shape.boundingSphere.radius }))
    this.meshes = shapes.map((levels) => levels.map((geometry) => {
      const g = new InstancedBufferGeometry()
      for (const name of ['position', 'normal', 'stuff', 'shade']) g.setAttribute(name, geometry.getAttribute(name))
      const mesh = new Mesh(g, COPIES.paint)
      mesh.frustumCulled = false
      mesh.userData.depth = COPIES.depth
      return mesh
    }))
    this.all = this.meshes.flat()
    this.set([])
  }

  /** @param {{x,y,z,turn,size,lean,lot,stretch,variant}[]} items */
  set(items) {
    const squares = new Map()
    for (const it of items) {
      const variant = (it.variant ?? 0) % this.meshes.length
      const key = `${variant}/${Math.floor(it.x / SQUARE)}/${Math.floor(it.z / SQUARE)}`
      if (!squares.has(key)) squares.set(key, { variant, list: [] })
      squares.get(key).list.push(it)
    }
    this.squares = [...squares.values()].map(({ variant, list }) => {
      const a = new Float32Array(list.length * 4), b = new Float32Array(list.length * 4)
      const middle = new Vector3()
      list.forEach((it, i) => {
        a.set([it.x, it.y, it.z, it.turn ?? 0], i * 4)
        b.set([it.size ?? 1, it.lean ?? 0, it.lot ?? lot(i + it.x * 31), it.stretch ?? 1], i * 4)
        middle.add(new Vector3(it.x, it.y, it.z))
      })
      middle.divideScalar(list.length)
      return { variant, a, b, count: list.length, sphere: new Sphere(middle, SQUARE * 0.72 + 8) }
    })
    /** What `arrange` chose last: eight times the number of each square, and the level of its shapes. */
    this.chosen = new Int32Array(this.squares.length)
    this.chose = -1
    const most = this.meshes.map((_, v) => this.squares.reduce((n, s) => n + (s.variant === v ? s.count : 0), 0))
    this.meshes.forEach((levels, v) => levels.forEach(({ geometry: g }) => {
      for (const name of ['i0', 'i1']) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(Math.max(most[v], 1) * 4), 4).setUsage(DynamicDrawUsage))
      g.instanceCount = 0
    }))
  }

  /** The shape for something so far away, or -1 beyond them all. What is meant to be seen from everywhere always is. */
  level(far) {
    const { reach } = this
    // Where the graphics card is weak, nothing is drawn that is no more than two or three pixels large.
    if (quality.lean > 1 && far * quality.lean > this.size * 2600) return -1
    for (let l = 0; l < reach.length; l++) if (far * (reach[l] < 3000 ? quality.lean : 1) < reach[l]) return l
    return -1
  }

  /** Fill the meshes with what this camera sees. `even` forces one level, for shadow maps. */
  arrange(frustum, eye, even = -1) {
    const { chosen } = this
    let n = 0, same = true
    for (let i = 0; i < this.squares.length; i++) {
      const s = this.squares[i]
      if (!frustum.intersectsSphere(s.sphere)) continue
      const far = eye ? Math.max(s.sphere.center.distanceTo(eye) - SQUARE * 0.5, 0) : 0, { length } = this.meshes[s.variant]
      const level = even < 0 ? this.level(far) : Math.min(even, length - 1)
      if (level < 0) continue
      const mark = i * 8 + level
      if (chosen[n] !== mark) { chosen[n] = mark; same = false }
      n++
    }
    // Mostly the same squares are seen as the last time, and the graphics card has them already.
    if (same && n === this.chose) { for (const m of this.all) m.visible = m.geometry.instanceCount > 0; return }
    this.chose = n
    const counts = this.meshes.map((levels) => levels.map(() => 0))
    for (let k = 0; k < n; k++) {
      const s = this.squares[chosen[k] >> 3], level = chosen[k] & 7, g = this.meshes[s.variant][level].geometry, at = counts[s.variant][level]
      g.attributes.i0.array.set(s.a, at * 4)
      g.attributes.i1.array.set(s.b, at * 4)
      counts[s.variant][level] = at + s.count
    }
    this.meshes.forEach((levels, v) => levels.forEach((m, l) => {
      const n = counts[v][l], g = m.geometry
      g.instanceCount = n
      m.visible = n > 0
      if (!n) return
      for (const name of ['i0', 'i1']) {
        const at = g.attributes[name]
        at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true
      }
    }))
  }
}

const seen = new Matrix4()
export const frustumOf = (camera) => new Frustum().setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
