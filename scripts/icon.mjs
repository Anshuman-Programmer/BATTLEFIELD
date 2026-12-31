// Draws the site's icon: a robot's steel skull under a soldier's worn olive helmet. It is modelled and lit in one shader,
// then saved at every size that browsers and phones ask for. Small sizes come closer, with brighter eyes and less wear.
// Usage: node scripts/icon.mjs [folder]. Without a folder it replaces the icons in public/.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'

const folder = process.argv[2] ?? 'public'
mkdirSync(folder, { recursive: true })

const SHADER = /* glsl */ `#version 300 es
precision highp float;
out vec4 colour;
uniform float size, near, small, corner;
uniform vec2 shift;

float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 e = vec2(0, 1);
  return mix(mix(mix(hash(i), hash(i + e.yxx), f.x), mix(hash(i + e.xyx), hash(i + e.yyx), f.x), f.y),
             mix(mix(hash(i + e.xxy), hash(i + e.yxy), f.x), mix(hash(i + e.xyy), hash(i + e.yyy), f.x), f.y), f.z);
}
float cloud(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }

float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float egg(vec3 p, vec3 r) { float k = length(p / r); return k * (k - 1.0) / length(p / (r * r)); }
float rod(vec3 p, float r, float h) { vec2 d = abs(vec2(length(p.yz), p.x)) - vec2(r, h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
float join(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float cut(float a, float b, float k) { return -join(-a, b, k); }

const float OLIVE = 1.0, STEEL = 2.0, DARK = 3.0, EYE = 4.0;

float helmet(vec3 p) {
  // The rim dips at the ears and lifts over the brow.
  float rim = 0.10 + 0.08 * smoothstep(0.1, 1.0, p.z) - 0.05 * smoothstep(0.0, -1.0, p.z);
  vec3 q = p - vec3(0, 0.06, -0.04);
  float out_ = egg(q, vec3(0.93, 0.98, 1.07));
  float dome = max(abs(out_ + 0.03) - 0.03, rim - p.y);
  // A lip that flares outwards, widest in front.
  float reach = 0.035 + 0.13 * smoothstep(0.2, 1.0, p.z);
  float away = length(q.xz / vec2(0.93, 1.07)) * 0.98 - 0.955;
  float drop = p.y - rim + away * 0.36;
  vec2 b = abs(vec2(away - reach * 0.5, drop)) - vec2(reach * 0.5 + 0.03, 0.012);
  float lip = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.022;
  return join(dome, lip, 0.10) * 0.8;
}

vec2 least(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

vec2 scene(vec3 p) {
  vec2 d = vec2(helmet(p), OLIVE);
  vec3 m = vec3(abs(p.x), p.yz);
  // Skull, cheekbones and a narrower jaw.
  float skull = egg(p - vec3(0, 0.12, -0.08), vec3(0.80, 0.86, 0.88));
  float face = box(p - vec3(0, -0.12, 0.42), vec3(0.60 + 0.10 * p.y, 0.36, 0.36), 0.12);
  float brow = box(p - vec3(0, 0.13, 0.76), vec3(0.60, 0.075, 0.11), 0.04);
  vec3 c = m - vec3(0.50, -0.27, 0.56); c.xy = mat2(0.94, 0.34, -0.34, 0.94) * c.xy;
  float cheek = box(c, vec3(0.145, 0.12, 0.24), 0.05);
  float steel = join(join(join(skull, face, 0.12), brow, 0.04), cheek, 0.03);
  // Deep sockets and a wedge for the nose.
  vec3 s = m - vec3(0.285, -0.085, 0.88); s.xy = mat2(0.956, -0.292, 0.292, 0.956) * s.xy;
  steel = cut(steel, box(s, vec3(0.20, 0.088, 0.30), 0.035), 0.03);
  vec3 n = p - vec3(0, -0.34, 0.82);
  steel = cut(steel, max(box(n, vec3(0.085, 0.10, 0.12), 0.01), abs(n.x) * 1.0 + n.y * 0.55 - 0.055), 0.02);
  // The jaw is a part of its own, with upright slots.
  float wide = 0.37 + 0.34 * (p.y + 0.70);
  float jaw = box(p - vec3(0, -0.66, 0.40), vec3(wide, 0.25, 0.36), 0.07) * 0.9;
  float slot = abs(mod(p.x + 0.0625, 0.125) - 0.0625) - 0.019;
  jaw = cut(jaw, max(max(slot, abs(p.y + 0.63) - 0.13), max(abs(p.x) - 0.33, 0.58 - p.z)), 0.015);
  jaw = min(jaw, box(m - vec3(0.50, -0.53, 0.20), vec3(0.055, 0.27, 0.15), 0.03));
  steel = min(steel, jaw);
  // Joints at the ears.
  float ear = min(rod(m - vec3(0.70, -0.20, 0.10), 0.19, 0.09), rod(m - vec3(0.80, -0.20, 0.10), 0.10, 0.05)) - 0.015;
  steel = min(steel, ear);
  d = least(d, vec2(steel * 0.9, STEEL));
  d = least(d, vec2(box(p - vec3(0, -0.50, 0.30), vec3(0.42, 0.30, 0.34), 0.08), DARK));
  float neck = max(length(p.xz - vec2(0, -0.05)) - 0.33 - 0.022 * cos(p.y * 62.0), p.y + 0.4);
  d = least(d, vec2(neck * 0.7, DARK));
  d = least(d, vec2(length(m - vec3(0.275, -0.100, 0.665 + 0.05 * small)) - 0.066 - 0.04 * small, EYE));
  return d;
}

vec3 slope(vec3 p, float e) {
  vec2 k = vec2(1, -1);
  return normalize(k.xyy * scene(p + k.xyy * e).x + k.yyx * scene(p + k.yyx * e).x + k.yxy * scene(p + k.yxy * e).x + k.xxx * scene(p + k.xxx * e).x);
}
float shadow(vec3 p, vec3 l) {
  float r = 1.0, t = 0.03;
  for (int i = 0; i < 48; i++) { float d = scene(p + l * t).x; r = min(r, 9.0 * d / t); t += clamp(d, 0.012, 0.15); if (r < 0.004 || t > 3.0) break; }
  return clamp(r, 0.0, 1.0);
}
float open_(vec3 p, vec3 n) { float o = 0.0, k = 1.0; for (int i = 1; i < 7; i++) { float h = 0.045 * float(i); o += (h - scene(p + n * h).x) * k; k *= 0.78; } return clamp(1.0 - 1.35 * o, 0.0, 1.0); }

// What the metal mirrors: an overcast sky, a bright window of it high on the left, a rim behind on the right, dark earth.
vec3 around(vec3 d) {
  vec3 c = mix(vec3(0.050, 0.047, 0.036), vec3(0.20, 0.205, 0.19), smoothstep(-0.25, 0.8, d.y));
  c += vec3(1.15, 1.1, 0.98) * smoothstep(0.72, 0.97, dot(d, normalize(vec3(-0.62, 0.62, 0.55))));
  c += vec3(0.9, 0.93, 0.9) * smoothstep(0.55, 0.95, dot(d, normalize(vec3(0.95, 0.25, -0.15))));
  return c;
}

vec3 lit(vec3 p, vec3 v, float kind) {
  vec3 n = slope(p, 0.0012);
  float wear = max(1.0 - 0.55 * small, 0.0);
  if (kind == EYE) {
    float mid = pow(max(dot(n, -v), 0.0), 1.5);
    return mix(vec3(0.80, 0.68, 0.42), vec3(1.0, 0.96, 0.84), mid) * (1.6 + 1.6 * mid);
  }
  // Edges stand proud of the surface a little way in: there the paint goes first.
  float edge = clamp(scene(p - n * 0.045).x / -0.045, 0.0, 1.0);
  edge = 1.0 - smoothstep(0.35, 0.93, edge);
  float grain = cloud(p * 9.0), fine = cloud(p * 34.0 + 3.0), o = open_(p, n);
  vec3 base; float rough, metal;
  vec3 bare = vec3(0.46, 0.47, 0.46) * (0.72 + 0.5 * fine);
  if (kind == OLIVE) {
    base = vec3(0.076, 0.074, 0.032) * (0.45 + 1.15 * grain) * (0.88 + 0.25 * fine);
    base = mix(base, vec3(0.105, 0.088, 0.048), 0.6 * smoothstep(0.5, 0.75, cloud(p * 3.1 + 11.0)) * wear);
    rough = 0.44 + 0.24 * grain; metal = 0.0;
    // Dirt gathers above the rim.
    base *= mix(0.5, 1.0, smoothstep(0.12, 0.42, p.y));
    float away = length(p.xz / vec2(0.93, 1.07)), lip = smoothstep(0.98, 1.06, away);
    float gone = smoothstep(0.615, 0.645, cloud(p * 8.0 + 5.0) * 0.86 + 0.12 * fine + 0.13 * lip);
    // Long scratches, and one dent where something hit.
    vec3 q = p; q.xy = mat2(0.82, 0.57, -0.57, 0.82) * q.xy;
    float line = smoothstep(0.80, 0.83, noise(vec3(q.x * 3.0, q.y * 62.0, q.z * 3.0)) * 0.72 + 0.28 * noise(p * 5.0 + 2.0));
    gone = max(gone, line * 0.8) * wear;
    n = normalize(n + (vec3(fine, cloud(p * 34.0 + 19.0), cloud(p * 34.0 + 41.0)) - 0.48) * 0.34 * wear);
    base = mix(base, bare, gone); metal = gone; rough = mix(rough, 0.36, gone);
  } else if (kind == STEEL) {
    float brushed = noise(vec3(p.x * 6.0, p.y * 120.0, p.z * 6.0));
    base = bare * (0.70 + 0.35 * grain) * (0.9 + 0.2 * brushed);
    base = mix(base, vec3(0.15, 0.135, 0.105), (1.0 - o) * 0.75 + 0.35 * smoothstep(0.52, 0.72, grain) * wear);
    base = mix(base, vec3(0.80, 0.81, 0.78), edge * 0.5);
    // Soot in the sockets, so that the eyes burn in the dark.
    vec3 s = vec3(abs(p.x), p.yz) - vec3(0.285, -0.085, 0.88); s.xy = mat2(0.956, -0.292, 0.292, 0.956) * s.xy;
    base *= mix(0.07, 1.0, smoothstep(0.006, 0.022, box(s, vec3(0.20, 0.088, 0.30), 0.035)));
    rough = 0.38 + 0.25 * grain; metal = 0.86;
    n = normalize(n + (vec3(fine, brushed, cloud(p * 30.0 + 41.0)) - 0.48) * 0.16 * wear);
  } else { base = vec3(0.045, 0.044, 0.038); rough = 0.6; metal = 0.4; }

  vec3 key = normalize(vec3(-0.60, 0.72, 0.62)), back = normalize(vec3(0.92, 0.28, -0.22)), fill = normalize(vec3(0.35, -0.25, 1.0));
  float a = rough * rough, face = max(dot(n, -v), 0.001);
  vec3 f0 = mix(vec3(0.04), base, metal), sum = vec3(0);
  for (int i = 0; i < 3; i++) {
    vec3 l = i == 0 ? key : i == 1 ? back : fill, power = i == 0 ? vec3(3.7, 3.5, 3.05) : i == 1 ? vec3(1.5, 1.55, 1.5) : vec3(0.22, 0.22, 0.20);
    float to = max(dot(n, l), 0.0);
    if (to <= 0.0) continue;
    vec3 h = normalize(l - v); float nh = max(dot(n, h), 0.0), q = nh * nh * (a * a - 1.0) + 1.0;
    float shine = a * a / (3.14159 * q * q) * 0.25 / mix(face * to, 1.0, 0.35 + 0.3 * a);
    vec3 fres = f0 + (1.0 - f0) * pow(1.0 - max(dot(h, -v), 0.0), 5.0);
    sum += (base * (1.0 - metal) / 3.14159 * 2.2 + fres * shine) * power * to * (i == 2 ? 1.0 : shadow(p + n * 0.012, l));
  }
  vec3 fres = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - face, 5.0);
  vec3 r = reflect(v, n);
  vec3 mirrored = (around(r) + around(normalize(r + n * rough)) + around(n)) / 3.0;
  sum += (base * (1.0 - metal) * around(n) * 0.42 + fres * mirrored * 0.9) * o * mix(1.0, o, 0.5);
  // The eyes light their sockets.
  vec3 e = vec3(0.275 * sign(p.x), -0.090, 0.80) - p; float far = length(e);
  sum += base * vec3(1.0, 0.86, 0.58) * max(dot(n, e / far), 0.0) * 0.012 / (far * far + 0.012);
  return sum;
}

vec3 film(vec3 c) { c = pow(c * 1.35, vec3(1.28)); return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec3 total = vec3(0); float cover = 0.0;
  const int N = 4;
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    vec2 at = (gl_FragCoord.xy + (vec2(i, j) + 0.5) / float(N) - 0.5) / size * 2.0 - 1.0;
    vec2 r = abs(at) - 1.0 + corner;
    float inside = step(length(max(r, 0.0)) + min(max(r.x, r.y), 0.0), corner);
    if (inside == 0.0) continue;
    // Turned a little to one side and seen from slightly below.
    float turn = -0.36, tilt = -0.05;
    vec3 from = vec3(0, 0, 7.4), d = normalize(vec3((at + shift) * near, -7.4));
    mat2 up = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)), side = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
    from.yz = up * from.yz; d.yz = up * d.yz; from.xz = side * from.xz; d.xz = side * d.xz;
    // Behind: smoke over a dark field, lighter behind the head.
    float smoke = cloud(vec3(at * 1.7 + vec2(0.0, 3.0), 4.0));
    vec3 c = mix(vec3(0.030, 0.031, 0.024), vec3(0.125, 0.125, 0.094), smoothstep(1.35, 0.0, length(at - vec2(0.18, 0.12))) * (0.45 + 0.9 * smoke));
    float t = 5.0; vec2 h;
    for (int k = 0; k < 160; k++) { h = scene(from + d * t); if (h.x < 0.0006 || t > 10.0) break; t += h.x * 0.85; }
    if (h.x < 0.004) c = lit(from + d * t, d, h.y);
    // A soft glow about the eyes.
    for (int k = -1; k < 2; k += 2) {
      vec3 e = vec3(0.275 * float(k), -0.090, 0.76) - from; float off = length(cross(e, d));
      c += vec3(1.0, 0.86, 0.58) * (0.0011 + 0.002 * small) / (off * off + 0.012);
    }
    total += pow(film(c), vec3(1.0 / 2.2)); cover += 1.0;
  }
  colour = cover > 0.0 ? vec4(total / cover, cover / float(N * N)) : vec4(0);
}`

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage()
page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 1500)))
await page.setContent('<canvas></canvas>')

/** One picture as a PNG. `near`: half the width that is seen; `small`: 1 for the drawing meant for tabs; `corner`: how round the tile is. */
const draw = async (size, { near = 1.34, small = 0, corner = 0.375, shift = [0, 0] } = {}) => Buffer.from(await page.evaluate(({ SHADER, size, near, small, corner, shift }) => {
  // Drawn large and then shrunk, so that small sizes stay clean.
  const big = Math.max(size, size < 100 ? size * 8 : 512), canvas = document.createElement('canvas')
  canvas.width = canvas.height = big
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false }), program = gl.createProgram()
  for (const [type, text] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0, 1); }'], [gl.FRAGMENT_SHADER, SHADER]]) {
    const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    gl.attachShader(program, s)
  }
  gl.linkProgram(program); gl.useProgram(program); gl.viewport(0, 0, big, big)
  const at = (name) => gl.getUniformLocation(program, name)
  gl.uniform1f(at('size'), big); gl.uniform1f(at('near'), near); gl.uniform1f(at('small'), small); gl.uniform1f(at('corner'), corner); gl.uniform2f(at('shift'), ...shift)
  // In tiles: a whole picture at once can take the driver too long.
  gl.enable(gl.SCISSOR_TEST)
  for (let y = 0; y < big; y += 128) for (let x = 0; x < big; x += 128) { gl.scissor(x, y, 128, 128); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish() }
  let from = canvas
  while (from.width > size) {
    const to = document.createElement('canvas'); to.width = to.height = Math.max(size, from.width / 2)
    const pen = to.getContext('2d'); pen.imageSmoothingQuality = 'high'; pen.drawImage(from, 0, 0, to.width, to.width); from = to
  }
  return from.toDataURL('image/png').split(',')[1]
}, { SHADER, size, near, small, corner, shift }), 'base64')

const save = (name, data) => { writeFileSync(`${folder}/${name}`, data); console.log(name, data.length) }
const TAB = { near: 1.1, small: 1, corner: 0.3, shift: [0.02, -0.02] }

save('icon-512.png', await draw(512))
save('icon-192.png', await draw(192))
// Phones cut these to their own shape: no round corners, and room to spare on the maskable one.
save('apple-touch-icon.png', await draw(180, { corner: 0 }))
save('icon-maskable-512.png', await draw(512, { corner: 0, near: 1.6 }))
save('favicon-96.png', await draw(96, { ...TAB, small: 0.6 }))
const sizes = [16, 32, 48], tabs = []
for (const s of sizes) tabs.push(await draw(s, s < 32 ? { ...TAB, near: 1.0, small: 1.9 } : TAB))
// An .ico is a short list of sizes and places followed by the pictures.
const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4)
let place = head.length
sizes.forEach((s, i) => { const o = 6 + i * 16; head[o] = head[o + 1] = s; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(tabs[i].length, o + 8); head.writeUInt32LE(place, o + 12); place += tabs[i].length })
save('favicon.ico', Buffer.concat([head, ...tabs]))
await browser.close()
