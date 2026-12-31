// What armies and railways build: trench walls, sandbags, walkways, dugouts, gun pits, wire, bridges, rails.
import { BETWEEN, LINE, PROP, ROADS } from './field.js'
import { Builder, Scatter, STUFF, fixed, lot, lots } from './solids.js'

const shape = (make) => { const b = new Builder(); make(b); return b.geometry() }

/** A full sack, a little slumped, about 0.62 long. */
const sack = (rows, sides) => shape((b) => b.lump([0, 0.1, 0], [0.325, 0.115, 0.185], rows, sides, 0.1, STUFF.SACK, 5, 1, 0.55))

const SHAPES = {
  sacks: () => [[sack(6, 12), sack(4, 8), shape((b) => b.box(-0.31, 0, -0.16, 0.31, 0.2, 0.16, STUFF.SACK))]],
  /** Two metres of plank wall with a post at each end, standing in front of z = 0. */
  panels: () => [0, 1].map((v) => [
    shape((b) => {
      for (let i = 0; i < 7; i++) {
        const y = i * 0.27, d = (lot(i + v * 9) - 0.5) * 0.05
        if (v && i === 6) continue
        b.box(-1, y + 0.01, -0.05 + d, 1, y + 0.25, d, STUFF.WOOD, 0.62 + i * 0.06)
      }
      for (const x of [-0.9, 0.05]) b.beam([x, -0.2, 0.07], [x + 0.03, 1.95 - v * 0.2, 0.05], 0.06, STUFF.WOOD, 0.9)
    }),
    shape((b) => b.face([[-1, 0, 0], [1, 0, 0], [1, 1.86, 0], [-1, 1.86, 0]], STUFF.WOOD, 0.55)),
  ]),
  /** Two metres of walkway: slats on two rails. */
  boards: () => [[
    shape((b) => {
      for (const z of [-0.26, 0.26]) b.box(-1, 0, z - 0.05, 1, 0.07, z + 0.05, STUFF.WOOD, 0.8)
      for (let i = 0; i < 11; i++) {
        const x = -0.93 + i * 0.187, t = (lot(i) - 0.5) * 0.06
        if (i === 7) continue
        b.box(x - 0.065, 0.07, -0.42 + t, x + 0.065, 0.105, 0.42 + t, STUFF.WOOD)
      }
    }),
    shape((b) => { for (let i = 0; i < 4; i++) b.box(-0.97 + i * 0.5, 0.05, -0.4, -0.55 + i * 0.5, 0.1, 0.4, STUFF.WOOD) }),
  ]],
  /** Two metres of the step one stands on to fire: planks on posts, 0.95 high, its back against z = 0. */
  steps: () => [[
    shape((b) => {
      for (let i = 0; i < 3; i++) b.box(-1 + lot(i) * 0.04, 0.88, 0.03 + i * 0.27, 1 - lot(i + 5) * 0.04, 0.95, 0.27 + i * 0.27, STUFF.WOOD, 0.9 + i * 0.06)
      for (let i = 0; i < 3; i++) b.box(-1, 0.06 + i * 0.27, 0.74, 1, 0.3 + i * 0.27, 0.78, STUFF.WOOD, 0.6 + i * 0.08)
      for (const x of [-0.85, 0.1]) b.box(x, -0.1, 0.78, x + 0.09, 0.88, 0.86, STUFF.WOOD, 0.85)
    }),
    shape((b) => b.box(-1, 0, 0, 1, 0.95, 0.8, STUFF.WOOD, 0.8)),
  ]],
  /** A coil of barbed wire four metres long, on an iron picket. */
  wire: () => [0, 1].map((v) => [
    shape((b) => {
      b.beam([-2, -0.3, 0], [-1.96, 1.15, 0.03], 0.028, STUFF.IRON)
      b.beam([0, -0.3, 0.15], [0.06, 1.05, 0.12], 0.028, STUFF.IRON)
      const turns = 7, per = 12, p = (i) => {
        const t = i / (turns * per), a = (i / per) * Math.PI * 2
        const r = 0.44 + 0.07 * Math.sin(i * 1.7 + v * 2)
        return [-2 + t * 4 + 0.1 * Math.sin(i * 2.3), 0.46 + r * Math.sin(a), r * Math.cos(a) * 0.95]
      }
      for (let i = 0; i < turns * per; i++) {
        b.stick(p(i), p(i + 1), 0.011, 0.011, 3, STUFF.IRON, 1, false)
        if (i % 4 === v) { const q = p(i); b.beam([q[0] - 0.05, q[1] - 0.03, q[2]], [q[0] + 0.05, q[1] + 0.03, q[2] + 0.02], 0.007, STUFF.IRON) }
      }
      for (const y of [0.35, 0.8, 1.08]) b.stick([-2, y, 0], [2, y - 0.05 + 0.1 * v, 0.02], 0.009, 0.009, 3, STUFF.IRON, 1, false)
    }),
    shape((b) => {
      b.beam([-2, -0.3, 0], [-1.96, 1.15, 0.03], 0.035, STUFF.IRON)
      const p = (i) => [-2 + i / 7, 0.46 + 0.44 * Math.sin(i * 1.571), 0.42 * Math.cos(i * 1.571)]
      for (let i = 0; i < 28; i++) b.stick(p(i), p(i + 1), 0.022, 0.022, 3, STUFF.IRON, 1, false)
    }),
  ]),
  /** The way into a dugout, facing -x, with logs, earth and sacks on top. */
  dugouts: () => [[shape((b) => {
    b.box(0.02, 0, -0.62, 0.5, 1.55, 0.62, STUFF.DARK, 0.6)
    for (const z of [-0.72, 0.72]) b.beam([-0.08, 0, z], [-0.08, 1.62, z], 0.1, STUFF.WOOD)
    b.beam([-0.1, 1.66, -1.05], [-0.1, 1.66, 1.05], 0.12, STUFF.WOOD)
    for (let i = 0; i < 4; i++) b.box(-0.12 + i * 0.12, i * 0.02, -0.6, 0.02 + i * 0.12, 0.05 + i * 0.02, 0.6, STUFF.WOOD)
    b.lump([1.7, 1.75, 0], [2.1, 0.72, 1.9], 6, 11, 0.2, STUFF.EARTH, 3)
    for (let i = 0; i < 6; i++) b.stick([-0.35, 1.86, -1.05 + i * 0.42], [1.8, 1.92, -1.05 + i * 0.42], 0.12, 0.12, 6, STUFF.BARK)
    for (let row = 0; row < 2; row++) for (let i = 0; i < 4 - row; i++) b.lump([0.0 + row * 0.06, 2.1 + row * 0.2, -0.95 + row * 0.3 + i * 0.63], [0.19, 0.115, 0.325], 6, 12, 0.1, STUFF.SACK, i + row * 7, 1, 0.55)
  })]],
  /** Ammunition: a crate, sometimes open with shells in it. */
  crates: () => [0, 1].map((v) => [shape((b) => {
    b.box(-0.45, 0, -0.25, 0.45, 0.32, 0.25, STUFF.WOOD, 0.95)
    for (const x of [-0.3, 0.3]) b.box(x - 0.05, -0.02, -0.28, x + 0.05, 0.345, 0.28, STUFF.WOOD, 0.8)
    if (v) for (let i = 0; i < 4; i++) b.stick([-0.4, 0.4, -0.18 + i * 0.12], [0.3, 0.4, -0.18 + i * 0.12], 0.055, 0.045, 6, STUFF.IRON)
  })]),
  sleepers: () => [[shape((b) => b.box(-0.13, -0.12, -1.25, 0.13, 0.08, 1.25, STUFF.WOOD, 0.85))]],
}

export function makeWorks(plan, terrain) {
  const { trenches, roads, props, bridges } = plan
  const h = (x, z) => terrain.heightAt(x, z)
  const r = lots(41)
  const sacks = [], panels = [], boards = [], steps = [], wire = [], dugouts = [], crates = [], sleepers = []
  const dug = trenches.filter((t) => t.kind !== LINE.WIRE)

  // Every stretch of trench by the 8 metre squares it touches, to find where lines join.
  const squares = new Map()
  const key = (x, z) => Math.floor(x / 8) * 1000 + Math.floor(z / 8)
  dug.forEach((t, n) => {
    for (let k = 0; k < t.points.length - 1; k++) {
      const [a, b] = [t.points[k], t.points[k + 1]]
      const s = { n, k, a, b, half: t.half }
      for (let x = Math.min(a[0], b[0]) - 3; x < Math.max(a[0], b[0]) + 11; x += 8) for (let z = Math.min(a[1], b[1]) - 3; z < Math.max(a[1], b[1]) + 11; z += 8) {
        const q = key(x, z)
        if (!squares.has(q)) squares.set(q, new Set())
        squares.get(q).add(s)
      }
    }
  })
  const pits = props.filter((p) => p.kind === PROP.GUN_PIT)
  /** Would something here stand in the middle of another trench? */
  const blocks = (x, z, n, k, spare) => {
    for (const s of squares.get(key(x, z)) ?? []) {
      if (s.n === n && Math.abs(s.k - k) < 1) continue
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1]
      const t = Math.min(Math.max(((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (dx * dx + dz * dz), 0), 1)
      if (Math.hypot(s.a[0] + dx * t - x, s.a[1] + dz * t - z) < s.half + spare) return true
    }
    return pits.some((p) => Math.hypot(p.x - x, p.z - z) < p.size + spare)
  }
  const strip = (x) => (x < BETWEEN ? 1 : -1)

  dug.forEach((t, n) => {
    const big = t.kind <= LINE.RESERVE
    for (let k = 0; k < t.points.length - 1; k++) {
      const [[ax, az], [bx, bz]] = [t.points[k], t.points[k + 1]]
      const long = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / long, dz = (bz - az) / long, turn = Math.atan2(dz, dx)
      for (let i = 0, m = Math.max(Math.round(long / 1.95), 1); i < m; i++) {
        const d = ((i + 0.5) * long) / m, x = ax + dx * d, z = az + dz * d, floor = h(x, z)
        if (r() < 0.93) boards.push({ x, y: floor + 0.03, z, turn: turn + r(-0.04, 0.04), lean: r(-0.02, 0.02), stretch: long / m / 1.98 })
        for (const side of [1, -1]) {
          const px = x - dz * side * (t.half - 0.02), pz = z + dx * side * (t.half - 0.02)
          if (blocks(px, pz, n, k, 0.1) || (!big && r() < 0.25)) continue
          // The step runs along the side of the enemy.
          if (big && Math.sign(-dz * side) === strip(ax) && Math.abs(dz) > 0.4) steps.push({ x: px, y: floor, z: pz, turn: turn + (side > 0 ? Math.PI : 0), stretch: long / m / 1.98 })
          // Panels face the middle of the trench.
          panels.push({ x: px, y: floor - 0.08, z: pz, turn: turn + (side > 0 ? Math.PI : 0), lean: r(-0.02, 0.02), stretch: long / m / 1.94, variant: r() < 0.3 ? 1 : 0 })
        }
      }
      // Sandbags lie along both lips, thickest towards the enemy.
      for (const side of [1, -1]) {
        const enemy = Math.sign(-dz * side) === strip(ax)
        const rows = t.kind === LINE.FRONT ? (enemy ? 4 : 2) : big ? (enemy ? 3 : 1) : t.kind === LINE.SAP ? 2 : 1
        if (!big && t.kind !== LINE.SAP && lot(n * 31 + k + side) < 0.45) continue
        for (let row = 0; row < rows; row++) {
          const layer = rows > 2 ? Math.floor(row / 2) + (row === rows - 1 && rows === 3 ? 0 : 0) : row, deep = rows > 2 ? row % 2 : 0
          for (let d = 0.3 + (layer % 2) * 0.3; d < long; d += 0.6) {
            const off = t.half + 0.42 + deep * 0.36 + layer * 0.05
            const x = ax + dx * d - dz * side * off, z = az + dz * d + dx * side * off
            if (blocks(x, z, n, k, 0.32) || r() < 0.045) continue
            const top = Math.max(h(x - dz * side * 0.55, z + dx * side * 0.55), h(x, z))
            sacks.push({ x, y: top - 0.05 + layer * 0.19, z, turn: turn + r(-0.16, 0.16), lean: r(-0.09, 0.09), size: r(0.93, 1.1) })
          }
        }
      }
    }
  })
  for (const t of trenches) {
    if (t.kind !== LINE.WIRE) continue
    for (let k = 0; k < t.points.length - 1; k++) {
      const [[ax, az], [bx, bz]] = [t.points[k], t.points[k + 1]]
      const long = Math.hypot(bx - ax, bz - az), x = (ax + bx) / 2, z = (az + bz) / 2
      const slope = Math.atan2(h(bx, bz) - h(ax, az), long)
      wire.push({ x, y: Math.max(h(x, z), (h(ax, az) + h(bx, bz)) / 2 - 0.1) - 0.02, z, turn: Math.atan2(bz - az, bx - ax), lean: slope, stretch: long / 4, variant: k % 2 })
    }
  }
  for (const p of props) {
    if (p.kind === PROP.DUGOUT) {
      const s = p.angle > 1 ? 1 : -1
      if (blocks(p.x - s * 1.6, p.z, -1, -9, 0.4)) continue
      dugouts.push({ x: p.x, y: h(p.x + s * 1.0, p.z), z: p.z, turn: p.angle })
    }
    if (p.kind !== PROP.GUN_PIT) continue
    // A ring of sacks, open to the rear, three layers high, with ammunition inside.
    const floor = h(p.x, p.z), rear = p.angle > 1 ? 0 : Math.PI
    for (let layer = 0; layer < 4; layer++) for (let ring = 0; ring < (layer < 2 ? 2 : 1); ring++) {
      const rad = p.size + 0.55 + ring * 0.38, n = Math.round((rad * Math.PI * 2) / 0.6)
      for (let i = 0; i < n; i++) {
        const a = ((i + (layer % 2) * 0.5) / n) * Math.PI * 2
        const gap = Math.abs(Math.atan2(Math.sin(a - rear), Math.cos(a - rear)))
        if (gap < 0.45 || (gap > Math.PI - 0.35 && layer > 1)) continue
        const x = p.x + Math.cos(a) * rad, z = p.z + Math.sin(a) * rad
        sacks.push({ x, y: floor + 1.66 + layer * 0.19, z, turn: a + Math.PI / 2 + r(-0.1, 0.1), lean: r(-0.06, 0.06), size: r(0.95, 1.1) })
      }
    }
    for (let i = 0; i < 9; i++) {
      const a = rear + r(-1.9, 1.9), d = p.size * r(0.62, 0.8)
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d
      const up = i > 5 ? 0.33 : 0
      crates.push({ x, y: h(x, z) + up, z, turn: a + Math.PI / 2 + r(-0.3, 0.3), variant: i % 3 === 0 ? 1 : 0 })
    }
    for (let i = -2; i <= 2; i++) boards.push({ x: p.x + i * 0.02, y: floor + 0.04, z: p.z + i * 0.85, turn: 0, stretch: 1.9 })
  }

  const fixtures = []
  for (const line of roads) {
    if (line.kind !== ROADS.TRACKS) continue
    const b = new Builder()
    const at = (i, off) => {
      const p = line.points[i], q = line.points[Math.min(i + 1, line.points.length - 1)], o = line.points[Math.max(i - 1, 0)]
      const a = Math.atan2(q[1] - o[1], q[0] - o[0])
      return [p[0] - Math.sin(a) * off, h(p[0], p[1]) + 0.2, p[1] + Math.cos(a) * off]
    }
    for (let i = 0; i < line.points.length - 1; i++) {
      const [ax, az] = line.points[i], [bx, bz] = line.points[i + 1]
      if (az < 0) continue
      const torn = lot(i * 13 + Math.round(ax)) < 0.07
      for (const side of [0.75, -0.75]) {
        const p = at(i, side), q = at(i + 1, side)
        if (torn) { q[1] += 0.5 + lot(i) * 0.7; q[0] += (lot(i + 5) - 0.5) * 1.5 }
        b.beam(p, q, 0.055, STUFF.IRON)
      }
      const long = Math.hypot(bx - ax, bz - az)
      for (let d = 0; d < long; d += 0.68) {
        const x = ax + ((bx - ax) * d) / long, z = az + ((bz - az) * d) / long
        if (r() < 0.95) sleepers.push({ x, y: h(x, z) + 0.06, z, turn: Math.atan2(bz - az, bx - ax) + r(-0.05, 0.05) * (torn ? 8 : 1) })
      }
    }
    fixtures.push(fixed(b.geometry()))
  }
  bridges.forEach((br, i) => fixtures.push(i % 2 ? stoneBridge(br, h) : timberBridge(br, h)))

  const scatters = {
    sacks: new Scatter(SHAPES.sacks(), [150, 1000, 3000]), panels: new Scatter(SHAPES.panels(), [700, 3000]), boards: new Scatter(SHAPES.boards(), [600, 3000]), steps: new Scatter(SHAPES.steps(), [600, 3000]),
    wire: new Scatter(SHAPES.wire(), [650, 3000]), dugouts: new Scatter(SHAPES.dugouts(), [3000]), crates: new Scatter(SHAPES.crates(), [3000]), sleepers: new Scatter(SHAPES.sleepers(), [3000]),
  }
  for (const [name, items] of Object.entries({ sacks, panels, boards, steps, wire, dugouts, crates, sleepers })) scatters[name].set(items)
  return { scatters: Object.values(scatters), fixtures, counts: { sacks: sacks.length, panels: panels.length, boards: boards.length, wire: wire.length, dugouts: dugouts.length } }
}

function turned(br) {
  const b = new Builder(), s = Math.sin(br.angle), c = Math.cos(br.angle)
  b.frame = (x, y, z) => [x * c - z * s, y, x * s + z * c]
  return b
}

/** Stone arches, one for every nine metres, its parapet shot through in places. */
function stoneBridge(br) {
  const b = turned(br), long = br.half, w = br.side, deck = br.deck
  const hump = (x) => deck + 0.75 * Math.cos((x / long) * 1.45) - 0.12
  const arches = Math.max(Math.round((long * 2 - 5) / 9), 1), span = (long * 2 - 5) / arches
  const under = (x) => {
    const t = (x + long - 2.5) / span, i = Math.floor(t)
    if (i < 0 || i >= arches) return -2.6
    const f = (t - i) * 2 - 1
    return Math.abs(f) > 0.84 ? -2.6 : -1.5 + Math.sqrt(1 - (f / 0.84) ** 2) * (hump(0) + 0.55)
  }
  const step = 0.4
  for (let x = -long - 1; x < long + 1; x += step) {
    const x1 = x + step, y0 = hump(x), y1 = hump(x1), u0 = Math.min(under(x), y0 - 0.45), u1 = Math.min(under(x1), y1 - 0.45)
    b.face([[x, y0, w], [x1, y1, w], [x1, y1, -w], [x, y0, -w]], STUFF.EARTH)
    b.face([[x, u0, w], [x1, u1, w], [x1, y1, w], [x, y0, w]], STUFF.STONE)
    b.face([[x1, u1, -w], [x, u0, -w], [x, y0, -w], [x1, y1, -w]], STUFF.STONE)
    b.face([[x, u0, -w], [x1, u1, -w], [x1, u1, w], [x, u0, w]], STUFF.STONE, 0.45)
    for (const side of [1, -1]) {
      const gone = Math.sin(x * 0.9 + side * 2) > 0.72
      const top = gone ? 0.1 + 0.3 * lot(Math.round(x * 10) + side) : 0.95 + 0.04 * lot(Math.round(x * 7))
      const z0 = side > 0 ? w - 0.38 : -w - 0.06, z1 = side > 0 ? w + 0.06 : -w + 0.38
      b.box(x, Math.min(y0, y1) - 0.1, z0, x1, (y0 + y1) / 2 + top, z1, STUFF.STONE)
    }
  }
  for (let i = 0; i <= arches; i++) {
    const x = -long + 2.5 + i * span
    b.box(x - 0.75, -3, -w - 0.9, x + 0.75, -0.55, w + 0.9, STUFF.STONE, 1, ([px, y, z]) => [Math.abs(z) > w + 0.5 ? x + (px - x) * 0.15 : px, y, z])
  }
  return fixed(b.geometry(), br.x, 0, br.z)
}

/** A trestle of heavy timber with some planks gone. */
function timberBridge(br) {
  const b = turned(br), long = br.half, w = br.side, deck = br.deck
  for (let x = -long - 0.6; x < long + 0.6; x += 0.3) {
    const n = Math.round(x * 10)
    if (lot(n) < 0.05) continue
    const tilt = (lot(n + 3) - 0.5) * 0.05, out = (lot(n + 7) - 0.5) * 0.3
    b.box(x, deck - 0.1 + tilt, -w - 0.1 + out, x + 0.27, deck + tilt, w + 0.1 + out, STUFF.WOOD, 0.85 + 0.15 * lot(n + 1))
  }
  for (const z of [-w * 0.8, 0, w * 0.8]) b.beam([-long - 0.8, deck - 0.28, z], [long + 0.8, deck - 0.28, z], 0.16, STUFF.WOOD, 0.7)
  const bays = Math.round((long * 2 - 4) / 5.5)
  for (let i = 0; i <= bays; i++) {
    const x = -long + 2 + ((long * 2 - 4) * i) / bays
    for (const z of [-w * 0.85, 0, w * 0.85]) b.stick([x, -3.2, z * 1.15], [x, deck - 0.4, z], 0.2, 0.17, 7, STUFF.BARK)
    b.beam([x, deck - 0.48, -w - 0.4], [x, deck - 0.48, w + 0.4], 0.15, STUFF.WOOD, 0.8)
    b.beam([x, -1.6, -w], [x, deck - 0.6, w], 0.07, STUFF.WOOD, 0.8)
    b.beam([x, -1.6, w], [x, deck - 0.6, -w], 0.07, STUFF.WOOD, 0.8)
  }
  for (const side of [1, -1]) for (let x = -long; x < long; x += 2.1) {
    const n = Math.round(x * 3) + side
    b.beam([x, deck - 0.3, side * w], [x + (lot(n) - 0.5) * 0.2, deck + 1, side * (w + 0.05)], 0.07, STUFF.WOOD)
    if (lot(n + 9) > 0.25 && x + 2.1 < long) b.beam([x, deck + 0.95, side * w], [x + 2.1, deck + 0.95 - (lot(n + 4) < 0.15 ? 0.8 : 0), side * w], 0.05, STUFF.WOOD)
  }
  return fixed(b.geometry(), br.x, 0, br.z)
}
