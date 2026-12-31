// The humans: soldiers, their tank, jeep and truck. All face along x, their right hand along z, and stand on y = 0.
// `detail` is 2 close to the camera, 1 at middle distance and 0 far away.
import { ROLE } from './field.js'
import { STUFF, lot } from './solids.js'
import { Figure, running } from './parts.js'

const { CLOTH, SKIN, HELMET, OLIVE, STEEL, GUNMETAL, LEATHER, WOOD, SACK, IRON, DARK, CANVAS, WEBBING, WOOL, RUBBER, STOCK, LINK, SHIRT, HAIR, CAPE } = STUFF
/** The paint shader reads the fraction: tarnished brass below the whole number, browned gun steel above it. */
const BRASS = STUFF.FITTING - 0.25, GUN = STUFF.FITTING + 0.25
/** Olive paint on an edge, where it chips first. */
const EDGE = OLIVE + 0.3
const PI = Math.PI, TAU = PI * 2

const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const range = (n, make) => Array.from({ length: n }, (_, i) => make(i))
const blunt = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e)
const bell = (v, wide) => Math.exp(-(v * v) / (wide * wide))
/** Two directions square to `d` and to each other, so that first x second = d. */
const square = (d) => { const s = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); return [s, cross(d, s)] }

/** A smooth curve through rows of [at, ...values], sorted by `at`. */
function curve(rows) {
  return (t) => {
    let i = 0
    while (i < rows.length - 2 && t > rows[i + 1][0]) i++
    const [a, b, c, d] = [rows[Math.max(i - 1, 0)], rows[i], rows[i + 1], rows[Math.min(i + 2, rows.length - 1)]]
    const h = c[0] - b[0], u = Math.min(Math.max((t - b[0]) / h, 0), 1), v = u * u, w = v * u
    return b.slice(1).map((p, k) => {
      const m0 = ((c[k + 1] - a[k + 1]) / (c[0] - a[0])) * h, m1 = ((d[k + 1] - b[k + 1]) / (d[0] - b[0])) * h
      return (2 * w - 3 * v + 1) * p + (w - 2 * v + u) * m0 + (3 * v - 2 * w) * c[k + 1] + (w - v) * m1
    })
  }
}

/** A figure with finer tools: skins over ribs, turned parts, hoses, straps and plates with bevelled edges. */
export class Model extends Figure {
  constructor(detail) { super(); this.detail = detail; this.thrift = 1; this.rich = 1 }
  /** How many sides: `fine` close to the camera, `mid` further off. `thrift` below 1 saves some on what matters less, `rich` above 1 rounds a big thing better further off. */
  n(fine, mid) { return this.detail > 1 ? Math.ceil(fine * this.thrift) : Math.round(mid * this.rich) }

  corner(p, n, stuff, shade) {
    const at = this.frame(...p), o = this.frame(0, 0, 0), e = this.frame(...n)
    this.position.push(...at); this.normal.push(e[0] - o[0], e[1] - o[1], e[2] - o[2]); this.stuff.push(stuff); this.shade.push(shade)
  }

  /** Build with everything moved, and turned about the upright (x towards z) and then nodded (x towards y). */
  at(x, y, z, turn, make, nod = 0) {
    const before = this.frame, c = Math.cos(turn), s = Math.sin(turn), u = Math.cos(nod), v = Math.sin(nod)
    this.frame = (px, py, pz) => { const qx = px * u - py * v; return before(x + qx * c - pz * s, y + px * v + py * u, z + qx * s + pz * c) }
    make()
    this.frame = before
  }

  /** A smooth skin over ribs, each a ring of points (or an open row). `shade` may depend on rib and point.
   *  Which side is the outside is worked out from the middle of each ring; an open row needs `toward`, the way it faces. */
  loft(ribs, stuff, { shade = 1, open = false, toward = null } = {}) {
    const m = ribs[0].length, last = ribs.length - 1, tone = typeof shade === 'function' ? shade : () => shade
    const kind = typeof stuff === 'function' ? stuff : () => stuff
    const wrap = (j) => (open ? Math.min(Math.max(j, 0), m - 1) : (j + m) % m)
    const normals = ribs.map((rib, i) => rib.map((_, j) => {
      const n = cross(minus(rib[wrap(j + 1)], rib[wrap(j - 1)]), minus(ribs[Math.min(i + 1, last)][j], ribs[Math.max(i - 1, 0)][j]))
      return Math.hypot(...n) > 1e-10 ? unit(n) : null
    }))
    // Where a rib shrinks to a point its normal is the mean of the next one's.
    normals.forEach((row, i) => { if (row.every((n) => !n)) { const next = normals[i ? i - 1 : 1], mean = unit(next.reduce((a, n) => (n ? plus(a, n) : a), [0, 0, 0])); normals[i] = row.map(() => mean) } })
    let sum = 0
    ribs.forEach((rib, i) => {
      const c = rib.reduce((a, p) => plus(a, p, 1 / m), [0, 0, 0])
      rib.forEach((p, j) => { if (normals[i][j]) sum += dot(normals[i][j], toward ? (typeof toward === 'function' ? toward(i, j) : toward) : minus(p, c)) })
    })
    const turned = sum < 0
    const same = (p, q) => Math.hypot(...minus(p, q)) < 1e-6
    for (let i = 0; i < last; i++) for (let j = 0; j < (open ? m - 1 : m); j++) {
      const k = (j + 1) % m, q = [[i, j], [i, k], [i + 1, k], [i + 1, j]]
      for (const t of [[0, 1, 2], [0, 2, 3]]) {
        const c = (turned ? [t[0], t[2], t[1]] : t).map((v) => q[v]), p = c.map(([a, b]) => ribs[a][b])
        if (same(p[0], p[1]) || same(p[1], p[2]) || same(p[2], p[0])) continue
        for (const [a, b] of c) { const n = normals[a][b] ?? [0, 1, 0]; this.corner(ribs[a][b], turned ? n.map((v) => -v) : n, kind(a, b), tone(a, b)) }
      }
    }
  }

  /** Turned on a lathe: `profile` lists [distance along the axis, radius] from start to end. Sharp corners stay sharp. */
  lathe(a, b, profile, sides, stuff, shade = 1) {
    const d = unit(minus(b, a)), [s, t] = square(d)
    const dirs = range(sides + 1, (k) => { const w = (k / sides) * TAU; return plus(s.map((v) => v * Math.cos(w)), t, Math.sin(w)) })
    const ns = profile.slice(1).map(([x, r], i) => { const dx = x - profile[i][0], dr = r - profile[i][1], l = Math.hypot(dx, dr) || 1; return [-dr / l, dx / l] })
    const soft = (i, own) => { const o = ns[i]; if (!o || o[0] * own[0] + o[1] * own[1] < 0.6) return own; const x = o[0] + own[0], y = o[1] + own[1], l = Math.hypot(x, y); return [x / l, y / l] }
    ns.forEach((own, i) => {
      const n0 = soft(i - 1, own), n1 = soft(i + 1, own), [x0, r0] = profile[i], [x1, r1] = profile[i + 1]
      for (let k = 0; k < sides; k++) {
        const v = [[x0, r0, n0, k], [x0, r0, n0, k + 1], [x1, r1, n1, k + 1], [x1, r1, n1, k]]
        for (const c of [r0 > 1e-6 ? [0, 1, 2] : null, r1 > 1e-6 ? [0, 2, 3] : null]) if (c) for (const e of c) {
          const [x, r, n, j] = v[e]
          this.corner(plus(plus(a, d, x), dirs[j % sides], r), plus(d.map((q) => q * n[0]), dirs[j % sides], n[1]), stuff, shade)
        }
      }
    })
  }

  /** A round rod. `ends`: 0 open, 1 closed at its start, 2 at its end, 3 at both. */
  rod(a, b, ra, rb, sides, stuff, shade = 1, ends = 3) {
    const l = Math.hypot(...minus(b, a)), p = [[0, ra], [l, rb]]
    if (ends & 1) p.unshift([0, 0])
    if (ends & 2) p.push([l, 0])
    this.lathe(a, b, p, sides, stuff, shade)
  }

  /** A hose along points. `r` may be a function of the place from 0 to 1. */
  tube(points, r, sides, stuff, shade = 1, closed = false) {
    const last = points.length - 1, wide = typeof r === 'function' ? r : () => r
    let s = null
    const ribs = points.map((p, i) => {
      const d = unit(minus(points[closed ? (i + 1) % (last + 1) : Math.min(i + 1, last)], points[closed ? (i + last) % (last + 1) : Math.max(i - 1, 0)]))
      s = s ? unit(plus(s, d, -dot(s, d))) : square(d)[0]
      const t = cross(d, s), k = wide(i / last)
      return range(sides, (j) => { const w = (j / sides) * TAU; return plus(plus(p, s, Math.cos(w) * k), t, Math.sin(w) * k) })
    })
    if (closed) ribs.push(ribs[0])
    else { ribs.unshift(range(sides, () => points[0])); ribs.push(range(sides, () => points[last])) }
    this.loft(ribs, stuff, { shade })
  }

  /** A strap along points, each with the direction it faces. */
  strap(points, outs, wide, thick, stuff, shade = 1) {
    const last = points.length - 1
    this.loft(points.map((p, i) => {
      const d = minus(points[Math.min(i + 1, last)], points[Math.max(i - 1, 0)]), o = unit(outs[i]), w = unit(cross(d, o)), up = plus(p, o, thick)
      return [plus(p, w, wide / 2), plus(up, w, wide * 0.44), plus(up, w, -wide * 0.44), plus(p, w, -wide / 2)]
    }), stuff, { shade, open: true, toward: (i) => outs[i] })
  }

  /** A flat piece of a convex body, turned so that it faces away from `middle`. */
  outward(corners, middle, stuff, shade = 1) {
    const n = cross(minus(corners[1], corners[0]), minus(corners[corners.length - 1], corners[0]))
    const c = corners.reduce((a, p) => plus(a, p, 1 / corners.length), [0, 0, 0])
    this.face(dot(n, minus(c, middle)) < 0 ? [...corners].reverse() : corners, stuff, shade)
  }

  /** A box whose edges are bevelled when it is seen from close by. `bend` moves its points. */
  slab(x0, y0, z0, x1, y1, z1, stuff, bevel = 0.01, { bend = (p) => p, shade = 1, edge = stuff === OLIVE ? EDGE : stuff } = {}) {
    if (x0 > x1) [x0, x1] = [x1, x0]
    if (y0 > y1) [y0, y1] = [y1, y0]
    if (z0 > z1) [z0, z1] = [z1, z0]
    if (this.detail < 2 || !bevel) return this.box(x0, y0, z0, x1, y1, z1, stuff, shade, bend)
    const lo = [x0, y0, z0], hi = [x1, y1, z1], k = Math.min(bevel, (x1 - x0) * 0.4, (y1 - y0) * 0.4, (z1 - z0) * 0.4)
    // Corner i has three points, one on each of its faces: pulled in along the two other axes.
    const point = (i, axis) => bend([0, 1, 2].map((a) => { const top = (i >> a) & 1; return top ? hi[a] - (a === axis ? 0 : k) : lo[a] + (a === axis ? 0 : k) }))
    const middle = range(8, (i) => point(i, 0)).reduce((a, p) => plus(a, p, 1 / 8), [0, 0, 0])
    for (const axis of [0, 1, 2]) {
      const u = 1 << ((axis + 1) % 3), v = 1 << ((axis + 2) % 3)
      for (const side of [0, 1 << axis]) this.outward([side, side | u, side | u | v, side | v].map((i) => point(i, axis)), middle, stuff, shade)
      const a = (axis + 1) % 3, b = (axis + 2) % 3
      for (const e of [0, u, v, u | v]) this.outward([point(e, a), point(e | (1 << axis), a), point(e | (1 << axis), b), point(e, b)], middle, edge, shade)
    }
    for (let i = 0; i < 8; i++) this.outward([point(i, 0), point(i, 1), point(i, 2)], middle, edge, shade)
  }

  /** A plate cut to an outline of [x, y] in the plane across z, from z0 to z1. The outline must be seen whole from its middle. */
  plate(outline, z0, z1, stuff, shade = 1, edge = stuff === OLIVE ? EDGE : stuff) {
    const c = outline.reduce((a, p) => [a[0] + p[0] / outline.length, a[1] + p[1] / outline.length], [0, 0]), m = [...c, (z0 + z1) / 2]
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length]
      this.outward([[...p, z0], [...q, z0], [...q, z1], [...p, z1]], [(p[0] + q[0]) / 2 - (q[1] - p[1]), (p[1] + q[1]) / 2 + (q[0] - p[0]), m[2]], edge, shade)
      for (const z of [z0, z1]) this.outward([[...c, z], [...p, z], [...q, z]], m, stuff, shade)
    })
  }

  /** A ball, or an egg. */
  ball(c, r, rows, sides, stuff, shade = 1) {
    const [a, b, d] = typeof r === 'number' ? [r, r, r] : r
    this.loft(range(rows + 1, (i) => { const v = (i / rows) * PI, k = i === 0 || i === rows ? 0 : Math.sin(v); return range(sides, (j) => [c[0] + Math.cos((j / sides) * TAU) * k * a, c[1] - Math.cos(v) * b, c[2] + Math.sin((j / sides) * TAU) * k * d]) }), stuff, { shade })
  }

  /** A stuffed bag: a box with round shoulders and creases. */
  bag(x0, y0, z0, x1, y1, z1, stuff, seed = 1, rough = 0.05, shade = 1) {
    if (this.detail < 2) return this.box(x0, y0, z0, x1, y1, z1, stuff, shade * 0.96)
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h = [Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2], sides = 12
    const crease = (i, j) => (lot(seed * 131 + i * 17 + (j % sides)) - 0.5) * rough
    this.loft([-1, -1, -0.88, -0.3, 0.45, 0.9, 1, 1].map((v, i, all) => {
      const k = i === 0 || i === all.length - 1 ? 0 : Math.pow(1 - Math.pow(Math.abs(v), 5) * 0.62, 0.8)
      return range(sides, (j) => { const a = (j / sides) * TAU, w = k * (1 + crease(i, j)); return [c[0] + blunt(Math.cos(a), 0.45) * h[0] * w, c[1] + v * h[1] * (1 + crease(i, 0) * 0.4), c[2] + blunt(Math.sin(a), 0.45) * h[2] * w] })
    }), stuff, { shade: (i, j) => shade * (1 + crease(i, j) * 3) })
  }

  /** Rivets or bolt heads: low cones on a surface that faces `n`. */
  rivets(points, n, r = 0.016, stuff = EDGE) {
    const d = unit(n), [s, t] = square(d)
    for (const p of points) {
      const rim = range(6, (k) => { const a = (k / 6) * TAU, e = plus(s.map((v) => v * Math.cos(a)), t, Math.sin(a)); return [plus(p, e, r), unit(plus(e, d, 0.7))] }), top = plus(p, d, r * 0.62)
      for (let k = 0; k < 6; k++) { const q = rim[(k + 1) % 6]; this.corner(...rim[k], stuff, 0.92); this.corner(...q, stuff, 0.92); this.corner(top, d, stuff, 1) }
    }
  }
}
/** Points along a line, both ends included. */
const line = (a, b, n) => range(n, (i) => between(a, b, n > 1 ? i / (n - 1) : 0.5))

// --- Soldiers ---
/** Trousers and blankets come from another roll than the coat: the fraction asks the paint for a second dye. */
const TROUSERS = CLOTH + 0.3, BLANKET = WOOL + 0.3
/** Below a coat's own cloth: sheepskin and other fur. */
const FUR = HAIR + 0.3

/** How a man is built. Joints stay where they are; flesh, cloth and what he wears lie further out or closer in. */
const BUILDS = {
  middling: { wide: 1, deep: 1, belly: 0, arm: 1, leg: 1 },
  slim: { wide: 0.92, deep: 0.92, belly: 0, arm: 0.88, leg: 0.9 },
  lean: { wide: 0.96, deep: 0.97, belly: 0, arm: 0.97, leg: 0.96 },
  strong: { wide: 1.06, deep: 1.05, belly: 0, arm: 1.08, leg: 1.03 },
  stout: { wide: 1.10, deep: 1.10, belly: 0.05, arm: 1.13, leg: 1.12 },
}
/** The one being built just now. */
let build = BUILDS.middling

/** The outline of the trunk: height, reach to the front and to the back, and to either side. */
const TRUNK = curve([[0.76, 0.172, 0.168, 0.212], [0.86, 0.160, 0.160, 0.202], [0.95, 0.146, 0.144, 0.184], [1.01, 0.132, 0.126, 0.168], [1.06, 0.146, 0.136, 0.176], [1.16, 0.152, 0.140, 0.186], [1.28, 0.150, 0.142, 0.196], [1.36, 0.136, 0.136, 0.198], [1.41, 0.116, 0.126, 0.190], [1.45, 0.092, 0.108, 0.160], [1.477, 0.076, 0.090, 0.102], [1.5, 0.066, 0.074, 0.074]])
/** A point on the trunk: angle from the front towards the right, height, and how far off the cloth. */
const onTrunk = (a, y, off = 0) => {
  const [f, k, s] = TRUNK(y), c = Math.cos(a), { wide, deep, belly } = build
  // The neck is much the same for all.
  const w = 1 + (wide - 1) * Math.min(Math.max((1.475 - y) / 0.06, 0), 1), d = 1 + (deep - 1) * Math.min(Math.max((1.475 - y) / 0.06, 0), 1), fat = belly ? belly * bell(y - 1.07, 0.16) : 0
  return [blunt(c, 0.86) * ((c > 0 ? f * d + fat : k * d) + off), y, blunt(Math.sin(a), 0.86) * (s * w + fat * 0.35 + off)]
}
const offTrunk = (a, y) => { const n = cross(minus(onTrunk(a, y + 0.012), onTrunk(a, y - 0.012)), minus(onTrunk(a + 0.05, y), onTrunk(a - 0.05, y))); return unit(n) }
/** How cloth creases, between about -1 and 1. */
const crease = (a, y, seed) => 0.5 * Math.sin(a * 3 + y * 34 + seed) + 0.35 * Math.sin(a * 5 - y * 51 + seed * 2.3) + 0.3 * Math.sin(a * 8 + y * 23 + seed * 1.7)

/** A sleeve, a trouser leg or a bare limb. `ribs` lists [place from 0 to 1, radius]; both ends are round, so that joints stay closed. */
function limb(b, p, q, ribs, sides, stuff, { deep = 0, seed = 1, start = true, end = true, shade = 1 } = {}) {
  const axis = minus(q, p), l = Math.hypot(...axis), d = unit(axis), [s, t] = square(d), rows = ribs.map(([k, r], i) => [k * l, r, (start && !i) || (end && i === ribs.length - 1) ? 0.1 : 1])
  const cap = (at, r, way) => (b.detail > 1 ? [[1, 0], [0.8, 0.6], [0.45, 0.89]] : [[0.85, 0], [0.55, 0.8]]).map(([h, w]) => [at + way * h * r, w * r, 0])
  if (start) rows.unshift(...cap(rows[0][0], rows[0][1], -1))
  if (end) rows.push(...cap(rows[rows.length - 1][0], rows[rows.length - 1][1], 1).reverse())
  const fold = (h, a, soft) => (deep ? soft * crease(a, h * 1.6, seed) : 0)
  b.loft(rows.map(([h, r, soft]) => range(sides, (j) => {
    const a = (j / sides) * TAU, w = r + fold(h, a, soft) * deep
    return plus(plus(plus(p, d, h), s, Math.cos(a) * w), t, Math.sin(a) * w)
  })), stuff, { shade: (i, j) => shade * (1 + 0.26 * fold(rows[i][0], (j / sides) * TAU, rows[i][2])) })
}
/** The same ribs for a thicker or a thinner limb. */
const girth = (ribs, k) => ribs.map(([at, r]) => [at, r * k])

/** A hand round a rod of radius `r`: `along` the rod, with the wrist on the side `wrist`. `way` says which way the fingers go round, `curl` how far. */
function hand(b, at, along, wrist, r, way, curl, arm, stuff = SKIN) {
  const A = unit(along), F = unit(plus(wrist, A, -dot(wrist, A))), G = cross(A, F), palm = plus(at, F, r + 0.016), fat = stuff === SKIN ? 1 : 1.12
  const round = (w, out, on) => plus(plus(plus(at, F, Math.cos(w) * out), G, Math.sin(w) * way * out), A, on)
  if (b.detail < 2) { b.ball(plus(at, F, r * 0.5), 0.046, 4, 6, stuff); return }
  // The back of the hand runs into the wrist.
  b.loft([[0, 0], [0.25, 0.034], [0.6, 0.042], [1, 0.036], [1.25, 0.027], [1.5, 0.026]].map(([k, w]) => { const c = between(plus(palm, F, -0.012), arm, k * 0.72); return range(6, (j) => { const a = (j / 6) * TAU; return plus(plus(c, A, Math.cos(a) * w * fat), G, Math.sin(a) * w * 0.62 * fat) }) }), stuff)
  for (let k = 0; k < 4; k++) {
    const on = (k - 1.5) * 0.0195, long = [3.0, 3.4, 3.3, 2.7][k]
    b.tube([-0.5, 0.5, 1.45, 2.3].map((w) => round(w * curl * long / 2.5, r + 0.0115, on)), (t) => (0.0105 - 0.002 * t) * fat, 5, stuff, 1 - 0.05 * (k % 2))
  }
  b.tube([[-0.2, 0.03], [-0.8, 0.045], [-1.5, 0.05], [-2.1, 0.046]].map(([w, on]) => round(w, r + 0.013, on * 0.9)), (t) => (0.0125 - 0.003 * t) * fat, 5, stuff)
}

/** One boot, its ankle over x = -0.02. */
function boot(b, z, side) {
  const fine = b.detail > 1, turn = (x) => z + side * 0.10 * Math.max(x, 0), m = b.n(10, 6)
  const ribs = (fine ? [[-0.098, 0.062, 0], [-0.098, 0.066, 0.022], [-0.088, 0.108, 0.036], [-0.045, 0.142, 0.041], [0.01, 0.138, 0.042], [0.05, 0.106, 0.044], [0.10, 0.074, 0.049], [0.145, 0.062, 0.046], [0.172, 0.05, 0.032], [0.18, 0.036, 0]] : [[-0.096, 0.07, 0], [-0.09, 0.105, 0.036], [0.0, 0.14, 0.042], [0.09, 0.076, 0.048], [0.165, 0.052, 0.034], [0.178, 0.036, 0]])
  b.loft(ribs.map(([x, h, w]) => range(m, (j) => { const a = (j / m) * TAU; return w ? [x, 0.022 + (h - 0.022) * (0.5 + 0.5 * blunt(Math.sin(a), 0.75)), turn(x) + blunt(Math.cos(a), 0.75) * w] : [x, 0.022 + (h - 0.022) * 0.5, turn(x)] })), LEATHER, { shade: (i) => (i < 3 ? 0.62 : 0.7) })
  // Sole and heel.
  if (!fine) { b.box(-0.1, 0, z - 0.044, 0.17, 0.026, z + 0.044, LEATHER, 0.6, ([x, y, w]) => [x, y, w + turn(x) - z]); return }
  const sole = [[-0.104, 0.024], [-0.075, 0.042], [0.02, 0.044], [0.085, 0.053], [0.14, 0.050], [0.178, 0.030], [0.188, 0]], rim = [...sole.map(([x, w]) => [x, turn(x) + w]), ...sole.slice(0, -1).reverse().map(([x, w]) => [x, turn(x) - w])]
  rim.forEach(([x, w], i) => { const [u, v] = rim[(i + 1) % rim.length]; b.outward([[x, 0.012, w], [u, 0.012, v], [u, 0.028, v], [x, 0.028, w]], [0.03, 0.02, z], LEATHER, 0.52); b.outward([[0.04, 0.012, z], [x, 0.012, w], [u, 0.012, v]], [0.04, 0.03, z], IRON, 0.6) })
  b.box(-0.102, 0, z - 0.036, -0.03, 0.013, z + 0.036, LEATHER, 0.5)
  for (let k = 0; k < 4; k++) { const x = 0.018 + k * 0.017, y = 0.134 - k * 0.015; b.box(x - 0.004, y - 0.006, turn(x) - 0.024, x + 0.004, y + 0.006, turn(x) + 0.024, LEATHER, 0.6) }
}

/** Below the knee: the trouser leg and what holds it: `puttees` wound upwards, tall `boots`, canvas `gaiters`, or nothing at all (`loose`). */
function shin(b, z, side, cut = 'puttees', stuff = CLOTH) {
  const fine = b.detail > 1, m = b.n(10, 6), k = build.leg
  if (cut === 'boots') {
    limb(b, [0, 0.478, z], [-0.002, 0.39, z], girth([[0, 0.066], [1, fine ? 0.064 : 0.058]], k), b.n(10, 7), stuff, { seed: 5 + side, end: false })
    limb(b, [-0.014, 0.085, z], [0, 0.445, z], girth(fine ? [[0, 0.050], [0.08, 0.050], [0.2, 0.053], [0.4, 0.063], [0.62, 0.070], [0.86, 0.072], [1, 0.075]] : [[0, 0.051], [0.2, 0.052], [0.6, 0.070], [1, 0.075]], k), b.n(10, 7), LEATHER, { deep: fine ? 0.004 : 0, seed: 8 + side, start: false, end: false, shade: 0.8 })
    if (fine) { b.lathe([0, 0.437, z], [0, 1, z], girth([[0, 0.0745], [0.002, 0.078], [0.013, 0.078], [0.013, 0.066]], k), 10, LEATHER, 0.65); b.strap([[0.005, 0.445, z + side * 0.074 * k], [0.005, 0.40, z + side * 0.074 * k]], [[0, 0, side], [0, 0, side]], 0.018, 0.004, LEATHER, 0.6) }
    return boot(b, z, side)
  }
  if (cut === 'gaiters') {
    // Trousers bagging over leggings that are laced on the outside.
    limb(b, [0, 0.478, z], [-0.006, 0.27, z], girth(fine ? [[0, 0.066], [0.25, 0.075], [0.5, 0.079], [0.75, 0.080], [0.93, 0.070], [1, 0.058]] : [[0, 0.066], [0.7, 0.080], [1, 0.071]], k), b.n(10, 7), stuff, { deep: fine ? 0.009 : 0, seed: 5 + side, end: false })
    limb(b, [-0.014, 0.075, z], [-0.006, 0.305, z], girth(fine ? [[0, 0.060], [0.12, 0.055], [0.35, 0.054], [0.7, 0.062], [1, 0.066]] : [[0, 0.060], [0.3, 0.054], [1, 0.058]], k), b.n(10, 7), WEBBING, { deep: fine ? 0.003 : 0, seed: 3 + side, start: false, end: false, shade: 0.92 })
    if (fine) for (let i = 0; i < 4; i++) { const y = 0.115 + i * 0.045, r = (0.056 + i * 0.0025) * k; b.strap([-0.5, 0, 0.5].map((u) => [-0.012 + Math.sin(u) * r, y, z + side * Math.cos(u) * r]), [-0.5, 0, 0.5].map((u) => [Math.sin(u), 0, side * Math.cos(u)]), 0.012, 0.004, LEATHER, 0.8) }
    return boot(b, z, side)
  }
  if (cut === 'loose') {
    limb(b, [0, 0.478, z], [-0.014, 0.105, z], girth(fine ? [[0, 0.066], [0.2, 0.069], [0.42, 0.066], [0.62, 0.066], [0.8, 0.068], [0.93, 0.074], [1, 0.069]] : [[0, 0.066], [0.5, 0.066], [1, 0.072]], k), b.n(10, 7), stuff, { deep: fine ? 0.010 : 0, seed: 5 + side, end: false })
    if (fine) b.lathe([-0.0145, 0.10, z], [-0.0145, 1, z], girth([[0.002, 0.050], [0, 0.071], [0.022, 0.072]], k), 10, stuff, 0.72)
    return boot(b, z, side)
  }
  limb(b, [0, 0.478, z], [-0.004, 0.33, z], girth(fine ? [[0, 0.066], [0.3, 0.074], [0.62, 0.073], [0.9, 0.062]] : [[0, 0.066], [0.8, 0.066]], k), b.n(10, 7), stuff, { deep: fine ? 0.007 : 0, seed: 5 + side, end: false })
  const wide = curve(girth([[0.08, 0.050], [0.16, 0.049], [0.26, 0.059], [0.37, 0.064]], k))
  if (!fine) b.lathe([-0.01, 0.1, z], [0, 0.38, z], girth([[0, 0.052], [0.09, 0.052], [0.2, 0.063], [0.28, 0.066], [0.28, 0.05]], k), 7, WEBBING, 0.78)
  else for (let i = 0; i < 6; i++) {
    // Each turn lies over the one below and leans a little, as a wound strip does.
    const y = 0.092 + i * 0.046, a = [-0.014 + y * 0.03, y - 0.004, z], lean = [0.05, 1, side * 0.05]
    b.lathe(a, plus(a, lean), [[0, wide(y)[0] + 0.0005], [0.051, wide(y + 0.046)[0] + 0.006], [0.051, wide(y + 0.046)[0] - 0.004]], 8, WEBBING, 0.66 + 0.12 * (i % 2))
  }
  boot(b, z, side)
}

/** Hip to knee, on a slant that is hardly seen. `breeches` stand out at the side; `patched` ones have been through a good deal. */
function thigh(b, z, side, stuff = CLOTH, cut = 'plain') {
  const fine = b.detail > 1, wide = cut === 'breeches'
  const ribs = wide ? (fine ? [[0, 0.098], [0.15, 0.106], [0.3, 0.113], [0.44, 0.113], [0.57, 0.103], [0.7, 0.087], [0.85, 0.076], [1, 0.073]] : [[0, 0.098], [0.35, 0.114], [0.7, 0.087], [1, 0.073]])
    : fine ? [[0, 0.098], [0.15, 0.100], [0.3, 0.096], [0.44, 0.090], [0.57, 0.085], [0.7, 0.080], [0.85, 0.076], [1, 0.073]] : [[0, 0.098], [0.3, 0.096], [0.7, 0.08], [1, 0.073]]
  limb(b, [0, 0.95, z * 0.93], [0.004, 0.48, z], girth(ribs, build.leg), b.n(11, 7), stuff, { deep: fine ? 0.008 : 0, seed: 2 + side * 1.3 })
  if (!fine || wide) return
  if (cut === 'patched') {
    // A square of other cloth over the knee.
    const r = 0.077 * build.leg
    b.loft([[0.505, -0.002], [0.51, 0.006], [0.60, 0.010], [0.605, 0]].map(([y, o]) => [-0.72, -0.64, 0, 0.64, 0.72].map((u, i) => [Math.cos(u) * (r + (i % 4 ? o : -0.002)), y, z + Math.sin(u) * (r + (i % 4 ? o : -0.002))])), WEBBING, { open: true, shade: 0.8, toward: [1, 0, 0] })
    return
  }
  // The seam of the trousers and a pocket for field dressings.
  const lie = (x, y, out) => [x, y, z + side * (out + 0.076 * build.leg + (y - 0.48) * 0.05)]
  if (side < 0) { b.at(0.03, 0, 0, 0, () => {
    b.loft([[0.66, 0], [0.665, 0.012], [0.77, 0.013], [0.775, 0]].map(([y, o]) => [lie(-0.05, y, -0.004), lie(-0.042, y, o - 0.004), lie(0.036, y, o - 0.004), lie(0.044, y, -0.006)]), stuff, { open: true, toward: [0, 0, side] }); b.loft([[0.745, 0], [0.75, 0.018], [0.785, 0.016], [0.79, 0]].map(([y, o]) => [lie(-0.054, y, -0.004), lie(-0.046, y, o - 0.004), lie(0.04, y, o - 0.004), lie(0.048, y, -0.006)]), stuff, { open: true, shade: 0.93, toward: [0, 0, side] }) }) }
}

/** One half of a greatcoat's skirt. It hangs on the thigh and swings with it, so that no knee comes through.
 *  A `long` one ends below the knee; at the back it is shorter, where the shin comes up when he kneels, and in front its corners are cut away. */
function tail(b, side, long = false, stuff = WOOL) {
  const m = b.detail ? b.n(15, 7) : 5, fine = b.detail > 1, ts = fine ? [0, 0.24, 0.49, 0.74, 0.993, 1] : b.detail ? [0, 0.5, 1] : [0, 1], at = (j) => -0.10 + (j / (m - 1)) * (PI + 0.16)
  const hem = (a) => (long ? 0.425 + 0.115 * bell(a - PI, 0.95) + 0.085 * bell(a, 0.42) : 0.563)
  b.loft(ts.map((t, i) => range(m, (j) => {
    const a = side * at(j), top = fine ? 0.965 : 0.95, y = top + (hem(at(j)) - top) * t, low = (0.965 - y) / 0.4, w = 0.012 * low * Math.sin(a * 9 + side) * (fine ? 1 : 0) - (fine && i === ts.length - 1 ? 0.012 : 0)
    return [Math.cos(a) * (0.162 * build.deep + 0.048 * low + w), y + (fine ? 0.004 * Math.sin(a * 5) * low : 0), Math.sin(a) * (0.205 * build.wide + 0.034 * low + w)]
  })), stuff, { open: true, toward: (i, j) => [Math.cos(at(j)), 0, side * Math.sin(at(j))], shade: (i, j) => 1 + 0.12 * Math.sin(side * at(j) * 9 + side) * Math.min(i / 4, 1) * (fine ? 1 : 0) })
}

/** A flap or a pocket on the chest or the skirt, round an angle, between two heights. */
function pocket(b, a, half, y0, y1, thick, stuff, shade = 1) {
  const us = [-half, -half * 0.88, half * 0.88, half], vs = [y0, y0 + 0.007, y1 - 0.007, y1]
  b.loft(vs.map((y, i) => us.map((u, j) => onTrunk(a + u, y, i === 0 || i === 3 || j === 0 || j === 3 ? -0.003 : thick))), stuff, { open: true, shade, toward: offTrunk(a, (y0 + y1) / 2) })
}
const button = (b, a, y, off, r = 0.0085, stuff = BRASS) => b.rivets([onTrunk(a, y, off)], offTrunk(a, y), r, stuff)
/** A strap over the trunk through [angle, height] pairs. */
function webbing(b, way, wide, off, stuff = WEBBING, thick = 0.004) {
  b.strap(way.map(([a, y]) => onTrunk(a, y, off)), way.map(([a, y]) => offTrunk(a, y)), wide, thick, stuff)
}

/** What covers the trunk from the hem to the neck, with collar and shoulder straps: a tunic, or by its `cut`
 *  a long `coat` with two rows of buttons, a `shirt` tucked into the trousers, a `quilt`ed jacket or a plain `jerkin`. */
function trunk(b, stuff, seated = false, cut = stuff === WOOL ? 'short' : stuff === LEATHER ? 'jerkin' : 'tunic') {
  const fine = b.detail > 1, m = b.n(24, 11), shirt = cut === 'shirt', quilt = cut === 'quilt', coat = cut === 'coat'
  const ys = shirt ? (fine ? [1.0, 1.02, 1.045, 1.09, 1.15, 1.21, 1.27, 1.33, 1.385, 1.425, 1.455, 1.485] : [1.0, 1.08, 1.22, 1.36, 1.43, 1.48])
    : fine && seated ? [0.86, 0.862, 0.91, 0.975, 1.01, 1.045, 1.10, 1.17, 1.25, 1.33, 1.385, 1.425, 1.455, 1.495] : fine ? [0.80, 0.785, 0.83, 0.88, 0.93, 0.975, 1.01, 1.045, 1.09, 1.15, 1.21, 1.27, 1.33, 1.385, 1.425, 1.455, 1.495] : [0.785, 0.96, 1.01, 1.08, 1.22, 1.36, 1.43, 1.49]
  const slack = curve([[0.78, 1], [0.95, 0.6], [1.01, 0.12], [1.08, 1], [1.2, 0.8], [1.36, 0.45], [1.5, 0.05]])
  // Pleats below the belt, creases above it. A quilted jacket is stitched in upright ribs.
  const fold = (i, j) => { const a = (j / m) * TAU, y = ys[i], k = slack(y)[0]; return !fine ? 0 : quilt ? (y > 1.44 ? 0 : (j % 2 ? -0.75 : 0.45) + 0.25 * crease(a, y, 7) * k) : k * (y < 1.0 ? 0.8 * Math.sin(a * 9 + 1) + 0.3 * crease(a, y * 0.6, 3) : (shirt ? 1.25 : 1) * crease(a, y, 7)) }
  const hem = seated ? 0.86 : cut === 'short' || coat ? 0.89 : 0, thick = quilt ? 0.012 : 0
  b.loft(ys.map((y, i) => range(m, (j) => onTrunk((j / m) * TAU, Math.max(y, hem), fold(i, j) * 0.013 + thick * Math.min((1.5 - y) * 12, 1) - (fine && i === 0 && !shirt ? 0.02 : 0)))), stuff, { shade: (i, j) => (fine && i === 0 && !shirt ? 0.6 : 1 + 0.32 * fold(i, j)) })
  if (shirt) {
    // The seat of the trousers below the belt.
    const { wide, deep } = build, low = [[0.842, 0.042, 0.055, 0.09], [0.851, 0.060, 0.088, 0.148], [0.878, 0.080, 0.112, 0.184], [0.925, 0.106, 0.134, 0.187], [0.975, 0.126, 0.134, 0.176]]
    const rows = (fine ? low : [low[0], low[2], low[3]]).map(([y, f, k, s]) => range(m, (j) => { const a = (j / m) * TAU, c = Math.cos(a), w = fine ? 0.006 * crease(a, y * 0.7, 4) : 0; return [blunt(c, 0.86) * ((c > 0 ? f : k) * deep + w), y, blunt(Math.sin(a), 0.86) * (s * wide + w)] }))
    b.loft([...rows, range(m, (j) => onTrunk((j / m) * TAU, 1.015, 0.002))], TROUSERS, { shade: (i, j) => (i < (fine ? 2 : 1) ? 0.9 : 1 + (fine ? 0.2 * crease((j / m) * TAU, i * 0.2, 4) : 0)) })
  }
  // The stand and fall of the collar, open at the throat; a coat's stands up to the ears.
  const cm = b.n(16, 8), gap = shirt ? 0.55 : 0.28, collar = coat ? (fine ? [[1.464, 0.084, 0.096], [1.50, 0.077, 0.086], [1.545, 0.084, 0.094], [1.552, 0.090, 0.100], [1.535, 0.096, 0.106], [1.478, 0.112, 0.124], [1.472, 0.106, 0.118]] : [[1.47, 0.078, 0.088], [1.548, 0.086, 0.096], [1.475, 0.110, 0.122]])
    : fine ? [[1.468, 0.080, 0.092], [1.50, 0.071, 0.080], [1.527, 0.069, 0.076], [1.531, 0.074, 0.081], [1.512, 0.084, 0.093], [1.480, 0.098, 0.108], [1.476, 0.094, 0.104]] : [[1.50, 0.060, 0.064], [1.518, 0.067, 0.073], [1.478, 0.098, 0.110]]
  b.loft(collar.map(([y, x, z], i) => range(cm, (j) => { const a = gap + (j / (cm - 1)) * (TAU - gap * 2), front = Math.min(a, TAU - a) - gap, droop = (i > 3 ? 0.016 * bell(front, 0.4) : 0) + (shirt || coat ? 0.014 * bell(front, 0.7) : 0); return [Math.cos(a) * x - 0.004, y - droop, Math.sin(a) * z] })), quilt ? FUR : stuff, { open: true, shade: 0.95, toward: (i, j) => { const a = gap + (j / (cm - 1)) * (TAU - gap * 2); return i > collar.length / 2 ? [Math.cos(a), 0.3, Math.sin(a)] : [-Math.cos(a), 0.3, -Math.sin(a)] } })
  b.lathe([-0.004, 1.44, 0], [0.004, 1.52, 0], [[0, 0.062], [0.085, 0.055]], b.n(10, 6), SKIN, 0.82)
  if (shirt) b.loft((fine ? [[1.395, 0.02], [1.43, 0.13], [1.46, 0.24], [1.482, 0.34]] : [[1.40, 0.03], [1.475, 0.32]]).map(([y, w]) => [-1, 0, 1].map((u) => onTrunk(u * w * 1.5, y, 0.004))), SKIN, { open: true, shade: 0.92, toward: [1, 0.4, 0] })
  if (!fine) return
  if (coat) {
    for (const y of [1.09, 1.19, 1.29, 1.385]) for (const a of [-0.42, 0.42]) button(b, a * (y > 1.35 ? 1.25 : 1), y, 0.004, 0.0105)
    // The front that lies over, and the flaps of the side pockets.
    b.strap(range(7, (i) => onTrunk(0.62, 1.03 + i * 0.062, -0.001)), range(7, (i) => offTrunk(0.62, 1.03 + i * 0.062)), 0.02, 0.006, stuff, 0.85)
    for (const s of [-1, 1]) { webbing(b, [[s * 1.52, 1.475], [s * 1.56, 1.45], [s * 1.57, 1.415]], 0.046, 0.003, stuff, 0.006); pocket(b, s * 1.05, 0.26, 0.918, 0.966, 0.012, stuff, 0.92) }
    webbing(b, [[PI - 0.5, 1.055], [PI, 1.05], [PI + 0.5, 1.055]], 0.04, 0.004, stuff, 0.005)
    return
  }
  // The front edge with its buttons, pockets with flaps, shoulder straps.
  const top = shirt ? 1.40 : 1.44, count = shirt ? 7 : 8, step = (top - 1.03) / (count - 1)
  b.strap(range(count, (i) => onTrunk(0.05, 1.03 + i * step, thick - 0.001)), range(count, (i) => offTrunk(0.05, 1.03 + i * step)), shirt ? 0.034 : 0.046, 0.005, stuff)
  for (const y of shirt ? [1.09, 1.17, 1.25, 1.33] : [1.09, 1.18, 1.27, 1.36, 1.43]) button(b, 0.05, y, thick + 0.004, shirt ? 0.006 : 0.0085, shirt ? STOCK : BRASS)
  if (quilt || shirt) return
  for (const s of [-1, 1]) {
    pocket(b, s * 0.58, 0.27, 1.2, 1.315, 0.008, stuff); pocket(b, s * 0.58, 0.29, 1.285, 1.33, 0.013, stuff, 0.94); button(b, s * 0.58, 1.297, 0.013)
    if (!seated && cut === 'tunic' || cut === 'jerkin' && !seated) { pocket(b, s * 0.72, 0.28, 0.815, 0.93, 0.010, stuff); pocket(b, s * 0.72, 0.30, 0.905, 0.95, 0.015, stuff, 0.94) }
    webbing(b, [[s * 1.52, 1.475], [s * 1.56, 1.45], [s * 1.57, 1.415]], 0.042, 0.003, stuff, 0.005)
  }
  if (!seated) webbing(b, [[PI, 0.79], [PI, 0.86], [PI, 0.95]], 0.012, 0.003, stuff, 0.003)
}

/** A leather or webbing belt with its buckle. */
function belt(b, stuff, off = 0) {
  const fine = b.detail > 1, m = b.n(20, 10), ribs = fine ? [[0.980, 0.004], [0.982, 0.011], [1.034, 0.011], [1.036, 0.004]] : [[0.98, 0.010], [1.036, 0.010]]
  b.loft(ribs.map(([y, o]) => range(m, (j) => onTrunk((j / m) * TAU, y, o + off))), stuff)
  if (fine) { const x = onTrunk(0, 1.008, 0.01 + off)[0]; b.slab(x, 0.981, -0.026, x + 0.007, 1.035, 0.026, BRASS, 0.003); b.slab(x + 0.004, 0.99, -0.004, x + 0.011, 1.026, 0.004, BRASS, 0) }
}

/** A rain cape over the shoulders. It is open in front, so that the arms are free, and reaches down to the seat. */
function cape(b, stuff) {
  const fine = b.detail > 1, m = b.n(19, 10), { wide } = build
  // Height, reach to the back and to the side, and the angle at which its front edge lies.
  const rows = fine ? [[1.548, 0.092, 0.096, 0.5], [1.522, 0.086, 0.092, 0.46], [1.506, 0.104, 0.130, 0.52], [1.497, 0.124, 0.186, 0.66], [1.480, 0.142, 0.242, 0.86], [1.445, 0.158, 0.282, 1.0], [1.36, 0.170, 0.300, 1.12], [1.24, 0.180, 0.310, 1.2], [1.10, 0.194, 0.318, 1.26], [0.96, 0.210, 0.322, 1.34], [0.845, 0.224, 0.322, 1.44], [0.842, 0.216, 0.314, 1.44]]
    : [[1.545, 0.092, 0.096, 0.5], [1.505, 0.104, 0.130, 0.52], [1.475, 0.142, 0.246, 0.86], [1.36, 0.170, 0.300, 1.12], [1.10, 0.194, 0.318, 1.26], [0.845, 0.224, 0.322, 1.44]]
  const at = (r, j) => r[3] + (j / (m - 1)) * (TAU - r[3] * 2), fall = (y) => Math.min(Math.max((1.46 - y) / 0.4, 0), 1)
  b.loft(rows.map((r) => range(m, (j) => {
    const a = at(r, j), [y, k, s] = r, w = fine ? fall(y) * (0.013 * Math.sin(a * 11 + 0.8) + 0.007 * Math.sin(a * 5 + y * 9)) - (j % (m - 1) ? 0 : 0.022 * fall(y)) : 0, side = Math.abs(Math.sin(a))
    return [Math.cos(a) * (k * (1 + (build.deep - 1) * 0.6) + w), y + (0.05 * side * side + (fine ? 0.008 * Math.sin(a * 6 + 1) : 0)) * fall(y), Math.sin(a) * (s * (1 + (wide - 1) * 0.35) + w)]
  })), stuff, { open: true, toward: (i, j) => { const a = at(rows[i], j); return [Math.cos(a), 0.4, Math.sin(a)] }, shade: (i, j) => (i < 2 ? 0.85 : 1) * (1 + (fine ? 0.2 * fall(rows[i][0]) * Math.sin(at(rows[i], j) * 11 + 0.8) : 0)) })
  // Tied at the throat.
  if (fine) { b.strap([[0.074, 1.512, -0.052], [0.092, 1.502, -0.02], [0.093, 1.500, 0.02], [0.074, 1.512, 0.052]], [[1, 0.3, -0.5], [1, 0.3, 0], [1, 0.3, 0], [1, 0.3, 0.5]], 0.013, 0.004, LEATHER); b.rivets([[0.0975, 1.501, 0]], [1, 0.3, 0], 0.011, BRASS) }
}

/** A knitted scarf, twice round the neck, one end down the chest. */
function scarf(b, stuff) {
  const m = b.n(12, 7)
  b.tube(range(m, (i) => { const a = (i / m) * TAU; return [Math.cos(a) * 0.082 + 0.004, 1.502 - 0.014 * Math.cos(a), Math.sin(a) * 0.090] }), b.detail > 1 ? 0.027 : 0.029, b.n(7, 4), stuff, 0.95, true)
  if (b.detail < 2) return
  b.tube(range(m, (i) => { const a = (i / m) * TAU; return [Math.cos(a) * 0.088 + 0.004, 1.476 - 0.018 * Math.cos(a), Math.sin(a) * 0.100] }), 0.024, 6, stuff, 0.82, true)
  b.strap([onTrunk(-0.12, 1.47, 0.03), onTrunk(-0.2, 1.42, 0.022), onTrunk(-0.24, 1.35, 0.012), onTrunk(-0.26, 1.27, 0.010)], range(4, () => [1, 0.2, -0.2]), 0.066, 0.008, stuff, 0.9)
}

// --- Heads ---
/** Slices of a head from the throat to the crown: height, reach to the front, the back and the sides. */
const HEAD = curve([[1.45, 0.056, 0.058, 0.056], [1.497, 0.054, 0.056, 0.053], [1.508, 0.078, 0.052, 0.050], [1.524, 0.093, 0.054, 0.055], [1.545, 0.090, 0.066, 0.062], [1.557, 0.093, 0.072, 0.065], [1.575, 0.091, 0.080, 0.069], [1.60, 0.091, 0.089, 0.0725], [1.628, 0.090, 0.094, 0.0745], [1.648, 0.096, 0.096, 0.076], [1.67, 0.094, 0.097, 0.077], [1.71, 0.082, 0.090, 0.070]])
const NOSE = curve([[1.55, 0], [1.571, 0], [1.580, 0.014], [1.589, 0.027], [1.60, 0.023], [1.62, 0.013], [1.64, 0.006], [1.66, 0]])
/** The middle of a head, and the height at which hats begin. */
const CX = 0.012, BRIM = 1.662
/** A point on the skull or `off` it, from the front (0) towards the right; above the brow it closes to a dome that ends at `top`. */
function onSkull(a, y, off = 0, top = 1.758) {
  const [f, k, s] = HEAD(Math.min(y, BRIM)), q = y > BRIM ? Math.sqrt(Math.max(1 - ((y - BRIM) / (top - BRIM)) ** 2, 0)) : 1, c = Math.cos(a)
  return [CX + blunt(c, 0.9) * ((c > 0 ? f : k) + off) * q, y, blunt(Math.sin(a), 0.95) * (s + off) * q]
}
/** Hair or a close cap: from a rim whose height depends on the angle up to the crown. `off(t, a)` says how thick it is, t from the rim (0) to the crown (1). */
function shell(b, rim, top, off, rows, sides, stuff, shade = 1) {
  b.loft(range(rows + 1, (i) => { const t = i / rows; return range(sides, (j) => { const a = (j / sides) * TAU, low = rim(a > PI ? TAU - a : a); return onSkull(a, i === rows ? top : low + (top - low) * Math.sin((t * PI) / 2), off(t, a), top) }) }), stuff, { shade })
}
/** How heads differ: width of face and jaw, length of nose, chin. */
const FACES = [{ wide: 1, jaw: 0, nose: 1, chin: 0 }, { wide: 0.95, jaw: -0.06, nose: 1.25, chin: 0.004 }, { wide: 0.96, jaw: -0.03, nose: 0.85, chin: -0.003 }, { wide: 1.06, jaw: 0.12, nose: 1.1, chin: 0 }, { wide: 1.02, jaw: 0.06, nose: 1, chin: 0.005 }]

/** Paint and shape of each hat, from the skull outwards. `ring(r, y)` in the bowls: a circle at that height over the brim. */
const HATS = {
  /** A shallow steel bowl with a wide rim, like a soup plate turned over, set a little over the brow. `kind`: 0 bare, 1 with a cloth cover, 2 with net and rags, 3 with goggles. */
  bowl(b, kind) {
    const fine = b.detail > 1, paint = kind === 1 ? WEBBING : HELMET, h = b.n(18, 9), tilt = (x) => (x - CX) * -0.05
    const bowl = (r, y, i = 0) => range(h, (j) => { const a = (j / h) * TAU, x = CX - 0.004 + Math.cos(a) * r * 1.02, w = kind === 1 && fine && i ? 0.0035 * Math.sin(a * 7 + i * 2) : 0; return [x + Math.cos(a) * w, BRIM + y + tilt(x) - (r > 0.13 ? 0.006 * Math.cos(a * 2) : 0) + w * 0.5, Math.sin(a) * (r * 0.95 + w)] })
    const outer = fine ? [[0.1535, 0.0], [0.1525, 0.004], [0.139, 0.0095], [0.1265, 0.021], [0.1205, 0.036], [0.1165, 0.055], [0.108, 0.078], [0.092, 0.099], [0.068, 0.113], [0.035, 0.1205], [0, 0.122]] : [[0.1535, 0], [0.126, 0.02], [0.115, 0.06], [0.08, 0.107], [0, 0.122]]
    b.loft(outer.map(([r, y], i) => bowl(r, y, i)), paint, { shade: kind === 1 ? 0.84 : 1 })
    b.loft([[0.1535, 0], [0.1525, -0.004], [0.136, 0.004], [0.112, 0.018]].slice(fine ? 0 : 2).map(([r, y]) => bowl(r, y)), paint, { shade: 0.55, toward: [0, -1, 0] })
    if (!fine) return
    lining(b)
    if (kind === 1) b.loft([[0.1255, 0.0245], [0.1275, 0.027], [0.1215, 0.043], [0.1185, 0.041]].map(([r, y]) => bowl(r, y)), WEBBING, { shade: 0.65 })
    if (kind === 2) net(b, (w) => [0.150 * w, 0.126 - 0.115 * Math.pow(w, 2.6)], 0.95)
    if (kind === 3) goggles(b, bowl, 0.1225, 0.112)
  },
  /** A lighter helmet with a small peak before and behind and a comb over the top. */
  comb(b) {
    const fine = b.detail > 1, h = b.n(18, 9), ring = (r, y) => range(h, (j) => { const a = (j / h) * TAU, c = Math.cos(a), rim = Math.max(r - 0.118, 0) / 0.03, x = CX - 0.002 + c * r * (1.02 + 0.09 * rim * Math.abs(c)); return [x, BRIM + y - 0.013 * rim * Math.abs(c) - (x - CX) * 0.04, Math.sin(a) * r * (0.93 - 0.07 * rim)] })
    b.loft((fine ? [[0.1475, -0.001], [0.1465, 0.003], [0.132, 0.007], [0.120, 0.014], [0.1175, 0.018], [0.1165, 0.042], [0.110, 0.072], [0.094, 0.097], [0.068, 0.114], [0.035, 0.123], [0, 0.125]] : [[0.147, 0], [0.119, 0.014], [0.115, 0.05], [0.082, 0.107], [0, 0.125]]).map(([r, y]) => ring(r, y)), HELMET)
    b.loft([[0.1475, -0.001], [0.130, 0.003], [0.112, 0.018]].slice(fine ? 0 : 1).map(([r, y]) => ring(r, y)), HELMET, { shade: 0.55, toward: [0, -1, 0] })
    // The comb.
    const us = fine ? [-1, -0.92, -0.6, -0.2, 0.2, 0.6, 0.92, 1] : [-1, -0.5, 0.5, 1]
    b.loft(us.map((u) => { const x = u * 0.105, y = 0.124 * Math.sqrt(Math.max(1 - (x / 0.1215) ** 2, 0)), up = Math.abs(u) > 0.95 ? 0.002 : 0.017, w = 0.010; return [[-w, -0.006], [-w * 0.7, up * 0.8], [0, up], [w * 0.7, up * 0.8], [w, -0.006]].filter((_, i) => fine || i % 2 === 0).map(([z, d]) => { const l = Math.hypot(x, y) || 1; return [CX - 0.002 + x * (1 + d / l), BRIM + y * (1 + d / l) - x * 0.04, z] }) }), HELMET, { open: true, shade: 0.94, toward: (i) => [us[i], 1, 0] })
    if (fine) { lining(b); b.loft([[0.1185, 0.016], [0.1205, 0.018], [0.1195, 0.030], [0.1165, 0.031]].map(([r, y]) => ring(r, y)), HELMET, { shade: 0.8 }) }
  },
  /** A deep, round helmet that comes down over the ears. `kind`: 0 with a strap round it and a packet of dressings, 1 with net and rags, 2 plain. */
  pot(b, kind) {
    const fine = b.detail > 1, h = b.n(18, 9)
    const ring = (r, y) => range(h, (j) => { const a = (j / h) * TAU, c = Math.cos(a), low = Math.min(Math.max((0.02 - y) / 0.04, 0), 1), x = CX - 0.004 + c * (r * 1.05 + (c > 0.3 ? 0.013 * low * (c - 0.3) : 0)); return [x, BRIM + y + low * (0.022 * Math.max(c, 0) - 0.003 * Math.cos(a * 2)) - (x - CX) * 0.05, Math.sin(a) * r * 0.945] })
    b.loft((fine ? [[0.1275, -0.022], [0.1265, -0.017], [0.1215, -0.008], [0.1195, 0.018], [0.1175, 0.048], [0.110, 0.079], [0.092, 0.106], [0.064, 0.123], [0.032, 0.131], [0, 0.133]] : [[0.127, -0.021], [0.1195, -0.002], [0.1165, 0.05], [0.084, 0.112], [0, 0.133]]).map(([r, y]) => ring(r, y)), HELMET)
    b.loft([[0.1275, -0.022], [0.120, -0.018], [0.112, 0.012]].slice(fine ? 0 : 1).map(([r, y]) => ring(r, y)), HELMET, { shade: 0.5, toward: [0, -1, 0] })
    if (!fine) return
    lining(b)
    if (kind === 1) net(b, curve([[0, 0, 0.137], [0.25, 0.042, 0.133], [0.5, 0.080, 0.119], [0.7, 0.106, 0.094], [0.85, 0.121, 0.054], [1, 0.1265, 0.004]]), 0.95, 1.05)
    if (kind === 0) {
      b.loft([[0.1205, 0.010], [0.1225, 0.011], [0.121, 0.030], [0.1185, 0.031]].map(([r, y]) => ring(r, y)), WEBBING, { shade: 0.7 })
      b.at(CX - 0.01, BRIM + 0.024, 0.114, PI / 2, () => b.slab(0, -0.022, -0.035, 0.020, 0.022, 0.035, SHIRT, 0.007, { shade: 0.85 }))
    }
  },
  /** The stiff cap of those who lead: a band, a wide crown and a leather peak. `kind` 1 has goggles pushed up on it. */
  peaked(b, kind) {
    const fine = b.detail > 1, h = b.n(18, 9), ring = (y, off, tip = 0) => range(h, (j) => { const a = (j / h) * TAU, [x, , z] = onSkull(a, BRIM, off); return [x, y + tip * (Math.cos(a) + 0.15), z] })
    b.loft((fine ? [[1.655, 0.004], [1.656, 0.0075], [1.700, 0.0085], [1.703, 0.013], [1.722, 0.031, 0.008], [1.737, 0.041, 0.013], [1.744, 0.040, 0.014], [1.750, 0.030, 0.013], [1.750, 0, 0.011], [1.747, -0.05, 0.005], [1.746, -0.0955, 0]] : [[1.656, 0.0075], [1.702, 0.009], [1.737, 0.041, 0.013], [1.750, 0.028, 0.013], [1.747, -0.09, 0]]).map(([y, o, t]) => ring(y, o, t)), CLOTH, { shade: (i) => (i < (fine ? 3 : 1) ? 0.78 : 1) })
    visor(b, 1.668, 0.048, 0.013, 1.05, LEATHER)
    if (!fine) return
    // The strap over the peak, with its two buttons.
    const way = range(7, (i) => { const [x, , z] = onSkull(-1.15 + i * 0.383, BRIM, 0.0085); return [x, 1.668, z] })
    b.strap(way, way.map(([x, , z]) => [x - CX, 0.2, z]), 0.011, 0.004, LEATHER, 0.8)
    for (const s of [0, 6]) b.rivets([plus(way[s], unit([way[s][0] - CX, 0, way[s][2]]), 0.004)], [way[s][0] - CX, 0, way[s][2]], 0.009, BRASS)
    if (kind === 1) goggles(b, (r, y) => range(h, (j) => { const [x, , z] = onSkull((j / h) * TAU, BRIM, r - 0.108); return [x, BRIM + y - 0.008, z] }), 0.1175, 0.119)
  },
  /** A soft cap with a cloth peak, sat upon and slept in. */
  soft(b) {
    const fine = b.detail > 1, h = b.n(16, 9)
    b.loft((fine ? [[1.655, 0.002], [1.654, 0.007], [1.690, 0.011], [1.712, 0.017], [1.730, 0.017], [1.744, 0.002], [1.752, -0.034], [1.754, -0.0955]] : [[1.655, 0.007], [1.712, 0.017], [1.744, 0.002], [1.754, -0.09]]).map(([y, off], i) => range(h, (j) => { const a = (j / h) * TAU, [x, , z] = onSkull(a, BRIM, off + (fine && i > 2 && i < 6 ? 0.006 * Math.sin(a * 4 + i) : 0)); return [x, y + (i > (fine ? 2 : 0) ? 0.007 * Math.cos(a) - 0.005 * Math.sin(a) : 0), z] })), CLOTH, { shade: (i, j) => (fine ? 1 + 0.1 * Math.sin(j * 2.1 + i * 1.7) : 1) })
    visor(b, 1.670, 0.044, 0.010, 0.95, CLOTH)
    if (fine) { const way = range(6, (i) => { const [x, , z] = onSkull(-1 + i * 0.4, BRIM, 0.011); return [x, 1.680, z] }); b.strap(way, way.map(([x, , z]) => [x - CX, 0, z]), 0.020, 0.003, CLOTH, 0.82); b.rivets([[way[2][0] + 0.007, 1.680, 0]], [1, 0, 0], 0.007, STOCK) }
  },
  /** A folding cap, shaped like a boat and worn on one side. */
  boat(b) {
    const fine = b.detail > 1, h = b.n(16, 10), ring = (y, long, wide, over) => range(h, (j) => { const a = (j / h) * TAU, c = Math.cos(a); return [CX - 0.002 + blunt(c, 0.9) * long, y + 0.012 * c + (long < 0.1035 ? 0.007 * c * c : 0) - 0.10 * (Math.sin(a) * wide + over), Math.sin(a) * wide + over] })
    b.loft((fine ? [[1.672, 0.101, 0.079, 0], [1.672, 0.104, 0.082, 0], [1.70, 0.106, 0.082, 0.004], [1.73, 0.104, 0.062, 0.012], [1.752, 0.100, 0.030, 0.019], [1.760, 0.096, 0.012, 0.022], [1.748, 0.080, 0.0015, 0.022]] : [[1.672, 0.104, 0.082, 0], [1.715, 0.105, 0.075, 0.008], [1.758, 0.097, 0.012, 0.022], [1.750, 0.08, 0, 0.022]]).map((r) => ring(...r)), CLOTH)
    if (!fine) return
    // The fold that can be let down over the ears, buttoned in front.
    b.loft([[1.668, 0.107, 0.085, 0], [1.669, 0.110, 0.088, 0], [1.712, 0.110, 0.083, 0.006], [1.713, 0.105, 0.077, 0.006]].map((r) => ring(...r).map(([x, y, z]) => [x, y - (r[0] > 1.7 ? 0.018 * bell(z, 0.03) * (x > 0 ? 1 : 0.4) : 0), z])), CLOTH, { shade: (i) => (i > 2 ? 0.6 : 0.9) })
    b.rivets([[0.1225, 1.692, -0.010], [0.1225, 1.692, 0.012]], [1, 0, 0], 0.006, BRASS)
  },
  /** A knitted cap with a rolled edge. */
  knit(b) {
    const fine = b.detail > 1, h = b.n(20, 9), rim = (a) => 1.664 - 0.052 * (1 - Math.cos(a)) * 0.5, rib = (i, j) => (fine ? (j % 2 ? 0.8 : 1.08) : 0.95)
    shell(b, rim, 1.774, (t) => 0.010 + 0.004 * Math.sin(t * PI), fine ? 6 : 3, h, BLANKET, rib)
    b.loft((fine ? [[-0.004, 0.004], [-0.008, 0.013], [0.004, 0.021], [0.022, 0.019], [0.030, 0.010]] : [[-0.006, 0.008], [0.008, 0.021], [0.028, 0.011]]).map(([up, off]) => range(h, (j) => { const a = (j / h) * TAU, [x, , z] = onSkull(a, BRIM, off - 0.001); return [x, rim(a > PI ? TAU - a : a) + up, z] })), BLANKET, { shade: rib })
  },
  /** A winter cap with fur flaps, let down over the ears. */
  flaps(b) {
    const fine = b.detail > 1, h = b.n(18, 9), low = curve([[0, 1.668], [0.75, 1.664], [1.15, 1.575], [1.6, 1.552], [2.1, 1.565], [2.6, 1.60], [PI, 1.605]]), hem = (a) => low(a > PI ? TAU - a : a)[0], high = (a) => 1.722 - 0.010 * (1 - Math.cos(a)), rough = (i, j) => (fine ? 0.004 * (lot(i * 31 + (j % h) * 7) - 0.5) : 0)
    shell(b, () => 1.69, 1.778, () => 0.013, fine ? 5 : 2, h, CLOTH)
    b.loft((fine ? [[0, 0.002], [0, 0.014], [0.12, 0.025], [0.5, 0.026], [0.85, 0.026], [1, 0.018], [1, 0.006]] : [[0, 0.006], [0.1, 0.025], [0.9, 0.026], [1, 0.012]]).map(([t, off], i) => range(h, (j) => { const a = (j / h) * TAU, y = hem(a) + (high(a) - hem(a)) * t, [x, , z] = onSkull(a, Math.min(y, BRIM), off + rough(i, j)); return [x, y + rough(i + 9, j), z] })), FUR, { shade: (i, j) => (i ? 1 : 0.6) * (1 + 40 * rough(i + 3, j)) })
  },
  /** Nothing but hair. */
  none(b, kind) {
    const fine = b.detail > 1, h = b.n(20, 10), line = curve([[0, 1.697], [0.6, 1.698], [0.95, 1.672], [1.3, 1.622], [1.62, 1.642], [1.95, 1.622], [2.3, 1.585], [PI, 1.566]])
    shell(b, (a) => line(a)[0], 1.772, (t, a) => (t ? 0.008 + (kind ? 0.005 : 0) + (fine ? 0.005 * (lot(Math.round(a * 40) + Math.round(t * 9) * 77) - 0.4) : 0) : 0.001), fine ? 7 : 3, h, HAIR, (i, j) => (fine ? 0.86 + 0.3 * lot(i * 13 + j * 5) : 1))
  },
  /** The leather helmet of tank and truck crews, with its padded ridges and ear flaps. */
  crew(b) {
    const fine = b.detail > 1
    b.loft((fine ? [[1.655, 0.100, 0.104, 0.084], [1.668, 0.107, 0.110, 0.090], [1.70, 0.103, 0.108, 0.088], [1.735, 0.08, 0.086, 0.068], [1.755, 0.045, 0.05, 0.04], [1.76, 0, 0, 0]] : [[1.655, 0.105, 0.108, 0.088], [1.71, 0.098, 0.105, 0.085], [1.757, 0, 0, 0]]).map(([y, f, k, s]) => range(b.n(16, 8), (j) => { const a = (j / b.n(16, 8)) * TAU, r = 1 + (fine && j % 4 === 0 ? 0.05 : 0); return [CX + Math.cos(a) * (Math.cos(a) > 0 ? f : k) * r, y, Math.sin(a) * s * r] })), LEATHER)
    if (fine) for (const s of [-1, 1]) b.at(0.0, 1.605, s * 0.079, 0, () => { b.lathe([0, 0, 0], [0, 0, s], [[0, 0.042], [0.012, 0.040], [0.018, 0.028], [0.018, 0]], 10, LEATHER, 0.9) })
  },
}
/** The leather lining of a helmet and its chin strap. */
function lining(b) {
  b.loft([[0.104, 0.026], [0.103, 0.0], [0.099, -0.004], [0.097, 0.0]].map(([r, y]) => range(12, (j) => { const a = (j / 12) * TAU; return [CX - 0.002 + Math.cos(a) * r, BRIM + y, Math.sin(a) * r * 0.86] })), LEATHER, { shade: 0.62 })
  const jaw = [[0.012, 1.672, 0.088], [0.030, 1.61, 0.079], [0.052, 1.55, 0.066], [0.080, 1.506, 0.040], [0.092, 1.497, 0]]
  b.strap([...jaw, ...jaw.slice(0, -1).reverse().map(([x, y, z]) => [x, y, -z])], [...jaw, ...jaw.slice(0, -1).reverse().map(([x, y, z]) => [x, y, -z])].map(([, y, z]) => [0.3, y < 1.53 ? -1 : -0.2, z * 14]), 0.013, 0.003, LEATHER, 0.9)
}
/** Knotted net, stuck with rags and dead grass. `over(w)` gives radius and height from the crown (0) to the rim (1). */
function net(b, over, side, front = 1) {
  for (let k = 0; k < 5; k++) { const a = (k / 5) * PI; b.tube(range(7, (i) => { const u = -1 + i / 3, [r, y] = over(Math.abs(u)); return [CX - 0.004 + Math.cos(a) * r * front * Math.sign(u), BRIM + y, Math.sin(a) * r * side * Math.sign(u)] }), 0.0022, 3, WEBBING, 0.7) }
  for (let k = 0; k < 14; k++) { const a = k * 2.4, w = 0.35 + 0.6 * lot(k + 5), [r, y] = over(w), c = [CX + Math.cos(a) * r * front * 0.98, BRIM + y + 0.002, Math.sin(a) * r * 0.95], t = [Math.cos(a + 1.4) * 0.03, -0.014 - 0.01 * lot(k), Math.sin(a + 1.4) * 0.03]; b.strap([plus(c, t, -1), plus(c, [0, 0.012, 0]), plus(c, t)], range(3, () => [Math.cos(a) * w, 1, Math.sin(a) * w]), 0.014, 0.002, k % 3 ? WEBBING : WOOL, 0.75 + 0.3 * lot(k + 60)) }
}
/** Goggles pushed up on a hat: `ring(r, y)` goes round it, `front` is how far before the middle of the head they sit. */
function goggles(b, ring, r, front) {
  b.loft([[r, 0.034], [r + 0.004, 0.035], [r + 0.001, 0.054], [r - 0.003, 0.053]].map(([w, y]) => ring(w, y)), LEATHER)
  for (const s of [-1, 1]) { const at = [CX + front, BRIM + 0.043, s * 0.036]; b.lathe(at, plus(at, [1, 0.25, s * 0.3]), [[0, 0.030], [0.016, 0.028], [0.018, 0.024], [0.013, 0.022]], 10, LEATHER, 0.8); b.lathe(plus(at, unit([1, 0.25, s * 0.3]), 0.014), plus(at, [1, 0.25, s * 0.3]), [[0, 0.022], [0.001, 0]], 10, DARK) }
}
/** The peak of a cap: it begins on the skull at height `y`, reaches forward and slopes down, `half` an angle to either side. */
function visor(b, y, reach, drop, half, stuff) {
  const m = b.n(11, 5), fine = b.detail > 1
  b.loft((fine ? [0, 0.35, 0.7, 1, 1] : [0, 1]).map((t, i) => range(m, (j) => { const u = (j / (m - 1)) * 2 - 1, [x, , z] = onSkull(u * half, BRIM, 0.006), e = reach * Math.pow(Math.max(1 - u * u, 0), 0.62) * t; return [x + e, y - drop * t * t - 0.007 * u * u * (1 + t) - (i === 4 ? 0.003 : 0), z * (1 + 0.05 * t)] })), stuff, { open: true, shade: stuff === LEATHER ? 0.7 : 0.9, toward: [0.3, 1, 0] })
}

/** Head and hat on their neck. `kind` names the hat; as a number: 0 bare helmet, 1 with a cloth cover, 2 with net and rags, 3 with goggles, 4 leather helmet.
 *  `beard`: 0 none, 1 stubble, 2 moustache, 3 full beard, 4 a beard and moustache kept short. */
function head(b, kind, beard, who = FACES[0]) {
  const fine = b.detail > 1, [hat, sort] = typeof kind === 'number' ? (kind === 4 ? ['crew', 0] : ['bowl', kind]) : kind, bare = hat === 'none'
  const ys = fine ? [1.45, 1.497, 1.508, 1.524, 1.540, 1.549, 1.556, 1.564, 1.578, 1.589, 1.602, 1.616, 1.629, 1.642, 1.654, ...(bare ? [1.68, 1.708] : [1.685])] : [1.47, 1.50, 1.525, 1.557, 1.59, 1.628, bare ? 1.708 : 1.68], m = b.n(18, 9)
  const faceAt = (a, y) => {
    let [f, k, s] = y > BRIM && bare ? [0, 0, 0] : HEAD(y)
    if (y > BRIM && bare) { const [x, , z] = onSkull(a, y); return [x, y, z] }
    s *= who.wide * (1 + who.jaw * bell(y - 1.54, 0.032)); f += who.chin * bell(y - 1.522, 0.014)
    const c = Math.cos(a), z = blunt(Math.sin(a), 0.95) * s
    let x = CX + blunt(c, 0.9) * (c > 0 ? f : k)
    if (c > 0) {
      const n = NOSE(y)[0] * who.nose
      x += n * bell(z, fine ? 0.0125 : 0.02) + (n > 0.012 ? 0.008 * bell(Math.abs(z) - 0.012, 0.007) : 0)
      x -= 0.013 * bell(Math.abs(z) - 0.032, 0.015) * bell(y - 1.627, 0.013)
      x += 0.005 * bell(Math.abs(z) - 0.030, 0.022) * bell(y - 1.645, 0.007) + 0.004 * bell(Math.abs(z) - 0.045, 0.014) * bell(y - 1.602, 0.014)
      x += 0.005 * bell(z, 0.022) * (bell(y - 1.562, 0.004) + bell(y - 1.549, 0.004)) - 0.004 * bell(z, 0.026) * bell(y - 1.5555, 0.003)
    }
    return [x, y, z]
  }
  // Most points lie in front, where the features are.
  const face = (u, y) => faceAt(u - (fine ? 0.62 : 0.45) * Math.sin(u), y)
  const us = range(m, (j) => (j / m) * TAU)
  b.loft(ys.map((y) => us.map((u) => face(u, y))), SKIN, { shade: (i, j) => { const [x, y, z] = face(us[j], ys[i]); return x < 0.05 ? 1 : !fine ? (Math.abs(z) > 0.012 && Math.abs(y - 1.628) < 0.001 ? 0.62 : y < 1.545 && beard === 1 ? 0.88 : 1) : (1 - 0.28 * bell(Math.abs(z) - 0.032, 0.016) * bell(y - 1.627, 0.012)) * (1 - 0.32 * bell(z, 0.024) * bell(y - 1.556, 0.005)) * (y < 1.545 && beard > 0 ? 0.88 : 1) } })
  if (fine) {
    for (const s of [-1, 1]) {
      // Eyes under their lids, brows, ears.
      b.ball([0.0865, 1.6265, s * 0.0315], [0.0095, 0.0060, 0.0112], 4, 6, WEBBING, 1.05); b.ball([0.0935, 1.6265, s * 0.0315], [0.0036, 0.0048, 0.0048], 3, 5, DARK)
      b.strap([[0.0955, 1.6325, s * 0.018], [0.0985, 1.6335, s * 0.03], [0.0905, 1.6305, s * 0.046]], [[1, -0.2, 0], [1, -0.2, 0], [1, -0.2, s * 0.5]], 0.007, 0.004, SKIN, 0.72)
      b.strap([[0.1035, 1.646, s * 0.013], [0.102, 1.6495, s * 0.03], [0.091, 1.646, s * 0.05]], [[1, 0, 0], [1, 0, s * 0.2], [1, 0, s * 0.7]], 0.008, 0.003, HAIR, 0.8)
      if (hat !== 'flaps') b.at(-0.004, 1.612, s * 0.0745 * who.wide, 0, () => { b.loft([[0, 0], [0.024, 0.006], [0.030, 0.014], [0.022, 0.015], [0.012, 0.007], [0, 0.006]].map(([r, o]) => range(7, (j) => { const a = (j / 7) * TAU; return [Math.cos(a) * r * 0.62 - o * 0.5, Math.sin(a) * r * (Math.sin(a) < 0 ? 0.85 : 1), s * o] })), SKIN, { shade: (i) => [0.7, 0.9, 1, 1, 0.65, 0.6][i] }) })
    }
    if (beard > 1) b.strap([[0.088, 1.563, -0.036], [0.1045, 1.5725, -0.016], [0.1085, 1.5745, 0], [0.1045, 1.5725, 0.016], [0.088, 1.563, 0.036]], [[1, 0, -0.4], [1, 0, -0.1], [1, 0, 0], [1, 0, 0.1], [1, 0, 0.4]], beard === 2 ? 0.015 : 0.017, 0.007, HAIR, 0.85)
  }
  else if (beard > 1) b.face([[0.112, 1.563, -0.032], [0.123, 1.566, 0], [0.112, 1.563, 0.032], [0.110, 1.582, 0]].reverse(), HAIR, 0.85)
  if (beard > 2) {
    // It covers the jaw from ear to ear and stands off the chin; `up` is where it begins below lip and cheek.
    const full = beard === 3, up = curve([[0, 1.546], [0.35, 1.550], [0.6, 1.573], [1.0, 1.583], [1.35, 1.60], [1.65, 1.625]]), low = curve([[0, full ? 1.487 : 1.503], [0.8, full ? 1.492 : 1.503], [1.3, 1.52], [1.65, 1.57]]), n = b.n(13, 7), rows = fine ? [0, 0.1, 0.4, 0.75, 1] : [0, 0.4, 1]
    b.loft(rows.map((t, i) => range(n, (j) => { const a = ((j / (n - 1)) * 2 - 1) * 1.65, q = Math.abs(a), y = low(q)[0] + (up(q)[0] - low(q)[0]) * t, thick = i === rows.length - 1 ? 0.001 : (full ? 0.013 : 0.007) * (t ? 1 : 0.35) * (1 - 0.35 * q / 1.65) + (fine ? 0.003 * (lot(i * 19 + j) - 0.5) : 0), [x, , z] = faceAt(a, Math.max(y, 1.512)), l = Math.hypot(x - CX, z); return [x + ((x - CX) / l) * thick, y, z + (z / l) * thick] })), HAIR, { open: true, toward: (i, j) => { const a = ((j / (n - 1)) * 2 - 1) * 1.65; return [Math.cos(a), -0.2, Math.sin(a)] }, shade: (i, j) => (fine ? 0.85 + 0.3 * lot(i * 7 + j * 3) : 1) })
  }
  // Cropped hair shows below the hat.
  if (!bare && hat !== 'flaps') b.loft((fine ? [[1.572, 0.001], [1.59, 0.006], [1.63, 0.008], [1.68, 0.006]] : [[1.575, 0.004], [1.68, 0.006]]).map(([y, off]) => range(b.n(11, 5), (j) => { const a = 1.75 + (j / (b.n(11, 5) - 1)) * (TAU - 3.5), [, k, s] = HEAD(y), low = y < 1.6 ? 0.012 + 0.012 * Math.cos(a) : 0; return [CX + Math.cos(a) * (k + off), y + low, Math.sin(a) * (s + off)] })), HAIR, { open: true, shade: 0.9, toward: (i, j) => { const a = 1.75 + (j / (b.n(11, 5) - 1)) * (TAU - 3.5); return [Math.cos(a), 0, Math.sin(a)] } })
  HATS[hat](b, sort)
}

/** Shoulder, elbow and hand joined by a sleeve. */
function upperArm(b, p, q, stuff, seed) { limb(b, p, q, girth(b.detail > 1 ? [[0, 0.055], [0.16, 0.061], [0.34, 0.062], [0.52, 0.059], [0.7, 0.057], [0.87, 0.058], [1, 0.053]] : [[0, 0.056], [0.4, 0.061], [1, 0.053]], build.arm), b.n(10, 7), stuff, { deep: b.detail > 1 ? 0.0085 : 0, seed }) }
function forearm(b, p, q, stuff, seed) {
  limb(b, p, q, girth(b.detail > 1 ? [[0, 0.054], [0.14, 0.056], [0.32, 0.053], [0.5, 0.049], [0.68, 0.045], [0.8, 0.043], [0.88, 0.044]] : [[0, 0.053], [0.88, 0.043]], build.arm), b.n(10, 7), stuff, { deep: b.detail > 1 ? 0.0065 : 0, seed, end: false })
  if (b.detail < 2) return
  const d = unit(minus(q, p)), l = Math.hypot(...minus(q, p))
  b.lathe(plus(p, d, l * 0.76), q, girth([[0, 0.044], [0.002, 0.0475], [l * 0.15, 0.0465], [l * 0.15, 0.036], [l * 0.13, 0]], build.arm), b.n(10, 6), stuff, 0.92)
}
/** A bare forearm below a sleeve rolled up to the elbow. */
function bareArm(b, p, q, stuff, seed) {
  const d = unit(minus(q, p)), l = Math.hypot(...minus(q, p)), fine = b.detail > 1
  limb(b, p, q, girth(fine ? [[0, 0.047], [0.16, 0.050], [0.34, 0.048], [0.55, 0.040], [0.75, 0.032], [0.92, 0.028], [1, 0.028]] : [[0, 0.047], [0.35, 0.047], [1, 0.029]], (1 + build.arm) / 2), b.n(10, 7), SKIN, { seed, end: false })
  if (!fine) { limb(b, plus(p, d, -0.01), plus(p, d, l * 0.24), girth([[0, 0.054], [1, 0.058]], build.arm), 7, stuff, { end: false, shade: 0.92 }); return }
  // Two turns of the cuff.
  limb(b, p, plus(p, d, l * 0.12), girth([[0, 0.054], [1, 0.055]], build.arm), 10, stuff, { end: false, seed, deep: 0.004 })
  b.lathe(plus(p, d, l * 0.05), q, girth([[0, 0.050], [0.002, 0.060], [0.020, 0.0625], [0.024, 0.0605], [0.026, 0.0635], [0.048, 0.062], [0.052, 0.057], [0.052, 0.044]], build.arm), 10, stuff, 0.94)
}

/** A bolt-action rifle with its bayonet fixed. The hands are at x 0.225 and 0.53. */
function rifle(b) {
  const z = 0.1, fine = b.detail > 1, m = b.n(10, 6)
  const wood = [[-0.088, 1.333, 0.060, 0.019], [-0.02, 1.346, 0.054, 0.022], [0.07, 1.362, 0.040, 0.021], [0.135, 1.374, 0.027, 0.018], [0.2, 1.376, 0.024, 0.0175], [0.245, 1.386, 0.032, 0.022], [0.3, 1.392, 0.034, 0.0245], [0.43, 1.395, 0.031, 0.0245], [0.46, 1.401, 0.033, 0.024], [0.66, 1.405, 0.026, 0.021], [0.86, 1.409, 0.021, 0.019]]
  const ribs = (fine ? wood : [0, 2, 4, 6, 10].map((i) => wood[i])).map(([x, y, h, w]) => range(m, (j) => { const a = (j / m) * TAU; return [x, y + blunt(Math.sin(a), 0.7) * h, z + blunt(Math.cos(a), 0.8) * w] }))
  b.loft([ribs[0].map(() => [-0.088, 1.333, z]), ...ribs, ribs[0].map(() => [0.86, 1.409, z])], STOCK)
  b.rod([0.24, 1.423, z], [0.45, 1.423, z], 0.0175, 0.0165, b.n(9, 5), GUN)
  b.rod([0.45, 1.421, z], [1.1, 1.421, z], 0.0125, 0.0095, b.n(8, 4), GUN)
  b.slab(0.305, 1.315, z - 0.013, 0.385, 1.372, z + 0.013, GUN, 0.004, { bend: ([x, y, w]) => [x + (1.37 - y) * 0.2, y, w] })
  // The bayonet: a long flat blade below the muzzle.
  const blade = (x, h, w) => [[x, 1.386 + h, z], [x, 1.386, z + w], [x, 1.386 - h, z], [x, 1.386, z - w]]
  b.loft([fine ? blade(0.92, 0.012, 0.0035) : blade(0.88, 0.015, 0.006), blade(1.24, 0.011, 0.003), blade(1.33, 0.006, 0.002), blade(1.37, 0, 0)], STEEL, { shade: 0.8 })
  b.tube([[0.27, 1.426, z + 0.014], [0.272, 1.418, z + 0.034], [0.268, 1.396, z + 0.052]], 0.0048, b.n(6, 3), GUN)
  if (!fine) return
  b.ball([0.267, 1.390, z + 0.055], 0.0095, 5, 8, GUN)
  b.rod([0.19, 1.425, z], [0.24, 1.425, z], 0.009, 0.013, 8, GUN); b.rod([0.178, 1.425, z], [0.19, 1.425, z], 0.013, 0.013, 8, GUN)
  b.slab(0.29, 1.434, z - 0.012, 0.40, 1.446, z + 0.004, GUN, 0.003)
  b.slab(-0.094, 1.275, z - 0.019, -0.086, 1.391, z + 0.019, GUN, 0.003)
  b.tube([[0.205, 1.352, z], [0.214, 1.328, z], [0.24, 1.318, z], [0.275, 1.320, z], [0.3, 1.336, z]], 0.0033, 4, GUN); b.tube([[0.247, 1.354, z], [0.252, 1.340, z], [0.245, 1.328, z]], 0.0028, 4, GUN)
  // Sights, bands and nose cap.
  b.slab(0.46, 1.431, z - 0.011, 0.545, 1.443, z + 0.011, GUN, 0.003, { bend: ([x, y, w]) => [x, y > 1.44 ? y - (x - 0.46) * 0.09 : y, w] }); b.box(0.468, 1.443, z - 0.009, 0.474, 1.458, z + 0.009, GUN)
  for (const x of [0.6, 0.845]) b.slab(x, 1.377, z - 0.0235, x + (x > 0.7 ? 0.04 : 0.016), 1.434, z + 0.0235, GUN, 0.006)
  for (const w of [-0.013, 0.010]) b.box(0.853, 1.434, z + w, 0.872, 1.456, z + w + 0.003, GUN); b.box(0.861, 1.434, z - 0.0015, 0.865, 1.450, z + 0.0015, GUN)
  b.rod([1.1, 1.421, z], [1.1005, 1.421, z], 0.006, 0.006, 6, DARK)
  b.slab(0.912, 1.366, z - 0.006, 0.922, 1.432, z + 0.006, GUN, 0.002); b.loft([[0.80, 0.008], [0.80, 0.0115], [0.86, 0.010], [0.912, 0.0125]].map(([x, h], i) => range(8, (j) => { const a = (j / 8) * TAU, r = i ? h : 0; return [x, 1.372 + Math.sin(a) * r, z + Math.cos(a) * r * 0.8] })), STOCK)
  const sag = [[0.608, 1.373, 0.012], [0.55, 1.322, 0.024], [0.44, 1.268, 0.036], [0.32, 1.232, 0.044], [0.2, 1.220, 0.046], [0.09, 1.236, 0.034], [0.0, 1.292, 0.010]].map(([x, y, w]) => [x, y, z + w])
  b.strap(sag, sag.map(() => [0, 0.15, 1]), 0.024, 0.003, LEATHER)
}

/** A light machine gun: a fat cooling jacket, a flat drum on top, two legs in front. */
function lewis(b) {
  const z = 0.1, y = 1.4, fine = b.detail > 1, m = b.n(10, 7)
  b.lathe([0.6, y, z], [1.3, y, z], fine ? [[0, 0], [0, 0.048], [0.05, 0.050], [0.055, 0.047], [0.36, 0.047], [0.365, 0.050], [0.385, 0.050], [0.39, 0.039], [0.555, 0.037], [0.56, 0.030], [0.60, 0.030], [0.605, 0.019], [0.665, 0.019], [0.67, 0.026], [0.71, 0.031], [0.71, 0.013]] : [[0, 0.048], [0.38, 0.048], [0.385, 0.038], [0.56, 0.036], [0.56, 0.02], [0.71, 0.026]], m, GUN)
  b.slab(0.13, y - 0.052, z - 0.030, 0.62, y + 0.040, z + 0.030, GUN, 0.008)
  const wood = [[-0.16, 1.322, 0.062, 0.020], [-0.08, 1.338, 0.055, 0.023], [0.02, 1.358, 0.043, 0.022], [0.09, 1.378, 0.034, 0.021], [0.14, 1.388, 0.036, 0.024]], ring = ([x, h, k, w]) => range(b.n(10, 5), (j) => { const a = (j / b.n(10, 5)) * TAU; return [x, h + blunt(Math.sin(a), 0.7) * k, z + blunt(Math.cos(a), 0.8) * w] })
  b.loft([wood[0], ...wood].map((w, i) => (i ? ring(w) : ring([w[0], w[1], 0, 0]))), STOCK)
  b.lathe([0.42, y + 0.046, z], [0.42, y + 0.1, z], fine ? [[0, 0], [0, 0.118], [0.004, 0.126], [0.026, 0.127], [0.034, 0.120], [0.036, 0.058], [0.044, 0.052], [0.046, 0.026], [0.058, 0.020], [0.060, 0]] : [[0, 0], [0, 0.126], [0.036, 0.122], [0.046, 0.03], [0.05, 0]], b.n(16, 10), GUN)
  b.slab(0.235, 1.262, z - 0.015, 0.275, y - 0.045, z + 0.015, fine ? STOCK : GUN, 0.006, { bend: ([x, h, w]) => [x - (1.36 - h) * 0.22, h, w] })
  for (const s of [-1, 1]) { b.tube([[1.03, y - 0.044, z + s * 0.01], [1.075, y - 0.33, z + s * 0.15]], 0.0075, b.n(5, 3), GUN); if (fine) b.slab(1.055, y - 0.345, z + s * 0.15 - 0.014, 1.105, y - 0.333, z + s * 0.15 + 0.014, GUN, 0.003) }
  if (!fine) return
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU, c = Math.cos(a), s = Math.sin(a), at = (r) => [0.42 + c * r, y + 0.0815, z + s * r]; b.strap([at(0.060), at(0.118)], [[0, 1, 0], [0, 1, 0]], 0.007, 0.005, GUN) }
  // Mouths of the cooling fins, bands, legs' collar, sights, cocking handle, trigger.
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; b.at(0, y + Math.sin(a) * 0.043, z + Math.cos(a) * 0.043, 0, () => b.box(0.594, -0.007, -0.007, 0.601, 0.007, 0.007, DARK)) }
  b.lathe([1.015, y, z], [1.06, y, z], [[0, 0.036], [0, 0.046], [0.035, 0.046], [0.035, 0.036]], 12, GUN); b.tube([[1.05, y - 0.13, z - 0.05], [1.05, y - 0.13, z + 0.05]], 0.004, 5, GUN)
  b.rod([1.31, y, z], [1.3105, y, z], 0.012, 0.012, 8, DARK)
  b.box(1.17, y + 0.030, z - 0.003, 1.185, y + 0.066, z + 0.003, GUN); b.slab(0.175, y + 0.038, z - 0.013, 0.215, y + 0.052, z + 0.013, GUN, 0.003); b.box(0.183, y + 0.05, z - 0.010, 0.189, y + 0.098, z + 0.010, GUN)
  b.tube([[0.3, y - 0.01, z + 0.03], [0.3, y - 0.01, z + 0.062]], 0.006, 6, GUN); b.slab(0.135, y - 0.066, z - 0.02, 0.6, y - 0.05, z + 0.02, GUN, 0.004)
  b.tube([[0.275, y - 0.05, z], [0.284, y - 0.095, z], [0.32, y - 0.102, z], [0.345, y - 0.055, z]], 0.0035, 4, GUN); b.tube([[0.312, y - 0.05, z], [0.314, y - 0.07, z], [0.306, y - 0.084, z]], 0.003, 4, GUN)
  b.slab(-0.166, 1.262, z - 0.02, -0.158, 1.382, z + 0.02, GUN, 0.003); b.rivets([0.2, 0.36, 0.52].map((x) => [x, y - 0.01, z + 0.030]), [0, 0, 1], 0.007, GUN)
  const sag = [[0.98, 1.36, 0.04], [0.82, 1.292, 0.072], [0.62, 1.246, 0.090], [0.4, 1.218, 0.094], [0.2, 1.222, 0.082], [0.03, 1.262, 0.055], [-0.09, 1.318, 0.022]].map(([x, h, w]) => [x, h, z + w])
  b.strap(sag, sag.map(() => [0, 0.15, 1]), 0.032, 0.003, WEBBING)
}

/** A rocket launcher over the right shoulder, a warhead in its mouth. */
function launcher(b) {
  const y = 1.54, z = 0.2, fine = b.detail > 1, m = b.n(11, 7)
  b.lathe([-0.74, y, z], [1, y, z], fine ? [[0, 0.058], [0, 0.094], [0.004, 0.096], [0.10, 0.066], [0.14, 0.062], [0.42, 0.062], [0.42, 0.066], [0.45, 0.066], [0.45, 0.062], [1.05, 0.062], [1.05, 0.066], [1.08, 0.066], [1.08, 0.062], [1.43, 0.062], [1.43, 0.069], [1.47, 0.069], [1.47, 0.045]] : [[0, 0.05], [0, 0.095], [0.12, 0.062], [1.47, 0.062], [1.47, 0.04]], m, HELMET)
  b.lathe([0.70, y, z], [1.12, y, z], fine ? [[0, 0.030], [0.055, 0.030], [0.075, 0.056], [0.11, 0.078], [0.15, 0.083], [0.19, 0.080], [0.20, 0.075], [0.33, 0.026], [0.335, 0.020], [0.37, 0.019], [0.375, 0.012], [0.40, 0.010], [0.40, 0]] : [[0, 0.03], [0.05, 0.03], [0.12, 0.082], [0.19, 0.08], [0.34, 0.02], [0.40, 0.01], [0.4, 0]], m, OLIVE, 0.92)
  // Wood keeps the heat off the cheek and the shoulder.
  b.lathe([-0.13, y, z], [1, y, z], [[0, 0.060], [0, 0.071], [0.006, 0.073], [0.26, 0.073], [0.266, 0.071], [0.266, 0.060]], m, STOCK)
  b.at(0.25, 1.475, 0.155, 0, () => b.slab(-0.02, -0.175, -0.018, 0.022, 0.02, 0.018, fine ? STOCK : GUN, 0.007, { bend: ([px, py, pz]) => [px + py * 0.12, py, pz + py * 0.30] }))
  b.at(0.53, 1.475, 0.155, 0, () => b.slab(-0.018, -0.15, -0.017, 0.018, 0.02, 0.017, fine ? STOCK : GUN, 0.007, { bend: ([px, py, pz]) => [px, py, pz + py * 0.55] }))
  if (!fine) return
  b.slab(0.17, y - 0.078, z - 0.050, 0.42, y - 0.036, z - 0.004, GUN, 0.006); b.tube([[0.29, 1.462, 0.166], [0.30, 1.425, 0.155], [0.345, 1.425, 0.155], [0.36, 1.466, 0.168]], 0.0035, 4, GUN); b.tube([[0.315, 1.465, 0.166], [0.32, 1.445, 0.16], [0.312, 1.432, 0.156]], 0.003, 4, GUN)
  // A folding sight on the left, a wire along the tube, bands for the sling.
  b.slab(0.36, y - 0.01, z - 0.090, 0.42, y + 0.028, z - 0.045, GUN, 0.004); b.tube([[0.385, y + 0.028, z - 0.082], [0.385, y + 0.108, z - 0.082], [0.385, y + 0.108, z - 0.050], [0.385, y + 0.028, z - 0.050]], 0.003, 4, GUN); b.box(0.383, y + 0.045, z - 0.067, 0.387, y + 0.108, z - 0.065, GUN); b.box(0.68, y + 0.055, z - 0.045, 0.688, y + 0.095, z - 0.039, GUN)
  b.tube([[0.2, y - 0.065, z + 0.02], [-0.1, y - 0.06, z + 0.056], [-0.4, y - 0.05, z + 0.044], [-0.62, y - 0.052, z + 0.03]], 0.004, 4, DARK)
  for (let k = 0; k < 3; k++) b.lathe([-0.56 + k * 0.022, y, z], [1, y, z], [[0, 0.062], [0.008, 0.067], [0.016, 0.062]], 10, GUN)
  const sag = [[0.33, 1.482, 0.03], [0.24, 1.40, 0.075], [0.06, 1.33, 0.098], [-0.12, 1.355, 0.092], [-0.28, 1.478, 0.035]].map(([x, h, w]) => [x, h, z + w])
  b.strap(sag, sag.map(() => [0, 0.1, 1]), 0.03, 0.003, WEBBING)
}

/** A pointed shovel, held across the body. */
function shovel(b) {
  const fine = b.detail > 1, A = [-0.16, 1.285, 0.158], B = [0.98, 1.41, 0.022], d = unit(minus(B, A)), [s, t] = square(d), on = (k) => plus(A, d, k)
  b.tube([on(0.31), on(0.5), on(0.8), on(1.13)], (k) => 0.0165 + 0.002 * Math.sin(k * PI), b.n(9, 5), STOCK)
  // The grip ends before the chest; a longer one would come out at his back.
  b.tube([plus(on(0.29), s, -0.058), plus(on(0.284), s, 0), plus(on(0.29), s, 0.058)], 0.0155, b.n(8, 4), STOCK)
  b.lathe(on(0.94), B, [[0, 0.018], [0.002, 0.021], [0.2, 0.024]], b.n(10, 5), GUN)
  // The blade is hollow, with rolled shoulders and a worn edge.
  const outline = [[1.10, 0.020, 0.0], [1.125, 0.085, 0.006], [1.15, 0.098, 0.010], [1.26, 0.096, 0.016], [1.34, 0.076, 0.012], [1.385, 0.042, 0.006], [1.405, 0.004, 0]], us = [-1, -0.5, 0, 0.5, 1]
  const at = (k, w, dip, u, off) => plus(plus(on(k), s, w * u), t, -0.035 * (1 - Math.abs(u) * 0.75) * (w / 0.098) + dip * u * u + off + (u === 0 ? 0.010 * Math.max(1.3 - k, 0) * 4 : 0))
  for (const off of [0.002, -0.002]) b.loft(outline.map(([k, w, dip]) => us.map((u) => at(k, w, dip, u, off))), GUN, { open: true, toward: t.map((v) => v * off), shade: (i) => (i > 3 ? 1.6 : 1.1) })
  if (!fine) return
  for (const u of [-1, 1]) b.tube([on(0.286), on(0.32), on(0.375)].map((p, i) => plus(p, s, u * [0.05, 0.026, 0.004][i])), 0.009, 6, GUN)
  b.rivets([on(1.0), on(1.04)].map((p) => plus(p, t, 0.022)), t, 0.006, GUN)
}

// --- What they carry ---
/** A canvas ammunition pouch on the belt at angle `a`. */
function pouch(b, a, y0, y1, half, deep, stuff, off = 0.004) {
  const [x, , z] = onTrunk(a, (y0 + y1) / 2, off), n = offTrunk(a, 1.06), turn = Math.atan2(n[2], n[0])
  b.at(x, 0, z, turn, () => {
    b.slab(-0.012, y0, -half, deep, y1, half, stuff, 0.012)
    if (b.detail < 2) return
    b.box(-0.012, y1 - (y1 - y0) * 0.45, -half - 0.003, deep + 0.005, y1 + 0.004, half + 0.003, stuff, 0.9, ([x, y, w]) => [x > 0 && y > y1 ? x - 0.012 : x, y, w])
    b.box(deep + 0.003, y0 + (y1 - y0) * 0.32, -0.008, deep + 0.008, y1 - 0.01, 0.008, stuff, 0.8); b.rivets([[deep + 0.008, y0 + (y1 - y0) * 0.42, 0]], [1, 0, 0], 0.006, BRASS)
  })
}

/** A blanket rolled up and strapped, along points. */
function roll(b, points, r, stuff, straps, closed = false) {
  b.tube(points, (t) => r * (1 + 0.04 * Math.sin(t * 29)), b.n(10, 6), stuff, 1, closed)
  if (b.detail < 2) return
  for (const k of straps) { const i = Math.min(Math.floor(k), points.length - 2), p = between(points[i], points[i + 1], k - i), d = unit(minus(points[i + 1], points[i])); b.lathe(plus(p, d, -0.012), plus(p, d), [[0, r], [0, r * 1.09], [0.024, r * 1.09], [0.024, r]], 10, LEATHER) }
}

/** How much further out the hips and the back of this build are than those of a middling man. */
const hips = () => onTrunk(PI / 2, 0.92)[2] - 0.1885
const behind = () => 0.14 * (build.deep - 1)

/** Straps from the belt over the shoulders to the pack. */
function yoke(b, stuff) {
  const fine = b.detail > 1
  for (const s of [-1, 1]) webbing(b, (fine ? [[0.50, 1.03], [0.48, 1.12], [0.49, 1.22], [0.54, 1.32], [0.70, 1.40], [1.0, 1.442], [1.45, 1.462], [2.0, 1.447], [2.35, 1.39]] : [[0.5, 1.03], [0.5, 1.25], [0.7, 1.4], [1.5, 1.462], [2.3, 1.4]]).map(([a, y]) => [a * s, y]), 0.034, 0.005, stuff)
}
/** Water bottle on the hip, in its cloth cover. */
function bottle(b, a = 2.15) {
  const [x, , z] = onTrunk(a, 0.93, 0.02)
  if (b.detail < 2) return b.box(x - 0.045, 0.83, z - 0.05, x + 0.03, 0.98, z + 0.045, WOOL, 1.05)
  b.at(x - 0.01, 0.905, z, a, () => {
    b.ball([0, 0, 0], [0.036, 0.083, 0.062], 6, 10, WOOL, 1.1); b.rod([0, 0.075, 0], [0, 0.098, 0], 0.013, 0.012, 8, GUN); b.rod([0, 0.098, 0], [0, 0.112, 0], 0.010, 0.009, 7, STOCK)
    for (const w of [-0.028, 0.028]) b.strap([[0.016, -0.082, w], [0.037, -0.03, w], [0.037, 0.03, w], [0.01, 0.10, w]], [[0.6, -1, 0], [1, 0, 0], [1, 0, 0], [1, 0.4, 0]], 0.012, 0.003, LEATHER)
  })
}
/** A strap over the right shoulder to a bag on the left hip. */
const sash = (b, wide, off, stuff) => webbing(b, (b.detail > 1 ? [[-1.5, 0.98], [-1.25, 1.06], [-0.92, 1.15], [-0.55, 1.23], [-0.15, 1.30], [0.35, 1.37], [0.85, 1.425], [1.35, 1.458], [1.9, 1.45], [2.4, 1.38]] : [[-1.5, 0.98], [-0.8, 1.18], [0, 1.33], [0.9, 1.43], [1.6, 1.46], [2.3, 1.4]]), wide, off, stuff)
/** Gas mask or bread in a canvas bag on the left hip, its strap across the chest. */
function sack(b) {
  const fine = b.detail > 1
  b.at(-0.03, 0, -0.225 - hips(), 0, () => { b.bag(-0.105, 0.80, -0.045, 0.105, 0.985, 0.035, WEBBING, 4, 0.06, 0.92); if (fine) { b.slab(-0.106, 0.905, -0.052, 0.106, 0.99, 0.036, WEBBING, 0.012, { shade: 0.84 }); for (const x of [-0.05, 0.05]) { b.box(x - 0.008, 0.87, -0.056, x + 0.008, 0.95, -0.05, WEBBING, 0.7); b.rivets([[x, 0.885, -0.056]], [0, 0, -1], 0.006, BRASS) } } })
  sash(b, 0.030, 0.0085, WEBBING)
}
/** A leather case for maps and papers on the left hip (or a canvas one on the right, `side` 1). */
function satchel(b, side, stuff) {
  const fine = b.detail > 1
  b.at(-0.02, 0, side * (0.232 + hips()), 0, () => {
    b.slab(-0.125, 0.745, -0.034, 0.125, 0.955, 0.034, stuff, 0.016, { shade: 0.95 })
    if (!fine) return
    // The flap, its two straps with buckles, the loops of the sling.
    b.slab(-0.13, 0.825, side * 0.030, 0.13, 0.965, side * 0.044, stuff, 0.008, { shade: 0.86 }); b.slab(-0.13, 0.953, -0.036, 0.13, 0.967, 0.036, stuff, 0.006, { shade: 0.86 })
    for (const x of [-0.07, 0.07]) { b.box(x - 0.009, 0.785, side * 0.034, x + 0.009, 0.94, side * 0.049, stuff, 0.68); b.slab(x - 0.012, 0.812, side * 0.044, x + 0.012, 0.832, side * 0.053, BRASS, 0.002) }
  })
  const way = (fine ? [[-1.5, 0.96], [-1.2, 1.05], [-0.85, 1.14], [-0.45, 1.23], [-0.02, 1.31], [0.45, 1.385], [0.9, 1.432], [1.4, 1.460], [1.95, 1.448], [2.4, 1.37]] : [[-1.5, 0.98], [-0.8, 1.17], [0, 1.32], [0.9, 1.43], [1.6, 1.46], [2.3, 1.4]])
  webbing(b, way.map(([a, y]) => [-a * side, y]), 0.026, 0.0065 + (side > 0 ? 0.004 : 0), stuff)
}
/** Field glasses hung round the neck. */
function glasses(b) {
  const x = onTrunk(0, 1.27, 0.004)[0]
  if (b.detail < 2) return b.slab(x - 0.005, 1.225, -0.055, x + 0.05, 1.315, 0.055, LEATHER, 0)
  for (const s of [-1, 1]) {
    b.lathe([x + 0.022, 1.325, s * 0.026], [x + 0.032, 1.20, s * 0.036], [[0, 0], [0, 0.015], [0.012, 0.016], [0.014, 0.013], [0.040, 0.014], [0.046, 0.021], [0.080, 0.022], [0.115, 0.027], [0.120, 0.027], [0.120, 0.021]], 9, LEATHER, 0.75)
    b.strap([[x + 0.014, 1.31, s * 0.045], onTrunk(s * 0.45, 1.39, 0.010), onTrunk(s * 0.75, 1.45, 0.010), [0.02, 1.497, s * 0.088]], [[1, 0, 0], [1, 0.3, s * 0.3], [0.6, 0.6, s * 0.6], [0, 0.4, s]], 0.010, 0.003, LEATHER)
  }
  b.rod([x + 0.026, 1.292, -0.022], [x + 0.026, 1.292, 0.022], 0.007, 0.007, 7, LEATHER, 0.8); b.rod([x + 0.027, 1.262, -0.026], [x + 0.027, 1.262, 0.026], 0.006, 0.006, 7, GUN)
}
/** Pistol in its leather case on the right hip. */
const holster = (b) => b.at(0.02, 0.92, 0.196 + hips(), PI / 2, () => { b.slab(-0.004, -0.11, -0.03, 0.03, 0.075, 0.045, LEATHER, 0.012, { bend: ([x, y, z]) => [x, y, y < -0.05 ? z * 0.6 : z] }); if (b.detail > 1) b.slab(-0.004, 0.01, -0.036, 0.037, 0.08, 0.050, LEATHER, 0.012, { shade: 0.85 }) })
/** The sheath of the bayonet on the left hip. */
const sheath = (b) => b.at(0, 0, -hips(), 0, () => { b.tube([[0.035, 1.0, -0.186], [0.03, 0.96, -0.196], [0.02, 0.84, -0.214], [0.005, 0.70, -0.232]], (t) => 0.017 - 0.006 * t, 7, LEATHER); b.ball([0.004, 0.692, -0.233], 0.013, 4, 6, GUN) })
/** A small spade in a canvas case on the seat. */
const spade = (b) => b.at(-0.205 - behind(), 0.93, 0.02, PI, () => { b.bag(-0.012, -0.10, -0.075, 0.026, 0.085, 0.075, WEBBING, 7, 0.05, 0.86); b.rod([0.036, 0.05, -0.13], [0.034, 0.05, 0.14], 0.013, 0.014, 8, STOCK); b.strap([[0.024, 0.085, 0.03], [0.050, 0.05, 0.03], [0.024, 0.0, 0.03]], [[1, 1, 0], [1, 0, 0], [1, -1, 0]], 0.016, 0.003, LEATHER) })
/** Leather cartridge pouches to either side of the buckle. */
function pouches(b, stuff = LEATHER, off = 0.004) {
  const fine = b.detail > 1
  for (const s of [-1, 1]) for (const k of fine ? [0.36, 0.86] : [0.55]) pouch(b, s * k, 0.965, 1.055, fine ? 0.038 : 0.07, 0.038, stuff, off)
}
/** A round bag for a drum of the machine gun. */
const drum = (b, r, wide) => { b.lathe([0, 0, 0], [1, 0, 0], [[0, 0], [0, r], [wide - 0.008, r * 1.02], [wide, r * 0.94], [wide, 0]], b.n(10, 8), WEBBING, 0.95); if (b.detail > 1) { b.lathe([wide * 0.45, 0, 0], [1, 0, 0], [[0, r], [0, r * 1.05], [0.014, r * 1.05], [0.014, r]], 10, WEBBING, 0.75); b.strap([[wide * 0.3, r * 1.03, 0], [wide + 0.003, r * 0.9, 0], [wide + 0.004, 0, 0]], [[0, 1, 0], [1, 0.6, 0], [1, 0, 0]], 0.02, 0.004, LEATHER); b.rivets([[wide + 0.006, 0.02, 0]], [1, 0, 0], 0.007, BRASS) } }
/** Two of them on the belt. */
const drums = (b) => { for (const a of [-0.62, 0.55]) { const [x, , z] = onTrunk(a, 1.02, -0.004), n = offTrunk(a, 1.06); b.at(x, 1.005, z, Math.atan2(n[2], n[0]), () => drum(b, 0.085, 0.052)) } }
/** A cotton belt of rounds over the right shoulder (`side` -1: over the left one). */
function rounds(b, side = 1, count = 13) {
  const way = [[-1.2, 1.05], [-0.8, 1.15], [-0.3, 1.27], [0.25, 1.36], [0.8, 1.42], [1.3, 1.455], [1.9, 1.45]].map(([a, y]) => [a * side, y]), off = side > 0 ? 0.010 : 0.015
  webbing(b, way, 0.05, off, WEBBING)
  if (b.detail > 1) for (let k = 0; k < count; k++) { const u = (k / (count - 1)) * 4.3, i = Math.floor(u), [a, y] = between(way[i], way[i + 1], u - i), p = onTrunk(a, y, off + 0.007), n = offTrunk(a, y), g = unit(minus(onTrunk(a + 0.05, y + 0.012 * side), onTrunk(a, y))), up = unit(cross(n, g)); b.lathe(plus(p, up, -0.034), plus(p, up), [[0, 0.0062], [0.046, 0.0062], [0.066, 0]], 4, BRASS) }
}
/** Rockets in a wooden rack on the back, nose up, one at each of `zs`. */
function rack(b, zs = [-0.098, 0, 0.098]) {
  const fine = b.detail > 1, half = zs[zs.length - 1] + 0.057
  b.slab(-0.20, 1.04, -0.14, -0.125, 1.42, 0.14, WEBBING, 0.02, { shade: 0.8 })
  for (const [y0, y1] of fine ? [[1.03, 1.05], [1.30, 1.32]] : [[1.03, 1.06]]) b.slab(-0.335, y0, -half, -0.19, y1, half, WOOD, 0.004)
  for (const z of zs) {
    const p = [-0.265, 1.05, z]
    b.lathe(p, [-0.272, 1.95, z * 1.04], fine ? [[0, 0], [0, 0.030], [0.02, 0.032], [0.09, 0.024], [0.10, 0.020], [0.27, 0.020], [0.29, 0.034], [0.32, 0.044], [0.37, 0.045], [0.38, 0.041], [0.47, 0.014], [0.50, 0.011], [0.505, 0]] : [[0, 0.03], [0.27, 0.02], [0.32, 0.045], [0.38, 0.042], [0.5, 0.01], [0.5, 0]], b.n(8, 5), OLIVE, 0.9)
    if (fine) for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.78; b.strap([plus(p, [Math.cos(a) * 0.03, 0.02, Math.sin(a) * 0.03]), plus(p, [Math.cos(a) * 0.03, 0.10, Math.sin(a) * 0.03])], [[-Math.sin(a), 0, Math.cos(a)], [-Math.sin(a), 0, Math.cos(a)]], 0.022, 0.002, GUN) }
  }
  if (!fine) return
  for (const z of [-half, half - 0.005]) b.slab(-0.335, 1.05, z, -0.31, 1.30, z + 0.006, WOOD, 0)
  b.strap([[-0.2, 1.21, -half - 0.003], [-0.318, 1.21, -half - 0.003], [-0.336, 1.21, 0], [-0.318, 1.21, half + 0.003], [-0.2, 1.21, half + 0.003]], [[0, 0, -1], [-1, 0, -1], [-1, 0, 0], [-1, 0, 1], [0, 0, 1]], 0.026, 0.004, LEATHER)
}
/** Pouches for the charges of the rockets. */
const charges = (b, stuff = WEBBING, half = 0.05) => { pouch(b, -0.45, 0.955, 1.075, half, 0.048, stuff); pouch(b, 0.45, 0.955, 1.075, half, 0.048, stuff) }
/** A pickaxe slung across the back. */
function pick(b) {
  b.tube([[-0.292, 1.04, 0.12], [-0.297, 1.25, 0.0], [-0.30, 1.50, -0.145]], 0.0155, b.n(8, 4), STOCK)
  b.loft([[-1, 0.004], [-0.75, 0.010], [-0.25, 0.018], [0, 0.026], [0.3, 0.018], [0.8, 0.012], [1, 0.006]].filter((_, i) => b.detail > 1 || i % 2 === 0 || i === 3).map(([u, w]) => { const c = [-0.301, 1.475 - 0.045 * u * u + u * 0.10, -0.13 + u * 0.20]; return range(4, (j) => { const a = (j / 4) * TAU + 0.78; return [c[0] + Math.cos(a) * w * 0.9, c[1] + Math.sin(a) * w, c[2] + Math.sin(a) * w * -0.5] }) }), GUN)
}
/** A coil of wire against the back at `x`. */
const coil = (b, x, y, k = 1) => { for (const [r, o] of b.detail > 1 ? [[0.10, 0], [0.094, 0.013], [0.104, 0.024], [0.09, 0.034]] : [[0.098, 0.012]]) b.tube(range(b.detail > 1 ? 18 : 9, (i) => { const a = (i / (b.detail > 1 ? 18 : 9)) * TAU; return [x - o - 0.01 * Math.sin(a * 3 + o * 90), y + Math.cos(a) * r * k, 0.02 + Math.sin(a) * r * k] }), b.detail > 1 ? 0.0055 : 0.014, b.n(5, 3), WEBBING, 0.8, true) }
/** Wire cutters behind the belt, and a bundle of explosive with its fuse on the right hip. */
function tools(b) {
  b.at(onTrunk(0, 1, 0)[0] + 0.03, 1.0, 0.0, 0, () => { for (const s of [-1, 1]) { b.tube([[0.012, -0.21, s * 0.026], [0.014, -0.12, s * 0.02], [0.012, -0.045, s * 0.004]], 0.0085, 6, LEATHER, 0.8); b.slab(0.004, -0.045, s * 0.002, 0.018, 0.012, s * 0.02, GUN, 0.003) } })
  b.at(0.03, 0.915, 0.205 + hips(), PI / 2, () => { for (const z of [-0.03, 0, 0.03]) b.rod([0.014, -0.085, z], [0.014, 0.075, z], 0.0145, 0.0145, 8, CANVAS); for (const y of [-0.05, 0.04]) b.slab(-0.004, y, -0.05, 0.032, y + 0.014, 0.05, LEATHER, 0.004); b.tube([[0.014, 0.075, 0], [0.03, 0.11, 0.01], [0.042, 0.06, 0.03], [0.036, -0.02, 0.055]], 0.0035, 4, DARK) })
}
/** A blanket rolled into a long sausage, worn over the left shoulder and tied on the right hip. */
function horseshoe(b, stuff) {
  const n = b.detail > 1 ? 18 : 9, way = range(n, (i) => { const a = (i / n) * TAU, y = 1.232 - 0.232 * Math.sin(a); return onTrunk(a, y, 0.036 + 0.012 * Math.max(-Math.sin(a), 0) - 0.012 * Math.max(Math.sin(a), 0)) })
  roll(b, way, 0.043, stuff, [2.4, 6.5, 11.2, 16.2].filter((k) => k < n), true)
}
/** The full pack of somebody who carries his house with him: a bedroll on top, a mess tin and all sorts tied on. It stands off by `x`. */
function bigPack(b, x, plain) {
  const fine = b.detail > 1
  b.at(-x, 0, 0, 0, () => {
    b.bag(-0.205, 1.03, -0.165, 0, 1.415, 0.165, WEBBING, 11, 0.06, 0.82)
    roll(b, [[-0.10, 1.468, -0.235], [-0.105, 1.478, -0.08], [-0.105, 1.478, 0.08], [-0.10, 1.468, 0.235]], 0.066, BLANKET, [0.55, 2.45])
    if (!fine) return
    b.slab(-0.217, 1.24, -0.167, -0.01, 1.42, 0.167, WEBBING, 0.03, { shade: 0.74 })
    for (const z of [-0.09, 0.09]) { b.strap([[-0.218, 1.40, z], [-0.221, 1.30, z], [-0.213, 1.18, z], [-0.207, 1.06, z]], range(4, () => [-1, 0, 0]), 0.018, 0.004, LEATHER); b.slab(-0.224, 1.195, z - 0.013, -0.216, 1.218, z + 0.013, BRASS, 0.002) }
    // A rolled ground sheet underneath and pockets at the sides.
    roll(b, [[-0.09, 0.985, -0.17], [-0.095, 0.98, -0.05], [-0.095, 0.98, 0.05], [-0.09, 0.985, 0.17]], 0.045, CAPE, [0.5, 2.5])
    b.bag(-0.165, 1.06, 0.150, -0.045, 1.23, 0.215, WEBBING, 13, 0.05, 0.9)
    if (plain) return
    b.lathe([-0.215, 1.315, 0], [-1, 1.315, 0], [[0, 0.062], [0.045, 0.062], [0.047, 0.066], [0.056, 0.066], [0.060, 0.058], [0.060, 0]], 10, HELMET); b.strap([[-0.22, 1.385, 0], [-0.275, 1.383, 0], [-0.279, 1.315, 0], [-0.277, 1.247, 0], [-0.213, 1.243, 0]], [[-0.3, 1, 0], [-1, 1, 0], [-1, 0, 0], [-1, -1, 0], [0, -1, 0]], 0.014, 0.003, LEATHER)
  })
}

/** What each trade carries on back, belt and chest, in every style. */
const KITS = {
  field(b, role) {
    const fine = b.detail > 1
    yoke(b, role === ROLE.SAPPER ? LEATHER : WEBBING)
    belt(b, role === ROLE.RIFLE || role === ROLE.SAPPER ? LEATHER : WEBBING)
    bottle(b)
    if (role !== ROLE.MACHINE_GUN && role !== ROLE.ROCKET) sack(b)
    b.at(-behind(), 0, 0, 0, () => {
      if (role === ROLE.RIFLE) {
        // A square pack with the greatcoat rolled round it, its mess tin on the flap.
        b.bag(-0.285, 1.10, -0.145, -0.115, 1.405, 0.145, WEBBING, 1, 0.05, 0.8)
        roll(b, fine ? [[-0.215, 1.09, -0.178], [-0.215, 1.2, -0.184], [-0.215, 1.31, -0.184], [-0.215, 1.40, -0.166], [-0.215, 1.447, -0.115], [-0.215, 1.46, -0.04], [-0.215, 1.46, 0.04], [-0.215, 1.447, 0.115], [-0.215, 1.40, 0.166], [-0.215, 1.31, 0.184], [-0.215, 1.2, 0.184], [-0.215, 1.09, 0.178]] : [[-0.215, 1.1, -0.18], [-0.215, 1.36, -0.18], [-0.215, 1.45, -0.1], [-0.215, 1.45, 0.1], [-0.215, 1.36, 0.18], [-0.215, 1.1, 0.18]], 0.044, BLANKET, [1.2, 4.4, 6.6, 9.8])
        if (!fine) return
        b.slab(-0.297, 1.24, -0.147, -0.12, 1.41, 0.147, WEBBING, 0.03, { shade: 0.72 })
        for (const z of [-0.08, 0.08]) { b.strap([[-0.298, 1.385, z], [-0.300, 1.30, z], [-0.292, 1.20, z], [-0.288, 1.12, z]], range(4, () => [-1, 0, 0]), 0.018, 0.004, LEATHER); b.slab(-0.303, 1.205, z - 0.013, -0.296, 1.228, z + 0.013, BRASS, 0.002) }
        b.lathe([-0.298, 1.315, 0], [-1, 1.315, 0], [[0, 0.062], [0.045, 0.062], [0.047, 0.066], [0.056, 0.066], [0.060, 0.058], [0.060, 0]], 10, HELMET); b.strap([[-0.30, 1.385, 0], [-0.36, 1.383, 0], [-0.362, 1.315, 0], [-0.36, 1.247, 0], [-0.296, 1.243, 0]], [[-0.3, 1, 0], [-1, 1, 0], [-1, 0, 0], [-1, -1, 0], [0, -1, 0]], 0.014, 0.003, LEATHER)
      } else if (role === ROLE.MACHINE_GUN) {
        // One more drum slung on the back, and a rolled blanket.
        b.bag(-0.262, 1.10, -0.15, -0.115, 1.35, 0.15, WEBBING, 2, 0.06, 0.74)
        b.at(-0.262, 1.215, 0, PI, () => drum(b, 0.112, 0.055))
        roll(b, [[-0.195, 1.408, -0.2], [-0.2, 1.418, -0.08], [-0.2, 1.418, 0.08], [-0.195, 1.408, 0.2]], 0.062, BLANKET, [0.6, 2.4])
      } else if (role === ROLE.ROCKET) {
        rack(b)
        if (fine) roll(b, [[-0.215, 0.965, -0.15], [-0.22, 0.96, -0.05], [-0.22, 0.96, 0.05], [-0.215, 0.965, 0.15]], 0.052, CAPE, [0.5, 2.5])
      } else {
        b.bag(-0.275, 1.08, -0.15, -0.115, 1.41, 0.15, WEBBING, 3, 0.06, 0.78)
        pick(b)
        if (!fine) return
        coil(b, -0.29, 1.235)
        for (const z of [-0.105, 0.115]) b.strap([[-0.25, 1.415, z], [-0.283, 1.37, z], [-0.287, 1.24, z], [-0.281, 1.10, z]], [[-1, 1, 0], [-1, 0, 0], [-1, 0, 0], [-1, 0, 0]], 0.02, 0.004, LEATHER)
      }
    })
    if (role === ROLE.RIFLE) { pouches(b); if (fine) { sheath(b); spade(b) } }
    if (role === ROLE.MACHINE_GUN) { drums(b); if (fine) { holster(b); rounds(b) } }
    if (role === ROLE.ROCKET) charges(b)
    if (role === ROLE.SAPPER) { charges(b, LEATHER, 0.055); if (fine) tools(b) }
  },
  /** Over a greatcoat: no pack, but the blanket slung round the body. */
  coat(b, role) {
    const fine = b.detail > 1
    belt(b, LEATHER, 0.009)
    if (role === ROLE.RIFLE || role === ROLE.SAPPER) horseshoe(b, BLANKET)
    else yoke(b, LEATHER)
    b.at(-0.075, 0, -0.012, 0, () => b.at(-0.03, 0, -0.212 - hips(), 0.35, () => { b.bag(-0.10, 0.79, -0.045, 0.10, 0.975, 0.04, WEBBING, 4, 0.07, 0.9); if (fine) { b.slab(-0.101, 0.89, -0.052, 0.101, 0.98, 0.041, WEBBING, 0.012, { shade: 0.8 }); b.rivets([[0, 0.905, -0.053]], [0, 0, -1], 0.007, BRASS) } }))
    if (role === ROLE.RIFLE) { pouches(b, LEATHER, 0.013); if (fine) { sheath(b); bottle(b, 2.35); spade(b) } }
    if (role === ROLE.MACHINE_GUN) {
      drums(b); rounds(b); if (fine) { rounds(b, -1); holster(b) }
      b.at(-0.135 - behind(), 1.24, 0, PI, () => drum(b, 0.125, 0.06))
      if (fine) roll(b, [[-0.185, 1.045, -0.17], [-0.19, 1.04, -0.05], [-0.19, 1.04, 0.05], [-0.185, 1.045, 0.17]], 0.045, BLANKET, [0.5, 2.5])
    }
    if (role === ROLE.ROCKET) { b.at(-behind(), 0, 0, 0, () => rack(b)); charges(b, LEATHER); if (fine) bottle(b, 2.35) }
    if (role === ROLE.SAPPER) { charges(b, LEATHER, 0.055); b.at(0.075 - behind(), 0, 0, 0, () => pick(b)); if (fine) { tools(b); spade(b) } }
  },
  /** In shirtsleeves: braces, a belt, and the least one can do with. */
  light(b, role) {
    const fine = b.detail > 1
    // Braces, crossed on the back.
    for (const s of [-1, 1]) webbing(b, (fine ? [[0.62, 1.03], [0.60, 1.12], [0.60, 1.22], [0.64, 1.32], [0.80, 1.40], [1.1, 1.445], [1.55, 1.464], [2.05, 1.445], [2.45, 1.37], [2.85, 1.27], [3.14, 1.18], [3.45, 1.08], [3.62, 1.02]] : [[0.6, 1.03], [0.6, 1.24], [0.8, 1.4], [1.5, 1.464], [2.3, 1.4], [3.14, 1.18], [3.6, 1.02]]).map(([a, y]) => [a * s, y]), 0.027, 0.012, LEATHER, 0.003)
    belt(b, role === ROLE.MACHINE_GUN ? WEBBING : LEATHER)
    bottle(b, role === ROLE.RIFLE ? -2.2 : 2.15)
    if (role === ROLE.RIFLE) {
      // A cotton bandolier with its pockets full, and a small bag behind.
      const way = fine ? [[-1.45, 1.0], [-1.1, 1.09], [-0.75, 1.17], [-0.38, 1.245], [0.02, 1.315], [0.45, 1.38], [0.9, 1.43], [1.4, 1.458], [1.95, 1.445], [2.4, 1.37], [2.8, 1.27], [3.3, 1.14], [3.9, 1.03], [4.5, 0.98], [4.83, 1.0]] : [[-1.45, 1.0], [-0.75, 1.17], [0.02, 1.315], [0.9, 1.43], [1.95, 1.445], [2.8, 1.27], [3.9, 1.03], [4.83, 1.0]]
      webbing(b, way, 0.046, 0.007, WEBBING)
      for (const [a, y] of fine ? [[-1.05, 1.10], [-0.66, 1.19], [-0.26, 1.27], [0.16, 1.34]] : []) {
        const p = onTrunk(a, y, 0.008), n = offTrunk(a, y), g = unit(minus(onTrunk(a + 0.05, y + 0.0095), onTrunk(a - 0.05, y - 0.0095))), up = unit(cross(g, n)), on = (u, v, w) => plus(plus(plus(p, g, u), up, v), n, w)
        b.slab(-0.036, -0.029, 0, 0.036, 0.029, 0.020, WEBBING, 0.009, { bend: ([u, v, w]) => on(u, v, w), shade: 0.95 }); b.rivets([on(0, -0.012, 0.020)], n, 0.006, BRASS)
      }
      if (!fine) b.strap([[-0.9, 1.13], [-0.3, 1.26], [0.3, 1.36]].map(([a, y]) => onTrunk(a, y, 0.012)), [[-0.9, 1.13], [-0.3, 1.26], [0.3, 1.36]].map(([a, y]) => offTrunk(a, y)), 0.06, 0.014, WEBBING, 0.92)
      b.at(-0.115 - behind(), 0, 0.125, PI - 0.5, () => { b.bag(0, 0.80, -0.085, 0.07, 0.965, 0.085, WEBBING, 5, 0.07, 0.88); if (fine) { b.slab(0.005, 0.885, -0.087, 0.078, 0.97, 0.087, WEBBING, 0.012, { shade: 0.76 }); b.rivets([[0.079, 0.90, 0]], [1, 0, 0], 0.007, BRASS) } })
      if (fine) sheath(b)
    }
    if (role === ROLE.MACHINE_GUN) { drums(b); rounds(b); rounds(b, -1); if (fine) holster(b) }
    if (role === ROLE.ROCKET) { b.at(0.012 - behind(), 0, 0, 0, () => rack(b, [-0.052, 0.052])); yoke(b, WEBBING); charges(b) }
    if (role === ROLE.SAPPER) { b.at(0.13, 0, 0, 0, () => pick(b)); coil(b, -0.155, 1.20, 1.15); charges(b, LEATHER, 0.055); if (fine) tools(b); sack(b) }
  },
  /** Under a rain cape, with everything he owns on his back. */
  cape(b, role) {
    const fine = b.detail > 1, x = 0.180 + behind() * 0.6
    belt(b, role === ROLE.RIFLE || role === ROLE.SAPPER ? LEATHER : WEBBING)
    cape(b, CAPE)
    if (role === ROLE.ROCKET) { b.at(-0.062 - behind(), 0, 0, 0, () => { rack(b); if (fine) roll(b, [[-0.225, 0.965, -0.17], [-0.23, 0.96, -0.05], [-0.23, 0.96, 0.05], [-0.225, 0.965, 0.17]], 0.055, BLANKET, [0.5, 2.5]) }); charges(b); return }
    bigPack(b, x, role !== ROLE.RIFLE)
    if (role === ROLE.RIFLE) pouches(b)
    if (role === ROLE.MACHINE_GUN) { drums(b); b.at(-x - 0.215, 1.23, 0, PI, () => drum(b, 0.112, 0.055)) }
    if (role === ROLE.SAPPER) { b.at(-x + 0.085, 0, 0, 0, () => pick(b)); charges(b, LEATHER, 0.055) }
  },
  /** Those who lead: a cross belt, a case for maps, field glasses. */
  lead(b, role, cut) {
    const fine = b.detail > 1
    belt(b, LEATHER, cut === 'quilt' ? 0.013 : 0)
    satchel(b, -1, LEATHER)
    if (role === ROLE.RIFLE) { glasses(b); if (fine) { holster(b); bottle(b, 2.5); webbing(b, [[2.9, 1.03], [2.75, 1.2], [2.45, 1.36], [2.0, 1.445]], 0.026, 0.006, LEATHER) } else { bottle(b, 2.5); holster(b) } }
    if (role === ROLE.MACHINE_GUN) { glasses(b); drums(b); b.at(-0.125 - behind(), 1.24, 0, PI, () => drum(b, 0.12, 0.06)); if (fine) { holster(b); rounds(b, -1) } }
    if (role === ROLE.ROCKET) { yoke(b, WEBBING); b.at(-behind() - 0.006, 0, 0, 0, () => rack(b)); charges(b); if (fine) holster(b) }
    if (role === ROLE.SAPPER) { satchel(b, 1, WEBBING); charges(b, LEATHER, 0.055); b.at(0.02 - behind(), 0, 0, 0, () => { b.bag(-0.24, 1.10, -0.14, -0.13, 1.36, 0.14, WEBBING, 6, 0.06, 0.82); coil(b, -0.245, 1.23, 1.1) }) }
  },
}

/** The styles of soldier. What differs between the trades is a list: rifle, machine gun, rocket, sapper. `size` is the range of how large they are drawn. */
const LOOKS = [
  // As the army sent them out: tunic, short coat or leather jerkin, a steel bowl, puttees.
  { size: [0.90, 1.09], build: ['middling', 'strong', 'middling', 'lean'], coat: [CLOTH, WOOL, CLOTH, LEATHER], cut: ['tunic', 'short', 'tunic', 'jerkin'], sleeve: [CLOTH, WOOL, CLOTH, CLOTH], trousers: CLOTH, thigh: 'plain', legs: 'puttees', hat: [['bowl', 0], ['bowl', 1], ['bowl', 2], ['bowl', 3]], beard: [1, 2, 0, 2], face: [0, 3, 2, 4], kit: 'field' },
  // Tall men in long greatcoats with the collar up.
  { size: [0.94, 1.12], build: ['lean', 'middling', 'lean', 'middling'], coat: WOOL, cut: 'coat', sleeve: WOOL, trousers: TROUSERS, thigh: 'plain', legs: ['puttees', 'boots', 'puttees', 'boots'], hat: [['comb', 0], ['flaps', 0], ['comb', 0], ['knit', 0]], beard: [2, 3, 1, 3], face: [1, 4, 2, 3], kit: 'coat', gloves: [0, 1, 1, 0], scarf: [0, 0, 1, 1] },
  // Young ones in shirtsleeves, with hardly any kit.
  { size: [0.88, 1.07], build: ['slim', 'middling', 'slim', 'slim'], coat: SHIRT, cut: 'shirt', bare: true, sleeve: SHIRT, trousers: TROUSERS, thigh: ['plain', 'patched', 'plain', 'patched'], legs: ['loose', 'gaiters', 'puttees', 'loose'], hat: [['none', 0], ['boat', 0], ['soft', 0], ['none', 1]], beard: [0, 1, 0, 4], face: [2, 0, 2, 1], kit: 'light' },
  // Heavy men under a rain cape, with a full pack.
  { size: [0.91, 1.10], build: 'stout', coat: CLOTH, cut: 'tunic', sleeve: CLOTH, trousers: CLOTH, thigh: 'plain', legs: 'gaiters', hat: [['pot', 0], ['pot', 1], ['pot', 2], ['pot', 1]], beard: [2, 1, 3, 4], face: 3, kit: 'cape' },
  // Those who lead: peaked cap, breeches, tall boots, a case for maps.
  { size: [0.90, 1.11], build: ['lean', 'strong', 'middling', 'lean'], coat: [CLOTH, LEATHER, CLOTH, CLOTH], cut: ['tunic', 'jerkin', 'quilt', 'tunic'], sleeve: CLOTH, trousers: TROUSERS, thigh: 'breeches', legs: 'boots', hat: [['peaked', 0], ['peaked', 1], ['soft', 0], ['peaked', 0]], beard: [2, 4, 1, 0], face: [1, 4, 3, 0], kit: 'lead' },
]
/** For each style: how small and how large its men are. */
export const STYLES = LOOKS.map((l) => l.size)
/** One man of a style, with what his trade makes of it. */
const lookOf = (style, role) => Object.fromEntries(Object.entries(LOOKS[style]).map(([k, v]) => [k, Array.isArray(v) && k !== 'size' ? v[role] : v]))

/** Joints of the arms, the same for every trade but the rocket men, who hold theirs a little higher. */
const ARMS = (low) => ({ elbowR: [0.12, 1.2 + low, 0.25], handR: [0.24, 1.33 + low, 0.12], elbowL: [0.24, 1.24 + low, -0.17], handL: [0.52, 1.35 + low, 0.05] })

/** The soldier seen from far away: his outline and his colours, no more. */
function distant(role, look) {
  const b = new Model(0), { elbowR, handR, elbowL, handL } = ARMS(role === ROLE.ROCKET ? 0.02 : 0), { arm, leg, wide, deep } = build
  const coat = look.cut === 'coat', short = look.cut === 'short', shirt = look.cut === 'shirt', caped = look.kit === 'cape', kit = look.kit
  const ring = (n, y, off = 0) => range(n, (j) => onTrunk(((j + 0.5) / n) * TAU, y, off))
  const round = (n, y, f, k, s, x = 0) => range(n, (j) => { const a = ((j + 0.5) / n) * TAU, c = Math.cos(a); return [x + c * (c > 0 ? f : k), y, Math.sin(a) * s] })
  const legs = { puttees: [WEBBING, 0.76, 0.066, 0.052], boots: [LEATHER, 0.8, 0.074, 0.054], gaiters: [WEBBING, 0.9, 0.074, 0.056], loose: [look.trousers, 1, 0.069, 0.072] }[look.legs]
  for (const [z, bone] of [[-0.105, 2], [0.105, 4]]) {
    b.part(bone, () => {
      if (coat || short) { tail(b, Math.sign(z), coat, look.coat); if (short) b.rod([0, 0.72, z], [0, 0.47, z], 0.084, 0.071, 4, look.trousers, 0.9, 0) }
      else b.rod([0, look.thigh === 'breeches' ? 0.85 : 0.96, z * 0.95], [0, 0.47, z], (look.thigh === 'breeches' ? 0.112 : 0.100) * leg, 0.072 * leg, 5, look.trousers, 1, 0)
    })
    b.part(bone + 1, () => {
      b.rod([0, 0.50, z], [-0.012, 0.10, z], legs[2] * leg, legs[3] * leg, 5, legs[0], legs[1], 0)
      // A boot: a wedge without its sole.
      const p = (x, y, w) => [x, y, z + w + Math.sign(z) * 0.1 * Math.max(x, 0)], A = [p(-0.098, 0, 0.04), p(0.172, 0, 0.042), p(0.172, 0, -0.042), p(-0.098, 0, -0.04)], B = [p(-0.092, 0.125, 0.036), p(0.066, 0.095, 0.036), p(0.066, 0.095, -0.036), p(-0.092, 0.125, -0.036)]
      for (let i = 0; i < 4; i++) b.outward([A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]], [0.03, 0.05, z], LEATHER, 0.66)
    })
  }
  b.part(1, () => {
    const dark = (i) => [0.95, 0.78, 1, 1, 1][i], sides = caped ? 5 : 7
    if (shirt) { b.loft([[0.85, 0.66, 0.80], [0.92, 0.84, 0.98], [1.02, 1, 1]].map(([y, k, w]) => ring(7, y).map((p) => [p[0] * k, y, p[2] * w])), look.trousers, { shade: 0.95 }); b.loft([1.0, 1.10, 1.32, 1.42, 1.485].map((y) => ring(7, y)), look.coat, { shade: (i) => (i ? 1 : 0.72) }) }
    else b.loft([coat || short ? 0.89 : 0.785, 1.005, 1.12, 1.36, 1.485].map((y) => ring(sides, y, look.cut === 'quilt' ? 0.012 : caped ? 0.012 : 0)), look.coat, { shade: dark })
    if (coat) b.loft([round(6, 1.46, 0.112, 0.124, 0.13), round(6, 1.55, 0.086, 0.094, 0.098)], look.coat, { shade: 0.9 })
    const back = behind()
    if (caped) {
      const at = (j, a0) => a0 + (j / 6) * (TAU - a0 * 2)
      b.loft([[1.535, 0.092, 0.10, 0.5], [1.462, 0.150, 0.262, 0.9], [1.20, 0.186, 0.316, 1.2], [0.86, 0.226, 0.326, 1.42]].map(([y, k, s, a0]) => range(7, (j) => { const a = at(j, a0); return [Math.cos(a) * k * 1.06, y + (y < 0.9 ? 0.05 * Math.sin(a) ** 2 : 0), Math.sin(a) * s * 1.04] })), CAPE, { open: true, toward: (i, j) => [Math.cos(at(j, 1)), 0.3, Math.sin(at(j, 1))] })
      if (role !== ROLE.ROCKET) { b.box(-0.395, 0.96, -0.165, -0.19, 1.41, 0.165, WEBBING, 0.8); b.rod([-0.29, 1.475, -0.235], [-0.29, 1.475, 0.235], 0.068, 0.068, 4, BLANKET, 1, 0) }
    } else if (kit === 'field' && role !== ROLE.ROCKET) b.box(-0.285 - back, 1.08, -0.16, -0.12, role === ROLE.RIFLE ? 1.47 : 1.41, 0.16, WEBBING, 0.82)
    if (kit === 'coat' && (role === ROLE.RIFLE || role === ROLE.SAPPER)) b.tube(range(6, (i) => { const a = ((i + 0.5) / 6) * TAU; return onTrunk(a, 1.232 - 0.22 * Math.sin(a), 0.045) }), 0.046, 3, BLANKET, 1, true)
    if ((kit === 'coat' || kit === 'lead') && role === ROLE.MACHINE_GUN) b.lathe([-0.13 - back, 1.24, 0], [-1, 1.24, 0], [[0, 0.125], [0.06, 0.12], [0.06, 0]], 6, WEBBING, 0.95)
    if (role === ROLE.ROCKET) for (const z of kit === 'light' ? [-0.055, 0.055] : [-0.098, 0, 0.098]) b.lathe([-0.265 - back - (caped ? 0.062 : 0), 1.05, z], [-0.272 - back - (caped ? 0.062 : 0), 2, z], [[0, 0.030], [0.32, 0.046], [0.5, 0]], 3, OLIVE, 0.9)
    if (kit === 'lead') b.box(-0.145, 0.75, -0.262, 0.105, 0.96, -0.19, LEATHER, 0.92)
    if (kit === 'light' && role === ROLE.SAPPER) b.lathe([-0.15, 1.20, 0.02], [-1, 1.20, 0.02], [[0, 0.115], [0.03, 0.115]], 6, WEBBING, 0.75)
  })
  b.part(11, () => {
    b.loft([round(5, 1.47, 0.058, 0.060, 0.058), round(5, 1.52, 0.104, 0.058, 0.060, 0.01), round(5, 1.59, 0.115, 0.096, 0.080, 0.012), round(5, 1.675, 0.104, 0.100, 0.082, 0.012)], SKIN, { shade: 0.95 })
    if (look.beard > 2) b.loft([[1.50, 0.112, 0.062], [1.575, 0.116, 0.078]].map(([y, f, s]) => [[0.02, y + 0.02, -s], [f, y, -0.03], [f, y, 0.03], [0.02, y + 0.02, s]]), HAIR, { open: true, toward: [1, 0, 0] })
    // Radius to the front, back and side, height, for each ring of the hat.
    const [paint, tone, rows, n = 7] = {
      bowl: [look.hat[1] === 1 ? WEBBING : HELMET, look.hat[1] === 1 ? 0.84 : 1, [[0.153, 0.150, 1.66], [0.122, 0.116, 1.685], [0.098, 0.094, 1.752], [0, 0, 1.784]]], comb: [HELMET, 1, [[0.156, 0.130, 1.655], [0.119, 0.112, 1.68], [0.092, 0.080, 1.765], [0, 0, 1.80]]],
      pot: [HELMET, 1, [[0.138, 0.122, 1.645], [0.123, 0.113, 1.71], [0.086, 0.080, 1.772], [0, 0, 1.795]]], peaked: [CLOTH, 0.95, [[0.110, 0.084, 1.655], [0.142, 0.116, 1.735], [0.13, 0.105, 1.752], [0, 0, 1.752]]], soft: [CLOTH, 0.95, [[0.106, 0.082, 1.65], [0.116, 0.092, 1.72], [0.06, 0.05, 1.752], [0, 0, 1.755]]],
      boat: [CLOTH, 0.95, [[0.108, 0.084, 1.668], [0.106, 0.070, 1.72], [0.095, 0.012, 1.764]]], knit: [BLANKET, 0.92, [[0.116, 0.092, 1.64], [0.114, 0.090, 1.69], [0.075, 0.062, 1.752], [0, 0, 1.776]]], flaps: [FUR, 1, [[0.114, 0.096, 1.632], [0.127, 0.104, 1.715], [0.08, 0.066, 1.765], [0, 0, 1.778]]], none: [HAIR, 1, [[0.100, 0.082, 1.64], [0.106, 0.084, 1.69], [0.068, 0.058, 1.752], [0, 0, 1.774]]],
    }[look.hat[0]]
    const slope = { none: 0.055, knit: 0.02, flaps: 0.028, pot: 0.012 }[look.hat[0]] ?? 0, dip = look.hat[0] === 'flaps' ? 0.075 : 0
    b.loft(rows.map(([r, s, y], i) => range(n, (j) => { const a = (j / n) * TAU; return [0.01 + Math.cos(a) * r, y + (i ? 0 : slope * Math.cos(a) - dip * Math.sin(a) ** 2), Math.sin(a) * s] })), paint, { shade: tone })
    if (look.hat[0] === 'peaked' || look.hat[0] === 'soft') b.face([[0.095, 1.662, 0.07], [0.165, 1.638, 0.035], [0.165, 1.638, -0.035], [0.095, 1.662, -0.07]], look.hat[0] === 'soft' ? CLOTH : LEATHER, 0.75)
  })
  const lower = look.bare ? SKIN : look.sleeve, thin = look.bare ? 0.88 : 1
  const upper = (p, q) => b.lathe(p, q, [[-0.055, 0], [0, 0.068 * arm], [Math.hypot(...minus(q, p)), 0.055 * arm]], 4, look.sleeve), fore = (p, q, palm) => { b.rod(p, q, 0.055 * arm * thin, 0.041 * arm * thin, 4, lower, 1, 0); b.ball(plus(q, palm), 0.046, 2, 4, look.gloves ? BLANKET : SKIN) }
  b.part(9, () => upper([0, 1.42, 0.21], elbowR))
  b.part(10, () => fore(elbowR, handR, [-0.008, 0.022, -0.012]))
  b.part(7, () => upper([0, 1.42, -0.21], elbowL))
  b.part(8, () => fore(elbowL, handL, [0.006, 0.024, 0.028]))
  b.part(6, () => {
    const z = 0.1
    if (role === ROLE.RIFLE) { b.lathe([-0.09, 1.343, z], [0.81, 1.396, z], [[0, 0.050], [0.27, 0.028], [0.90, 0.022]], 4, STOCK); b.rod([0.24, 1.420, z], [1.1, 1.421, z], 0.018, 0.013, 3, GUN, 1, 0); b.rod([0.86, 1.388, z], [1.36, 1.386, z], 0.017, 0.003, 3, STEEL, 0.8, 0) }
    else if (role === ROLE.MACHINE_GUN) { b.rod([-0.15, 1.325, z], [0.16, 1.385, z], 0.056, 0.036, 3, STOCK, 1, 0); b.rod([0.13, 1.395, z], [0.64, 1.395, z], 0.050, 0.050, 4, GUN, 1, 0); b.lathe([0.6, 1.4, z], [2, 1.4, z], [[0, 0.050], [0.70, 0.036], [0.72, 0]], 5, GUN); b.lathe([0.42, 1.446, z], [0.42, 2, z], [[0, 0.130], [0.04, 0.126], [0.05, 0]], 5, GUN) }
    else if (role === ROLE.ROCKET) { b.lathe([-0.74, 1.54, 0.2], [2, 1.54, 0.2], [[0, 0.095], [0.12, 0.064], [1.47, 0.064]], 5, HELMET); b.lathe([0.72, 1.54, 0.2], [2, 1.54, 0.2], [[0, 0.03], [0.14, 0.085], [0.40, 0]], 5, OLIVE, 0.92) }
    else {
      const A = [-0.16, 1.285, 0.158], B = [0.98, 1.41, 0.022], d = unit(minus(B, A)), [across, up] = square(d), on = (k, w) => plus(plus(plus(A, d, k), across, w), up, w ? 0 : -0.012)
      b.rod(on(0.28, 0), B, 0.019, 0.019, 3, STOCK, 1, 0); b.face([on(1.08, 0), on(1.15, 0.1), on(1.32, 0.08), on(1.40, 0)], GUN, 1.4); b.face([on(1.08, 0), on(1.40, 0), on(1.32, -0.08), on(1.15, -0.1)], GUN, 1.4)
    }
  })
  return b
}

/** A soldier. Hip 0.92, knee 0.48, shoulder 1.42, whatever his style: 0 field dress, 1 greatcoat, 2 shirtsleeves, 3 rain cape and full pack, 4 a leader. */
export function human(role, detail, style = 0) {
  const look = lookOf(style, role)
  build = BUILDS[look.build]
  const b = detail ? soldier(role, new Model(+detail), look) : distant(role, look)
  build = BUILDS.middling
  return b.geometry()
}
function soldier(role, b, look) {
  const { elbowR, handR, elbowL, handL } = ARMS(role === ROLE.ROCKET ? 0.02 : 0), glove = look.gloves ? BLANKET : SKIN
  for (const [side, bone] of [[-1, 2], [1, 4]]) {
    b.part(bone, () => { thigh(b, side * 0.105, side, look.trousers, look.thigh); if (look.cut === 'coat' || look.cut === 'short') tail(b, side, look.cut === 'coat', look.coat) })
    b.part(bone + 1, () => shin(b, side * 0.105, side, look.legs, look.trousers))
  }
  b.part(1, () => { trunk(b, look.coat, false, look.cut); if (look.scarf) scarf(b, BLANKET); KITS[look.kit](b, role, look.cut) })
  b.part(11, () => head(b, look.hat, look.beard, FACES[look.face]))
  // Both arms, bent to the weapon, and what each hand holds: a stock lies along, a grip stands up.
  const hold = {
    [ROLE.RIFLE]: [[[0.222, 1.374, 0.1], [1, 0.08, 0], [0, -0.75, 0.66], 0.0225, -1, 1], [[0.53, 1.396, 0.1], [1, 0, 0], [0, -0.9, -0.42], 0.030, 1, 0.68]],
    [ROLE.MACHINE_GUN]: [[[0.247, 1.315, 0.1], [0.22, 1, 0], [-0.62, 0, 0.75], 0.019, -1, 1], [[0.53, 1.392, 0.1], [1, 0, 0], [0, -0.9, -0.42], 0.044, 1, 0.75]],
    [ROLE.ROCKET]: [[[0.247, 1.385, 0.128], [0.12, 1, 0.3], [-0.62, 0, 0.75], 0.021, -1, 1], [[0.53, 1.385, 0.106], [0, 1, 0.55], [-0.5, 0, -0.8], 0.021, 1, 1]],
    [ROLE.SAPPER]: [[[0.225, 1.327, 0.112], [1, 0.11, -0.12], [-0.1, -0.7, 0.66], 0.018, -1, 1], [[0.53, 1.361, 0.076], [1, 0.11, -0.12], [0, -0.85, -0.5], 0.018, 1, 1]],
  }[role], lower = look.bare ? bareArm : forearm
  b.part(9, () => upperArm(b, [0, 1.42, 0.21], elbowR, look.sleeve, 3))
  b.part(10, () => { lower(b, elbowR, handR, look.sleeve, 5); hand(b, ...hold[0], handR, glove) })
  b.part(7, () => upperArm(b, [0, 1.42, -0.21], elbowL, look.sleeve, 9))
  b.part(8, () => { lower(b, elbowL, handL, look.sleeve, 11); hand(b, ...hold[1], handL, glove) })
  b.part(6, () => [rifle, lewis, launcher, shovel][role](b))
  return b
}

// --- Vehicles ---

/** A tyre on its rim, its outer face towards `side`. Lug nuts and treads only close to the camera, and not on a `plain` one behind another. */
function wheel(b, x, y, z, r, wide, side, { rim = 0.56, holes = false, tread = true, plain = false } = {}) {
  const fine = b.detail > 1 && !plain, m = plain ? 11 : b.n(18, 11), w = wide / 2, a = [x, y, z - side * w], out = [x, y, z + side * w], k = rim * r
  b.lathe(a, out, fine ? [[0.012, k], [0, r * 0.80], [0.018, r * 0.93], [0.05, r * 0.975], [wide - 0.05, r * 0.975], [wide - 0.018, r * 0.93], [wide, r * 0.80], [wide - 0.012, k]] : [[0.01, k], [0.03, r * 0.96], [wide - 0.03, r * 0.96], [wide - 0.01, k]], m, RUBBER)
  b.lathe(a, out, fine ? [[wide * 0.3, 0], [0.02, k]] : [[wide * 0.35, 0], [wide * 0.35, k]], fine ? 12 : 7, DARK)
  b.lathe(a, out, fine ? [[wide - 0.016, k * 0.98], [wide - 0.002, k * 1.03], [wide - 0.02, k * 0.9], [wide * 0.62, k * 0.84], [wide * 0.78, k * 0.52], [wide * 0.80, k * 0.40], [wide * 0.80 + 0.035, k * 0.32], [wide * 0.80 + 0.045, 0]] : [[wide - 0.02, k], [wide * 0.7, k * 0.8], [wide * 0.85, k * 0.4], [wide * 0.95, 0]], fine ? 16 : 9, OLIVE, 0.9)
  if (!fine || !tread) return
  const n = [0, 0, side], ring = (count, d, deep, turn = 0) => range(count, (i) => { const q = (i / count) * TAU + turn; return [x + Math.cos(q) * d, y + Math.sin(q) * d, z + side * (deep - w)] })
  b.rivets(ring(6, k * 0.62, wide * 0.735), n, 0.017, GUN)
  if (holes) for (const [hx, hy, hz] of ring(6, k * 0.70, wide * 0.70, 0.52)) b.lathe([hx, hy, hz], [hx, hy, hz + side], [[0.003, k * 0.105], [0.0035, 0]], 7, DARK)
  for (let i = 0; i < 16; i++) for (const s of [-1, 1]) {
    // Bars of tread, left and right in turn. Their inner side is inside the tyre and is left out.
    const q = ((i + (s > 0 ? 0.5 : 0)) / 16) * TAU, c = Math.cos(q), d = Math.sin(q), t = r * 0.042, at = (u, h, e) => [x + c * h - d * u, y + d * h + c * u, z + e], e0 = s * w * 0.10, e1 = s * w * 0.94, skew = t * 0.9
    const top = [at(-t - skew, r, e0), at(t - skew, r, e0), at(t + skew, r * 0.985, e1), at(-t + skew, r * 0.985, e1)], low = [at(-t - skew, r * 0.95, e0), at(t - skew, r * 0.95, e0), at(t + skew, r * 0.90, e1 * 1.05), at(-t + skew, r * 0.90, e1 * 1.05)], middle = at(0, r * 0.94, (e0 + e1) / 2)
    b.outward(top, middle, RUBBER, 1.1)
    for (const j of [0, 1, 2, 3]) if (j) b.outward([top[j], top[(j + 1) % 4], low[(j + 1) % 4], low[j]], middle, RUBBER, 0.85)
  }
}

/** Sheet metal bent along [x, y] points, from z0 to z1. */
function sheet(b, way, z0, z1, thick, stuff, shade = 1) {
  const up = way.map((_, i) => { const p = way[Math.max(i - 1, 0)], q = way[Math.min(i + 1, way.length - 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l] })
  const low = way.map(([x, y], i) => [x - up[i][0] * thick, y - up[i][1] * thick])
  b.loft(way.map(([x, y]) => [[x, y, z0], [x, y, z1]]), stuff, { open: true, shade, toward: (i) => [...up[i], 0] })
  b.loft(low.map(([x, y]) => [[x, y, z0], [x, y, z1]]), stuff, { open: true, shade: shade * 0.7, toward: (i) => [-up[i][0], -up[i][1], 0] })
  const edge = stuff === OLIVE ? EDGE : stuff, last = way.length - 1
  for (const [z, d] of [[z0, -1], [z1, 1]]) b.loft(way.map((p, i) => [[...p, z], [...low[i], z]]), edge, { open: true, shade: shade * 0.95, toward: [0, 0, d] })
  for (const i of [0, last]) b.outward([[...way[i], z0], [...way[i], z1], [...low[i], z1], [...low[i], z0]], [...way[i ? last - 1 : 1], (z0 + z1) / 2], edge, shade)
}

/** An upright panel along x whose lower and upper edge are given as [x, low, high]. */
function panel(b, rows, z0, z1, stuff, shade = 1) {
  for (let i = 0; i < rows.length - 1; i++) {
    const [x, l, h] = rows[i], [u, k, g] = rows[i + 1], m = [(x + u) / 2, (l + h + k + g) / 4, (z0 + z1) / 2]
    for (const z of [z0, z1]) b.outward([[x, l, z], [u, k, z], [u, g, z], [x, h, z]], m, stuff, shade)
    b.outward([[x, h, z0], [u, g, z0], [u, g, z1], [x, h, z1]], m, stuff === OLIVE ? EDGE : stuff, shade); b.outward([[x, l, z0], [u, k, z0], [u, k, z1], [x, l, z1]], m, stuff, shade * 0.8)
  }
  for (const i of [0, rows.length - 1]) { const [x, l, h] = rows[i]; b.outward([[x, l, z0], [x, h, z0], [x, h, z1], [x, l, z1]], [rows[i ? i - 1 : 1][0], (l + h) / 2, (z0 + z1) / 2], stuff, shade) }
}

/** A petrol can standing at x, z on height y, its broad side across x. */
function can(b, x, y, z, stuff = OLIVE) {
  b.slab(x - 0.08, y, z - 0.17, x + 0.08, y + 0.44, z + 0.17, stuff, 0.028)
  if (b.detail < 2) return
  for (const u of [-0.045, 0, 0.045]) b.tube([[x + u, y + 0.43, z - 0.09], [x + u, y + 0.482, z - 0.08], [x + u, y + 0.482, z + 0.06], [x + u, y + 0.43, z + 0.07]], 0.009, 4, stuff)
  b.lathe([x, y + 0.43, z + 0.125], [x, y + 1, z + 0.125], [[0, 0.030], [0.035, 0.030], [0.04, 0.034], [0.055, 0.034], [0.055, 0]], 8, GUN)
  for (const s of [-1, 1]) for (const v of [-1, 1]) b.strap([[x + s * 0.079, y + 0.10, z - v * 0.12], [x + s * 0.079, y + 0.36, z + v * 0.12]], [[s, 0, 0], [s, 0, 0]], 0.022, 0.006, EDGE)
}

/** A wooden box with battens, from corner to corner. */
function crate(b, x0, y0, z0, x1, y1, z1, shade = 1) {
  b.slab(x0, y0, z0, x1, y1, z1, WOOD, 0.008, { shade })
  if (b.detail < 2) return
  for (const x of [x0 + 0.05, x1 - 0.11]) { b.box(x, y0, z0 - 0.018, x + 0.06, y1 + 0.018, z0, WOOD, shade * 0.85); b.box(x, y0, z1, x + 0.06, y1 + 0.018, z1 + 0.018, WOOD, shade * 0.85); b.box(x, y1, z0, x + 0.06, y1 + 0.018, z1, WOOD, shade * 0.9) }
  b.box(x0 + 0.11, (y0 + y1) / 2 - 0.004, z1, x1 - 0.11, (y0 + y1) / 2 + 0.004, z1 + 0.002, DARK); b.box(x0 + 0.11, (y0 + y1) / 2 - 0.004, z0 - 0.002, x1 - 0.11, (y0 + y1) / 2 + 0.004, z0, DARK)
}

/** Canvas rolled up along z, with straps. */
function tarp(b, x, y, z0, z1, r, stuff = WEBBING, count = 2) {
  const m = b.n(10, 6), len = z1 - z0
  b.lathe([x, y, z0], [x, y, z1], b.detail > 1 ? [[0.012, 0], [0.0, r * 0.35], [0.014, r * 0.5], [0.0, r * 0.7], [0.012, r * 0.95], [len * 0.3, r], [len * 0.55, r * 0.96], [len * 0.8, r * 1.01], [len - 0.012, r * 0.95], [len, r * 0.7], [len - 0.014, r * 0.5], [len, r * 0.35], [len - 0.012, 0]] : [[0, 0], [0, r], [len, r], [len, 0]], m, stuff, stuff === WEBBING ? 0.76 : 1)
  if (b.detail > 1) for (let i = 0; i < count; i++) { const z = z0 + (len * (i + 0.5)) / count; b.lathe([x, y, z], [x, y, z1 + 9], [[0, r * 0.95], [0, r * 1.05], [0.035, r * 1.05], [0.035, r * 0.95]], 9, LEATHER) }
}

/** Shovel, axe and the like lie along x on a surface at height y: `along` gives start, length and side. */
function shovelOn(b, x, y, z, len) {
  b.rod([x, y, z], [x + len * 0.72, y, z], 0.018, 0.018, b.n(7, 4), STOCK)
  b.loft([[0.66, 0.02], [0.72, 0.09], [0.92, 0.095], [1, 0.03]].map(([k, w]) => [-1, 0, 1].map((u) => [x + len * k, y + 0.012 - (u ? 0 : 0.016), z + u * w])), GUN, { open: true, toward: [0, 1, 0] })
  if (b.detail > 1) { b.rod([x, y, z - 0.055], [x, y, z + 0.055], 0.015, 0.015, 6, STOCK); for (const k of [0.15, 0.55]) b.slab(x + len * k, y - 0.024, z - 0.03, x + len * k + 0.03, y + 0.024, z + 0.03, GUN, 0.006) }
}
function axeOn(b, x, y, z, len, side) {
  b.rod([x, y, z], [x + len, y, z], 0.017, 0.019, b.n(7, 4), STOCK)
  b.slab(x + len - 0.09, y - 0.018, z - 0.03, x + len - 0.02, y + 0.018, z + side * 0.16, GUN, 0.004, { bend: ([px, py, pz]) => { const k = Math.min(Math.max((pz - z) * side / 0.16, 0), 1); return [px + (px - x - len + 0.055) * k * 0.7, y + (py - y) * (1 - k * 0.8), pz] } })
  if (b.detail > 1) for (const k of [0.12, 0.6]) b.slab(x + len * k, y - 0.024, z - 0.03, x + len * k + 0.03, y + 0.024, z + 0.03, GUN, 0.006)
}

/** A lamp that looks along x, with its glass and a wire guard. */
function lamp(b, x, y, z, r, guard) {
  b.lathe([x - r * 1.1, y, z], [x + 9, y, z], b.detail > 1 ? [[0, 0], [0.01, r * 0.45], [r * 0.5, r * 0.88], [r * 0.95, r], [r * 1.1, r * 1.06], [r * 1.25, r * 1.04], [r * 1.25, r * 0.88], [r * 1.14, r * 0.86]] : [[0, r * 0.3], [r, r], [r * 1.2, r], [r * 1.2, r * 0.85]], b.n(14, 7), OLIVE)
  // The glass is painted over for the front but for a slit.
  b.lathe([x, y, z], [x + 9, y, z], [[r * 0.06, r * 0.88], [r * 0.16, r * 0.5], [r * 0.2, 0]], b.n(14, 7), OLIVE, 0.75)
  b.box(x + r * 0.05, y - r * 0.12, z - r * 0.5, x + r * 0.24, y + r * 0.12, z + r * 0.5, DARK)
  if (guard && b.detail > 1) for (const u of [-0.45, 0.45]) b.tube([[x - r * 0.6, y + r * 1.25, z + u * r], [x + r * 0.4, y + r * 1.25, z + u * r], [x + r * 0.7, y + r * 0.6, z + u * r], [x + r * 0.7, y - r * 0.6, z + u * r], [x + r * 0.3, y - r * 1.2, z + u * r]], 0.009, 4, OLIVE)
}

/** A closed hand in one piece with its thumb, round a bar at `at`: the arm comes along `d`, the back of the hand is towards `up`. */
function fist(b, at, d, up, side) {
  if (b.detail < 2) { b.ball(at, [0.046, 0.038, 0.040], 4, 6, SKIN); return }
  const U = unit(plus(up, d, -dot(up, d))), A = cross(d, U), on = (u, v, w = 0) => plus(plus(plus(at, d, u), U, v), A, w)
  // From the wrist over the knuckles and back under the bar.
  const ribs = [[-0.075, 0.010, 0.026, 0.020, 0], [-0.03, 0.020, 0.036, 0.016, 0.2], [0.018, 0.024, 0.042, 0.014, -0.2], [0.042, 0.004, 0.042, 0.012, -1.5], [0.030, -0.020, 0.040, 0.011, -2.5], [0.004, -0.026, 0.036, 0.010, -3.1]]
  b.loft(ribs.map(([u, v, w, t, q]) => range(8, (j) => { const a = (j / 8) * TAU, k = Math.sin(a) * t; return on(u - Math.sin(q) * k, v + Math.cos(q) * k, blunt(Math.cos(a), 0.7) * w) })), SKIN)
  // Creases between the fingers show as darker lines on the back.
  for (const w of [-0.013, 0.013]) b.tube([on(0.016, 0.0345, w), on(0.046, 0.016, w), on(0.050, -0.006, w)], 0.0022, 3, SKIN, 0.55)
  b.tube([on(-0.035, 0.012, side * -0.03), on(-0.01, -0.010, side * -0.046), on(0.022, -0.022, side * -0.040)], (t) => 0.013 - 0.003 * t, 5, SKIN)
}

/** One of a crew. The hip joint is at x, y, z; hands, knees and feet are counted from there, right one first. `upright` when they hold something that stands up. */
function mate(b, x, y, z, { hands, knees, feet, lids = 0, beard = 0, coat = CLOTH, upright = false, thrift = 0.62 }) {
  b.at(x, y - 0.92, z, 0, () => {
    b.thrift = thrift
    trunk(b, coat, true); belt(b, WEBBING)
    for (const s of [-1, 1]) webbing(b, [[s * 0.5, 1.03], [s * 0.5, 1.2], [s * 0.55, 1.33], [s * 1.0, 1.442], [s * 1.6, 1.46], [s * 2.3, 1.39], [s * 2.7, 1.2], [s * 2.9, 1.03]], 0.032, 0.005)
    b.thrift = thrift + 0.12; head(b, lids, beard); b.thrift = thrift
    const own = b.detail
    ;[1, -1].forEach((s, i) => {
      const lift = (p) => [p[0], p[1] + 0.92, p[2]], grip = lift(hands[i]), top = [0, 1.41, s * 0.192], way = minus(grip, top), far = Math.hypot(...way)
      // The elbow drops as far as the arm has length to spare.
      const spare = Math.sqrt(Math.max(0.31 * 0.31 - (far * far) / 4, 0.0009)), elbow = plus(plus(between(top, grip, 0.5), [0, -0.92, 0], spare), [0, 0, s], spare * 0.4)
      upperArm(b, top, elbow, coat, 3 + s); forearm(b, elbow, grip, coat, 6 + s)
      fist(b, grip, unit(minus(grip, elbow)), upright ? [0, 0, s] : [0, 1, 0], s)
      // What is hidden inside the vehicle is kept simple.
      b.detail = 1
      const knee = lift(knees[i]), foot = lift(feet[i])
      limb(b, [0, 0.94, s * 0.1], knee, [[0, 0.095], [0.5, 0.088], [1, 0.07]], 8, coat)
      limb(b, knee, plus(foot, [0, 0.1, 0]), [[0, 0.069], [0.4, 0.066], [0.95, 0.05]], 8, WEBBING, { shade: 0.8 })
      b.at(foot[0], foot[1], foot[2], 0, () => boot(b, 0, s))
      b.detail = own
    })
    b.thrift = 1
  })
}

/** A belt-fed machine gun with its barrel along x: `x` is the front of its housing. */
function heavyGun(b, x, y, z, barrel) {
  const fine = b.detail > 1
  b.slab(x - 0.5, y - 0.055, z - 0.042, x, y + 0.055, z + 0.042, GUN, 0.01)
  b.lathe([x, y, z], [x + 9, y, z], fine ? [[-0.01, 0], [-0.01, 0.042], [0.02, 0.044], [0.30, 0.042], [0.31, 0.034], [0.32, 0.022], [barrel - 0.08, 0.019], [barrel - 0.075, 0.030], [barrel, 0.033], [barrel, 0.012]] : [[0, 0.042], [0.31, 0.04], [0.32, 0.02], [barrel, 0.02]], b.n(10, 5), GUN)
  if (!fine) return
  // Holes in the barrel jacket, lid, cocking handle, sights, grips behind.
  for (let i = 0; i < 4; i++) for (const a of [0.3, 1.57, 2.84]) { const p = [x + 0.06 + i * 0.065, y + Math.sin(a) * 0.041, z + Math.cos(a) * 0.041]; b.lathe(p, plus(p, [0, Math.sin(a), Math.cos(a)]), [[0, 0.013], [0.003, 0]], 6, DARK) }
  b.slab(x - 0.40, y + 0.05, z - 0.036, x - 0.05, y + 0.078, z + 0.036, GUN, 0.01); b.slab(x - 0.46, y + 0.055, z - 0.012, x - 0.43, y + 0.115, z + 0.012, GUN, 0.004); b.box(x + barrel - 0.1, y + 0.02, z - 0.004, x + barrel - 0.085, y + 0.07, z + 0.004, GUN)
  b.tube([[x - 0.2, y + 0.01, z + 0.04], [x - 0.2, y + 0.01, z + 0.085], [x - 0.185, y + 0.012, z + 0.09]], 0.008, 6, GUN)
  for (const s of [-1, 1]) { b.tube([[x - 0.49, y + 0.045, z + s * 0.03], [x - 0.56, y + 0.05, z + s * 0.055], [x - 0.565, y - 0.05, z + s * 0.055], [x - 0.49, y - 0.045, z + s * 0.03]], 0.008, 5, GUN); b.rod([x - 0.563, y - 0.045, z + s * 0.055], [x - 0.563, y + 0.045, z + s * 0.055], 0.016, 0.016, 8, STOCK) }
  b.rivets([[x - 0.42, y + 0.02, z + 0.042], [x - 0.1, y - 0.03, z + 0.042], [x - 0.3, y - 0.03, z + 0.042]], [0, 0, 1], 0.009, GUN); b.rivets([[x - 0.42, y + 0.02, z - 0.042], [x - 0.1, y - 0.03, z - 0.042], [x - 0.3, y - 0.03, z - 0.042]], [0, 0, -1], 0.009, GUN)
}
/** An ammunition box beside the gun, and the belt that runs from it. */
function ammunition(b, x, y, z, side, feed) {
  b.slab(x - 0.13, y - 0.1, z - 0.045, x + 0.13, y + 0.09, z + 0.045, OLIVE, 0.01)
  if (b.detail < 2) return
  b.slab(x - 0.135, y + 0.06, z - 0.05, x + 0.135, y + 0.095, z + 0.05, OLIVE, 0.008, { shade: 0.9 })
  for (let i = 0; i < 6; i++) { const k = i / 5, p = [x, y + 0.10 + 0.05 * Math.sin(k * PI) * 1.2 + (feed[1] - y - 0.10) * k, z + (feed[2] - z) * k]; b.lathe(plus(p, [-0.05, 0, 0]), plus(p, [1, 0, 0]), [[0, 0], [0, 0.010], [0.072, 0.010], [0.105, 0]], 5, BRASS) }
}

/** The line of a track round circles [x, y, r], against the way it moves on the ground: along the bottom to the back, up and forward. */
function round(circles, sag) {
  const way = [], n = circles.length, arcs = []
  for (let i = 0; i < n; i++) {
    const [ax, ay, ar] = circles[i], [bx, by, br] = circles[(i + 1) % n], l = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / l, dy = (by - ay) / l, k = (ar - br) / l, s = Math.sqrt(1 - k * k)
    arcs.push([dx * k - dy * s, dy * k + dx * s])
  }
  for (let i = 0; i < n; i++) {
    const [cx, cy, r] = circles[i], from = arcs[(i + n - 1) % n], to = arcs[i], a0 = Math.atan2(from[1], from[0])
    let turn = Math.atan2(to[1], to[0]) - a0
    while (turn > 1e-6) turn -= TAU
    while (turn < -TAU + 1e-6) turn += TAU
    const steps = Math.max(1, Math.ceil(-turn / sag.step))
    for (let k = 0; k <= steps; k++) { const a = a0 + (turn * k) / steps; way.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]) }
    // The upper run, from the last circle to the first, hangs between its rollers.
    if (i < n - 1) continue
    const p = way[way.length - 1], [qx, qy, qr] = circles[0]
    for (let k = 1; k < sag.parts; k++) { const t = k / sag.parts; way.push([p[0] + (qx + to[0] * qr - p[0]) * t, p[1] + (qy + to[1] * qr - p[1]) * t - sag.deep * Math.abs(Math.sin(t * PI * sag.spans)), 0, 1]) }
  }
  return way
}

/** Tracks, wheels, springs and rollers of the tank on one side. */
function gear(b, side) {
  const fine = b.detail > 1, z = side * 1.18, half = 0.25, thick = 0.055
  // Sprocket in front, idler behind, five road wheels between.
  const way = round([[2.27, 0.575, 0.395], [1.52, 0.42, 0.42], [-1.52, 0.42, 0.42], [-2.3, 0.56, 0.40]], { step: fine ? 0.2 : 0.55, parts: fine ? 12 : 4, deep: 0.028, spans: 4 })
  const path = [...way, way[0]], long = [0]
  for (let i = 1; i < path.length; i++) long.push(long[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
  // The paint of the links needs to know how far round each point is.
  const code = (i) => LINK + (long[i] - long[long.length - 1] / 2) / 25
  const strip = (at, toward, shade) => b.loft(path.map(at), (i) => code(i), { open: true, toward: (i) => toward(path[i]), shade })
  strip(([x, y]) => [[x, y, z - half], [x, y, z + half]], ([, , nx, ny]) => [nx, ny, 0], 1)
  strip(([x, y, nx, ny]) => [[x - nx * thick, y - ny * thick, z - half], [x - nx * thick, y - ny * thick, z + half]], ([, , nx, ny]) => [-nx, -ny, 0], 0.7)
  for (const s of [-1, 1]) strip(([x, y, nx, ny]) => [[x, y, z + s * half], [x - nx * thick, y - ny * thick, z + s * half]], () => [0, 0, s], 0.85)
  const face = z + side * 0.17, hub = (x, y, profile, sides, stuff, shade = 1, from = face) => b.lathe([x, y, from], [x, y, from + side], profile, sides, stuff, shade)
  const m = b.n(20, 9)
  for (let i = 0; i < 5; i++) {
    const x = 1.52 - i * 0.76, y = 0.42, r = 0.355
    if (fine) hub(x, y, [[-0.36, r - 0.05], [-0.36, r], [-0.24, r], [-0.24, r - 0.05]], m, RUBBER, 0.8)
    hub(x, y, fine ? [[-0.15, r - 0.05], [-0.15, r - 0.006], [-0.14, r], [-0.01, r], [0, r - 0.008], [0, r - 0.055]] : [[-0.34, r], [0, r], [0, r - 0.06]], m, RUBBER)
    hub(x, y, fine ? [[0, r - 0.055], [0.012, r - 0.062], [-0.012, r - 0.075], [-0.035, r * 0.58], [-0.005, r * 0.40], [0.035, r * 0.36], [0.055, r * 0.27], [0.06, 0]] : [[0, r - 0.06], [-0.03, r * 0.6], [0.045, r * 0.34], [0.05, 0]], b.n(16, 8), OLIVE, 0.92)
    if (!fine) continue
    b.rivets(range(8, (k) => { const a = (k / 8) * TAU; return [x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, face - side * 0.018] }), [0, 0, side], 0.018); b.rivets(range(5, (k) => { const a = (k / 5) * TAU; return [x + Math.cos(a) * r * 0.17, y + Math.sin(a) * r * 0.17, face + side * 0.058] }), [0, 0, side], 0.012)
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.4; hub(x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66, [[0, 0.034], [0.006, 0.033], [0.006, 0]], 7, DARK, 1, face - side * 0.032) }
    // Swinging arm and spring behind each wheel.
    b.tube([[x, y, z - side * 0.2], [x + 0.22, 0.66, z - side * 0.24]], 0.055, 6, OLIVE, 0.7)
  }
  // Drive sprocket: two toothed rings and a domed cover.
  if (fine) for (const e of [-0.13, 0.12]) { const c = [2.27, 0.575], teeth = 15; b.plate(range(teeth * 2, (k) => { const a = (k / (teeth * 2)) * TAU, r = k % 2 ? 0.375 : 0.325; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r] }), z + side * e, z + side * (e + 0.035), GUN, 0.9) }
  hub(2.27, 0.575, fine ? [[0, 0.31], [0.0, 0.26], [0.03, 0.24], [0.06, 0.20], [0.09, 0.12], [0.10, 0]] : [[-0.25, 0.33], [0, 0.33], [0.08, 0.18], [0.09, 0]], b.n(18, 8), OLIVE)
  hub(-2.3, 0.56, fine ? [[-0.3, 0.30], [-0.3, 0.335], [-0.05, 0.335], [-0.04, 0.30], [-0.045, 0.10], [0.03, 0.09], [0.05, 0.06], [0.05, 0]] : [[-0.3, 0.33], [-0.04, 0.33], [-0.04, 0.1], [0.05, 0]], b.n(18, 8), OLIVE)
  if (!fine) return
  b.rivets(range(10, (k) => { const a = (k / 10) * TAU; return [2.27 + Math.cos(a) * 0.285, 0.575 + Math.sin(a) * 0.285, face + side * 0.0] }), [0, 0, side], 0.017); b.rivets(range(6, (k) => { const a = (k / 6) * TAU; return [2.27 + Math.cos(a) * 0.16, 0.575 + Math.sin(a) * 0.16, face + side * 0.074] }), [0, 0, side], 0.013)
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; hub(-2.3 + Math.cos(a) * 0.2, 0.56 + Math.sin(a) * 0.2, [[0, 0.055], [0.008, 0.054], [0.008, 0]], 8, DARK, 1, face - side * 0.046) }
  for (const x of [-1.14, 0, 1.14]) { hub(x, 0.80, [[-0.3, 0], [-0.3, 0.085], [-0.02, 0.085], [-0.02, 0.05], [0.015, 0.045], [0.015, 0]], 12, OLIVE, 0.85); b.tube([[x, 0.80, z - side * 0.14], [x, 0.98, z - side * 0.26]], 0.03, 5, OLIVE, 0.75) }
}

/** A spare link of track lying flat, its long side across x. */
function spare(b, x, y, z, half = 0.22) {
  b.slab(x - 0.068, y, z - half, x + 0.068, y + 0.035, z + half, GUN, 0.008, { shade: 1.1 })
  if (b.detail < 2) return
  for (const u of [-0.035, 0.035]) b.slab(x + u - 0.012, y + 0.03, z - half * 0.92, x + u + 0.012, y + 0.052, z + half * 0.92, GUN, 0.004, { shade: 1.35 })
  b.slab(x - 0.03, y + 0.03, z - 0.03, x + 0.03, y + 0.105, z + 0.03, GUN, 0.012, { shade: 1.2 }); b.rod([x - 0.072, y + 0.016, z - half - 0.012], [x - 0.072, y + 0.016, z + half + 0.012], 0.014, 0.014, 5, GUN)
}

/** The tank seen from far away. */
function distantTank() {
  const b = new Model(0), n = 8
  b.part(0, () => {
    running(b, 2.7, 0.98, 1.18, 0.5, 6, false, OLIVE)
    b.box(-2.5, 0.5, -0.92, 2.55, 1.06, 0.92, OLIVE, 0.85, ([x, y, z]) => [x > 0 && y < 0.7 ? x - 0.5 : x, y, z])
    b.box(-2.65, 1.04, -1.42, 2.3, 1.6, 1.42, OLIVE, 1, ([x, y, z]) => [x > 0 ? (y > 1.3 ? 1.35 : 2.45) : (y > 1.3 ? -2.5 : -2.65), y, z * (y > 1.3 ? 0.92 : 1)])
    for (const z of [-1.2, 1.2]) b.box(-2.85, 1.0, z - 0.28, 2.75, 1.05, z + 0.28, OLIVE, 0.95)
  })
  b.part(1, () => {
    b.rod([0.1, 1.58, 0], [0.1, 1.7, 0], 0.98, 0.98, n, GUNMETAL, 0.8, 0)
    const ring = (h, r) => range(n, (i) => { const a = (i / n) * TAU, x = Math.cos(a) * r; return [0.1 + x * (x < 0 ? 1.12 : 1), h, Math.sin(a) * r * 0.9] }), rows = [ring(1.7, 1.12), ring(2.05, 1.13), ring(2.34, 0.96), ring(2.42, 0.7)]
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) b.face([rows[k][(i + 1) % n], rows[k][i], rows[k + 1][i], rows[k + 1][(i + 1) % n]], OLIVE)
    for (let i = 0; i < n; i++) b.face([[0.1, 2.44, 0], rows[3][(i + 1) % n], rows[3][i]], OLIVE)
    b.box(-1.62, 1.82, -0.6, -1.0, 2.22, 0.6, OLIVE, 0.95)
    b.rod([-0.15, 2.4, 0.38], [-0.15, 2.62, 0.38], 0.31, 0.29, 7, OLIVE, 1, 2)
  })
  b.part(6, () => {
    b.box(1.0, 1.84, -0.4, 1.3, 2.4, 0.4, OLIVE)
    b.rod([1.25, 2.12, 0], [1.85, 2.12, 0], 0.15, 0.115, 6, OLIVE, 1, 0); b.rod([1.85, 2.12, 0], [4.2, 2.12, 0], 0.085, 0.07, 6, OLIVE, 1, 0); b.rod([4.12, 2.12, 0], [4.5, 2.12, 0], 0.115, 0.115, 6, GUNMETAL, 1, 2)
  })
  return b.geometry()
}

/** The humans' tank: sloped plate, a cast turret, stowage tied on wherever it fits. Turret axis x 0.1, gun 2.12. */
export function tank(detail) {
  if (!detail) return distantTank()
  const b = new Model(+detail), fine = b.detail > 1
  b.rich = 1.5
  b.part(0, () => { gear(b, -1); gear(b, 1); hull(b, fine) })
  b.part(1, () => turret(b, fine))
  b.part(6, () => cannon(b, fine))
  return b.geometry()
}

function hull(b, fine) {
  // Belly, and the upper hull with sloping sides, front and back.
  b.slab(-2.5, 0.46, -0.92, 2.5, 1.06, 0.92, OLIVE, 0.05, { shade: 0.8, bend: ([x, y, z]) => [x > 0 ? x - Math.max(0.74 - y, 0) * 1.6 : x + Math.max(0.74 - y, 0) * 0.7, y, z] })
  const side = (y) => 1.42 - ((y - 1.04) / 0.56) * 0.115
  b.slab(-2.65, 1.04, -1.42, 2.3, 1.6, 1.42, OLIVE, 0.022, { bend: ([x, y, z]) => { const t = (y - 1.04) / 0.56; return [x + (x > 0 ? 0.15 - 1.1 * t : 0.15 * t), y, (z / 1.42) * side(y)] } })
  // Mudguards, bent down over the ends of the tracks.
  for (const s of [-1, 1]) {
    const z0 = s * 0.90, z1 = s * 1.475, curl = fine ? [[2.35, 1.045], [2.6, 1.03], [2.76, 0.975], [2.87, 0.88], [2.91, 0.77]] : [[2.35, 1.045], [2.72, 1.0], [2.91, 0.77]]
    sheet(b, [...curl].reverse().map(([x, y]) => [-x, y]).concat(curl), Math.min(z0, z1), Math.max(z0, z1), 0.022, OLIVE)
    if (!fine) continue
    for (const x of [-2.05, -1.2, -0.35, 0.5, 1.35, 2.15]) b.outward([[x, 1.02, z1 - s * 0.03], [x, 0.93, z1 - s * 0.5], [x, 1.02, z1 - s * 0.55]], [x - 1, 1, z1], OLIVE, 0.7)
    b.rivets([-2.3, -1.6, -0.8, 0, 0.8, 1.6, 2.3].map((x) => [x, 1.046, z1 - s * 0.03]), [0, 1, 0], 0.014)
  }
  // On the front plate: x runs down it, y stands off it.
  b.at(1.9, 1.32, 0, 0, () => {
    // Driver's hood with its slit, and the ball of the hull gun.
    b.slab(-0.52, -0.06, 0.28, -0.04, 0.17, 0.82, OLIVE, 0.02, { bend: ([x, y, z]) => [x - (x > -0.3 ? Math.max(y, 0) * 0.5 : 0), y, z] })
    b.lathe([-0.17, 0.0, -0.52], [-0.17, 1, -0.52], [[0, 0.23], [0.02, 0.23], [0.045, 0.19], [0.05, 0.15]], b.n(18, 8), OLIVE); b.ball([-0.17, 0.02, -0.52], 0.15, b.n(8, 4), b.n(14, 7), OLIVE)
    b.lathe([-0.17, 0.02, -0.52], [0.72, 0.473, -0.52], [[0.12, 0.05], [0.2, 0.045], [0.21, 0.026], [0.52, 0.024], [0.52, 0.01]], b.n(9, 5), GUN)
    for (let i = 0; i < (fine ? 7 : 3); i++) if (fine) spare(b, 0.42, 0.0, -0.75 + i * 0.25, 0.115); else spare(b, 0.42, 0, -0.6 + i * 0.6, 0.26)
    if (!fine) return
    b.box(-0.062, 0.055, 0.36, -0.045, 0.085, 0.74, DARK, 1, ([x, y, z]) => [x - y * 0.5 + 0.026, y, z]); b.slab(-0.12, 0.09, 0.34, -0.03, 0.115, 0.76, OLIVE, 0.008, { shade: 0.9 })
    b.slab(-0.42, 0.165, 0.42, -0.30, 0.215, 0.68, OLIVE, 0.012); b.box(-0.302, 0.175, 0.45, -0.296, 0.205, 0.65, DARK)
    b.rivets([...line([-0.55, 0, -1.18], [-0.55, 0, 1.18], 12), ...line([0.58, 0, -1.25], [0.58, 0, 1.25], 14)], [0, 1, 0], 0.02)
    b.rivets(range(10, (i) => { const a = (i / 10) * TAU; return [-0.17 + Math.cos(a) * 0.21, 0.022, -0.52 + Math.sin(a) * 0.21] }), [0, 1, 0], 0.013)
    b.slab(0.33, 0.045, -0.92, 0.36, 0.06, 0.92, GUN, 0.004); b.slab(0.50, 0.045, -0.92, 0.53, 0.06, 0.92, GUN, 0.004)
    // A tow cable lies looped over the plate.
    b.tube(range(15, (i) => { const u = i / 14, z = -1.02 + u * 2.04; return [0.16 + 0.09 * Math.sin(u * PI) - 0.05 * Math.cos(u * TAU), 0.03, z] }), 0.02, 6, GUN)
  }, -0.4712)
  for (const s of [-1, 1]) lamp(b, 2.55, 1.21, s * 1.22, 0.10, true)
  // Towing eyes.
  for (const s of [-1, 1]) for (const x of [2.5, -2.5]) { b.slab(x - 0.04, 0.68, s * 0.62 - 0.05, x + 0.09, 0.86, s * 0.62 + 0.05, OLIVE, 0.02, { shade: 0.9 }); if (fine) { const w = Math.sign(x); b.tube(range(10, (i) => { const a = (i / 10) * TAU; return [x + w * (0.12 + Math.cos(a) * 0.075), 0.73 + Math.sin(a) * 0.02, s * 0.62 + Math.sin(a) * 0.07] }), 0.021, 6, GUN, 1, true) } }
  // Stowage on the mudguards. Right: boxes and cans. Left: tools and a jack.
  for (const [x0, x1, s] of [[0.55, 1.35, 1], [-0.45, 0.45, 1], [-0.1, 0.75, -1]]) {
    b.slab(x0, 1.05, s * 1.2, x1, 1.36, s * 1.46, OLIVE, 0.018, { shade: 0.95 })
    if (!fine) continue
    b.slab(x0 - 0.012, 1.31, s * 1.19, x1 + 0.012, 1.375, s * 1.472, OLIVE, 0.014)
    for (const k of [0.22, 0.78]) { const x = x0 + (x1 - x0) * k; b.slab(x - 0.025, 1.24, s * 1.458, x + 0.025, 1.34, s * 1.478, GUN, 0.005); b.strap([[x + 0.09, 1.06, s * 1.462], [x + 0.09, 1.30, s * 1.464], [x + 0.09, 1.379, s * 1.45], [x + 0.09, 1.381, s * 1.25]], [[0, 0, s], [0, 0, s], [0, 1, s], [0, 1, 0]], 0.03, 0.005, LEATHER) }
  }
  for (const x of [-2.2, -1.98, -1.76]) can(b, x, 1.05, 1.29)
  if (fine) { b.tube([[-2.31, 1.05, 1.47], [-2.31, 1.3, 1.485], [-1.65, 1.3, 1.485], [-1.65, 1.05, 1.47]], 0.012, 5, GUN); b.strap([[-2.31, 1.22, 1.475], [-1.65, 1.22, 1.475]], [[0, 0, 1], [0, 0, 1]], 0.03, 0.005, LEATHER) }
  shovelOn(b, -1.35, 1.085, -1.39, 1.05); axeOn(b, 0.95, 1.085, -1.40, 0.8, 1)
  crate(b, -2.15, 1.05, -1.44, -1.7, 1.24, -1.2)
  if (fine) {
    // Crowbar, jack and a second cable along the left side.
    b.tube([[-1.3, 1.075, -1.27], [0.0, 1.075, -1.27]], 0.014, 6, GUN)
    b.lathe([-1.62, 1.10, -1.33], [-1.2, 1.10, -1.33], [[0, 0], [0, 0.05], [0.16, 0.05], [0.165, 0.035], [0.24, 0.035], [0.24, 0]], 10, GUN)
    for (const s of [-1, 1]) {
      const at = (x, y, off = 0) => [x, y, s * (side(y) + off)]
      b.rivets([...range(15, (i) => at(-2.4 + i * 0.27, 1.555)), ...range(8, (i) => at(-2.45 + i * 0.27, 1.12))], [0, 0.2, s], 0.019)
      b.tube(range(17, (i) => { const x = 1.2 - i * 0.2; return at(x, 1.475 + 0.016 * Math.sin(i * 1.9) - 0.03 * Math.sin((i / 16) * PI), 0.024) }), 0.019, 6, GUN)
      for (const x of [1.24, -2.04]) b.tube(range(8, (i) => { const a = (i / 8) * TAU; return at(x + Math.cos(a) * 0.055, 1.472 + Math.sin(a) * 0.04, 0.022) }), 0.014, 5, GUN, 1, true)
      for (const x of [0.6, -0.4, -1.4]) b.slab(x - 0.02, 1.43, s * (side(1.46) - 0.01), x + 0.02, 1.51, s * (side(1.46) + 0.048), GUN, 0.006)
    }
  }
  // Engine deck: louvres in two banks with an armoured cover between, filler caps, handles.
  for (const s of [-1, 1]) {
    b.slab(-2.36, 1.59, s * 0.24, -1.28, 1.635, s * 0.92, OLIVE, 0.012)
    const count = fine ? 11 : 4
    for (let i = 0; i < count; i++) { const x = -2.30 + (i * 0.98) / count, w = fine ? 0.055 : 0.13; b.box(x, 1.625, s > 0 ? 0.29 : -0.87, x + w, 1.665, s > 0 ? 0.87 : -0.29, i % 2 && !fine ? GUNMETAL : OLIVE, 0.9, ([px, py, pz]) => [px + (py > 1.64 ? 0.035 : 0), py, pz]); if (fine) b.box(x + w, 1.633, s > 0 ? 0.29 : -0.87, x + w + 0.034, 1.637, s > 0 ? 0.87 : -0.29, DARK) }
    if (fine) { b.tube([[-1.8, 1.635, s * 0.96], [-1.8, 1.69, s * 0.96], [-1.62, 1.69, s * 0.96], [-1.62, 1.635, s * 0.96]], 0.010, 5, GUN); b.lathe([-1.13, 1.6, s * 1.08], [-1.13, 2, s * 1.08], [[0, 0.10], [0.03, 0.10], [0.035, 0.085], [0.05, 0.08], [0.055, 0.03], [0.075, 0.025], [0.075, 0]], 12, OLIVE) }
  }
  b.slab(-2.40, 1.59, -0.21, -1.25, 1.665, 0.21, OLIVE, 0.02)
  if (fine) { b.rivets([...line([-2.33, 1.665, -0.17], [-1.32, 1.665, -0.17], 7), ...line([-2.33, 1.665, 0.17], [-1.32, 1.665, 0.17], 7)], [0, 1, 0], 0.017); b.rivets(range(18, (i) => { const a = (i / 18) * TAU; return [0.1 + Math.cos(a) * 1.09, 1.601, Math.sin(a) * 1.07] }).filter(([x]) => x > -1.2), [0, 1, 0], 0.018) }
  // Exhausts with their heat shields, a rack with canvas and boxes, a towing jaw.
  for (const s of [-1, 1]) {
    b.lathe([-2.72, 1.28, s * 0.98], [-2.72, 1.28, s * 0.3], fine ? [[0, 0], [0.01, 0.06], [0.03, 0.095], [0.05, 0.10], [0.42, 0.10], [0.44, 0.095], [0.46, 0.06], [0.47, 0]] : [[0, 0], [0, 0.1], [0.46, 0.1], [0.46, 0]], b.n(12, 6), LEATHER, 0.85)
    b.tube([[-2.72, 1.28, s * 0.94], [-2.76, 1.42, s * 1.0], [-2.82, 1.52, s * 1.02], [-2.93, 1.56, s * 1.02]], 0.042, b.n(9, 4), LEATHER, 0.8)
    if (fine) { b.rod([-2.93, 1.56, s * 1.02], [-2.932, 1.56, s * 1.02], 0.033, 0.033, 8, DARK); for (const z of [0.62, 0.86]) b.lathe([-2.72, 1.28, s * z], [-2.72, 1.28, s * 9], [[0, 0.1], [0, 0.112], [0.03, 0.112], [0.03, 0.1]], 12, GUN) }
  }
  b.slab(-2.9, 0.98, -0.72, -2.58, 1.01, 0.72, OLIVE, 0.008); tarp(b, -2.76, 1.13, -0.68, 0.24, 0.115)
  crate(b, -2.88, 1.01, 0.30, -2.62, 1.18, 0.68)
  tarp(b, -2.42, 1.75, -0.95, 0.35, 0.115, WOOL, 3); b.bag(-2.55, 1.665, 0.42, -2.28, 1.86, 0.88, WEBBING, 5, 0.1, 0.9)
  if (!fine) return
  for (const z of [-0.70, 0.70]) b.tube([[-2.6, 1.0, z], [-2.9, 1.0, z], [-2.9, 1.2, z], [-2.62, 1.2, z]], 0.012, 5, GUN)
  b.tube([[-2.9, 1.2, -0.7], [-2.9, 1.2, 0.7]], 0.012, 5, GUN)
  b.slab(-2.72, 0.70, -0.09, -2.5, 0.84, 0.09, GUN, 0.015); b.tube([[-2.70, 0.78, -0.05], [-2.80, 0.80, 0], [-2.70, 0.78, 0.05]], 0.022, 6, GUN)
  for (const s of [-1, 1]) { b.lathe([-2.58, 1.10, s * 1.3], [-3, 1.10, s * 1.3], [[0, 0], [0, 0.035], [0.05, 0.035], [0.05, 0]], 8, GUN); b.box(-2.62, 0.98, s * 1.3 - 0.012, -2.60, 1.08, s * 1.3 + 0.012, GUN) }
  b.rivets([...line([-2.57, 0.9, -0.85], [-2.57, 0.9, 0.85], 12).map(([, y, z]) => [-2.5, y, z])], [-1, 0, 0], 0.018); b.rivets(line([2.505, 0.99, -0.85], [2.505, 0.99, 0.85], 13), [1, 0, 0], 0.022); b.rivets(line([2.505, 0.80, -0.85], [2.505, 0.80, 0.85], 9), [1, 0, 0], 0.022)
}

function turret(b, fine) {
  b.lathe([0.1, 1.58, 0], [0.1, 2, 0], [[0, 1.04], [0.05, 1.04], [0.05, 1.0], [0.12, 0.98]], b.n(28, 12), GUN, 0.8)
  const m = b.n(30, 12), shell = (h, r) => range(m, (j) => { const a = (j / m) * TAU, x = Math.cos(a) * r; return [0.1 + x * (x < 0 ? 1.12 : 1), h, Math.sin(a) * r * 0.9] })
  b.loft((fine ? [[1.665, 0.98], [1.675, 1.06], [1.71, 1.105], [1.79, 1.135], [1.95, 1.14], [2.09, 1.12], [2.21, 1.065], [2.31, 0.98], [2.375, 0.865], [2.415, 0.72], [2.435, 0.5], [2.44, 0]] : [[1.68, 1.0], [1.72, 1.11], [2.0, 1.14], [2.22, 1.06], [2.37, 0.87], [2.43, 0.55], [2.44, 0]]).map(([h, r]) => shell(h, r)), OLIVE)
  /** Where the turret's side is at angle `a` and height `h`. */
  const wall = (a, h, off = 0) => { const r = curve([[1.7, 1.10], [1.8, 1.135], [1.95, 1.14], [2.09, 1.12], [2.21, 1.065], [2.31, 0.98]])(h)[0] + off, x = Math.cos(a) * r; return [0.1 + x * (x < 0 ? 1.12 : 1), h, Math.sin(a) * r * 0.9] }
  // Bin behind, and a rack hung with the crew's bedding.
  b.slab(-1.62, 1.82, -0.6, -1.0, 2.2, 0.6, OLIVE, 0.025, { shade: 0.95 })
  tarp(b, -1.78, 1.92, -0.58, 0.02, 0.12, WOOL); tarp(b, -1.79, 1.93, 0.06, 0.6, 0.125, WEBBING); b.bag(-1.6, 2.2, -0.5, -1.22, 2.36, 0.05, WEBBING, 9, 0.1, 0.85)
  // Commander's cupola with vision blocks round it, loader's hatch.
  b.lathe([-0.15, 2.38, 0.38], [-0.15, 3, 0.38], fine ? [[0, 0.34], [0.05, 0.335], [0.06, 0.315], [0.19, 0.30], [0.21, 0.325], [0.235, 0.325], [0.25, 0.30], [0.255, 0.265]] : [[0, 0.33], [0.2, 0.3], [0.24, 0.32], [0.255, 0.27], [0.28, 0.2], [0.29, 0]], b.n(20, 9), OLIVE)
  b.lathe([0.08, 2.40, -0.42], [0.08, 3, -0.42], fine ? [[0, 0.30], [0.045, 0.30], [0.05, 0.27], [0.055, 0.265], [0.075, 0.25], [0.085, 0.10], [0.09, 0]] : [[0, 0.29], [0.06, 0.27], [0.08, 0]], b.n(18, 8), OLIVE)
  // The gun on the roof: post, gun, box.
  const gx = 0.18, gy = 2.93
  b.lathe([-0.02, 2.6, 0.06], [-0.02, 3, 0.06], [[0, 0.05], [0.04, 0.045], [0.05, 0.026], [0.26, 0.022], [0.26, 0]], b.n(9, 4), GUN)
  heavyGun(b, gx, gy, 0.06, 0.95); ammunition(b, gx - 0.22, gy - 0.02, -0.055, -1, [0, gy + 0.05, 0.02])
  b.tube([[-0.95, 2.22, -0.62], [-0.98, 3.0, -0.625], [-1.06, 3.9, -0.63]], (t) => 0.010 - 0.006 * t, b.n(5, 3), GUN)
  for (let i = 0; i < 4; i++) {
    // Spare links hooked to the side, where the wall bends round.
    const a = 1.95 - i * 0.24, p = wall(a, 1.96, 0.0)
    b.at(p[0], p[1], p[2], a, () => b.at(0, 0, 0, 0, () => spare(b, 0, 0, 0, 0.15), -PI / 2))
  }
  if (!fine) return
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.2; b.at(-0.15 + Math.cos(a) * 0.308, 2.505, 0.38 + Math.sin(a) * 0.308, a, () => { b.slab(-0.03, -0.035, -0.075, 0.022, 0.035, 0.075, OLIVE, 0.008); b.box(0.018, -0.018, -0.055, 0.026, 0.02, 0.055, DARK) }) }
  // Two half lids with handles and hinges, a periscope between.
  for (const s of [-1, 1]) {
    b.loft([[0.262, 0], [0.25, 0.018], [0.05, 0.03], [0, 0.032]].map(([r, h]) => range(9, (j) => { const a = s * (0.04 + (j / 8) * (PI - 0.08)); return [-0.15 + Math.cos(a) * r, 2.632 + h, 0.38 + s * 0.006 + Math.sin(a) * r] })), OLIVE, { open: true, toward: [0, 1, 0] })
    b.tube([[-0.21, 2.658, 0.38 + s * 0.13], [-0.21, 2.70, 0.38 + s * 0.13], [-0.09, 2.70, 0.38 + s * 0.13], [-0.09, 2.658, 0.38 + s * 0.13]], 0.009, 5, GUN); b.slab(-0.20, 2.635, 0.38 + s * 0.24, -0.10, 2.675, 0.38 + s * 0.31, GUN, 0.01)
  }
  b.slab(-0.03, 2.485, -0.44, 0.19, 2.50, -0.40, GUN, 0.004); b.tube([[0.16, 2.49, -0.50], [0.16, 2.53, -0.50], [0.16, 2.53, -0.36], [0.16, 2.49, -0.36]], 0.009, 5, GUN); b.slab(-0.27, 2.42, -0.50, -0.17, 2.475, -0.34, GUN, 0.012)
  for (const [x, z] of [[0.55, 0.34], [0.55, -0.36]]) { b.slab(x - 0.07, 2.39, z - 0.09, x + 0.07, 2.50, z + 0.09, OLIVE, 0.016, { bend: ([px, py, pz]) => [px + (py > 2.45 ? 0.02 : 0), py, pz] }); b.box(x + 0.086, 2.445, z - 0.07, x + 0.094, 2.485, z + 0.07, DARK) }
  b.lathe([0.42, 2.42, 0], [0.42, 3, 0], [[0, 0.13], [0.02, 0.13], [0.022, 0.11], [0.055, 0.10], [0.085, 0.07], [0.095, 0]], 14, OLIVE); b.rivets(range(6, (i) => [0.42 + Math.cos(i * 1.047) * 0.12, 2.44, Math.sin(i * 1.047) * 0.12]), [0, 1, 0], 0.010)
  // Lifting eyes, a pistol port, rails to hold on to, smoke pots.
  for (const a of [0.75, -0.75, 2.45, -2.45]) { const p = wall(a, 2.27), q = wall(a, 2.27, 0.09); b.tube([p, plus(q, [0, 0.02, 0]), plus(between(p, q, 0.6), [0, 0.09, 0]), plus(p, [0, 0.08, 0], 1).map((v, i) => (i === 1 ? v : v - (v - [0.1, 0, 0][i]) * 0.08))], 0.02, 6, OLIVE) }
  { const p = wall(-1.75, 1.97); b.at(p[0], p[1], p[2], -1.75, () => { b.lathe([-0.02, 0, 0], [1, 0, 0], [[0, 0.13], [0.03, 0.13], [0.035, 0.10], [0.055, 0.095], [0.06, 0]], 12, OLIVE); b.rod([0.04, 0, 0], [0.075, 0, 0], 0.022, 0.016, 7, GUN) }) }
  for (const [a, c] of [[-1.35, -0.75], [-2.55, -2.05], [2.2, 2.6]]) b.tube([wall(a, 2.10, -0.02), wall(a, 2.10, 0.055), ...range(3, (i) => wall(a + ((c - a) * (i + 1)) / 4, 2.10, 0.055)), wall(c, 2.10, 0.055), wall(c, 2.10, -0.02)], 0.011, 5, GUN)
  for (let i = 0; i < 3; i++) { const p = wall(-0.72 - i * 0.1, 1.90, 0.03), d = unit([1, 0.75, -0.55 - i * 0.18]); b.lathe(p, plus(p, d), [[-0.03, 0], [-0.03, 0.036], [0.17, 0.036], [0.17, 0.028], [0.13, 0.026], [0.13, 0]], 8, GUN) }
  b.lathe([-0.95, 2.16, -0.62], [-0.95, 3, -0.62], [[0, 0.05], [0.04, 0.05], [0.05, 0.03], [0.09, 0.026], [0.1, 0.018], [0.18, 0.014]], 8, GUN)
  // Lid, hinges and the bars of the rack; helmets on a hook; a water can.
  b.slab(-1.635, 2.17, -0.615, -1.0, 2.215, 0.615, OLIVE, 0.014); for (const z of [-0.35, 0.35]) { b.slab(-1.645, 2.06, z - 0.03, -1.615, 2.2, z + 0.03, GUN, 0.006); b.rivets([[-1.62, 1.9, z], [-1.62, 1.98, z]], [-1, 0, 0], 0.014) }
  for (const h of [1.80, 2.02]) b.tube([[-1.6, h, -0.62], [-1.93, h, -0.62], [-1.93, h, 0.62], [-1.6, h, 0.62]], 0.012, 5, GUN)
  for (const z of [-0.62, -0.2, 0.2, 0.62]) b.tube([[-1.62, 1.80, z], [-1.93, 1.80, z], [-1.93, 2.02, z]], 0.010, 5, GUN)
  b.at(-1.35, 2.05, 0.66, PI / 2, () => b.at(0, 0, 0, 0, () => b.lathe([0, 0, 0], [0, 1, 0], [[0, 0.15], [0.01, 0.148], [0.022, 0.122], [0.07, 0.112], [0.105, 0.075], [0.12, 0]], 14, HELMET), -PI / 2))
  can(b, -1.42, 2.215, 0.34)
  // Casting seam and bolts of the ring.
  b.rivets(range(22, (i) => wall((i / 22) * TAU, 1.71, 0.0)), [0, 1, 0], 0.017)
}

function cannon(b, fine) {
  const m = b.n(16, 7), y = 2.12
  // A rolled mantlet that turns with the gun, a cast collar, the barrel in steps, a muzzle brake with two chambers.
  b.lathe([0.90, y, -0.44], [0.90, y, 1], fine ? [[0, 0], [0, 0.27], [0.03, 0.33], [0.07, 0.35], [0.81, 0.35], [0.85, 0.33], [0.88, 0.27], [0.88, 0]] : [[0, 0], [0, 0.3], [0.06, 0.35], [0.82, 0.35], [0.88, 0.3], [0.88, 0]], b.n(22, 9), OLIVE)
  b.lathe([1.1, y, 0], [9, y, 0], fine ? [[0, 0.27], [0.16, 0.26], [0.22, 0.215], [0.36, 0.19], [0.40, 0.165], [0.42, 0.145], [0.80, 0.13], [0.82, 0.11], [0.83, 0.098], [2.05, 0.084], [2.06, 0.092], [2.12, 0.092], [2.13, 0.082], [3.02, 0.074]] : [[0, 0.27], [0.2, 0.23], [0.4, 0.16], [0.8, 0.13], [0.83, 0.095], [3.02, 0.075]], m, OLIVE)
  b.lathe([4.04, y, 0], [9, y, 0], fine ? [[0, 0.074], [0.02, 0.10], [0.06, 0.115], [0.09, 0.118], [0.10, 0.085], [0.18, 0.085], [0.19, 0.12], [0.24, 0.12], [0.25, 0.085], [0.34, 0.085], [0.35, 0.122], [0.44, 0.116], [0.46, 0.105], [0.46, 0.058]] : [[0, 0.075], [0.05, 0.115], [0.44, 0.115], [0.46, 0.06]], m, GUN)
  b.lathe([4.42, y, 0], [9, y, 0], [[0.079, 0.058], [-0.1, 0.056], [-0.1, 0]], b.n(10, 6), DARK)
  if (!fine) return
  for (const s of [-1, 1]) b.slab(4.10, y + s * 0.07, -0.05, 4.42, y + s * 0.119, 0.05, GUN, 0.01)
  // The gun beside the big one, the hole for the sight, bolts, eyes for lifting.
  b.lathe([1.16, y, -0.31], [9, y, -0.31], [[0, 0.055], [0.10, 0.052], [0.105, 0.028], [0.34, 0.024], [0.34, 0.012]], 9, GUN); b.lathe([1.19, y + 0.05, 0.31], [9, y + 0.05, 0.31], [[0, 0.055], [0.06, 0.052], [0.06, 0.03], [0.02, 0.028], [0.02, 0]], 10, OLIVE)
  for (const z of [-0.2, 0.2]) b.rivets([0.55, 0.95, -0.55, -0.95].map((a) => [0.90 + Math.cos(a) * 0.35, y + Math.sin(a) * 0.35, z]), [1, 0, 0], 0.018)
  b.rivets(range(10, (i) => { const a = (i / 10) * TAU; return [1.335, y + Math.sin(a) * 0.205, Math.cos(a) * 0.205] }), [1, 0, 0], 0.014)
  for (const z of [-0.34, 0.34]) b.tube([[0.84, y + 0.33, z], [0.84, y + 0.41, z], [0.92, y + 0.41, z], [0.94, y + 0.33, z]], 0.015, 5, OLIVE)
  // A canvas sleeve tied round the root of the barrel, and a cleaning rod's rag.
  b.lathe([1.52, y, 0], [9, y, 0], [[0, 0.13], [0.01, 0.152], [0.05, 0.142], [0.09, 0.156], [0.14, 0.143], [0.18, 0.150], [0.20, 0.135]], 12, WEBBING, 0.7)
}

/** Wheels seen from far away: a tyre and the paint of its rim. */
function distantWheels(b, xs, r, z, wide) {
  xs.forEach((x, i) => b.part(12 + i, () => { for (const s of [-1, 1]) { const e = s * (z + wide / 2); b.rod([x, r, s * (z - wide / 2)], [x, r, e], r, r, 8, RUBBER); b.lathe([x, r, e], [x, r, e + s], [[0.004, r * 0.55], [0.03, 0]], 7, OLIVE, 0.85) } }))
}

/** The jeep seen from far away. */
function distantJeep() {
  const b = new Model(0)
  distantWheels(b, [1.12, -1.02], 0.39, 0.68, 0.2)
  /** Somebody who sits or stands: chest, head and helmet. */
  const man = (x, y, z) => { b.lump([x, y + 0.3, z], [0.14, 0.32, 0.2], 4, 6, 0.05, CLOTH, 5, 1, 0.75); b.lump([x + 0.03, y + 0.72, z], [0.09, 0.115, 0.08], 4, 5, 0.03, SKIN, 7); b.rod([x + 0.02, y + 0.77, z], [x + 0.02, y + 0.89, z], 0.15, 0.04, 6, HELMET, 1, 2) }
  b.part(0, () => {
    b.box(-1.65, 0.46, -0.52, 1.5, 0.62, 0.52, OLIVE, 0.8)
    for (const z of [-0.79, 0.75]) { b.box(-1.65, 0.6, z, -0.5, 1.04, z + 0.04, OLIVE); b.box(-0.5, 0.6, z, 0.42, 0.78, z + 0.04, OLIVE) }
    b.box(-1.68, 0.6, -0.76, -1.62, 1.04, 0.76, OLIVE); b.box(-1.62, 0.6, -0.72, 0.42, 0.65, 0.72, OLIVE, 0.75)
    b.wedge(0.42, 0.62, -0.56, 1.52, 1.06, 0.56, 1, 0.9, OLIVE)
    for (const z of [-0.82, 0.56]) b.box(0.62, 0.88, z, 1.62, 0.93, z + 0.26, OLIVE)
    b.box(1.6, 0.42, -0.78, 1.68, 0.56, 0.78, OLIVE, 0.9)
    for (const z of [-0.68, 0.68]) b.beam([0.42, 1.06, z], [0.3, 1.52, z], 0.022, OLIVE)
    b.beam([0.3, 1.52, -0.68], [0.3, 1.52, 0.68], 0.022, OLIVE)
    man(-0.18, 0.80, -0.36); man(-0.2, 0.80, 0.36)
    b.rod([-0.55, 0.65, 0], [-0.55, 1.6, 0], 0.045, 0.035, 4, GUNMETAL, 1, 0); b.box(-1.95, 0.6, 0.0, -1.7, 1.25, 0.65, RUBBER)
  })
  b.part(1, () => { for (const z of [-0.1, 0.1]) b.rod([-1.1, 0.68, z], [-1.08, 1.2, z], 0.08, 0.095, 4, CLOTH, 1, 0); man(-1.08, 1.16, 0) })
  b.part(6, () => { b.box(-0.72, 1.66, -0.05, -0.2, 1.78, 0.05, GUNMETAL); b.rod([-0.2, 1.73, 0], [0.55, 1.73, 0], 0.032, 0.026, 4, GUNMETAL, 1, 0) })
  return b.geometry()
}

/** Axle with its gear housing, and a leaf spring over each end. `z` is the middle of the springs. */
function axle(b, x, y, z, half, tube, housing) {
  b.rod([x, y, -half], [x, y, half], tube, tube, b.n(8, 4), OLIVE, 0.7, 0)
  if (b.detail < 2) return
  b.ball([x, y, 0.08], [housing, housing, housing * 0.8], 5, 8, OLIVE, 0.75); b.lathe([x + housing * 0.7, y, 0.08], [x + 9, y, 0.08], [[0, housing * 0.7], [0.03, housing * 0.6], [0.04, 0]], 9, OLIVE, 0.7)
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const l = 0.46 - i * 0.16, h = y + tube + 0.012 + i * 0.014; b.strap([[x - l, h + 0.10 * (l / 0.46) ** 2, s * z], [x - l * 0.5, h + 0.025, s * z], [x, h, s * z], [x + l * 0.5, h + 0.025, s * z], [x + l, h + 0.10 * (l / 0.46) ** 2, s * z]], range(5, () => [0, 1, 0]), 0.055, 0.011, GUN, 0.8) }
}

/** A steering wheel facing the driver, tilted, with its column down to `foot`. */
function steering(b, at, foot, r) {
  const d = unit(minus(at, foot)), [s, t] = square(d), m = b.n(16, 8), on = (a, k) => plus(plus(at, s, Math.cos(a) * k), t, Math.sin(a) * k)
  b.tube(range(m, (i) => on((i / m) * TAU, r)), 0.013, b.n(6, 3), RUBBER, 1, true); b.rod(foot, at, 0.018, 0.018, b.n(7, 4), GUN)
  if (b.detail > 1) { for (let i = 0; i < 3; i++) b.tube([on(i * 2.094 + 0.5, r), plus(on(0, 0), d, -0.015)], 0.007, 4, GUN); b.lathe(at, plus(at, d), [[-0.02, 0], [-0.02, 0.03], [0.005, 0.028], [0.012, 0]], 9, GUN) }
}

/** A seat: cushion and back on a frame of tube, from x0 (back) to x1. */
function seat(b, x0, x1, y, z, half, high) {
  b.slab(x0, y - 0.10, z - half, x1, y, z + half, WEBBING, 0.03, { shade: 0.72 })
  b.slab(x0 - 0.10, y, z - half, x0, y + high, z + half, WEBBING, 0.03, { shade: 0.72, bend: ([x, h, w]) => [x - (h - y) * 0.18, h, w] })
  if (b.detail > 1) for (const s of [-1, 1]) b.tube([[x1 - 0.03, y - 0.28, z + s * half], [x1 - 0.02, y - 0.05, z + s * (half + 0.015)], [x0 + 0.02, y - 0.05, z + s * (half + 0.015)], [x0 - 0.05 - high * 0.18, y + high + 0.015, z + s * (half - 0.01)]], 0.013, 5, OLIVE)
}

/** The humans' jeep: open, two men in front, one at the machine gun. Gun axis x -0.55, height 1.72. */
export function jeep(detail) {
  if (!detail) return distantJeep()
  const b = new Model(+detail), fine = b.detail > 1
  ;[1.12, -1.02].forEach((x, i) => b.part(12 + i, () => { for (const s of [-1, 1]) wheel(b, x, 0.39, s * 0.68, 0.39, 0.2, s) }))
  b.part(0, () => {
    // Frame, axles, bumper with its hooks.
    for (const s of [-1, 1]) b.slab(-1.68, 0.47, s * 0.36, 1.62, 0.58, s * 0.43, OLIVE, 0.008, { shade: 0.7 })
    axle(b, 1.12, 0.39, 0.40, 0.6, 0.035, 0.12); axle(b, -1.02, 0.39, 0.40, 0.6, 0.035, 0.12)
    b.slab(1.62, 0.43, -0.80, 1.69, 0.57, 0.80, OLIVE, 0.012)
    // The tub: sides cut low where one climbs in and round over the back wheels.
    const arch = (x) => { const d = Math.abs(x + 1.02); return d < 0.46 ? Math.max(0.39 + Math.sqrt(0.46 * 0.46 - d * d), 0.60) : 0.60 }, xs = fine ? [-1.66, -1.47, -1.42, -1.36, -1.27, -1.15, -1.02, -0.89, -0.77, -0.68, -0.62, -0.55, -0.48, -0.40, -0.1, 0.16, 0.24, 0.32, 0.42] : [-1.66, -1.42, -1.2, -0.84, -0.62, -0.42, 0.18, 0.42]
    const top = curve([[-1.66, 1.05], [-0.75, 1.05], [-0.62, 1.02], [-0.50, 0.90], [-0.40, 0.80], [-0.2, 0.775], [0.1, 0.775], [0.22, 0.83], [0.32, 0.97], [0.42, 1.06]])
    for (const s of [-1, 1]) panel(b, xs.map((x) => [x, arch(x), top(x)[0]]), Math.min(s * 0.762, s * 0.795), Math.max(s * 0.762, s * 0.795), OLIVE)
    b.slab(-1.69, 0.58, -0.795, -1.655, 1.05, 0.795, OLIVE, 0.01); b.slab(-1.66, 0.585, -0.77, 0.5, 0.625, 0.77, OLIVE, 0, { shade: 0.7 })
    for (const s of [-1, 1]) { b.slab(-1.62, 0.86, s * 0.52, -0.52, 0.88, s * 0.765, OLIVE, 0, { shade: 0.85 }); b.slab(-1.62, 0.62, s * 0.52, -0.52, 0.86, s * 0.54, OLIVE, 0, { shade: 0.8 }) }
    // Bonnet with rounded shoulders, cowl and dashboard.
    const hood = (x, w, h) => [[-1, 0.62], [-1, h - 0.10], [-0.97, h - 0.05], [-0.88, h - 0.015], [-0.5, h], [0, h + 0.008], [0.5, h], [0.88, h - 0.015], [0.97, h - 0.05], [1, h - 0.10], [1, 0.62]].map(([k, y]) => [x, y, k * w])
    b.loft([hood(0.46, 0.60, 1.06), hood(0.9, 0.57, 1.045), hood(1.3, 0.53, 1.025), hood(1.51, 0.51, 1.01)], OLIVE, { open: true, toward: (i, j) => [0, 1, j < 5 ? -1 : j > 5 ? 1 : 0] })
    b.slab(0.38, 0.62, -0.78, 0.47, 1.075, 0.78, OLIVE, 0.012)
    b.slab(1.50, 0.58, -0.60, 1.535, 1.028, 0.60, OLIVE, 0.012)
    for (let i = 0; i < (fine ? 9 : 5); i++) { const z = (i - (fine ? 4 : 2)) * (fine ? 0.066 : 0.12); b.box(1.533, 0.655, z - 0.019, 1.539, 0.965, z + 0.019, DARK) }
    for (const s of [-1, 1]) lamp(b, 1.535, 0.885, s * 0.455, 0.085, false)
    // Flat wings that turn down in front.
    for (const s of [-1, 1]) sheet(b, fine ? [[0.44, 0.80], [0.58, 0.885], [0.75, 0.905], [1.45, 0.905], [1.60, 0.885], [1.69, 0.835], [1.725, 0.77]] : [[0.44, 0.80], [0.65, 0.905], [1.5, 0.905], [1.72, 0.78]], Math.min(s * 0.55, s * 0.83), Math.max(s * 0.55, s * 0.83), 0.02, OLIVE)
    // The windscreen stands open: frame, middle bar, wipers and the rolled weather sheet.
    const pane = (y, z) => [0.42 - (y - 1.07) * 0.24, y, z]
    b.tube([pane(1.07, -0.70), pane(1.50, -0.70), pane(1.55, -0.65), pane(1.55, 0.65), pane(1.50, 0.70), pane(1.07, 0.70)], 0.020, b.n(7, 4), OLIVE); b.tube([pane(1.09, -0.70), pane(1.09, 0.70)], 0.018, b.n(6, 4), OLIVE); b.tube([pane(1.09, 0), pane(1.55, 0)], 0.014, b.n(5, 3), OLIVE)
    seat(b, -0.42, 0.0, 0.76, -0.36, 0.22, 0.36); seat(b, -0.42, 0.0, 0.76, 0.36, 0.22, 0.36)
    steering(b, [0.16, 1.14, -0.36], [0.44, 0.78, -0.36], 0.185)
    mate(b, -0.22, 0.84, -0.36, { hands: [[0.40, 0.36, 0.13], [0.40, 0.36, -0.15]], knees: [[0.42, 0.10, 0.12], [0.42, 0.10, -0.14]], feet: [[0.70, -0.20, 0.11], [0.68, -0.20, -0.12]], lids: 3 })
    mate(b, -0.24, 0.84, 0.36, { upright: true, hands: [[0.325, 0.17, 0], [0.34, 0.40, 0]], knees: [[0.42, 0.12, 0.13], [0.42, 0.12, -0.12]], feet: [[0.58, -0.22, 0.13], [0.58, -0.22, -0.10]], beard: 2, coat: WOOL })
    // The passenger's rifle stands between his knees.
    b.at(0.13, 0.66, 0.36, 0, () => b.at(0.088, -1.333, -0.1, 0, () => rifleBare(b)), PI / 2 - 0.05)
    b.lathe([-0.55, 0.62, 0], [-0.55, 9, 0], fine ? [[0, 0.16], [0.02, 0.155], [0.03, 0.06], [0.30, 0.048], [0.31, 0.056], [0.36, 0.056], [0.37, 0.042], [0.98, 0.036], [1.0, 0.05], [1.03, 0.05], [1.03, 0]] : [[0, 0.1], [0.04, 0.05], [1.02, 0.036]], b.n(12, 5), GUN)
    // The spare wheel and a can of petrol hang behind.
    b.at(-1.79, 0.93, 0.33, PI / 2, () => wheel(b, 0, 0, 0, 0.37, 0.17, 1, { tread: false }))
    can(b, -1.80, 0.64, -0.38)
    tarp(b, -1.49, 1.0, -0.50, 0.42, 0.10, WEBBING, 3); crate(b, -1.60, 0.63, -0.46, -1.24, 0.86, 0.0)
    if (!fine) { b.box(0.38, 0.625, -0.7, 0.4, 1.05, 0.7, DARK); return }
    // Below: the undersides of things one sees from the ditch.
    b.tube([[0.9, 0.42, 0.3], [0.1, 0.40, 0.3], [-0.3, 0.40, 0.25]], 0.025, 6, LEATHER, 0.8); b.lathe([-0.3, 0.40, 0.25], [-1, 0.40, 0.25], [[0, 0], [0.01, 0.07], [0.42, 0.07], [0.43, 0]], 10, LEATHER, 0.8); b.tube([[-0.7, 0.40, 0.25], [-1.0, 0.52, 0.3], [-1.68, 0.44, 0.34]], 0.022, 6, LEATHER, 0.8); b.rod([0.95, 0.42, 0.08], [-0.9, 0.42, 0.08], 0.03, 0.03, 7, GUN, 0.8)
    for (const s of [-1, 1]) {
      b.tube([[1.68, 0.53, s * 0.40], [1.74, 0.55, s * 0.40], [1.77, 0.50, s * 0.40], [1.73, 0.46, s * 0.40]], 0.017, 6, GUN); b.slab(-1.76, 0.44, s * 0.45, -1.69, 0.58, s * 0.79, OLIVE, 0.012)
      b.tube([[-1.55, 1.05, s * 0.78], [-1.55, 1.11, s * 0.78], [-1.0, 1.11, s * 0.78], [-1.0, 1.05, s * 0.78]], 0.012, 5, OLIVE)
      // Wire guards over the lamps, catches of the bonnet, dim lights on the wings and behind.
      b.slab(1.02, 0.93, s * 0.545, 1.07, 1.0, s * 0.575, GUN, 0.005); b.lathe([1.5, 0.94, s * 0.72], [9, 0.94, s * 0.72], [[0, 0], [0.005, 0.035], [0.06, 0.04], [0.06, 0.032], [0.05, 0]], 9, OLIVE); b.lathe([-1.69, 0.80, s * 0.70], [-9, 0.80, s * 0.70], [[0, 0.036], [0.05, 0.036], [0.05, 0]], 9, GUN)
      b.tube([pane(1.11, s * 0.35), pane(1.34, s * 0.22)].map((p) => plus(p, [0.022, 0, 0])), 0.005, 4, GUN)
      b.rivets([-1.55, -1.3, -0.75].map((x) => [x, 0.98, s * 0.795]), [0, 0, s], 0.010); b.strap([[-0.42, 0.70, s * 0.797], [-0.42, 0.84, s * 0.797]], [[0, 0, s], [0, 0, s]], 0.03, 0.006, GUN)
    }
    // Bonnet hinge, catch, rolled camouflage net tied across it.
    b.tube([[0.48, 1.075, 0], [1.50, 1.02, 0]], 0.010, 5, OLIVE); b.slab(1.44, 1.01, -0.03, 1.545, 1.03, 0.03, GUN, 0.006)
    tarp(b, 0.62, 1.12, -0.44, 0.44, 0.068, WEBBING, 3); b.bag(0.76, 1.05, 0.10, 1.05, 1.16, 0.44, WOOL, 8, 0.12)
    // Dashboard: dials and levers.
    b.slab(0.335, 0.90, -0.72, 0.385, 1.06, 0.72, OLIVE, 0.01, { shade: 0.9 })
    for (const [z, r] of [[-0.14, 0.028], [-0.04, 0.045], [0.06, 0.028]]) b.lathe([0.335, 0.99, z], [-9, 0.99, z], [[0, r * 1.2], [0.01, r * 1.15], [0.010, r], [0.004, r * 0.98], [0.004, 0]], 10, GUN)
    for (const [z, h] of [[-0.10, 0.30], [0.0, 0.22], [0.05, 0.22]]) { b.tube([[0.18, 0.62, z], [0.13, 0.62 + h * 0.6, z], [0.08, 0.62 + h, z]], 0.009, 5, GUN); b.ball([0.075, 0.625 + h, z], 0.018, 4, 7, RUBBER) }
    // Tools strapped to the left side, packs hung over the right.
    b.at(0, 0, -0.80, 0, () => { b.rod([-0.42, 0.70, -0.022], [0.30, 0.70, -0.022], 0.015, 0.015, 7, STOCK); b.slab(0.28, 0.61, -0.03, 0.52, 0.79, -0.014, GUN, 0.006, { bend: ([x, y, z]) => [x, 0.70 + (y - 0.70) * (x > 0.4 ? 0.55 : 1), z] }); b.rod([-0.30, 0.64, -0.022], [0.28, 0.64, -0.022], 0.014, 0.015, 7, STOCK); b.slab(-0.30, 0.565, -0.036, -0.19, 0.665, -0.008, GUN, 0.006) })
    b.at(0, 0, 0.80, 0, () => { b.bag(-1.62, 0.76, 0.0, -1.32, 1.0, 0.13, WEBBING, 12, 0.07, 0.85); b.slab(-1.625, 0.90, -0.002, -1.315, 1.015, 0.137, WEBBING, 0.02, { shade: 0.75 }); for (const x of [-1.55, -1.40]) b.strap([[x, 1.02, 0.02], [x, 1.018, 0.12], [x, 0.96, 0.142], [x, 0.84, 0.138]], [[0, 1, 0], [0, 1, 1], [0, 0, 1], [0, 0, 1]], 0.022, 0.004, LEATHER) })
    // A helmet and a box of rounds in the back, the whip of the wireless.
    b.lathe([-0.80, 0.875, 0.63], [-0.80, 9, 0.63], [[0, 0.15], [0.01, 0.148], [0.022, 0.122], [0.07, 0.112], [0.105, 0.075], [0.12, 0]], 14, HELMET); ammunition(b, -0.82, 0.98, -0.63, -1, [0, 1.08, -0.60])
    b.lathe([-1.60, 1.05, 0.70], [-1.60, 9, 0.70], [[0, 0.03], [0.03, 0.03], [0.04, 0.018], [0.14, 0.014]], 8, GUN); b.tube([[-1.60, 1.15, 0.70], [-1.63, 2.0, 0.71], [-1.72, 2.8, 0.72]], (t) => 0.008 - 0.004 * t, 4, GUN)
    for (const a of [0.5, 2.6, 4.7]) b.tube([[-0.55, 1.05, 0], [-0.55 + Math.cos(a) * 0.30, 0.63, Math.sin(a) * 0.30]], 0.013, 5, GUN)
    b.at(-1.70, 0.93, 0.33, PI, () => b.slab(-0.02, -0.07, -0.07, 0.05, 0.07, 0.07, GUN, 0.01))
  })
  b.part(1, () => {
    // The gunner stands behind his gun. His hands are on its grips.
    mate(b, -1.12, 1.50, 0, { upright: true, hands: [[0.37, 0.22, 0.055], [0.37, 0.22, -0.055]], knees: [[0.06, -0.42, 0.14], [0.05, -0.42, -0.14]], feet: [[0.0, -0.87, 0.15], [0.0, -0.87, -0.15]], lids: 1, beard: 2 })
  })
  b.part(6, () => {
    heavyGun(b, -0.16, 1.74, 0, 0.92)
    ammunition(b, -0.36, 1.70, 0.135, 1, [0, 1.79, 0.03])
    b.slab(-0.62, 1.655, -0.055, -0.40, 1.685, 0.055, GUN, 0.006)
    if (fine) { for (const s of [-1, 1]) b.slab(-0.60, 1.62, s * 0.045, -0.46, 1.78, s * 0.056, GUN, 0.006); b.rod([-0.55, 1.72, -0.075], [-0.55, 1.72, 0.075], 0.018, 0.018, 8, GUN) }
  })
  return b.geometry()
}

/** A rifle without its bayonet, for stowing. */
function rifleBare(b) {
  const z = 0.1, m = b.n(8, 5), ring = ([x, y, h, w]) => range(m, (j) => { const a = (j / m) * TAU; return [x, y + blunt(Math.sin(a), 0.7) * h, z + blunt(Math.cos(a), 0.8) * w] })
  b.loft([[-0.088, 1.333, 0, 0], [-0.088, 1.333, 0.060, 0.019], [0.07, 1.362, 0.040, 0.021], [0.17, 1.375, 0.024, 0.0175], [0.27, 1.390, 0.034, 0.0245], [0.45, 1.398, 0.033, 0.024], [0.86, 1.409, 0.021, 0.019], [0.86, 1.409, 0, 0]].map(ring), STOCK)
  b.rod([0.22, 1.425, z], [0.45, 1.423, z], 0.0175, 0.0165, b.n(7, 4), GUN); b.rod([0.45, 1.421, z], [1.1, 1.421, z], 0.0125, 0.0095, b.n(6, 3), GUN)
  if (b.detail > 1) { b.slab(0.305, 1.315, z - 0.013, 0.385, 1.372, z + 0.013, GUN, 0.004); b.tube([[0.27, 1.426, z + 0.014], [0.272, 1.41, z + 0.04], [0.268, 1.39, z + 0.055]], 0.006, 5, GUN); b.slab(0.845, 1.377, z - 0.0235, 0.885, 1.45, z + 0.0235, GUN, 0.006) }
}

/** The truck seen from far away. */
function distantTruck() {
  const b = new Model(0)
  distantWheels(b, [2.0, -1.15, -2.25], 0.5, 0.88, 0.28)
  const man = (x, y, z) => { b.lump([x, y + 0.3, z], [0.14, 0.32, 0.2], 4, 6, 0.05, CLOTH, 5, 1, 0.75); b.lump([x + 0.03, y + 0.72, z], [0.09, 0.13, 0.08], 4, 5, 0.03, LEATHER, 7) }
  b.part(0, () => {
    b.box(-3.0, 0.62, -0.42, 2.7, 0.8, 0.42, GUNMETAL)
    b.wedge(1.35, 0.8, -0.56, 2.75, 1.5, 0.56, 1, 0.78, OLIVE)
    for (const z of [-1.06, 0.60]) b.box(1.35, 1.06, z, 2.7, 1.13, z + 0.46, OLIVE)
    b.box(2.84, 0.6, -0.98, 2.94, 0.8, 0.98, OLIVE, 0.9)
    b.box(0.35, 0.8, -0.96, 1.4, 1.42, 0.96, OLIVE)
    for (const [x, z] of [[1.36, -0.9], [1.36, 0.9], [0.4, -0.9], [0.4, 0.9]]) b.beam([x, 1.4, z], [x - (x > 1 ? 0.12 : 0), 2.12, z], 0.035, OLIVE)
    b.box(0.3, 2.1, -0.98, 1.34, 2.17, 0.98, WEBBING, 0.78); b.box(0.34, 1.4, -0.92, 0.38, 2.1, 0.92, OLIVE, 0.9)
    man(0.62, 1.12, -0.42); man(0.62, 1.12, 0.42)
    b.box(-3.05, 0.98, -1.05, 0.25, 1.08, 1.05, WOOD); for (const z of [-1.07, 1.03]) b.box(-3.05, 1.08, z, 0.25, 1.5, z + 0.04, WOOD)
    const n = 6, bow = (k, x) => { const a = (k / n) * PI; return [x, 1.5 + Math.pow(Math.sin(a), 0.6) * 1.02, -Math.cos(a) * 1.06] }
    for (let k = 0; k < n; k++) b.face([bow(k, -3.05), bow(k + 1, -3.05), bow(k + 1, 0.25), bow(k, 0.25)], WEBBING, 0.76)
    b.box(0.2, 1.08, -1.03, 0.25, 1.5, 1.03, WOOD); for (const ks of [[0, 1, 5, 6], [1, 2, 4, 5], [2, 3, 4]]) b.face(ks.map((k) => bow(k, 0.24)).reverse(), WEBBING, 0.66)
    b.box(-2.95, 1.08, -0.8, -2.2, 1.6, -0.1, WOOD); b.box(-2.9, 1.08, 0.05, -2.3, 1.45, 0.8, WOOD, 0.9)
  })
  return b.geometry()
}

/** The humans' truck: a long bonnet, an open-sided cab and a canvas hood over the load. */
export function truck(detail) {
  if (!detail) return distantTruck()
  const b = new Model(+detail), fine = b.detail > 1
  // Single wheels in front, pairs behind.
  b.part(12, () => { for (const s of [-1, 1]) wheel(b, 2.0, 0.5, s * 0.88, 0.5, 0.24, s, { holes: true }) })
  ;[-1.15, -2.25].forEach((x, i) => b.part(13 + i, () => { for (const s of [-1, 1]) { wheel(b, x, 0.5, s * 0.955, 0.5, 0.20, s, { holes: true }); wheel(b, x, 0.5, s * 0.715, 0.5, 0.20, s, { plain: true }) } }))
  b.part(0, () => {
    // Frame, axles with springs, shafts, tank and exhaust.
    for (const s of [-1, 1]) { b.slab(-3.02, 0.70, s * 0.36, 2.86, 0.86, s * 0.43, OLIVE, 0.01, { shade: 0.65 }) }
    axle(b, 2.0, 0.5, 0.40, 0.76, 0.045, 0.15); axle(b, -1.15, 0.5, 0.40, 0.6, 0.05, 0.16); axle(b, -2.25, 0.5, 0.40, 0.6, 0.05, 0.16)
    b.slab(2.84, 0.62, -1.0, 2.93, 0.82, 1.0, OLIVE, 0.014)
    b.lathe([0.12, 0.70, -0.86], [-1, 0.70, -0.86], fine ? [[0, 0], [0, 0.17], [0.015, 0.20], [0.66, 0.20], [0.675, 0.17], [0.675, 0]] : [[0, 0], [0, 0.2], [0.67, 0.2], [0.67, 0]], b.n(16, 8), OLIVE, 0.9)
    b.slab(-0.55, 0.50, 0.70, 0.12, 0.90, 1.02, OLIVE, 0.018, { shade: 0.9 })
    // Bonnet, narrower in front, with a crease down each side; the grille and its guard.
    const hood = (x, w, h) => [[-1, 0.86], [-1, 1.22], [-0.96, 1.26], [-0.93, h - 0.10], [-0.84, h - 0.03], [-0.5, h + 0.01], [0, h + 0.03], [0.5, h + 0.01], [0.84, h - 0.03], [0.93, h - 0.10], [0.96, 1.26], [1, 1.22], [1, 0.86]].map(([k, y]) => [x, y, k * w])
    b.loft([hood(1.36, 0.62, 1.50), hood(1.8, 0.575, 1.475), hood(2.3, 0.53, 1.445), hood(2.72, 0.50, 1.42)], OLIVE, { open: true, toward: (i, j) => [0, 1, j < 6 ? -1 : j > 6 ? 1 : 0] })
    b.slab(2.70, 0.80, -0.52, 2.76, 1.44, 0.52, OLIVE, 0.02, { bend: ([x, y, z]) => [x, y, z * (y > 1.3 ? 0.88 : 1)] })
    b.box(2.755, 0.88, -0.41, 2.764, 1.36, 0.41, DARK); for (let i = 0; i < (fine ? 12 : 5); i++) { const z = -0.40 + (i + 0.5) * (0.80 / (fine ? 12 : 5)); b.slab(2.758, 0.87, z - 0.014, 2.785, 1.37, z + 0.014, OLIVE, 0) }
    for (const s of [-1, 1]) lamp(b, 2.60, 1.24, s * 0.74, 0.105, true)
    for (const s of [-1, 1]) {
      // Wings sweep up from the running boards over the front wheels.
      sheet(b, fine ? [[0.34, 0.72], [1.18, 0.72], [1.30, 0.76], [1.40, 0.90], [1.52, 1.03], [1.70, 1.11], [2.0, 1.14], [2.3, 1.11], [2.52, 1.03], [2.68, 0.90], [2.76, 0.74]] : [[0.34, 0.72], [1.24, 0.72], [1.5, 1.02], [2.0, 1.14], [2.5, 1.04], [2.76, 0.74]], Math.min(s * 0.56, s * 1.09), Math.max(s * 0.56, s * 1.09), 0.024, OLIVE)
      // Doors with a dip for the elbow; the cab is open above them.
      panel(b, fine ? [[0.36, 0.78, 1.46], [0.50, 0.78, 1.46], [0.60, 0.78, 1.40], [0.95, 0.78, 1.38], [1.12, 0.78, 1.42], [1.26, 0.78, 1.50], [1.40, 0.78, 1.52]] : [[0.36, 0.78, 1.46], [0.7, 0.78, 1.39], [1.40, 0.78, 1.52]], Math.min(s * 0.93, s * 0.965), Math.max(s * 0.93, s * 0.965), OLIVE)
      b.tube([[1.40, 1.50, s * 0.93], [1.29, 2.10, s * 0.92], [0.38, 2.13, s * 0.92], [0.36, 1.44, s * 0.94]], 0.024, b.n(7, 4), OLIVE)
    }
    b.slab(1.33, 0.80, -0.96, 1.41, 1.52, 0.96, OLIVE, 0.014); b.slab(0.32, 0.80, -0.96, 0.37, 1.55, 0.96, OLIVE, 0.012); b.slab(0.34, 0.77, -0.95, 1.38, 0.81, 0.95, OLIVE, 0, { shade: 0.7 })
    for (const s of [-1, 1]) b.slab(0.325, 1.55, s * 0.42, 0.355, 2.12, s * 0.95, WEBBING, 0.008, { shade: 0.75 }); b.slab(0.325, 1.88, -0.42, 0.355, 2.12, 0.42, WEBBING, 0.008, { shade: 0.75 })
    // Windscreen frame and the canvas roof on its hoops.
    const pane = (y, z) => [1.40 - (y - 1.52) * 0.19, y, z]
    for (const y of [1.54, 2.08]) b.tube([pane(y, -0.90), pane(y, 0.90)], 0.022, b.n(6, 4), OLIVE); b.tube([pane(1.54, 0), pane(2.08, 0)], 0.018, b.n(6, 4), OLIVE)
    // Drawn tight over the rails, with a flap that hangs down on each side.
    const across = fine ? [-0.96, -0.98, -0.93, -0.65, -0.3, 0, 0.3, 0.65, 0.93, 0.98, 0.96] : [-0.96, -0.97, 0, 0.97, 0.96], roof = (x, h) => across.map((z, i) => [x, h - 0.025 * z ** 4 - (i % (across.length - 1) ? 0 : 0.10), z])
    b.loft(fine ? [roof(1.335, 2.09), roof(1.32, 2.155), roof(1.1, 2.165), roof(0.84, 2.18), roof(0.58, 2.165), roof(0.34, 2.18), roof(0.30, 2.13)] : [roof(1.33, 2.16), roof(0.30, 2.175)], WEBBING, { open: true, toward: (i, j) => [0, 1, j % (across.length - 2) ? 0 : across[j] * 20], shade: 0.78 })
    seat(b, 0.50, 0.94, 1.08, -0.44, 0.30, 0.42); seat(b, 0.50, 0.94, 1.08, 0.44, 0.30, 0.42)
    steering(b, [1.02, 1.47, -0.44], [1.34, 1.0, -0.44], 0.21)
    mate(b, 0.64, 1.15, -0.44, { thrift: 0.55, hands: [[0.38, 0.36, 0.16], [0.38, 0.36, -0.17]], knees: [[0.42, 0.06, 0.12], [0.42, 0.06, -0.14]], feet: [[0.58, -0.34, 0.11], [0.56, -0.34, -0.12]], lids: 4, beard: 2 })
    mate(b, 0.62, 1.15, 0.44, { thrift: 0.55, hands: [[0.34, 0.12, 0.10], [0.36, 0.12, -0.10]], knees: [[0.42, 0.05, 0.13], [0.42, 0.05, -0.12]], feet: [[0.54, -0.34, 0.13], [0.54, -0.34, -0.10]], coat: WOOL })
    // The bed: planks on bearers, slatted sides between iron stakes, a tailboard on chains.
    const planks = fine ? 7 : 1, wide = 2.1 / planks
    for (let i = 0; i < planks; i++) b.slab(-3.05, 1.03, -1.05 + i * wide + 0.006, 0.25, 1.08, -1.05 + (i + 1) * wide - 0.006, WOOD, 0, { shade: 0.9 + 0.12 * (i % 2) })
    for (const x of fine ? [-2.95, -2.3, -1.7, -1.1, -0.45, 0.1] : [-2.9, 0.1]) b.slab(x, 0.93, -1.06, x + 0.09, 1.03, 1.06, WOOD, 0, { shade: 0.75 })
    for (const s of [-1, 1]) {
      const slats = fine ? 4 : 1, tall = 0.56 / slats
      for (let i = 0; i < slats; i++) b.slab(-3.05, 1.10 + i * tall, s * 1.035, 0.25, 1.10 + (i + 1) * tall - (fine ? 0.035 : 0), s * 1.065, WOOD, 0.005, { shade: 0.88 + 0.08 * ((i * 3) % 2) })
      if (fine) for (const x of [-3.03, -2.4, -1.75, -1.1, -0.45, 0.17]) { b.slab(x, 0.95, s * 1.063, x + 0.065, 1.70, s * 1.085, GUN, 0); b.rivets([1.13, 1.27, 1.41, 1.55].map((y) => [x + 0.032, y, s * 1.085]), [0, 0, s], 0.011, GUN) }
    }
    b.slab(0.215, 1.08, -1.05, 0.25, 1.64, 1.05, WOOD, 0.006); b.slab(-3.09, 1.04, -1.03, -3.055, 1.44, 1.03, WOOD, 0.006, { shade: 0.95 })
    // Hood on bows: it sags between them and is laced down along the sides.
    const n = b.n(14, 7), bows = [-3.05, -2.23, -1.4, -0.58, 0.25], xs = fine ? range(13, (i) => -3.05 + i * 0.275) : [-3.05, -2.64, -2.23, -1.4, -0.58, 0.25]
    const bow = (k, x, off = 0) => { const a = (k / n) * PI, near = Math.min(...bows.map((v) => Math.abs(v - x))) / 0.41, dip = near * near * 0.05 * Math.sin(a) + 0.012 * near * Math.sin(k * 2.3 + x * 5); return [x, 1.44 + Math.pow(Math.sin(a), 0.6) * (1.09 - dip + off), -Math.cos(a) * (1.03 - dip * 0.7 + off)] }
    b.loft(xs.map((x) => range(n + 1, (k) => bow(k, x))), WEBBING, { open: true, toward: (i, k) => [0, Math.sin((k / n) * PI), -Math.cos((k / n) * PI)], shade: (i) => { const x = xs[i], near = Math.min(...bows.map((v) => Math.abs(v - x))) / 0.41; return 0.80 - 0.13 * near } })
    b.loft([range(n + 1, (k) => bow(k, 0.249)), range(n + 1, () => [0.249, 1.44, 0])], WEBBING, { open: true, toward: [1, 0, 0], shade: 0.66 })
    crate(b, -2.95, 1.08, -0.86, -2.25, 1.56, -0.12); crate(b, -2.92, 1.08, 0.02, -2.42, 1.42, 0.82, 0.92); crate(b, -2.88, 1.44, 0.10, -2.50, 1.72, 0.66, 1.05)
    if (!fine) return
    b.slab(-2.15, 1.08, -0.9, -1.4, 1.75, 0.0, WOOD, 0.01, { shade: 0.7 }); b.bag(-2.86, 1.58, -0.74, -2.36, 1.80, -0.24, WEBBING, 21, 0.1, 0.9); b.bag(-2.2, 1.08, 0.15, -1.6, 1.42, 0.85, SACK, 22, 0.1, 0.8)
    for (const x of bows) b.tube(range(n / 2 + 1, (k) => bow(k * 2, x, -0.035)), 0.02, 4, WOOD, 0.85)
    // The flaps are rolled up at the back; a rope runs along the lower edge through eyelets.
    b.tube(range(n - 1, (k) => plus(bow(k + 1, -3.05, 0.01), [-0.03, 0, 0])), (t) => 0.045 + 0.008 * Math.sin(t * 40), 6, WEBBING, 0.7)
    for (const k of [3, 7, 11]) { const p = bow(k, -3.05, 0.02); b.lathe(plus(p, [-0.03, 0, 0]), plus(p, [-0.03, Math.cos((k / n) * PI), Math.sin((k / n) * PI)]), [[-0.015, 0.048], [-0.015, 0.058], [0.015, 0.058], [0.015, 0.048]], 8, LEATHER) }
    for (const s of [-1, 1]) {
      b.tube(range(19, (i) => [-3.03 + i * 0.18, i % 2 ? 1.78 : 1.60 + 0.02 * Math.sin(i * 1.7), s * (i % 2 ? 1.032 : 1.098)]), 0.008, 3, WEBBING, 0.9)
      // Bonnet louvres and catches, mirror, door handle, step, lamp behind, flap behind the wheels.
      for (let i = 0; i < 6; i++) { const x = 1.54 + i * 0.12, z = s * (0.605 - (x - 1.36) * 0.09); b.slab(x, 0.95, z - s * 0.01, x + 0.05, 1.19, z + s * 0.014, OLIVE, 0, { bend: ([px, y, pz]) => [px, y, px > x + 0.025 ? pz : pz - s * 0.014] }); b.box(x + 0.052, 0.96, z - 0.001, x + 0.058, 1.18, z + 0.002, DARK) }
      for (const x of [1.45, 2.55]) b.slab(x, 1.20, s * (0.61 - (x - 1.36) * 0.09), x + 0.04, 1.30, s * (0.625 - (x - 1.36) * 0.09), GUN, 0.006)
      b.tube([[1.38, 1.52, s * 0.96], [1.42, 1.66, s * 1.12], [1.42, 1.72, s * 1.14]], 0.009, 5, GUN); b.lathe([1.41, 1.78, s * 1.14], [0, 1.78, s * 1.14], [[-0.02, 0], [-0.018, 0.05], [0, 0.075], [0.006, 0.075], [0.006, 0]], 12, OLIVE); b.lathe([1.403, 1.78, s * 1.14], [0, 1.78, s * 1.14], [[0.002, 0.066], [0.003, 0]], 12, DARK)
      b.tube([[0.44, 1.20, s * 0.97], [0.44, 1.20, s * 1.0], [0.54, 1.20, s * 1.0]], 0.010, 5, GUN); for (const y of [0.9, 1.3]) b.slab(1.30, y, s * 0.96, 1.36, y + 0.06, s * 0.98, GUN, 0.006)
      for (let i = 0; i < 5; i++) b.box(0.48, 0.722, s * (0.99 + i * 0.018) - 0.004, 1.12, 0.730, s * (0.99 + i * 0.018) + 0.004, GUN, 0.8)
      b.lathe([-3.06, 0.86, s * 0.86], [-9, 0.86, s * 0.86], [[0, 0], [0, 0.045], [0.05, 0.045], [0.05, 0.036], [0.04, 0]], 9, GUN); b.slab(-2.94, 0.42, s * 0.62, -2.92, 0.95, s * 1.05, RUBBER, 0.004, { bend: ([x, y, z]) => [x - (0.95 - y) * 0.08, y, z] })
      b.tube([[2.93, 0.74, s * 0.40], [3.02, 0.77, s * 0.40], [3.05, 0.71, s * 0.40], [2.99, 0.66, s * 0.40]], 0.021, 6, GUN)
      // Chains hold the tailboard; bars guard the lamps and the grille.
      b.tube(range(9, (i) => [-3.10 + 0.02 * Math.sin(i * 1.5), 1.42 + i * 0.026, s * (1.0 + 0.008 * (i % 2))]), 0.010, 4, GUN); b.slab(-3.11, 1.05, s * 0.70, -3.085, 1.43, s * 0.76, GUN, 0)
      b.tube([[2.90, 0.82, s * 0.36], [2.90, 1.30, s * 0.36], [2.84, 1.40, s * 0.36], [2.75, 1.42, s * 0.36]], 0.018, 6, OLIVE)
    }
    for (const y of [0.98, 1.16, 1.32]) b.tube([[2.89, y, -0.48], [2.89, y, 0.48]], 0.014, 6, OLIVE)
    // A winch between the frame ends, its rope and hook.
    b.lathe([2.82, 0.92, -0.30], [2.82, 0.92, 1], [[0, 0], [0, 0.085], [0.02, 0.085], [0.02, 0.06], ...range(5, (i) => [0.05 + i * 0.12, i % 2 ? 0.068 : 0.060]), [0.58, 0.06], [0.58, 0.085], [0.60, 0.085], [0.60, 0]], 10, WEBBING, 0.7)
    // Radiator cap, bonnet hinge, wipers, dials.
    b.lathe([2.66, 1.45, 0], [2.66, 9, 0], [[0, 0.04], [0.03, 0.04], [0.035, 0.03], [0.05, 0.026], [0.05, 0]], 9, GUN); b.tube([[1.40, 1.535, 0], [2.0, 1.50, 0], [2.68, 1.455, 0]], 0.010, 5, OLIVE)
    for (const z of [-0.45, 0.45]) b.tube([pane(2.07, z), pane(1.80, z * 0.7)].map((p) => plus(p, [0.028, 0, 0])), 0.006, 4, GUN)
    for (const [z, r] of [[-0.12, 0.04], [0, 0.055], [0.12, 0.04]]) b.lathe([1.332, 1.40, z], [0, 1.40, z], [[0, r * 1.2], [0.01, r * 1.15], [0.010, r], [0.004, 0]], 10, GUN)
    for (const [z, h] of [[-0.16, 0.42], [-0.06, 0.34], [0.03, 0.34]]) { b.tube([[1.16, 0.81, z], [1.12, 0.81 + h * 0.6, z], [1.05, 0.81 + h, z]], 0.010, 5, GUN); b.ball([1.045, 0.815 + h, z], 0.021, 4, 7, RUBBER) }
    // Below: straps and cap of the tank, box lid, exhaust, shafts, a rack of cans, the towing jaw.
    for (const x of [-0.08, -0.40]) b.lathe([x, 0.70, -0.86], [-9, 0.70, -0.86], [[0, 0.2], [0, 0.209], [0.045, 0.209], [0.045, 0.2]], 12, GUN); b.lathe([0.0, 0.88, -0.92], [0.0, 9, -1.4], [[0, 0.04], [0.04, 0.04], [0.045, 0.045], [0.06, 0.045], [0.06, 0]], 9, GUN)
    b.slab(-0.56, 0.84, 0.69, 0.13, 0.915, 1.03, OLIVE, 0.014); for (const x of [-0.42, -0.02]) b.slab(x, 0.76, 1.018, x + 0.05, 0.88, 1.036, GUN, 0.006)
    b.lathe([0.35, 0.56, 0.52], [-9, 0.56, 0.52], [[0, 0], [0.01, 0.03], [0.15, 0.03], [0.16, 0.08], [0.72, 0.08], [0.73, 0.03], [1.0, 0.03]], 10, LEATHER, 0.8); b.rod([1.75, 0.55, 0.08], [-1.0, 0.55, 0.08], 0.04, 0.04, 8, GUN, 0.8); b.rod([-1.3, 0.54, 0.08], [-2.1, 0.54, 0.08], 0.035, 0.035, 8, GUN, 0.8)
    can(b, -0.72, 0.52, 0.92); can(b, -0.72, 0.52, -0.90); b.slab(-3.12, 0.72, -0.08, -3.0, 0.84, 0.08, GUN, 0.015); b.tube([[-3.10, 0.79, -0.045], [-3.19, 0.80, 0], [-3.10, 0.79, 0.045]], 0.02, 6, GUN)
    // On the roof and wings: rolled sheet, spade and pick, a net over the bonnet.
    tarp(b, 0.62, 2.265, -0.72, 0.55, 0.10, WOOL, 3); b.at(1.62, 1.145, 0.78, 0, () => shovelOn(b, 0, 0.025, 0, 0.9)); b.bag(1.56, 1.13, -0.98, 1.92, 1.28, -0.70, WEBBING, 31, 0.1, 0.85)
  })
  return b.geometry()
}
