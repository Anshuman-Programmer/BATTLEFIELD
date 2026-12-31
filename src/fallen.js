// The dead, who stay where they fell. Each has a row in one table on the graphics card: where it lies and how
// every bone of it is turned. src/ragdoll.js moves the first few rows; all others rest, sorted into squares of
// the field, and cost next to nothing: each frame only hands on the numbers of the rows in the squares it sees.
import { BufferAttribute, BufferGeometry, DataTexture, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NearestFilter, RGBAFormat, Sphere, Vector3 } from 'three'
import { ROLE } from './field.js'
import { quality } from './quality.js'
import { FLESH, troopMaterials } from './solids.js'

/** How many times its own size away the fine, the middle and the coarse shapes are used: for the living, the thrown and
    the resting. Beyond the last a body is a few pixels long: the living stay coarse, those in the table become `crude`. */
export const FINE = 26, MIDDLE = 110, COARSE = 300
export const detail = (away, radius, far = away * quality.lean) => (far < radius * FINE ? 0 : far < radius * MIDDLE ? 1 : away < radius * COARSE ? 2 : 3)

export const BONES = 12
/** Rows for those who are being thrown, and for those who rest. */
export const MOVING = 384, RESTING = 65536
/** Bodies side by side in the table, and numbers for each: eight for every bone, the turn and then the place.
    Nothing hangs on bone 0, so its eight hold x, y, z, size; lot, burnt, and the slope along x and z. */
const PER = 64
export const WORDS = BONES * 8
const SQUARE = 32
/** From the middle of a square to its corner, and to the last limb in it. */
const CORNER = SQUARE * 0.71, REACH = CORNER + 11
/** Metres from the camera within which a resting body has a soft shadow, and where that begins to fade. */
const SHADED = 130, FADING = 70
/** How many such shadows there may be at once. */
export const SHADOWS = 6000
/** With more than this many close enough for middle shapes, those furthest away become coarse, so that the graphics card keeps up. */
const CROWD = 3000
/** So many go at once when the table is full. */
const CLEARED = 512
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)

/** The body, the head, thighs and shins of a shape, each as one tube of the paint there is most of: about fifty triangles. */
export function crude(shape) {
  const get = (name) => shape.getAttribute(name).array, at = get('position'), stuff = get('stuff'), shade = get('shade'), bone = get('bone')
  const position = [], normal = [], out = { stuff: [], shade: [], bone: [] }
  for (const [of, sides] of [[1, 4], [11, 3], [2, 3], [3, 3], [4, 3], [5, 3]]) {
    const lo = [9, 9, 9], hi = [-9, -9, -9], paints = new Map()
    for (let v = 0; v < stuff.length; v += 3) {
      if (Math.max(Math.round(bone[v]), 1) !== of) continue
      const p = [0, 1, 2].map((k) => at.subarray((v + k) * 3, (v + k) * 3 + 3))
      for (const q of p) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], q[a]); hi[a] = Math.max(hi[a], q[a]) }
      const [u, w] = [1, 2].map((k) => [0, 1, 2].map((a) => p[k][a] - p[0][a])), size = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0])
      const paint = paints.get(Math.floor(stuff[v])) ?? { size: 0, most: 0, shade: 0 }
      paint.size += size; paint.shade += size * shade[v]
      if (size > paint.most) { paint.most = size; paint.stuff = stuff[v] }
      paints.set(Math.floor(stuff[v]), paint)
    }
    if (!paints.size) continue
    const main = [...paints.values()].sort((a, b) => b.size - a.size)[0]
    // The corners stand out as far as the shape does on average.
    const ring = (k, y) => { const a = ((k + 0.5) / sides) * Math.PI * 2, r = 0.54; return [(lo[0] + hi[0]) / 2 + Math.cos(a) * (hi[0] - lo[0]) * r, y, (lo[2] + hi[2]) / 2 + Math.sin(a) * (hi[2] - lo[2]) * r] }
    const face = (corners, n) => corners.forEach((c) => { position.push(...c); normal.push(...n); out.stuff.push(main.stuff); out.shade.push(main.shade / main.size); out.bone.push(of) })
    for (let k = 0; k < sides; k++) {
      const a = ((k + 1) / sides) * Math.PI * 2, n = [Math.cos(a), 0, Math.sin(a)], [p, q, r, s] = [ring(k, lo[1]), ring(k + 1, lo[1]), ring(k + 1, hi[1]), ring(k, hi[1])]
      face([p, q, r, p, r, s], n)
      if (of === 1 || of === 11) { face([[(lo[0] + hi[0]) / 2, hi[1], (lo[2] + hi[2]) / 2], s, r], [0, 1, 0]); if (of === 1) face([[(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2], q, p], [0, -1, 0]) }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  for (const name of ['stuff', 'shade', 'bone']) g.setAttribute(name, new BufferAttribute(new Float32Array(out[name]), 1))
  return g
}

/** Hand `ids` to a mesh; its list grows as it must. */
function put(mesh, ids, n) {
  const g = mesh.geometry, at = mesh.userData.count
  let list = g.attributes.row.array
  if (at + n > list.length) {
    const more = new Float32Array(Math.max(list.length * 2, at + n))
    more.set(list)
    g.setAttribute('row', new InstancedBufferAttribute(list = more, 1).setUsage(DynamicDrawUsage))
    // three.js would go on drawing as many as the old list held.
    delete g._maxInstanceCount
  }
  if (n === 1) list[at] = ids[0]
  else list.set(n === ids.length ? ids : ids.subarray(0, n), at)
  mesh.userData.count = at + n
}
const ONE = [0]

const vertexShader = /* glsl */ `
  attribute float stuff, shade, bone, row;
  uniform highp sampler2D bones;
  uniform vec3 rest[${BONES}];
  uniform float grow;
  varying vec3 world, nrm, local;
  varying float vStuff, vShade, vLot, vScroll, vBurnt;
  vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  ${FLESH}
  void main() {
    int b = int(max(bone, 1.0) + 0.5), n = int(row + 0.5);
    ivec2 at = ivec2(n % ${PER} * ${BONES * 2}, n / ${PER});
    vec4 foot = texelFetch(bones, at, 0), look = texelFetch(bones, at + ivec2(1, 0), 0);
    vec4 q = texelFetch(bones, at + ivec2(b * 2, 0), 0), o = texelFetch(bones, at + ivec2(b * 2 + 1, 0), 0);
    local = position; vStuff = stuff; vShade = shade; vLot = look.x; vBurnt = look.y; vScroll = o.w;
    vec3 p = position, m = normal;
    flesh(p, m, bone, look.x);
    p = o.xyz + turn(q, p - rest[b]);
    p.y += dot(p.xz, look.zw);
    world = foot.xyz + p * foot.w * grow;
    nrm = turn(q, m);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }`

export class Fallen {
  /** `kinds` are those of src/troops.js, with the places of their joints; `null` for those without legs. */
  constructor(kinds, heightAt) {
    const all = MOVING + RESTING
    this.heightAt = heightAt
    this.data = new Float32Array(all * WORDS)
    this.table = new DataTexture(this.data, PER * BONES * 2, all / PER, RGBAFormat, FloatType)
    this.table.minFilter = this.table.magFilter = NearestFilter
    /** The rows to be sent to the graphics card. */
    this.marks = new Set()
    this.table.onUpdate = () => this.marks.clear()
    /** Everybody is drawn larger from high up, the dead as much as the living. */
    this.grow = { foot: { value: 1 }, walker: { value: 1 } }
    this.kinds = kinds.map((k) => {
      if (!k) return null
      const grow = k.role === ROLE.WALKER ? this.grow.walker : this.grow.foot
      const made = troopMaterials(vertexShader, k.name === 'human' ? { PEOPLE: 1 } : {}, { bones: { value: this.table }, rest: { value: k.rest }, grow })
      return { grow, radius: k.radius, meshes: k.shapes.map((shape) => {
        const g = new InstancedBufferGeometry()
        for (const name of ['position', 'normal', 'stuff', 'shade', 'bone']) g.setAttribute(name, shape.getAttribute(name))
        g.setAttribute('row', new InstancedBufferAttribute(new Float32Array(256), 1).setUsage(DynamicDrawUsage))
        const mesh = new Mesh(g, made.paint)
        mesh.frustumCulled = false
        mesh.visible = false
        mesh.userData.depth = made.depth
        return mesh
      }) }
    })
    this.meshes = this.kinds.flatMap((k) => k?.meshes ?? [])
    /** What there is to know of each row besides: kind, lost limbs, its shadow (place, heading, half length and width, height,
        strength), the ground when it came to lie there (height and slopes), and how early it came. */
    this.kind = new Uint8Array(all)
    this.lost = new Uint8Array(all)
    this.shade = new Float32Array(all * 7)
    this.bed = new Float32Array(all * 3)
    this.born = new Uint32Array(all)
    this.births = 0
    this.free = Array.from({ length: RESTING }, (_, i) => all - 1 - i)
    /** Those who lie on a floor above the ground: { x, y, z, wide }. */
    this.floors = new Map()
    this.squares = new Map()
    /** How often the picture has been drawn, and from where last. */
    this.beat = 0
    this.eye = new Vector3()
    /** How much further away than they are the crowd makes them count, for the middle shapes. */
    this.crowd = 1
  }

  get count() { return RESTING - this.free.length }

  mark(id) {
    if (!this.marks.has(id)) { this.marks.add(id); this.table.addUpdateRange(id * WORDS, WORDS) }
    this.table.needsUpdate = true
  }

  /** Somebody has come to rest. `words` is what the table is to hold, `shade` seven numbers. */
  lay(words, kind, lost, shade, floor) {
    if (!this.free.length) this.clear()
    const id = this.free.pop(), o = id * WORDS, { data } = this
    data.set(words, o)
    this.kind[id] = kind
    this.lost[id] = lost
    this.shade.set(shade, id * 7)
    this.bed.set(this.ground(data[o], data[o + 2]), id * 3)
    this.born[id] = this.births++
    if (floor) this.floors.set(id, floor)
    const i = Math.floor(data[o] / SQUARE), j = Math.floor(data[o + 2] / SQUARE), key = i * 1000 + j
    let s = this.squares.get(key)
    if (!s) {
      const x = (i + 0.5) * SQUARE, z = (j + 0.5) * SQUARE
      this.squares.set(key, s = { x, z, seen: -99, sphere: new Sphere(new Vector3(x, this.heightAt(x, z) + 3, z), REACH), lists: [] })
    }
    let list = s.lists.find((l) => l.kind === kind)
    if (!list) s.lists.push(list = { kind, ids: new Float32Array(8), n: 0 })
    if (list.n === list.ids.length) { const more = new Float32Array(list.n * 2); more.set(list.ids); list.ids = more }
    list.ids[list.n++] = id
    this.mark(id)
    return id
  }

  square(id) { return this.squares.get(Math.floor(this.data[id * WORDS] / SQUARE) * 1000 + Math.floor(this.data[id * WORDS + 2] / SQUARE)) }

  /** Its row is free again. */
  remove(id) {
    const list = this.square(id).lists.find((l) => l.kind === this.kind[id])
    list.ids[list.ids.indexOf(id)] = list.ids[--list.n]
    this.floors.delete(id)
    this.free.push(id)
  }

  /** The table is full. The oldest go whom nobody has looked at for a second; if all are in the picture, the oldest of all. */
  clear() {
    const old = [...Float64Array.from({ length: RESTING }, (_, i) => this.born[MOVING + i] * 1e6 + MOVING + i).sort()].map((v) => v % 1e6)
    const unseen = old.filter((id) => this.beat - this.square(id).seen > 60)
    for (const id of (unseen.length ? unseen : old).slice(0, CLEARED)) this.remove(id)
  }

  /** Those within `wide` metres of a place. */
  near(x, z, wide) {
    const found = []
    for (const s of this.squares.values()) {
      if (Math.abs(s.x - x) > wide + SQUARE / 2 || Math.abs(s.z - z) > wide + SQUARE / 2) continue
      for (const l of s.lists) for (let k = 0; k < l.n; k++) { const o = l.ids[k] * WORDS; if (Math.hypot(this.data[o] - x, this.data[o + 2] - z) <= wide) found.push(l.ids[k]) }
    }
    return found
  }

  /** Height and slopes of the ground at a place. */
  ground(x, z) {
    const h = this.heightAt, steep = (a, b) => clamp((a - b) / 1.4, -0.9, 0.9)
    return [h(x, z), steep(h(x + 0.7, z), h(x - 0.7, z)), steep(h(x, z + 0.7), h(x, z - 0.7))]
  }

  /** The ground has changed in these boxes of cells: whoever lies there goes down or up with it, and tilts as it does. */
  settle(boxes) {
    for (const b of boxes) {
      const x0 = b.x / 2 - 1, z0 = b.z / 2 - 1, x1 = x0 + b.wide / 2 + 2, z1 = z0 + b.deep / 2 + 2
      for (const s of this.squares.values()) {
        if (s.x + SQUARE / 2 < x0 || s.x - SQUARE / 2 > x1 || s.z + SQUARE / 2 < z0 || s.z - SQUARE / 2 > z1) continue
        for (const l of s.lists) for (let k = 0; k < l.n; k++) {
          const o = l.ids[k] * WORDS, x = this.data[o], z = this.data[o + 2]
          if (x > x0 && x < x1 && z > z0 && z < z1) this.follow(l.ids[k])
        }
      }
    }
  }

  follow(id) {
    const { data, bed } = this, o = id * WORDS, was = id * 3, now = this.ground(data[o], data[o + 2]), floor = this.floors.get(id)
    // Not those on a floor, unless rubble has risen over it.
    if (floor) {
      if (now[0] < floor.y) return
      this.floors.delete(id)
      data[o + 1] = now[0]
    } else {
      if (Math.abs(now[0] - bed[was]) + Math.abs(now[1] - bed[was + 1]) + Math.abs(now[2] - bed[was + 2]) < 0.02) return
      data[o + 1] += now[0] - bed[was]
      data[o + 6] = clamp(data[o + 6] + now[1] - bed[was + 1], -0.9, 0.9)
      data[o + 7] = clamp(data[o + 7] + now[2] - bed[was + 2], -0.9, 0.9)
    }
    bed.set(now, was)
    this.mark(id)
  }

  /** Its floor is gone: down to the ground at once. */
  drop(id) {
    const o = id * WORDS, now = this.ground(this.data[o], this.data[o + 2])
    this.floors.delete(id)
    this.data[o + 1] = now[0]
    this.bed.set(now, id * 3)
    this.mark(id)
  }

  /** The detail for one so far away. */
  level(far, radius) {
    const l = detail(far, radius)
    return l === 1 && this.crowd > 1 ? Math.max(detail(far * this.crowd, radius), 1) : l
  }

  /** Hand on the rows this camera sees: `thrown` one by one, those at rest by whole squares, one by one only close by. */
  arrange(frustum, eye, even, shades, thrown) {
    const { data } = this, { planes } = frustum
    if (eye) { this.beat++; this.eye.copy(eye) }
    for (const m of this.meshes) m.userData.count = 0
    const one = (id, kind) => {
      const k = this.kinds[kind], o = id * WORDS, x = data[o], y = data[o + 1] + 0.3, z = data[o + 2], r = k.radius * data[o + 3] * k.grow.value + (this.lost[id] ? 4 : 0)
      for (let i = 0; i < 6; i++) { const { normal: n, constant } = planes[i]; if (n.x * x + n.y * y + n.z * z + constant < -r) return false }
      ONE[0] = id
      put(k.meshes[even >= 0 ? even : this.level(Math.hypot(x - eye.x, y - eye.y, z - eye.z), k.radius)], ONE, 1)
      return true
    }
    const dark = (id, by) => {
      const n = id * 7, s = this.shade, size = data[id * WORDS + 3] * this.kinds[this.kind[id]].grow.value
      if (s[n + 6] > 0 && shades.count < shades.room) shades.add(s[n], s[n + 1], s[n + 2], s[n + 3] * size, s[n + 4] * size, s[n + 5] * size, s[n + 6] * by)
    }
    const fade = (far) => clamp((SHADED - far) / (SHADED - FADING), 0, 1)
    for (const { id, middle } of thrown) {
      if (one(id, this.kind[id]) && shades) { const by = fade(middle.distanceTo(eye)); if (by > 0) dark(id, by) }
    }
    let close = 0
    for (const s of this.squares.values()) {
      if (!frustum.intersectsSphere(s.sphere)) continue
      const far = eye ? s.sphere.center.distanceTo(eye) : 0
      if (eye) s.seen = this.beat
      for (const l of s.lists) {
        const { radius, meshes } = this.kinds[l.kind], first = even >= 0 ? even : this.level(far - CORNER, radius), last = even >= 0 ? even : this.level(far + CORNER, radius)
        if (eye && detail(far, radius) < 2) close += l.n
        // Coarse and crude ones differ so little that a whole square may change at once.
        if (first === 0 || (first === 1 && last > 1) || even === 1) for (let n = 0; n < l.n; n++) one(l.ids[n], l.kind)
        else put(meshes[even >= 0 ? even : this.level(far, radius)], l.ids, l.n)
      }
      if (shades) { const by = fade(far - CORNER / 2); if (by > 0) for (const l of s.lists) for (let n = 0; n < l.n; n++) dark(l.ids[n], by) }
    }
    if (eye) this.crowd = Math.max(Math.sqrt(close / CROWD), 1)
    for (const m of this.meshes) {
      const n = m.userData.count, v = m.geometry.attributes.row
      m.geometry.instanceCount = n
      m.visible = n > 0
      if (n) { v.clearUpdateRanges(); v.addUpdateRange(0, n); v.needsUpdate = true }
    }
  }
}
