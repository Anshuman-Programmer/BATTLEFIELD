// The mortar cannons in the gun pits: the robots' automatic twin and the humans' big siege mortar. Both stand on
// y = 0 and aim along x. Bone 0 stays where it is, bone 1 turns, bone 6 tips about a point 1.15 above the ground.
import { Model } from './humans.js'
import { STUFF, lot } from './solids.js'

const { OLIVE, STEEL, GUNMETAL, WOOD, DARK, PLATE, EDGE, HOSE, ROD, LENS, IRON } = STUFF
const BRASS = STUFF.FITTING - 0.25, GUN = STUFF.FITTING + 0.25
const PI = Math.PI, TAU = PI * 2
const range = (n, make) => Array.from({ length: n }, (_, i) => make(i))
const ring = (n, r, from = 0) => range(n, (i) => { const a = from + (i / n) * TAU; return [Math.cos(a) * r, Math.sin(a) * r, a] })
const UP = [0, 1, 0]

/** A shell that stands on its base: body, driving band, nose and fuse. */
function shell(b, x, y, z, r, tall, sides, stuff) {
  b.lathe([x, y, z], [x, y + 1, z], [[0, 0], [0, r * 0.94], [tall * 0.1, r], [tall * 0.58, r], [tall * 0.8, r * 0.72], [tall * 0.95, r * 0.3], [tall * 0.95, 0]], sides, stuff)
  if (b.detail < 1) return
  b.lathe([x, y, z], [x, y + 1, z], [[tall * 0.13, r], [tall * 0.13, r * 1.06], [tall * 0.19, r * 1.06], [tall * 0.19, r]], sides, BRASS)
  if (b.detail > 1) b.lathe([x, y, z], [x, y + 1, z], [[tall * 0.93, r * 0.36], [tall, r * 0.2], [tall, 0]], 8, BRASS)
}

/** A barrel turned from one piece, open at its mouth so that one looks into the bore. */
function barrel(b, z, y, profile, bore, sides, stuff) {
  const end = profile.at(-1)[0]
  b.lathe([0, y, z], [1, y, z], profile, sides, stuff)
  b.lathe([0, y, z], [1, y, z], [[end, profile.at(-1)[1]], [end, bore]], sides, GUNMETAL)
  b.lathe([0, y, z], [1, y, z], [[end, bore], [end - 0.5, bore * 0.98], [end - 0.5, 0]], sides, DARK, 0.5)
}

/** The robots' mortar: two short ribbed barrels on an armoured turntable, four folding legs, and a carousel of shells that loads by itself. */
function robotMortar(detail) {
  const b = new Model(detail), fine = detail > 1, mid = detail > 0
  const n = (f, m, l) => (fine ? f : mid ? m : l)
  b.part(0, () => {
    // The drum it turns on, faceted, with a toothed ring.
    b.lathe([0, 0, 0], UP, [[0, 1.0], [0.1, 1.02], [0.3, 0.86], [0.34, 0.86]], 8, PLATE)
    b.lathe([0, 0, 0], UP, [[0.34, 0.9], [0.42, 0.9], [0.42, 0]], n(32, 16, 8), GUNMETAL)
    if (fine) for (const [x, z, a] of ring(40, 0.9)) b.at(x, 0.38, z, a, () => b.box(-0.01, -0.035, -0.035, 0.045, 0.035, 0.035, GUNMETAL, 0.8))
    if (fine) b.rivets(ring(24, 0.93).map(([x, z]) => [x, 0.215, z]), UP, 0.022, EDGE)
    for (const [, , a] of ring(4, 1, PI / 4)) b.at(0, 0, 0, a, () => {
      // A leg: a tapering arm, its jack, and a broad foot pressed into the mud.
      const arm = ([x, y, z]) => (x > 1.3 ? [x, 0.26 + (y - 0.24) * 0.62, z * 0.62] : [x, y, z])
      b.slab(0.72, 0.12, -0.17, 1.72, 0.36, 0.17, PLATE, 0.02, { bend: arm, edge: EDGE })
      b.rod([1.66, 0.0, 0], [1.66, 0.62, 0], 0.085, 0.085, n(14, 8, 5), STEEL)
      b.lathe([1.66, 0, 0], [1.66, 1, 0], [[-0.06, 0.3], [0.03, 0.3], [0.09, 0.12]], n(16, 8, 6), GUNMETAL)
      if (!mid) return
      b.rod([1.66, 0.62, 0], [1.66, 0.7, 0], 0.05, 0.05, n(10, 6), ROD)
      b.rod([0.82, 0.5, 0], [1.28, 0.38, 0], 0.045, 0.045, n(10, 5), STEEL)
      b.rod([1.28, 0.38, 0], [1.58, 0.3, 0], 0.024, 0.024, n(8, 4), ROD)
      if (!fine) return
      b.rivets([0.86, 1.04, 1.22].flatMap((x) => [[x, 0.365, 0.12], [x, 0.365, -0.12]]), UP, 0.018, EDGE)
      b.tube([[0.8, 0.42, 0.12], [1.0, 0.47, 0.2], [1.3, 0.4, 0.19], [1.6, 0.52, 0.09]], 0.017, 7, HOSE)
      b.slab(1.6, 0.5, -0.12, 1.72, 0.58, 0.12, GUNMETAL, 0.01)
    })
  })
  b.part(1, () => {
    b.lathe([0, 0, 0], UP, [[0.42, 0.84], [0.52, 0.8], [0.52, 0]], n(24, 12, 8), PLATE)
    // The cheeks that carry the barrels.
    for (const s of [-1, 1]) {
      const z0 = s * 0.5, z1 = s * 0.62
      b.plate([[-0.5, 0.5], [0.52, 0.5], [0.42, 0.98], [0.2, 1.38], [-0.2, 1.38], [-0.44, 0.98]], Math.min(z0, z1), Math.max(z0, z1), PLATE, 1, EDGE)
      b.lathe([0, 1.15, z1], [0, 1.15, z1 + s], [[0, 0.23], [0.07, 0.21], [0.07, 0.1], [0.12, 0.09], [0.12, 0]], n(20, 10, 6), STEEL)
      if (fine) { b.rivets(ring(8, 0.165).map(([x, y]) => [x, 1.15 + y, z1 + s * 0.07]), [0, 0, s], 0.02, EDGE); b.rivets([[-0.36, 0.62, z1], [-0.12, 0.62, z1], [0.12, 0.62, z1], [0.36, 0.62, z1], [-0.33, 0.86, z1], [0.35, 0.86, z1]], [0, 0, s], 0.02, EDGE) }
      // Armour in front, folded back like a plough, with a gap for the barrels.
      const a = [[0.66, 0.46, s * 0.46], [0.36, 0.46, s * 1.08], [0.14, 1.26, s * 0.98], [0.4, 1.34, s * 0.46]], back = a.map(([x, y, z]) => [x - 0.07, y, z]), m = [-1, 0.9, s * 0.7]
      b.outward(a, m, PLATE); b.outward(back, [2, 0.9, s * 0.7], PLATE, 0.7)
      a.forEach((p, i) => b.outward([p, a[(i + 1) % 4], back[(i + 1) % 4], back[i]], [0.36, 0.9, s * 0.75], EDGE))
      if (mid) b.slab(0.0, 0.52, s * 0.62, 0.34, 0.68, s * 0.9, GUNMETAL, 0.015)
      if (fine) {
        const on = (u, v) => [0, 1, 2].map((k) => (a[0][k] * (1 - u) + a[1][k] * u) * (1 - v) + (a[3][k] * (1 - u) + a[2][k] * u) * v)
        b.rivets([[0.1, 0.08], [0.5, 0.08], [0.9, 0.08], [0.1, 0.92], [0.5, 0.92], [0.9, 0.92], [0.94, 0.5]].map(([u, v]) => on(u, v)), [0.9, 0.3, s * 0.4], 0.022, EDGE)
      }
    }
    // The carousel: shells upright in a ring, a cover over half of it.
    const cx = -0.86, r = 0.4
    b.lathe([cx, 0, 0], [cx, 1, 0], [[0.4, 0], [0.4, 0.5], [0.56, 0.52], [0.56, 0]], n(24, 12, 8), PLATE)
    b.rod([cx, 0.56, 0], [cx, 1.24, 0], 0.1, 0.08, n(12, 7, 4), GUNMETAL)
    for (const [i, [x, z]] of ring(mid ? 8 : 5, r - 0.05).entries()) if (i !== 1) shell(b, cx + x, 0.56, z, mid ? 0.115 : 0.15, 0.66, n(12, 7, 5), GUNMETAL)
    b.lathe([cx, 0, 0], [cx, 1, 0], [[0.86, 0.36], [0.86, 0.5], [0.92, 0.5], [0.92, 0.36]], n(24, 12, 8), STEEL)
    if (mid) {
      // The arm that lifts a shell over to the breech.
      b.beam([cx, 1.2, 0], [-0.42, 1.44, 0.0], 0.045, STEEL); b.beam([-0.42, 1.44, 0.0], [-0.42, 1.26, 0.0], 0.035, GUNMETAL)
      b.rod([cx, 1.18, 0], [cx, 1.3, 0], 0.13, 0.11, n(14, 7), STEEL)
      // What drives it, with cooling fins, and its eye on a short mast.
      b.slab(-0.72, 0.52, 0.56, -0.24, 0.98, 0.96, GUNMETAL, 0.02)
      for (let i = 0; i < n(8, 4); i++) { const x = -0.68 + (i * 0.4) / (n(8, 4) - 1); b.box(x, 0.56, 0.95, x + 0.022, 0.94, 1.03, STEEL, 0.85) }
      b.rod([-0.3, 0.6, -0.72], [-0.3, 1.62, -0.72], 0.045, 0.035, n(10, 5), STEEL)
      b.slab(-0.42, 1.58, -0.84, -0.12, 1.78, -0.6, PLATE, 0.02, { edge: EDGE })
      b.rod([-0.12, 1.69, -0.76], [-0.07, 1.69, -0.76], 0.06, 0.06, n(14, 7), LENS); b.rod([-0.12, 1.66, -0.66], [-0.08, 1.66, -0.66], 0.035, 0.035, n(12, 6), LENS)
    } else b.box(-0.42, 1.0, -0.84, -0.12, 1.78, -0.62, PLATE)
    if (fine) {
      b.beam([-0.38, 1.78, -0.8], [-0.42, 2.5, -0.82], 0.006, GUNMETAL)
      b.tube([[-0.3, 1.0, -0.76], [-0.42, 0.8, -0.8], [-0.4, 0.6, -0.66], [-0.3, 0.54, -0.5]], 0.02, 7, HOSE)
      for (const z of [0.6, 0.72]) b.tube([[-0.6, 0.98, z], [-0.5, 1.16, z + 0.02], [-0.3, 1.2, z], [-0.16, 1.22, 0.64]], 0.019, 7, HOSE)
    }
  })
  b.part(6, () => {
    // The cradle, a toothed arc on each side that tips it, two barrels, and the cylinders that take the kick.
    b.slab(-0.5, 0.92, -0.42, 0.5, 1.36, 0.42, PLATE, 0.03, { edge: EDGE, bend: ([x, y, z]) => (x > 0 ? [x, 1.14 + (y - 1.14) * 0.8, z] : [x, y, z]) })
    for (const s of [-1, 1]) {
      const z = s * 0.205
      barrel(b, z, 1.15, [[0.45, 0.2], [0.62, 0.2], [0.66, 0.175], [1.72, 0.15], [1.74, 0.195], [2.04, 0.195], [2.08, 0.175]], 0.112, n(24, 12, 6), STEEL)
      if (mid) for (let i = 0; i < n(7, 4); i++) { const x = 0.76 + i * (fine ? 0.125 : 0.24); b.lathe([0, 1.15, z], [1, 1.15, z], [[x, 0.165], [x, 0.2], [x + 0.045, 0.2], [x + 0.045, 0.165]], n(20, 9), GUNMETAL) }
      if (fine) for (const [y, e] of ring(8, 0.196, PI / 8)) b.at(1.89, 1.15 + y, z + e, 0, () => b.box(-0.07, -0.02, -0.02, 0.07, 0.02, 0.02, DARK, 0.5))
      b.slab(-0.74, 1.0, z - 0.15, -0.48, 1.3, z + 0.15, GUNMETAL, 0.02)
      if (mid) { b.rod([-0.3, 1.42, z], [0.62, 1.42, z], 0.062, 0.062, n(14, 7), STEEL); b.rod([0.62, 1.42, z], [1.2, 1.37, z], 0.03, 0.03, n(10, 5), ROD); b.slab(1.16, 1.28, z - 0.05, 1.26, 1.42, z + 0.05, GUNMETAL, 0.01) }
      if (fine) {
        b.rod([-0.76, 1.15, z], [-0.74, 1.15, z], 0.09, 0.09, 14, STEEL)
        b.beam([-0.66, 1.3, z], [-0.66, 1.42, z + s * 0.1], 0.016, ROD)
        for (let i = 0; i < 13; i++) { const a = PI + 0.1 + i * 0.15; b.at(Math.cos(a) * 0.42, 1.15 + Math.sin(a) * 0.42, s * 0.455, 0, () => b.box(-0.03, -0.03, -0.022, 0.03, 0.03, 0.022, STEEL), a) }
      }
    }
    b.slab(1.3, 1.02, -0.4, 1.4, 1.28, 0.4, PLATE, 0.02, { edge: EDGE })
  })
  return b.geometry()
}

/** The humans' mortar: one enormous barrel between riveted cheeks, on a timber bed with a steel ring; shells wait beside it. */
function siegeMortar(detail) {
  const b = new Model(detail), fine = detail > 1, mid = detail > 0
  const n = (f, m, l) => (fine ? f : mid ? m : l)
  b.part(0, () => {
    // Two layers of sleepers, bolted.
    if (mid) for (let i = 0; i < 9; i++) { const x = -1.5 + i * 0.32, e = (lot(i * 5 + 3) - 0.5) * 0.14; b.slab(x, 0.06, -1.24 + e, x + 0.29, 0.2, 1.24 + e, WOOD, 0.015, { shade: 0.85 + 0.25 * lot(i) }) }
    else b.box(-1.5, 0, -1.22, 1.35, 0.2, 1.22, WOOD, 0.95)
    if (mid) for (const z of [-0.95, 0, 0.95]) b.box(-1.62, -0.08, z - 0.13, 1.48, 0.07, z + 0.13, WOOD, 0.7)
    b.lathe([0, 0, 0], UP, [[0.2, 1.0], [0.28, 1.0], [0.28, 0.84], [0.2, 0.84]], n(40, 18, 9), GUN)
    if (fine) b.rivets(ring(20, 0.92).map(([x, z]) => [x, 0.28, z]), UP, 0.022, GUNMETAL)
    // Ready beside it: shells, a rammer, a box of fuses.
    for (let i = 0; i < n(5, 4, 3); i++) shell(b, -1.32 + (i % 2) * 0.12, 0.2, -1.02 + i * 0.27 - (i > 2 ? 0.02 : 0), 0.125, 0.62, n(14, 8, 5), OLIVE)
    if (mid) {
      b.slab(-1.42, 0.2, 0.62, -0.98, 0.42, 1.08, WOOD, 0.012, { shade: 0.8 }); b.box(-1.44, 0.36, 0.6, -0.96, 0.39, 1.1, GUN)
      b.rod([-1.1, 0.24, 1.16], [1.25, 0.26, 1.1], 0.022, 0.022, n(8, 4), WOOD); b.rod([1.25, 0.26, 1.1], [1.42, 0.262, 1.095], 0.09, 0.09, n(12, 6), WOOD, 0.8)
    }
  })
  b.part(1, () => {
    b.lathe([0, 0, 0], UP, [[0.28, 0.82], [0.38, 0.8], [0.38, 0]], n(32, 14, 8), OLIVE)
    for (const s of [-1, 1]) {
      const z0 = s * 0.4, z1 = s * 0.5, side = (o, a, c, stuff, e) => b.plate(o, Math.min(a, c), Math.max(a, c), stuff, 1, e)
      // A cheek like the side of an old siege gun: long to the rear, stepped to the front.
      side([[-1.12, 0.36], [0.74, 0.36], [0.7, 0.62], [0.36, 0.86], [0.2, 1.33], [-0.2, 1.33], [-0.42, 0.9], [-1.1, 0.6]], z0, z1, OLIVE)
      b.lathe([0, 1.15, z1], [0, 1.15, z1 + s], [[0, 0.21], [0.05, 0.21], [0.05, 0.13], [0.13, 0.12], [0.13, 0]], n(20, 9, 6), GUN)
      if (mid) { b.box(-1.1, 0.36, s * 0.38, 0.72, 0.42, s * 0.6, OLIVE, 0.9); b.box(-0.24, 1.3, Math.min(z0, z1) - 0.02, 0.24, 1.37, Math.max(z0, z1) + 0.02, GUN) }
      if (fine) {
        b.rivets(range(13, (i) => [-1.02 + i * 0.138, 0.48, z1]), [0, 0, s], 0.019)
        b.rivets([[-0.98, 0.58], [-0.76, 0.68], [-0.54, 0.78], [-0.36, 0.9], [-0.27, 1.06], [-0.2, 1.22], [0.2, 1.22], [0.27, 1.04], [0.34, 0.88], [0.5, 0.74], [0.66, 0.6]].map(([x, y]) => [x * 0.96, y - 0.03, z1]), [0, 0, s], 0.019)
      }
    }
    b.box(-1.08, 0.4, -0.4, -0.96, 0.6, 0.4, OLIVE, 0.9)
    b.rod([0.5, 0.52, -0.42], [0.5, 0.52, 0.42], 0.05, 0.05, n(10, 5, 4), GUN)
    if (!mid) return
    // Hand wheels to lay it, and the sight.
    const wheel = (x, y, z, r, s) => {
      b.rod([x, y, z], [x, y, z + s * 0.16], 0.025, 0.025, n(8, 4), GUN)
      b.tube(ring(n(18, 9), r).map(([u, v]) => [x + u, y + v, z + s * 0.16]), 0.017, n(7, 4), GUN, 1, true)
      for (const [u, v] of ring(4, r, 0.3)) b.beam([x, y, z + s * 0.16], [x + u, y + v, z + s * 0.16], 0.01, GUN)
      if (fine) b.rod([x + r * 0.7, y + r * 0.7, z + s * 0.16], [x + r * 0.7, y + r * 0.7, z + s * 0.27], 0.018, 0.022, 8, WOOD)
    }
    wheel(-0.66, 0.88, -0.5, 0.2, -1); wheel(0.42, 0.62, 0.5, 0.17, 1)
    b.beam([-0.12, 1.36, -0.46], [-0.12, 1.72, -0.5], 0.018, GUN); b.slab(-0.19, 1.7, -0.56, -0.03, 1.82, -0.45, GUN, 0.01); b.rod([-0.26, 1.77, -0.505], [0.05, 1.77, -0.505], 0.026, 0.026, n(10, 5), BRASS)
    // A small crane swings the next shell to the mouth of the breech.
    b.rod([-0.98, 0.4, 0.3], [-0.98, 1.72, 0.3], 0.035, 0.03, n(10, 5), GUN); b.beam([-0.98, 1.7, 0.3], [-0.66, 1.84, -0.14], 0.024, GUN)
    b.beam([-0.67, 1.82, -0.12], [-0.67, 1.46, -0.12], 0.007, IRON)
    if (fine) { b.tube(ring(10, 0.045).map(([u, v]) => [-0.67 + u, 1.42 + v, -0.12]), 0.01, 6, GUN, 1, true); b.slab(-0.98, 0.7, 0.1, -0.86, 0.74, 0.5, GUN, 0.006) }
  })
  b.part(6, () => {
    barrel(b, 0, 1.15, [[-0.5, 0], [-0.5, 0.2], [-0.44, 0.29], [-0.3, 0.33], [0.34, 0.33], [0.38, 0.285], [0.95, 0.27], [0.98, 0.3], [1.08, 0.3], [1.11, 0.262], [1.62, 0.245], [1.66, 0.29], [1.82, 0.3], [1.86, 0.28]], 0.17, n(36, 16, 8), OLIVE)
    if (!mid) return
    b.lathe([-0.66, 1.15, 0], [1, 1.15, 0], [[0, 0], [0, 0.13], [0.08, 0.19], [0.18, 0.2]], n(24, 10), GUN)
    for (const z of [-0.17, 0.17]) { b.rod([-0.26, 1.5, z], [0.66, 1.5, z], 0.066, 0.066, n(14, 7), OLIVE); b.rod([0.66, 1.5, z], [1.02, 1.47, z], 0.03, 0.03, n(10, 5), ROD) }
    b.slab(0.96, 1.36, -0.26, 1.08, 1.55, 0.26, OLIVE, 0.015); b.slab(-0.3, 1.42, -0.27, -0.2, 1.58, 0.27, OLIVE, 0.015)
    if (fine) {
      for (const x of [-0.18, 0.24]) b.lathe([0, 1.15, 0], [1, 1.15, 0], [[x, 0.33], [x, 0.35], [x + 0.06, 0.35], [x + 0.06, 0.33]], 36, OLIVE)
      b.rivets(ring(14, 0.305).map(([y, z]) => [1.03, 1.15 + y, z]), [0.01, 1, 0], 0.016)
      b.beam([-0.6, 1.3, 0], [-0.68, 1.5, 0.2], 0.018, GUN); b.ball([-0.69, 1.52, 0.215], 0.034, 6, 10, GUN)
      b.tube([[-0.2, 1.5, 0.24], [-0.05, 1.42, 0.38], [0.1, 1.24, 0.37]], 0.014, 7, HOSE)
    }
  })
  return b.geometry()
}

export const mortar = (robotic, detail) => (robotic ? robotMortar(detail) : siegeMortar(detail))
