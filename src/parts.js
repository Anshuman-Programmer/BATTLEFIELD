// What the models of both armies are made with: figures cut into bones, running gear, wheels, guns.
import { BufferAttribute } from 'three'
import { ROLE } from './field.js'
import { Builder, STUFF } from './solids.js'

const { CLOTH, SKIN, HELMET, OLIVE, STEEL, GUNMETAL, TRACK, EYE, LEATHER, WOOD, SACK, IRON, DARK, PLATE } = STUFF

export class Figure extends Builder {
  constructor() { super(); this.bones = [] }
  /** Everything `make` builds belongs to this bone. */
  part(bone, make) {
    make()
    while (this.bones.length < this.stuff.length) this.bones.push(bone)
    return this
  }
  geometry() {
    const g = super.geometry()
    g.setAttribute('bone', new BufferAttribute(new Float32Array(this.bones), 1))
    return g
  }
  /** A box with its upper end narrower: `k` for x and z. */
  wedge(x0, y0, z0, x1, y1, z1, kx, kz, stuff, shade = 1, shift = 0) {
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2
    this.box(x0, y0, z0, x1, y1, z1, stuff, shade, ([x, y, z]) => (y === y1 ? [mx + (x - mx) * kx + shift, y, mz + (z - mz) * kz] : [x, y, z]))
  }
}

/** What each soldier carries. Hands sit at about x 0.35 and 0.6. */
export function weapon(b, role, robot, fine) {
  const y = 1.4, z = 0.1, metal = GUNMETAL
  if (role === ROLE.ROCKET) {
    b.stick([-0.55, y + 0.14, z + 0.1], [0.75, y + 0.14, z + 0.1], 0.062, 0.062, fine ? 10 : 5, robot ? STEEL : HELMET)
    b.stick([0.75, y + 0.14, z + 0.1], [1.08, y + 0.14, z + 0.1], 0.09, 0.02, fine ? 10 : 5, HELMET)
    if (fine) { b.stick([-0.72, y + 0.14, z + 0.1], [-0.55, y + 0.14, z + 0.1], 0.1, 0.062, 10, metal); b.box(0.12, y - 0.08, z + 0.08, 0.17, y + 0.1, z + 0.12, metal) }
    return
  }
  if (role === ROLE.MACHINE_GUN) {
    b.box(0.12, y - 0.07, z - 0.04, 0.62, y + 0.06, z + 0.04, metal)
    b.stick([0.62, y, z], [1.18, y, z], 0.045, 0.04, fine ? 9 : 4, robot ? STEEL : metal)
    if (fine) {
      b.stick([1.18, y, z], [1.3, y, z], 0.02, 0.02, 6, metal)
      b.stick([0.42, y + 0.06, z], [0.42, y + 0.12, z], 0.13, 0.13, 12, metal)
      b.beam([1.02, y - 0.03, z], [1.1, y - 0.32, z + 0.14], 0.012, metal); b.beam([1.02, y - 0.03, z], [1.1, y - 0.32, z - 0.14], 0.012, metal)
    }
    if (!robot) b.box(-0.12, y - 0.1, z - 0.03, 0.12, y + 0.03, z + 0.03, WOOD)
    return
  }
  if (role === ROLE.SAPPER) {
    b.stick([0.05, y - 0.35, z], [1.02, y + 0.05, z], 0.018, 0.018, fine ? 6 : 3, robot ? metal : WOOD)
    b.wedge(0.98, y - 0.02, z - 0.1, 1.26, y + 0.12, z + 0.1, 1, 0.8, robot ? STEEL : IRON)
    return
  }
  if (robot) {
    // Bolted to the forearm rather than held.
    b.box(0.2, y - 0.09, z - 0.05, 0.72, y + 0.05, z + 0.05, metal)
    b.stick([0.72, y, z], [1.08, y, z], 0.028, 0.024, fine ? 8 : 4, STEEL)
    if (fine) { b.box(0.36, y - 0.26, z - 0.03, 0.47, y - 0.09, z + 0.03, metal); b.box(0.3, y + 0.05, z - 0.02, 0.5, y + 0.1, z + 0.02, STEEL) }
    return
  }
  b.box(-0.08, y - 0.12, z - 0.022, 0.2, y + 0.02, z + 0.022, WOOD, 1, ([x, py, pz]) => [x, py + (x < 0 ? -0.05 : 0), pz])
  b.box(0.2, y - 0.045, z - 0.024, 0.78, y + 0.02, z + 0.024, WOOD)
  b.stick([0.3, y + 0.03, z], [1.1, y + 0.03, z], 0.014, 0.012, fine ? 7 : 3, metal)
  if (fine) { b.box(0.24, y + 0.015, z - 0.02, 0.4, y + 0.055, z + 0.02, metal); b.beam([0.33, y + 0.04, z], [0.31, y + 0.02, z + 0.08], 0.008, metal); b.beam([1.08, y + 0.03, z], [1.36, y + 0.015, z], 0.007, STEEL) }
}

/** Tracks, wheels and guards on both sides: `long` and `tall` for the run of the track, `out` to its middle. */
export function running(b, long, tall, out, wide, wheels, fine, guard) {
  const r = tall / 2
  for (const side of [-1, 1]) {
    const z = side * out, ring = []
    const steps = fine ? 9 : 4
    for (let i = 0; i <= steps; i++) { const a = -Math.PI / 2 + (i / steps) * Math.PI; ring.push([long - r + Math.cos(a) * r, r + Math.sin(a) * r]) }
    for (let i = 0; i <= steps; i++) { const a = Math.PI / 2 + (i / steps) * Math.PI; ring.push([-long + r + Math.cos(a) * r, r + Math.sin(a) * r]) }
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length], z0 = z - wide / 2, z1 = z + wide / 2
      b.face([[ax, ay, z1], [bx, by, z1], [bx, by, z0], [ax, ay, z0]].reverse(), TRACK)
      const t = 0.07, k = (x, y) => { const cx = Math.min(Math.max(x, -long + r), long - r); const l = Math.hypot(x - cx, y - r) || 1; return [x - ((x - cx) / l) * t, y - ((y - r) / l) * t] }
      const [ex, ey] = k(ax, ay), [fx, fy] = k(bx, by)
      for (const e of [z0, z1]) b.face([[ax, ay, e], [bx, by, e], [fx, fy, e], [ex, ey, e]], TRACK, 0.75)
    }
    const face = z + side * (wide / 2 - 0.05), back = z - side * 0.12
    b.box(-long + r, 0.12, z - wide * 0.22, long - r, tall - 0.12, z + wide * 0.22, DARK)
    for (let i = 0; i < wheels; i++) {
      const x = -long + r + ((long - r) * 2 * i) / (wheels - 1), rr = r - 0.09
      b.stick([x, rr + 0.08, back], [x, rr + 0.08, face], rr, rr, fine ? 16 : 7, guard)
      if (fine) { b.stick([x, rr + 0.08, face], [x, rr + 0.08, face + side * 0.05], rr * 0.42, rr * 0.3, 10, GUNMETAL); for (let k = 0; k < 6; k++) b.stick([x + Math.cos(k * 1.047) * rr * 0.66, rr + 0.08 + Math.sin(k * 1.047) * rr * 0.66, face], [x + Math.cos(k * 1.047) * rr * 0.66, rr + 0.08 + Math.sin(k * 1.047) * rr * 0.66, face + side * 0.015], 0.035, 0.03, 5, GUNMETAL) }
    }
  }
}

/** Wheels in pairs at each of `xs` from front to back, as bones 12, 13 and 14. */
export function wheels(b, xs, r, z, wide, fine, hub) {
  xs.forEach((x, i) => b.part(12 + i, () => {
    for (const side of [-1, 1]) {
      const n = fine ? 18 : 8, c = side * z, out = c + side * wide / 2
      b.stick([x, r, c - side * wide / 2], [x, r, out], r, r, n, GUNMETAL, 0.55)
      if (!fine) continue
      for (let k = 0; k < 14; k++) { const a = k * 0.4488, e = [Math.cos(a), Math.sin(a)]; b.beam([x + e[0] * r * 0.98, r + e[1] * r * 0.98, c - wide * 0.46], [x + e[0] * r * 0.98, r + e[1] * r * 0.98, c + wide * 0.46], 0.022, GUNMETAL, 0.45) }
      b.stick([x, r, out], [x, r, out + side * 0.03], r * 0.58, r * 0.5, 14, hub)
      for (let k = 0; k < 5; k++) { const a = k * 1.2566; b.stick([x + Math.cos(a) * r * 0.3, r + Math.sin(a) * r * 0.3, out + side * 0.03], [x + Math.cos(a) * r * 0.3, r + Math.sin(a) * r * 0.3, out + side * 0.05], 0.022, 0.018, 5, GUNMETAL) }
    }
  }))
}
