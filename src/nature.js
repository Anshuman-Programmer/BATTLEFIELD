// Trees, hedges, fences, poles, wrecked wagons, clods of earth, and the grass close to the camera.
import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three'
import { PROP } from './field.js'
import { COMMON, LIGHT, shared } from './look.js'
import { quality } from './quality.js'
import { Builder, Scatter, STUFF, lot, lots } from './solids.js'

const shape = (make) => { const b = new Builder(); make(b); return b.geometry() }

/** A leafless tree. Branches fork until they are twigs. */
function bareTree(b, seed, forks) {
  const r = lots(seed)
  const grow = (from, dir, long, thick, left) => {
    let at = from, d = dir
    const parts = left > 1 ? 3 : 2
    for (let i = 0; i < parts; i++) {
      d = [d[0] + r(-0.2, 0.2), d[1] + r(-0.02, 0.16), d[2] + r(-0.2, 0.2)]
      const l = Math.hypot(...d)
      d = d.map((v) => v / l)
      const to = at.map((v, k) => v + (d[k] * long) / parts)
      const a = thick * (1 - (i / parts) * 0.45), e = thick * (1 - ((i + 1) / parts) * 0.45)
      b.stick(at, to, a, e, left > 2 ? 7 : left > 1 ? 4 : 3, STUFF.BARK, 1, false)
      at = to
      if (left > 0 && i > 0) {
        for (let k = 0; k < (left > 2 ? 2 : 1); k++) {
          const w = r(0, 6.28), up = r(0.35, 0.8)
          grow(at, [d[0] * 0.5 + Math.cos(w) * 0.8, up, d[2] * 0.5 + Math.sin(w) * 0.8], long * r(0.5, 0.72), e * 0.62, left - 1)
        }
      }
    }
    if (left > 0) grow(at, [d[0] + r(-0.35, 0.35), d[1], d[2] + r(-0.35, 0.35)], long * 0.62, thick * 0.5, left - 1)
  }
  grow([0, -0.3, 0], [r(-0.08, 0.08), 1, r(-0.08, 0.08)], 3.9, 0.25, forks)
  for (let i = 0; i < 4; i++) { const w = i * 1.57 + r(-0.4, 0.4); b.stick([Math.cos(w) * 0.55, -0.15, Math.sin(w) * 0.55], [0, 0.55, 0], 0.08, 0.17, 4, STUFF.BARK, 0.9, false) }
}

function fir(b, seed, layers, sides) {
  const r = lots(seed)
  b.stick([0, -0.3, 0], [0, 7.6, 0], 0.17, 0.04, 5, STUFF.BARK, 0.7, false)
  for (let i = 0; i < layers; i++) {
    const t = i / layers, y = 1.0 + t * 6.6, rad = (1 - t) * 1.75 + 0.25, tall = 8.6 / layers + 0.4
    for (let k = 0; k < sides; k++) {
      // Drooping boughs with gaps between them.
      const a = ((k + (i % 2) * 0.5) / sides) * 6.283 + r(-0.12, 0.12), w = 3.0 / sides, l = rad * r(0.75, 1.15)
      const tip = [Math.cos(a) * l, y - 0.45 * rad * 0.6, Math.sin(a) * l]
      const side = (s) => [Math.cos(a + s * w) * l * 0.6, y - 0.05, Math.sin(a + s * w) * l * 0.6]
      b.face([[0, y + tall * 0.6, 0], side(-1), tip], STUFF.FIR, 0.75 + 0.25 * t)
      b.face([[0, y + tall * 0.6, 0], tip, side(1)], STUFF.FIR, 0.85 + 0.15 * t)
    }
  }
}

const fence = (b, broken) => {
  for (const x of [-1.3, 0]) b.beam([x, -0.3, 0], [x + (broken ? 0.18 : 0.02), broken && x === 0 ? 0.6 : 1.1, broken ? 0.12 : 0], 0.06, STUFF.WOOD)
  if (broken) {
    b.beam([-1.3, 0.85, 0.07], [0.2, 0.12, 0.2], 0.035, STUFF.WOOD)
    b.beam([0.1, 0.06, 0.5], [1.4, 0.1, 0.1], 0.035, STUFF.WOOD)
    b.beam([-1.3, 0.45, 0.07], [-0.2, 0.42, 0.1], 0.035, STUFF.WOOD)
  } else for (const y of [0.35, 0.68, 0.98]) b.beam([-1.32, y, 0.07], [1.32, y + 0.03, 0.07], 0.032, STUFF.WOOD)
}

/** A ridge tent on poles, its sides held out by ropes, one flap open. */
function tent(b, seed) {
  const long = 2.6, wide = 1.75, eave = 0.75, high = 2.15, n = 6, cloth = STUFF.CANVAS
  // The cloth sags between the poles.
  const sag = (t) => 0.13 * Math.sin(Math.PI * t) + 0.03 * Math.sin(t * 19 + seed)
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, x0 = -long + 2 * long * t0, x1 = -long + 2 * long * t1
    for (const s of [1, -1]) {
      const ridge = [[x0, high - sag(t0), 0], [x1, high - sag(t1), 0]], edge = [[x0, eave - sag(t0) * 0.6, s * wide], [x1, eave - sag(t1) * 0.6, s * wide]], foot = [[x0, 0, s * (wide - 0.12)], [x1, 0, s * (wide - 0.12)]]
      const both = (a, c, d, e, shade) => { b.face(s > 0 ? [a, d, e, c] : [a, c, e, d], cloth, shade) }
      both(ridge[0], ridge[1], edge[0], edge[1], 1)
      both(edge[0], edge[1], foot[0], foot[1], 0.8)
    }
  }
  for (const s of [1, -1]) {
    const x = s * long, wall = (pts, shade) => b.face(s > 0 ? pts : [...pts].reverse(), cloth, shade)
    // Two halves of the end wall; in front they stand open.
    const gap = s > 0 ? 0.42 : 0.01
    wall([[x, 0, wide - 0.12], [x, 0, gap], [x, high - 0.02, 0], [x, eave, wide]], 0.88)
    wall([[x, 0, -gap], [x, 0, -wide + 0.12], [x, eave, -wide], [x, high - 0.02, 0]], 0.88)
    b.stick([x, 0, 0], [x, high + 0.12, 0], 0.04, 0.035, 5, STUFF.WOOD)
    for (const z of [1, -1]) b.stick([x, high, 0], [x + s * 0.7, 0, z * 0.7], 0.012, 0.012, 3, STUFF.WOOD, 0.8, false)
  }
  b.face([[long - 0.25, 0.01, -0.42], [long - 0.25, 0.01, 0.42], [long - 0.25, high - 0.15, 0]].reverse(), STUFF.EARTH, 0.12)
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) { const x = -long + (i + 0.5) * 1.3; b.stick([x, eave - 0.06, s * wide], [x, 0, s * (wide + 0.6)], 0.012, 0.012, 3, STUFF.WOOD, 0.8, false) }
}

const SHAPES = {
  trees: () => [1, 2, 3, 4].map((s) => [shape((b) => bareTree(b, s, 4)), shape((b) => bareTree(b, s, 3)), shape((b) => bareTree(b, s, 2))]),
  firs: () => [1, 2].map((s) => [shape((b) => fir(b, s, 13, 11)), shape((b) => fir(b, s, 8, 7))]),
  stumps: () => [1, 2, 3].map((s) => [shape((b) => {
    const tall = 1 + s * 1.05
    b.stick([0, -0.3, 0], [0.05 * s, tall, 0.04], 0.25, 0.17, 7, STUFF.BARK, 1, false)
    for (let k = 0; k < 6; k++) { const a = k * 1.05; b.beam([0.05 * s + Math.cos(a) * 0.1, tall - 0.2, Math.sin(a) * 0.1], [0.05 * s + Math.cos(a) * 0.14, tall + 0.15 + lot(k + s * 9) * 0.75, Math.sin(a) * 0.13], 0.045, STUFF.WOOD) }
    if (s > 1) b.stick([0, tall * 0.7, 0], [0.9, tall * 0.95, 0.3], 0.09, 0.05, 5, STUFF.BARK)
    if (s === 2) b.stick([0.7, 0.15, -0.4], [3.6, 0.2, -1.4], 0.17, 0.09, 6, STUFF.BARK)
  })]),
  hedges: () => [1, 2].map((s) => [
    shape((b) => {
      for (let i = 0; i < 7; i++) b.lump([-1 + i * 0.33, 0.5 + 0.2 * lot(i + s * 5), (lot(i * 3 + s) - 0.5) * 0.35], [0.5, 0.6 + 0.2 * lot(i + s), 0.48], 5, 8, 0.55, STUFF.LEAF, i * 77 + s, 0.95)
      for (let i = 0; i < 26; i++) { const x = -1.1 + lot(i + s * 40) * 2.2, z = (lot(i * 5 + s) - 0.5) * 0.7; b.beam([x, 0.5, z * 0.6], [x + (lot(i) - 0.5) * 0.5, 1.2 + 0.45 * lot(i * 7), z * 1.3], 0.009, STUFF.BARK) }
    }),
    shape((b) => { for (let i = 0; i < 3; i++) b.lump([-0.75 + i * 0.75, 0.5, 0], [0.6, 0.72, 0.5], 4, 6, 0.4, STUFF.LEAF, i * 9 + s, 0.95) }),
  ]),
  bushes: () => [1, 2].map((s) => [shape((b) => {
    for (let i = 0; i < 9; i++) b.lump([(lot(i + s * 9) - 0.5) * 1.1, 0.22 + 0.3 * lot(i * 7 + s), (lot(i * 3 + s) - 0.5) * 1.1], [0.27, 0.24, 0.27], 5, 9, 0.75, STUFF.LEAF, i * 31 + s, 0.8)
    for (let i = 0; i < 38; i++) { const a = i * 2.4 + s, d = 0.35 + 0.5 * lot(i * 3); b.beam([Math.cos(a) * 0.15, 0.05, Math.sin(a) * 0.15], [Math.cos(a) * d, 0.55 + lot(i) * 0.5, Math.sin(a) * d], 0.007, STUFF.BARK) }
  })]),
  fences: () => [[shape((b) => fence(b, false))]],
  broken: () => [[shape((b) => fence(b, true))]],
  poles: () => [[shape((b) => {
    b.stick([0, -0.5, 0], [0, 7.2, 0], 0.13, 0.09, 7, STUFF.BARK)
    b.beam([0, 6.7, -0.85], [0, 6.7, 0.85], 0.06, STUFF.WOOD)
    for (const z of [-0.7, -0.3, 0.3, 0.7]) b.stick([0, 6.75, z], [0, 6.98, z], 0.045, 0.03, 5, STUFF.STONE)
  })]],
  wagons: () => [[shape((b) => {
    b.box(-3.6, 0.95, -1.25, 3.6, 1.15, 1.25, STUFF.IRON)
    for (const x of [-2.5, 2.5]) for (const z of [-0.78, 0.78]) b.stick([x, 0.62, z - 0.07], [x, 0.62, z + 0.07], 0.45, 0.45, 12, STUFF.IRON)
    for (const x of [-2.5, 2.5]) b.beam([x, 0.62, -0.8], [x, 0.62, 0.8], 0.06, STUFF.IRON)
    for (const z of [-1.22, 1.22]) for (let i = 0; i < 18; i++) {
      const x = -3.55 + i * 0.4, top = 3.3 - (lot(i + z * 10) < 0.35 ? lot(i * 3) * 2 : 0)
      if (z > 0 && i > 7 && i < 11) continue
      b.box(x, 1.15, z - 0.03, x + 0.36, top, z + 0.03, STUFF.WOOD)
    }
    for (const x of [-3.55, 3.55]) b.box(x - 0.03, 1.15, -1.2, x + 0.03, 3.2, 1.2, STUFF.WOOD)
    for (let i = 0; i < 11; i++) if (lot(i * 5 + 2) > 0.3) b.box(-3.6 + i * 0.66, 3.25, -1.3, -3.0 + i * 0.66, 3.33, 1.3, STUFF.SLATE)
  })]],
  hedgehogs: () => [[shape((b) => {
    // Three beams through one point, each standing on two of its ends.
    for (const [x, y, z] of [[0.75, 0.62, 0], [-0.375, 0.62, 0.65], [-0.375, 0.62, -0.65]]) b.beam([-x, 0.62 - y, -z], [x, 0.62 + y, z], 0.055, STUFF.IRON)
  })]],
  tents: () => [1, 2].map((s) => [shape((b) => tent(b, s))]),
  depots: () => [1, 2].map((s) => [shape((b) => {
    const r = lots(s * 7)
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) for (let up = 0; up < (r() < 0.6 ? 3 : 2); up++) {
      const x = -1.65 + i * 1.1 + r(-0.05, 0.05), z = -0.5 + k * 0.95 + r(-0.05, 0.05), y = up * 0.56
      b.box(x - 0.48, y, z - 0.4, x + 0.48, y + 0.52, z + 0.4, STUFF.WOOD, 0.72 + 0.28 * r())
      for (const e of [-0.36, 0.36]) b.box(x + e - 0.05, y - 0.01, z - 0.43, x + e + 0.05, y + 0.54, z + 0.43, STUFF.WOOD, 0.6)
    }
    for (let i = 0; i < 5; i++) { const x = -1.8 + i * 0.68, z = 1.25 + r(-0.06, 0.06); b.stick([x, 0, z], [x, 0.88, z], 0.29, 0.29, 10, STUFF.CANVAS, 0.8) }
  })]),
  towers: () => [[shape((b) => {
    const top = 6.4, foot = 1.35, head = 0.95
    const leg = (x, z, y) => { const k = foot + (head - foot) * (y / top); return [x * k, y, z * k] }
    const legs = [[1, 1], [1, -1], [-1, -1], [-1, 1]]
    legs.forEach(([x, z], i) => {
      b.beam(leg(x, z, -0.4), leg(x, z, top + 1.1), 0.085, STUFF.WOOD)
      const [u, v] = legs[(i + 1) % 4]
      for (let y = 0.4; y < top - 1; y += 2) { b.beam(leg(x, z, y), leg(u, v, y + 1.9), 0.045, STUFF.WOOD); b.beam(leg(x, z, y + 1.9), leg(u, v, y + 1.9), 0.045, STUFF.WOOD) }
    })
    for (let i = 0; i < 9; i++) b.box(-1.3 + i * 0.29, top, -1.3, -1.04 + i * 0.29, top + 0.06, 1.3, STUFF.WOOD, 0.85 + 0.15 * lot(i))
    for (const s of [-1, 1]) for (let y = 0; y < 4; y++) { b.box(-1.3, top + 0.08 + y * 0.24, s * 1.28 - 0.03, 1.3, top + 0.28 + y * 0.24, s * 1.28 + 0.03, STUFF.WOOD, 0.9); if (s > 0) b.box(1.25, top + 0.08 + y * 0.24, -1.3, 1.31, top + 0.28 + y * 0.24, 1.3, STUFF.WOOD, 0.85) }
    for (const [x, z] of legs) b.beam([x * 1.05, top, z * 1.05], [x * 1.05, top + 2.3, z * 1.05], 0.05, STUFF.WOOD)
    b.face([[-1.6, top + 2.25, -1.6], [-1.6, top + 2.25, 1.6], [1.6, top + 2.7, 1.6], [1.6, top + 2.7, -1.6]], STUFF.CANVAS, 0.9)
    b.face([[-1.6, top + 2.2, -1.6], [1.6, top + 2.65, -1.6], [1.6, top + 2.65, 1.6], [-1.6, top + 2.2, 1.6]], STUFF.CANVAS, 0.5)
    // The ladder.
    for (const z of [-0.22, 0.22]) b.beam([-1.75, 0, z], [-1.15, top + 0.5, z], 0.035, STUFF.WOOD)
    for (let y = 0.35; y < top; y += 0.38) b.beam([-1.75 + (0.6 * y) / top, y, -0.22], [-1.75 + (0.6 * y) / top, y, 0.22], 0.025, STUFF.WOOD)
  })]],
  wreckage: () => [1, 2].map((s) => [shape((b) => {
    const r = lots(s * 11)
    for (let i = 0; i < 13; i++) { const x = r(-1.6, 1.6), z = r(-1.4, 1.4), a = r(0, 6.28), l = r(0.5, 1.4); b.beam([x, 0.05 + r(0, 0.25), z], [x + Math.cos(a) * l, 0.05 + r(0, 0.6), z + Math.sin(a) * l], r(0.03, 0.07), STUFF.WOOD, 0.45) }
    // The torn cloth lies over what is left, in folds, its rim in the mud.
    const n = 7, at = (i, j) => {
      const u = (i / n) * 2 - 1, v = (j / n) * 2 - 1, rim = Math.max(Math.abs(u), Math.abs(v)), q = lot(s * 97 + i * 13 + j * 31)
      return [u * 1.9 + (q - 0.5) * 0.4, rim > 0.99 ? -0.08 : 0.1 + 0.42 * (1 - rim) + 0.3 * lot(s * 41 + i * 7 + j * 19), v * 1.5 + (lot(s * 53 + i * 17 + j * 5) - 0.5) * 0.4]
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (lot(s * 71 + i * 3 + j * 23) > 0.12) for (const t of [[at(i, j), at(i, j + 1), at(i + 1, j + 1)], [at(i, j), at(i + 1, j + 1), at(i + 1, j)]]) b.face([...t, t[2]], STUFF.CANVAS, 0.7)
  })]),
  chunks: () => [STUFF.STONE, STUFF.BRICK, STUFF.PLASTER, STUFF.BRICK].map((s, i) => [
    shape((b) => b.box(-0.5, 0, -0.4, 0.5, 0.6, 0.4, s, 1, (p) => p.map((v, k) => v + (lot(Math.round(p[0] * 7 + p[1] * 31 + p[2] * 57) + k + i * 9) - 0.5) * 0.3))),
  ]),
  beams: () => [[shape((b) => b.beam([-1.4, 0, 0], [1.4, 0.05, 0], 0.085, STUFF.WOOD))]],
  clods: () => [1, 2, 3].map((s) => [shape((b) => b.lump([0, 0.1, 0], [0.5, 0.34, 0.42], 4, 6, 0.6, STUFF.EARTH, s * 13))]),
}

const KINDS = { trees: PROP.TREE, firs: PROP.FIR, stumps: PROP.STUMP, hedges: PROP.HEDGE, bushes: PROP.BUSH, fences: PROP.FENCE, broken: PROP.BROKEN_FENCE, poles: PROP.POLE, wagons: PROP.WAGON, hedgehogs: PROP.HEDGEHOG, tents: PROP.TENT, depots: PROP.DEPOT, towers: PROP.TOWER, wreckage: PROP.WRECKAGE }

export class Nature {
  constructor(terrain) {
    this.terrain = terrain
    this.sets = {
      trees: new Scatter(SHAPES.trees(), [300, 1300, 4000]), firs: new Scatter(SHAPES.firs(), [900, 4000]), stumps: new Scatter(SHAPES.stumps(), [4000]),
      hedges: new Scatter(SHAPES.hedges(), [900, 4000]), bushes: new Scatter(SHAPES.bushes(), [4000]), fences: new Scatter(SHAPES.fences(), [4000]), broken: new Scatter(SHAPES.broken(), [4000]),
      poles: new Scatter(SHAPES.poles(), [4000]), wagons: new Scatter(SHAPES.wagons(), [4000]),
      hedgehogs: new Scatter(SHAPES.hedgehogs(), [4000]), tents: new Scatter(SHAPES.tents(), [4000]), depots: new Scatter(SHAPES.depots(), [4000]), towers: new Scatter(SHAPES.towers(), [4000]), wreckage: new Scatter(SHAPES.wreckage(), [4000]),
      chunks: new Scatter(SHAPES.chunks(), [620]), beams: new Scatter(SHAPES.beams(), [4000]), clods: new Scatter(SHAPES.clods(), [280]),
    }
    this.scatters = Object.values(this.sets)
  }

  setProps(props) {
    const h = (x, z) => this.terrain.heightAt(x, z)
    for (const [name, kind] of Object.entries(KINDS)) {
      this.sets[name].set(props.filter((p) => p.kind === kind).map((p, i) => {
        const c = Math.cos(p.angle), s = Math.sin(p.angle)
        // Long things follow the slope they stand on.
        const long = name === 'hedges' || name === 'fences' || name === 'broken'
        const lean = long ? Math.atan2(h(p.x + c, p.z + s) - h(p.x - c, p.z - s), 2) : name === 'poles' ? (p.size - 0.5) * (p.size > 0.85 ? 1.3 : 0.12) : name === 'wagons' && p.size > 0.5 ? 0.05 : (lot(i * 3 + kind) - 0.5) * 0.12
        return { x: p.x, y: h(p.x, p.z) + (name === 'wagons' ? 0.1 : 0), z: p.z, turn: p.angle, size: name === 'poles' || name === 'wagons' || long ? 1 : p.size, lean, variant: Math.floor(lot(Math.round(p.x * 37 + p.z * 91)) * 12), lot: lot(Math.round(p.x * 13 + p.z * 7)) }
      }))
    }
  }

  /** Lumps of earth thrown out of the craters, wherever the ground is torn. */
  setClods(cells) {
    const r = lots(5), items = []
    for (let tries = 0; tries < 1200000 && items.length < 120000; tries++) {
      const i = Math.floor(r(0, cells.wide)), j = Math.floor(r(0, cells.deep)), at = j * cells.wide + i
      const damage = cells.ground[at * 4 + 2], deep = cells.levels[at * 2 + 1] - cells.levels[at * 2]
      if (damage < 60 || deep > 0.05 || cells.kinds[at] === 4) continue
      const x = (i + r()) * 0.5, z = (j + r()) * 0.5, size = 0.09 + Math.pow(r(), 3) * 0.5
      items.push({ x, y: this.terrain.heightAt(x, z) - size * 0.12, z, turn: r(0, 6.3), size, lean: r(-0.3, 0.3), stretch: r(0.8, 1.5), variant: Math.floor(r(0, 3)) })
    }
    this.sets.clods.set(items)
  }

  setDebris(chunks, beams) {
    this.sets.chunks.set(chunks)
    this.sets.beams.set(beams)
  }
}

/** Blades of grass round the point the camera looks at. They stand on a grid that follows it. */
export class Grass {
  constructor() {
    this.meshes = [this.ring(0.42, 30, 0, 1), this.ring(1.15, 92, 24, 1.5), this.ring(2.5, 250, 74, 2.3)]
  }

  ring(gap, reach, hole, size) {
    const tuft = [], tone = [], index = []
    const blades = 9
    for (let i = 0; i < blades; i++) {
      const a = i * 2.4, d = 0.03 + 0.16 * lot(i + 3), lean = 0.10 + 0.22 * lot(i * 7), tall = 0.6 + 0.6 * lot(i * 5 + 1), w = 0.013
      const x = Math.cos(a) * d, z = Math.sin(a) * d, sx = -Math.sin(a + lot(i)) * w, sz = Math.cos(a + lot(i)) * w
      const at = tuft.length / 3
      tuft.push(x - sx, 0, z - sz, x + sx, 0, z + sz, x + Math.cos(a) * lean * 0.4 + sx * 0.7, tall * 0.6, z + Math.sin(a) * lean * 0.4 + sz * 0.7, x + Math.cos(a) * lean * 0.4 - sx * 0.7, tall * 0.6, z + Math.sin(a) * lean * 0.4 - sz * 0.7, x + Math.cos(a) * lean, tall, z + Math.sin(a) * lean)
      tone.push(...Array(5).fill(lot(i * 11)))
      index.push(at, at + 1, at + 2, at, at + 2, at + 3, at + 3, at + 2, at + 4)
    }
    const n = Math.floor(reach / gap), spots = []
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const d = Math.hypot(i, j) * gap
      if (d < reach && d >= hole) spots.push(i, j)
    }
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(tuft), 3))
    g.setAttribute('tone', new BufferAttribute(new Float32Array(tone), 1))
    g.setAttribute('spot', new InstancedBufferAttribute(new Float32Array(spots), 2))
    g.setIndex(index)
    const mesh = new Mesh(g, new ShaderMaterial({
      uniforms: { ...shared, focus: { value: [0, 0] }, plan: { value: [gap, reach, size, hole] } },
      vertexShader: /* glsl */ `
        ${COMMON}
        attribute vec2 spot;
        attribute float tone;
        uniform vec2 focus;
        uniform vec4 plan;
        varying vec3 world;
        varying float up, vTone, lotOf, green;
        void main() {
          vec2 cell = floor(focus / plan.x) + spot;
          lotOf = hash1(cell);
          vec2 p = (cell + vec2(hash1(cell + 3.1), hash1(cell + 7.7))) * plan.x;
          vec4 g = texture2D(ground, p / FIELD);
          vec2 l = texture2D(levels, p / FIELD).rg;
          float clump = texture2D(detail, p / 11.3).g;
          green = g.g;
          float scar = texture2D(scars, p / FIELD).a;
          float size = smoothstep(0.42, 0.85, g.g + (clump - 0.5) * 0.7 - scar * 0.8) * step(l.g - l.r, 0.02);
          float d = length(p - focus);
          size *= smoothstep(plan.y, plan.y * 0.75, d) * smoothstep(plan.w - 0.01, plan.w * 1.25 + 0.01, d);
          size *= step(0.0, p.x) * step(p.x, FIELD.x) * step(0.0, p.y) * step(p.y, FIELD.y);
          float turn = lotOf * 6.28, s = sin(turn), c = cos(turn);
          vec3 q = position * vec3(1.6, (0.20 + 0.24 * fract(lotOf * 7.3)) * mix(0.75, 1.3, clump), 1.6) * plan.z * size;
          q.xz = mat2(c, s, -s, c) * q.xz;
          float wind = texture2D(detail, p / 60.0 + time * vec2(0.02, -0.008)).a - 0.5;
          q.xz += vec2(0.5, 0.2) * (wind + 0.12 + 0.07 * sin(time * 2.2 + lotOf * 30.0)) * position.y * position.y * 0.3 * size;
          up = position.y; vTone = tone;
          world = vec3(p.x, l.r - 0.02, p.y) + q;
          gl_Position = size < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(world, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${COMMON}
        ${LIGHT}
        varying vec3 world;
        varying float up, vTone, lotOf, green;
        void main() {
          vec2 p = world.xz;
          float broad = texture2D(detail, p / 97.0).a, a = texture2D(detail, p / 11.3).a;
          float dry = smoothstep(0.36, 0.70, broad * 0.62 + a * 0.38 + 0.16 * smoothstep(5.0, 26.0, world.y));
          vec3 blade = mix(c_grass * 0.76, c_dryGrass * 0.71, clamp(dry * 0.65 + (vTone - 0.45) * 0.8, 0.0, 1.0));
          blade = mix(vec3(dot(blade, vec3(0.3, 0.6, 0.1))), blade, 0.84);
          blade *= mix(0.42, 1.22, smoothstep(0.0, 1.0, up)) * (0.85 + 0.3 * lotOf);
          float sun = sunlight(world, vec3(0.0, 1.0, 0.0));
          vec3 eye = normalize(world - cameraPosition);
          // Light through the blades when they stand against the sun.
          float glow = pow(max(dot(eye, SUN), 0.0), 3.0) * up * 0.3;
          gl_FragColor = vec4(blade * (light(vec3(0.0, 1.0, 0.0), world, sun) + SUN_LIGHT * glow * sun * sunGap(p)), 1.0);
        }`,
      side: DoubleSide,
    }))
    mesh.frustumCulled = false
    return mesh
  }

  follow(x, z, far) {
    this.meshes.forEach((m, i) => {
      m.material.uniforms.focus.value = [x, z]
      m.visible = far < [170, 340, 760][i] && i < quality.rings
      // Nine numbers for each blade.
      m.geometry.setDrawRange(0, quality.blades * 9)
    })
  }
}
