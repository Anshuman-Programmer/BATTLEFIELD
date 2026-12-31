// The bombers of both sides, and their bombs on the way down.
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh } from 'three'
import { FLIGHT, PLANE } from './field.js'
import { Figure } from './parts.js'
import { STUFF, troopMaterials } from './solids.js'

const { OLIVE, PLATE, STEEL, GUNMETAL, GLASS, DARK, IRON, EYE } = STUFF
const BOMBS = 96
const TICK = 0.05

/** A wing or a tail: from the root to the tip, thick in front and sharp behind. */
function blade(b, root, tip, stuff) {
  const ring = ([x, y, z, chord, thick, up]) => (up ? [[x, y, z], [x - chord * 0.3, y, z + thick], [x - chord, y, z], [x - chord * 0.3, y, z - thick]] : [[x, y, z], [x - chord * 0.3, y + thick, z], [x - chord, y, z], [x - chord * 0.3, y - thick, z]])
  const p = ring(root), q = ring(tip)
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.face([p[i], p[j], q[j], q[i]], stuff) }
  b.face(q, stuff)
}

/** The humans' bomber: two propellers, a glazed nose, seventeen metres from tip to tip. */
function bomber() {
  const b = new Figure()
  b.part(0, () => {
    const hull = [[5.6, 0.25], [5.1, 0.6], [3.9, 0.82], [1.0, 0.92], [-2.0, 0.78], [-5.0, 0.42], [-6.6, 0.16]]
    for (let i = 0; i < hull.length - 1; i++) b.stick([hull[i][0], i < 2 ? -0.05 : 0, 0], [hull[i + 1][0], i < 1 ? -0.05 : 0, 0], hull[i][1], hull[i + 1][1], 16, i < 2 ? GLASS : OLIVE, 1, false)
    for (const x of [5.35, 4.7, 4.0]) b.stick([x, 0, 0], [x - 0.07, 0, 0], x > 5 ? 0.5 : x > 4.5 ? 0.72 : 0.84, x > 5 ? 0.53 : x > 4.5 ? 0.74 : 0.85, 16, OLIVE)
    b.box(1.2, 0.7, -0.42, 3.2, 1.35, 0.42, GLASS, 1, ([x, y, z]) => (y > 1 ? [x < 2 ? x + 0.35 : x - 0.75, y, z * 0.7] : [x, y, z]))
    b.box(1.75, 1.3, -0.3, 2.3, 1.38, 0.3, OLIVE)
    b.lump([-1.6, 0.75, 0], [0.6, 0.5, 0.45], 5, 10, 0, GLASS, 3); b.stick([-1.8, 1.0, 0.1], [-3.0, 1.35, 0.1], 0.03, 0.025, 6, GUNMETAL)
    for (const s of [-1, 1]) {
      blade(b, [1.9, -0.25, s * 0.6, 3.1, 0.24], [1.2, 0.35, s * 8.6, 1.35, 0.08], OLIVE)
      blade(b, [-4.9, 0.2, s * 0.2, 1.6, 0.1], [-5.3, 0.25, s * 3.0, 0.9, 0.04], OLIVE)
      b.stick([3.0, 0.0, s * 2.7], [2.2, 0.0, s * 2.7], 0.5, 0.62, 14, OLIVE); b.stick([2.2, 0.0, s * 2.7], [-1.4, 0.0, s * 2.7], 0.62, 0.22, 14, OLIVE)
      for (const y of [0.35, -0.35]) b.stick([1.6, y, s * 3.2], [0.7, y, s * 3.27], 0.07, 0.08, 7, IRON)
      b.box(-0.6, -1.0, s * 0.42 - 0.02, 1.6, -0.62, s * 0.42 + 0.02, OLIVE)
    }
    blade(b, [-4.9, 0.3, 0, 1.9, 0.1, true], [-5.7, 2.5, 0, 1.0, 0.04, true], OLIVE)
  })
  for (const s of [-1, 1]) b.part(s < 0 ? 1 : 2, () => {
    b.stick([3.0, 0, s * 2.7], [3.5, 0, s * 2.7], 0.24, 0.05, 10, GUNMETAL)
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); b.face([[3.1, d * 0.1 - c * 0.1, s * 2.7 + c * 0.1 + d * 0.1], [3.2, d * 0.1 + c * 0.1, s * 2.7 + c * 0.1 - d * 0.1], [3.17, d * 1.55 + c * 0.07, s * 2.7 + c * 1.55 - d * 0.07], [3.1, d * 1.55 - c * 0.07, s * 2.7 + c * 1.55 + d * 0.07]], DARK) }
  })
  return b.geometry()
}

/** The robots' bomber: a flat steel wing with two jets and nobody inside. */
function drone() {
  const b = new Figure()
  b.part(0, () => {
    b.box(-3.6, -0.45, -1.1, 4.6, 0.5, 1.1, PLATE, 1, ([x, y, z]) => [x, y * (x > 0 ? 0.35 : 1), z * (x > 0 ? 0.3 : 1) * (y > 0 ? 0.65 : 1)])
    for (const s of [-1, 1]) {
      blade(b, [2.6, 0.0, s * 0.5, 5.6, 0.3], [-2.6, 0.1, s * 7.4, 1.5, 0.06], PLATE)
      blade(b, [-2.4, 0.2, s * 2.2, 1.7, 0.08, true], [-3.6, 1.7, s * 2.9, 0.8, 0.03, true], PLATE)
      b.stick([0.6, 0.42, s * 0.95], [-3.4, 0.38, s * 0.95], 0.42, 0.36, 14, PLATE); b.stick([0.61, 0.42, s * 0.95], [0.66, 0.42, s * 0.95], 0.34, 0.33, 14, DARK)
      b.stick([-3.4, 0.38, s * 0.95], [-3.9, 0.37, s * 0.95], 0.34, 0.27, 14, STEEL, 1, false); b.stick([-3.5, 0.38, s * 0.95], [-3.55, 0.38, s * 0.95], 0.26, 0.24, 12, EYE)
      for (const z of [2.4, 3.6]) b.stick([0.2, -0.32, s * z], [-1.4, -0.32, s * z], 0.1, 0.1, 8, GUNMETAL)
    }
    b.box(3.2, -0.2, -0.16, 3.7, 0.02, 0.16, EYE)
  })
  return b.geometry()
}

function bomb() {
  const b = new Figure()
  b.part(0, () => {
    b.stick([0.95, 0, 0], [0.55, 0, 0], 0.03, 0.2, 10, IRON, 1, false); b.stick([0.55, 0, 0], [-0.3, 0, 0], 0.2, 0.2, 10, OLIVE, 1, false); b.stick([-0.3, 0, 0], [-0.95, 0, 0], 0.2, 0.06, 10, OLIVE)
    b.box(-1.15, -0.25, -0.012, -0.65, 0.25, 0.012, OLIVE); b.box(-1.15, -0.012, -0.25, -0.65, 0.012, 0.25, OLIVE)
  })
  return b.geometry()
}

const vertexShader = /* glsl */ `
  attribute float stuff, shade, bone;
  // Place and heading; pitch, roll, turn of the propellers, lot; burnt, scale.
  attribute vec4 i0, i1, i2;
  varying vec3 world, nrm, local;
  varying float vStuff, vShade, vLot, vScroll, vBurnt;
  vec2 spin(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  void main() {
    vec3 p = position, n = normal;
    // The mud of the ground does not reach up here.
    local = position + vec3(0.0, 3.0, 0.0); vStuff = stuff; vShade = shade; vLot = i1.w; vBurnt = i2.x; vScroll = 0.0;
    if (bone > 0.5) {
      float hub = bone < 1.5 ? -2.7 : 2.7;
      p.z -= hub; p.yz = spin(p.yz, i1.z); n.yz = spin(n.yz, i1.z); p.z += hub;
    }
    p.yz = spin(p.yz, i1.y); n.yz = spin(n.yz, i1.y);
    p.xy = spin(p.xy, i1.x); n.xy = spin(n.xy, i1.x);
    p *= i2.y;
    p.xz = spin(p.xz, i0.w); n.xz = spin(n.xz, i0.w);
    world = p + i0.xyz; nrm = n;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }`

export class Planes {
  constructor() {
    const made = troopMaterials(vertexShader, {})
    this.meshes = [bomber(), drone(), bomb()].map((shape, i) => {
      const g = new InstancedBufferGeometry()
      for (const name of ['position', 'normal', 'stuff', 'shade', 'bone']) g.setAttribute(name, shape.getAttribute(name))
      for (const name of ['i0', 'i1', 'i2']) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array((i === 2 ? BOMBS : PLANE.MOST) * 4), 4).setUsage(DynamicDrawUsage))
      const mesh = new Mesh(g, made.paint)
      mesh.frustumCulled = false
      mesh.visible = false
      mesh.userData.depth = made.depth
      return mesh
    })
    this.bombs = []
    this.was = this.is = null
    this.at = 0
    /** Where each is at this moment. */
    this.now = Array.from({ length: PLANE.MOST }, () => ({ state: FLIGHT.GONE }))
  }

  take(planes, now) { this.was = this.is ?? planes; this.is = planes; this.at = now }

  /** A bomb has been let go; `s` is the shot that says from where to where. */
  drop(s, now) { if (this.bombs.length < BOMBS) this.bombs.push({ ...s, born: now }) }

  step(now, far) {
    if (!this.is) return
    const k = Math.min(Math.max((now - this.at) / TICK, 0), 1), { was, is } = this, counts = [0, 0, 0]
    const grow = 1 + Math.min(Math.max((far - 130) / 560, 0), 1) * 0.5
    const put = (mesh, place, turn, rest) => { const n = counts[mesh]++, a = this.meshes[mesh].geometry.attributes; a.i0.setXYZW(n, ...place); a.i1.setXYZW(n, ...turn); a.i2.setXYZW(n, ...rest, 0, 0) }
    for (let i = 0; i < PLANE.MOST; i++) {
      const o = i * PLANE.SIZE, p = this.now[i]
      p.state = is[o + PLANE.STATE]
      if (p.state === FLIGHT.GONE) continue
      const jumped = Math.hypot(is[o + PLANE.X] - was[o + PLANE.X], is[o + PLANE.Z] - was[o + PLANE.Z]) > 20
      const mix = (f) => (jumped ? is[o + f] : was[o + f] + (is[o + f] - was[o + f]) * k)
      p.army = is[o]; p.x = mix(PLANE.X); p.y = mix(PLANE.Y); p.z = mix(PLANE.Z); p.heading = mix(PLANE.HEADING); p.since = is[o + PLANE.SINCE]; p.bombs = is[o + PLANE.BOMBS]
      const falling = p.state === FLIGHT.FALLING, wreck = p.state === FLIGHT.WRECK
      const sway = falling || wreck ? 0 : Math.sin(now * 0.9 + i * 2) * 0.05
      put(p.army, [p.x, p.y, p.z, p.heading], [mix(PLANE.PITCH), mix(PLANE.ROLL) + sway, wreck ? i : now * 47, i / PLANE.MOST], [wreck ? 0.9 : falling ? Math.min(p.since * 0.4, 0.7) : 0, grow])
    }
    this.bombs = this.bombs.filter((s) => now - s.born < s.time)
    for (const s of this.bombs) {
      const t = now - s.born, u = t / s.time, dx = s.x1 - s.x0, dz = s.z1 - s.z0
      put(2, [s.x0 + dx * u, s.y0 + (s.y1 - s.y0) * u * u, s.z0 + dz * u, Math.atan2(dz, dx)], [Math.atan2((2 * (s.y1 - s.y0) * u) / s.time, Math.hypot(dx, dz) / s.time), t, 0, 0.5], [0, 1.25 * grow])
    }
    this.meshes.forEach((m, i) => {
      m.geometry.instanceCount = counts[i]
      m.visible = counts[i] > 0
      for (const name of ['i0', 'i1', 'i2']) m.geometry.attributes[name].needsUpdate = true
    })
  }

  /** The wide shadow map is seldom drawn, so nothing that flies may leave a shadow in it. */
  show(yes) { for (const m of this.meshes) m.visible = yes && m.geometry.instanceCount > 0 }
}
