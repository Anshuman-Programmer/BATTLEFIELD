// The ground: one shader for mud, grass, roads, craters and water, on a mesh that gets finer near the camera.
import {
  BufferAttribute, BufferGeometry, DataTexture, DataUtils, FloatType, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter,
  Mesh, RGBAFormat, RGFormat, ShaderMaterial, UnsignedByteType, Vector3, Box3, Frustum, Matrix4, DynamicDrawUsage,
} from 'three'
import { COLS, ROWS, WIDE, DEEP } from './field.js'
import { COMMON, LIGHT, shared } from './look.js'
import { quality } from './quality.js'

const CHUNK = 32
const NX = WIDE / CHUNK
const NZ = DEEP / CHUNK
/** Metres between vertices at each level of detail, and how far from the camera each one reaches. */
const LEVELS = [{ step: 0.25, to: 75 }, { step: 0.5, to: 380 }, { step: 1, to: 2200 }, { step: 2, to: Infinity }]

/** A square of ground with a skirt round it that hides gaps between levels. */
function patch(step) {
  const n = CHUNK / step + 3
  const position = new Float32Array(n * n * 3)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const edge = i === 0 || j === 0 || i === n - 1 || j === n - 1
    const at = (j * n + i) * 3
    position[at] = Math.min(Math.max(i - 1, 0), n - 3) * step
    position[at + 1] = edge ? -1.5 : 0
    position[at + 2] = Math.min(Math.max(j - 1, 0), n - 3) * step
  }
  const index = new Uint32Array((n - 1) * (n - 1) * 6)
  let k = 0
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i
    index.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], k)
    k += 6
  }
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(position, 3))
  g.setIndex(new BufferAttribute(index, 1))
  g.setAttribute('chunk', new InstancedBufferAttribute(new Float32Array(NX * NZ * 2), 2).setUsage(DynamicDrawUsage))
  g.instanceCount = 0
  return g
}

/** The country round the field, out to the horizon, coarser the further it is. */
function surroundings() {
  const lines = (size) => {
    const at = []
    for (let d = 1500, s = 260; d > 0; s = Math.max(s * 0.68, 12), d -= s) at.push(-d)
    at.push(0)
    for (let v = 16; v < size; v += 16) at.push(v)
    const near = at.filter((v) => v < 0)
    at.splice(near.length + 1, 0, 3)
    return [...at, size - 3, size, ...near.map((v) => size - v).reverse()]
  }
  const xs = lines(WIDE), zs = lines(DEEP)
  const position = [], index = []
  for (const z of zs) for (const x of xs) position.push(x, x > 0 && z > 0 && x < WIDE && z < DEEP ? -4 : 0, z)
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    // A strip just inside the edge dips under the field and closes the seam.
    if (xs[i] >= 3 && xs[i + 1] <= WIDE - 3 && zs[j] >= 3 && zs[j + 1] <= DEEP - 3) continue
    const a = j * xs.length + i, b = a + xs.length
    index.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setIndex(index)
  g.setAttribute('chunk', new InstancedBufferAttribute(new Float32Array(2), 2))
  g.instanceCount = 1
  return g
}

export const HEIGHT = /* glsl */ `
  // Beyond the field the land goes on: the heights at the edge, then hills of its own.
  float beyond(vec2 p) { return max(-toRim(p), 0.0); }
  // The field mirrored at its edges, so that banks, river and craters run on across them.
  vec2 folded(vec2 p) { return clamp((FIELD - abs(FIELD - abs(p))) / FIELD, 0.0005, 0.9995); }
  vec2 levelsAt(vec2 p) {
    vec2 l = texture2D(levels, folded(p)).rg;
    float off = beyond(p);
    if (off > 0.0) {
      float hills = (texture2D(detail, p / 1500.0).a - 0.36) * 105.0 * smoothstep(40.0, 520.0, off);
      float depth = l.g - l.r;
      l = vec2(mix(l.r, 6.0, smoothstep(90.0, 420.0, off)) + max(hills, -4.0));
      l.g += depth * (1.0 - smoothstep(90.0, 200.0, off));
    }
    return l;
  }`

const vertexShader = /* glsl */ `
  ${COMMON}
  ${HEIGHT}
  attribute vec2 chunk;
  varying vec3 world;
  void main() {
    vec2 p = position.xz + chunk;
    vec2 l = levelsAt(p);
    world = vec3(p.x, max(l.r, l.g) + position.y, p.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }`

const fragmentShader = /* glsl */ `
  ${COMMON}
  ${LIGHT}
  ${HEIGHT}
  varying vec3 world;
  uniform float plain;
  // The slope of a layer of detail, by differences.
  vec2 slopeOf(vec2 uv, float e, int channel) {
    return vec2(
      texture2D(detail, uv + vec2(e, 0.0))[channel] - texture2D(detail, uv - vec2(e, 0.0))[channel],
      texture2D(detail, uv + vec2(0.0, e))[channel] - texture2D(detail, uv - vec2(0.0, e))[channel]);
  }
  void main() {
    vec2 p = world.xz;
    vec2 uv = folded(p);
    float off = beyond(p);
    float inside = 1.0 - smoothstep(6.0, 80.0, off + (texture2D(detail, p / 140.0).a - 0.5) * 150.0 * smoothstep(0.0, 30.0, off));
    vec3 eye = normalize(world - cameraPosition);
    float px = max(length(dFdx(p)), length(dFdy(p)));
    // Each scale of detail fades out before it could flicker.
    float near = 1.0 - smoothstep(0.02, 0.13, px);
    float mid = 1.0 - 0.8 * smoothstep(0.25, 1.1, px);
    // From far off the small patterns run together, and broader ones take over: tussocks, tufts and churned earth.
    float high = smoothstep(0.10, 0.40, px);
    vec4 wide = texture2D(detail, p.yx / 31.0 + 0.53);

    vec4 g = texture2D(ground, uv);
    vec4 broad = texture2D(detail, p / 97.0);
    vec4 a = texture2D(detail, p / 11.3);
    vec4 b = texture2D(detail, p.yx / 2.9 + 0.31);
    vec4 fine = texture2D(detail, p / 0.83 + 0.17);
    float wet = mix(0.22 + 0.2 * broad.a, g.r, inside);
    float grass = mix(0.86 + 0.2 * (broad.a - 0.5), g.g, inside);
    float damage = g.b * inside;
    float road = min(g.a * 2.1, 1.0) * inside;

    // Concrete: slabs four metres long, two abreast. Shells break them out; the ground texture tells where they are left.
    vec4 way = texelFetch(paving, ivec2(clamp(p, vec2(0.0), FIELD - 1.0)), 0);
    float slabs = 0.0, joint = 0.0, slabTone = 0.5, kerb = 0.0;
    if (way.z > 0.0 && off < 80.0) {
      vec2 ahead = vec2(cos(way.w), sin(way.w)), from = p - (floor(p) + 0.5);
      float s = way.x + dot(from, ahead), v = way.y + dot(from, vec2(-ahead.y, ahead.x));
      kerb = way.z - abs(v);
      float crumble = (b.g - 0.5) * 0.22 * mid + (fine.g - 0.5) * 0.10 * near;
      slabs = smoothstep(-max(px, 0.04), max(px, 0.04), kerb - 0.10 + crumble) * smoothstep(0.62, 0.74, g.a + crumble * 0.5) * inside;
      float part = abs(fract(s / 4.0 + 0.5) - 0.5) * 4.0;
      float line = 1.0 - smoothstep(0.018, 0.055 + px, min(part, abs(v)));
      joint = line * clamp(0.09 / max(px, 0.09), 0.25, 1.0);
      slabTone = hash1(vec2(floor(s / 4.0) + 37.0, v > 0.0 ? 3.0 : 11.0));
    }

    // Shape of the land.
    float e = max(0.5, px);
    vec2 slope, w1 = vec2(0.0), w2 = w1, w3 = w1, w4 = w1;
    if (off > 0.0) {
      slope = vec2(levelsAt(p + vec2(4.0, 0.0)).r - levelsAt(p - vec2(4.0, 0.0)).r, levelsAt(p + vec2(0.0, 4.0)).r - levelsAt(p - vec2(0.0, 4.0)).r) / 8.0;
    } else {
      // Heights are whole floats, slow to read on weak graphics cards: what is read here serves for the water beside it too.
      w1 = textureLod(levels, uv + vec2(e, 0.0) / FIELD, 0.0).rg; w2 = textureLod(levels, uv - vec2(e, 0.0) / FIELD, 0.0).rg;
      w3 = textureLod(levels, uv + vec2(0.0, e) / FIELD, 0.0).rg; w4 = textureLod(levels, uv - vec2(0.0, e) / FIELD, 0.0).rg;
      slope = vec2(w1.r - w2.r, w3.r - w4.r) / (2.0 * e);
    }
    float steep = length(slope);

    // Grass or bare earth, with a broken edge between them.
    float mix1 = (a.g - 0.5) * 0.75 + (b.g - 0.5) * 0.55 * mid + (fine.g - 0.5) * 0.4 * near;
    float cover = smoothstep(0.40, 0.60, grass + mix1 * (1.0 - 0.4 * grass) - 0.35 * smoothstep(0.75, 1.3, steep));
    float clod = a.r * 0.35 + b.r * 0.45 + fine.r * 0.2;

    // Tracks: rgb hold twice the direction and whether it was a tank, alpha the depth.
    vec4 scar = texture2D(scars, uv) * vec4(1.0, 1.0, 1.0, inside);
    float rut = scar.a * smoothstep(0.02, 0.2, scar.a);
    vec2 two = scar.xy * 2.0 - 1.0;
    float turn = atan(two.y, two.x) * 0.5;
    float along = dot(p, vec2(cos(turn), sin(turn)));
    float tread = scar.b > 0.5 ? smoothstep(-0.2, 0.5, sin(along * 6.2831 / 0.24)) : smoothstep(0.0, 0.6, sin(along * 6.2831 / 0.11));
    tread = mix(0.5, tread, near);
    cover *= 1.0 - smoothstep(0.12, 0.5, rut + (b.g - 0.5) * 0.25);

    // Colour of the earth.
    cover *= 1.0 - slabs;
    float soak = smoothstep(0.34, 0.86, wet + (b.a - 0.5) * 0.5 * mid + (a.a - 0.5) * 0.5 - (clod - 0.5) * 0.45);
    // The ground beside water is dark with it.
    if (plain < 0.5) {
      vec2 o1 = vec2(0.75, 0.2) / FIELD, o2 = vec2(-0.2, 0.75) / FIELD;
      w1 = textureLod(levels, uv + o1, 0.0).rg; w2 = textureLod(levels, uv - o1, 0.0).rg; w3 = textureLod(levels, uv + o2, 0.0).rg; w4 = textureLod(levels, uv - o2, 0.0).rg;
    }
    float rim = smoothstep(0.0, 0.10, max(max(w1.g - w1.r, w2.g - w2.r), max(w3.g - w3.r, w4.g - w4.r))) * inside;
    soak = max(soak, rim);
    vec3 earth = mix(c_mud, c_wetMud, soak);
    earth *= 0.62 + 0.80 * mix(0.5, clod, 0.4 + 0.6 * mid);
    earth = mix(earth, earth * 0.72, damage * smoothstep(0.35, 0.65, a.a) * 0.75);
    // Small stones in the roads.
    float stones = smoothstep(0.66, 0.74, fine.b) * near * (0.3 + 0.7 * road) * (1.0 - soak * 0.6);
    earth = mix(earth, mix(earth, c_stone, 0.5), max(stones * 0.7, road * 0.14 * a.b));
    earth *= (1.0 - rut * (0.14 + 0.24 * tread)) * (1.0 - 0.28 * rim);
    cover *= 1.0 - 0.7 * rim;

    // Colour of the grass: dry on the hills and in patches, darker down between the blades.
    float dry = smoothstep(0.36, 0.70, broad.a * 0.62 + a.a * 0.38 + 0.16 * smoothstep(5.0, 26.0, world.y) - 0.10 * wet);
    // Pale slabs under a film of mud: thick along the edges and where wheels carried it, washed off elsewhere.
    float dirt = 0.0;
    if (slabs > 0.0) {
      float cracks = (1.0 - smoothstep(0.004, 0.016 + px * 0.2, abs(a.a - 0.5 + (b.g - 0.5) * 0.12))) * step(0.45, slabTone) * mid;
      float damp = smoothstep(0.46, 0.62, broad.a * 0.35 + a.a * 0.65);
      vec3 stone = c_stone * (0.46 + 0.14 * slabTone) * (0.86 + 0.28 * mix(0.5, fine.r * 0.5 + b.r * 0.5, mid)) * (1.0 - 0.30 * damp);
      stone *= (1.0 - 0.72 * joint) * (1.0 - 0.55 * cracks);
      dirt = clamp(smoothstep(0.75, 0.0, kerb + (b.g - 0.5) * 0.9) * 0.75 + rut * (0.45 + 0.3 * tread) + smoothstep(0.52, 0.72, a.r * 0.5 + b.a * 0.5) * 0.55, 0.0, 0.9);
      earth = mix(earth, mix(stone, earth * 0.95, dirt), slabs);
      soak = mix(soak, max(damp * 0.75, dirt * soak), slabs);
    }

    vec3 turf = mix(c_grass * 0.76, c_dryGrass * 0.70, dry * 0.75);
    turf = mix(vec3(dot(turf, vec3(0.3, 0.6, 0.1))), turf, 0.86);
    float blades = mix(0.5, b.g * 0.55 + fine.g * 0.45, mid);
    turf *= 0.68 + 0.62 * mix(blades, 0.52, 1.0 - mid) + 0.24 * (a.g - 0.5);
    // Seen from high up: rough tussocks, lying grass in streaks, and worn, yellower ground between them.
    float tuft = smoothstep(0.40, 0.72, a.g * 0.6 + wide.g * 0.4), worn = smoothstep(0.50, 0.70, wide.r * 0.6 + a.r * 0.4);
    turf *= 1.0 + high * ((tuft - 0.5) * 0.60 + (wide.a - 0.5) * 0.55 + (b.g - 0.5) * 0.50);
    turf = mix(turf, mix(turf * vec3(1.10, 1.0, 0.86), earth * 1.25, 0.35), high * worn * 0.8);
    turf = mix(turf, turf * vec3(0.86, 0.83, 0.75), 0.6 * smoothstep(0.75, 0.45, grass));
    // Fields of different crops beyond the battle.
    turf *= 1.0 + 0.10 * smoothstep(60.0, 300.0, off) * (floor(broad.r * 6.0) / 3.0 - 1.0);

    // Standing water, from the simulation, and a film of it in every small hollow of the wettest mud.
    vec2 l = levelsAt(p);
    float depth = l.g - l.r;
    float water = smoothstep(0.0, 0.05, depth - 0.012 + (b.r - 0.5) * 0.05 * mid + (a.r - 0.5) * 0.03);
    float film = smoothstep(0.02, 0.10, (wet - 0.74) * 0.8 + rut * 0.24 * (1.0 - tread * 0.6) - (a.r * 0.6 + b.r * 0.4 - 0.33) * 0.8) * (1.0 - cover) * (1.0 - smoothstep(0.12, 0.35, steep)) * mid * (1.0 - 0.85 * slabs);
    float pool = max(water, film * 0.7);

    // Bumps.
    vec2 bump = slopeOf(p / 11.3, 0.008, 0) * 1.5 * mid * (1.0 - cover) * (1.0 + damage);
    // From high up this is too small to be seen.
    if (plain < 1.5) bump += slopeOf(p.yx / 2.9 + 0.31, 0.010, 0).yx * 1.35 * mid * (1.0 - cover * 0.7);
    if (plain < 0.5) {
      bump += slopeOf(p / 0.83 + 0.17, 0.012, 0) * 0.65 * near * (1.0 - cover * 0.5);
      bump += slopeOf(p.yx / 2.9 + 0.31, 0.010, 1).yx * 1.3 * mid * cover;
      // Broad relief that still catches the low sun from a kilometre away.
      bump += slopeOf(p / 11.3, 0.012, 1) * 1.5 * high * cover;
    }
    bump += slopeOf(p.yx / 31.0 + 0.53, 0.008, 0).yx * 1.6 * high * (1.0 - cover * 0.45);
    bump *= 1.0 - 0.8 * slabs * (1.0 - dirt);
    if (plain < 0.5) {
      vec2 texel = 1.6 / vec2(textureSize(scars, 0));
      bump -= vec2(texture2D(scars, uv + vec2(texel.x, 0.0)).a - texture2D(scars, uv - vec2(texel.x, 0.0)).a,
                   texture2D(scars, uv + vec2(0.0, texel.y)).a - texture2D(scars, uv - vec2(0.0, texel.y)).a) * 0.5 * inside * mid * (1.0 - 0.85 * slabs);
    }
    vec3 n = normalize(vec3(-slope.x - bump.x, 1.0, -slope.y - bump.y));

    // Earth low in a narrow place sees little sky.
    float open = (textureLod(levels, uv + vec2(2.2, 0.6) / FIELD, 0.0).r + textureLod(levels, uv - vec2(2.2, 0.6) / FIELD, 0.0).r) * 0.5;
    if (plain < 0.5) open = open * 0.5 + (textureLod(levels, uv + vec2(-0.6, 2.2) / FIELD, 0.0).r + textureLod(levels, uv - vec2(-0.6, 2.2) / FIELD, 0.0).r) * 0.25;
    open -= l.r;
    float hollow = 1.0 - 0.6 * smoothstep(0.05, 1.5, open) * inside;

    float sun = sunlight(world, vec3(0.0, 1.0, 0.0));
    vec3 albedo = mix(earth, turf, cover);
    vec3 color = albedo * light(n, world, sun) * hollow;

    // Wet earth: a dim, broad gleam of the sky. Rough, so never sharp.
    vec3 r = reflect(eye, normalize(vec3(n.x * 0.35, n.y, n.z * 0.35)));
    float graze = pow(1.0 - max(dot(-eye, normalize(n + vec3(0.0, 1.2, 0.0))), 0.0), 4.0);
    float gleam = (0.030 + 0.12 * graze) * (0.45 + 1.1 * mix(0.5, fine.b, near)) * soak * (1.0 - cover) * (1.0 - pool);
    color += softSky(normalize(vec3(r.x, abs(r.y) + 0.12, r.z))) * gleam * hollow;
    float glint = pow(max(dot(r, SUN), 0.0), 26.0) * soak * (1.0 - cover) * (1.0 - pool);
    color += vec3(1.0, 0.78, 0.5) * glint * 0.17 * (0.4 + 1.2 * mix(0.5, fine.b, near)) * sun * sunGap(p);

    // How much of a mirror this is. The last pass puts banks and houses into it.
    float mirror = 0.0;
    if (pool > 0.0) {
      // Muddy water: the bed shows only where it is shallow, the sky lies on top.
      float t = time * 0.35;
      float big = smoothstep(0.25, 0.6, depth);
      vec2 ripple = (texture2D(detail, p / 7.0 + vec2(0.012, 0.03) * t).rg - texture2D(detail, p / 5.1 - vec2(0.02, 0.011) * t).rg) * 0.05 * big * mid
                  + (texture2D(detail, p / 1.7 + 0.05 * t).rg - 0.5) * 0.02 * near;
      vec3 wn = normalize(vec3(ripple.x, 1.0, ripple.y));
      vec3 wr = reflect(eye, wn);
      float f = 0.035 + 0.965 * pow(1.0 - max(dot(-eye, wn), 0.0), 5.0);
      vec3 bed = mix(earth * 0.6, mix(c_mud, c_wetMud, 0.45) * 0.72, 1.0 - exp(-max(depth, 0.0) * 5.0));
      vec3 w = bed * light(vec3(0.0, 1.0, 0.0), world, mix(1.0, sun, 0.8)) * mix(0.62, 1.0, big) * mix(hollow, 1.0, 0.5);
      mirror = clamp(f * 1.15 + 0.06, 0.0, 0.8) * mix(hollow, 1.0, 0.4);
      w = mix(w, softSky(normalize(vec3(wr.x, abs(wr.y), wr.z))) * 0.74, mirror);
      mirror *= pool;
      w += vec3(1.0, 0.8, 0.52) * pow(max(dot(wr, SUN), 0.0), 90.0) * 0.45 * sun * sunGap(p);
      color = mix(color, w, pool);
    }
    gl_FragColor = vec4(color, 1.0 - mirror);
  }`

const depthShader = { uniforms: shared, vertexShader, fragmentShader: 'void main() {}', colorWrite: false }

const halves = (floats) => Uint16Array.from(floats, DataUtils.toHalfFloat)

export class Terrain {
  /** `fine`: whether the graphics card can filter whole floats. Many phones cannot; half ones are good to a centimetre or two. */
  constructor(cells, fine = true) {
    this.heights = cells.levels
    this.fine = fine
    this.levels = new DataTexture(fine ? cells.levels : halves(cells.levels), COLS, ROWS, RGFormat, fine ? FloatType : HalfFloatType)
    this.ground = new DataTexture(cells.ground, COLS, ROWS, RGBAFormat, UnsignedByteType)
    this.levels.minFilter = this.levels.magFilter = LinearFilter
    this.ground.magFilter = LinearFilter
    this.ground.minFilter = LinearMipmapLinearFilter
    this.ground.generateMipmaps = true
    this.ground.anisotropy = 8
    for (const t of [this.levels, this.ground]) t.needsUpdate = true
    shared.levels.value = this.levels
    shared.ground.value = this.ground

    const material = new ShaderMaterial({ uniforms: shared, vertexShader, fragmentShader })
    const depth = new ShaderMaterial(depthShader)
    this.meshes = LEVELS.map(({ step }) => new Mesh(patch(step), material))
    this.outside = new Mesh(surroundings(), material)
    for (const m of [...this.meshes, this.outside]) {
      m.frustumCulled = false
      m.userData.depth = depth
      m.renderOrder = 2
    }
    /** For shadows a coarse, complete copy is enough. */
    this.boxes = Array.from({ length: NX * NZ }, (_, i) => {
      const x = (i % NX) * CHUNK, z = Math.floor(i / NX) * CHUNK
      return new Box3(new Vector3(x, -5, z), new Vector3(x + CHUNK, 45, z + CHUNK))
    })
    this.frustum = new Frustum()
    this.matrix = new Matrix4()
  }

  /** Height of whatever one can stand on, water included. */
  heightAt(x, z) {
    const u = Math.min(Math.max(x * 2 - 0.5, 0), COLS - 1.001), v = Math.min(Math.max(z * 2 - 0.5, 0), ROWS - 1.001)
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j
    const h = this.heights, at = (j * COLS + i) * 2, s = COLS * 2
    return (h[at] * (1 - fu) + h[at + 2] * fu) * (1 - fv) + (h[at + s] * (1 - fu) + h[at + s + 2] * fu) * fv
  }

  /** Depth of the water at a point, in metres, and how much of it is road, 0 to 1. */
  groundAt(x, z) {
    const i = Math.min(Math.max(Math.floor(x * 2), 0), COLS - 1), j = Math.min(Math.max(Math.floor(z * 2), 0), ROWS - 1), at = j * COLS + i
    return { deep: this.heights[at * 2 + 1] - this.heights[at * 2], road: Math.min(this.ground.image.data[at * 4 + 3] / 120, 1) }
  }

  /** Grass at a point, 0 to 1. */
  grassAt(x, z) {
    const i = Math.min(Math.max(Math.floor(x * 2), 0), COLS - 1), j = Math.min(Math.max(Math.floor(z * 2), 0), ROWS - 1)
    return this.ground.image.data[(j * COLS + i) * 4 + 1] / 255
  }

  /** Put changed boxes of cells into the textures, uploading only those. */
  update(renderer, boxes) {
    const gl = renderer.getContext()
    for (const b of boxes) {
      for (let j = 0; j < b.deep; j++) {
        const to = (b.z + j) * COLS + b.x, from = j * b.wide
        this.heights.set(b.levels.subarray(from * 2, (from + b.wide) * 2), to * 2)
        this.ground.image.data.set(b.ground.subarray(from * 4, (from + b.wide) * 4), to * 4)
      }
      const put = (texture, format, type, data) => {
        const handle = renderer.properties.get(texture).__webglTexture
        if (!handle) return
        renderer.state.bindTexture(gl.TEXTURE_2D, handle)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, b.x, b.z, b.wide, b.deep, format, type, data)
      }
      put(this.levels, gl.RG, this.fine ? gl.FLOAT : gl.HALF_FLOAT, this.fine ? b.levels : halves(b.levels))
      put(this.ground, gl.RGBA, gl.UNSIGNED_BYTE, b.ground)
    }
    if (boxes.length) {
      const handle = renderer.properties.get(this.ground).__webglTexture
      if (handle) {
        renderer.state.bindTexture(gl.TEXTURE_2D, handle)
        gl.generateMipmap(gl.TEXTURE_2D)
      }
      renderer.state.unbindTexture()
    }
  }

  /** Choose the detail of every square for this camera, or one even level for a shadow map. */
  arrange(camera, even = -1) {
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const counts = LEVELS.map(() => 0)
    this.boxes.forEach((box, i) => {
      if (!this.frustum.intersectsBox(box)) return
      const far = even < 0 ? box.distanceToPoint(camera.position) * quality.ground : 0
      const level = even < 0 ? LEVELS.findIndex(({ to }) => far < to) : even
      this.meshes[level].geometry.attributes.chunk.setXY(counts[level]++, box.min.x, box.min.z)
    })
    this.meshes.forEach((m, i) => {
      m.geometry.instanceCount = counts[i]
      m.visible = counts[i] > 0
      m.geometry.attributes.chunk.needsUpdate = true
    })
  }
}

export { BufferGeometry }
