// The robots: soldiers, walker, crawler, scout car and hauler. All face along x and stand on y = 0. `detail` is 2 close
// to the camera, 1 at middle distance and 0 far away. The far shapes are simple ones of their own, at the end of the file.
import { BufferAttribute, BufferGeometry } from 'three'
import { ROLE } from './field.js'
import { STUFF } from './solids.js'
import { Figure, running, weapon, wheels } from './parts.js'

const { OLIVE, STEEL, GUNMETAL, EYE, DARK, PLATE, EDGE, HOSE, ROD, BELT, LENS } = STUFF

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a, b) => add(a, b, -1)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
const unit = (p) => { const k = Math.hypot(...p) || 1; return [p[0] / k, p[1] / k, p[2] / k] }
const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const middle = (ps) => ps.reduce((s, p) => add(s, p, 1 / ps.length), [0, 0, 0])
/** Two directions square to `d`. */
const across = (d) => { const s = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)); return [s, cross(d, s)] }
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], BACK = [-1, 0, 0], DOWN = [0, -1, 0]
const SIDES = [-1, 1]
const turns = (n, make) => { for (let k = 0; k < n; k++) make((k / n) * Math.PI * 2, k) }
const row = (n, a, b, make) => { for (let k = 0; k < n; k++) make(n > 1 ? a + ((b - a) * k) / (n - 1) : (a + b) / 2, k) }

/** Eight corners round an upright axis: front, back (below 0) and half width; how much of each is left flat. */
const ring = (y, front, back, wide, kf = 0.6, kb = kf, x = 0, z = 0) => [
  [x + front, y, z - wide * kf], [x + front, y, z + wide * kf], [x + front * 0.5, y, z + wide], [x + back * 0.6, y, z + wide],
  [x + back, y, z + wide * kb], [x + back, y, z - wide * kb], [x + back * 0.6, y, z - wide], [x + front * 0.5, y, z - wide],
]
/** The facets of such a ring. */
const FRONT = 0, FR = 1, RIGHT = 2, BR = 3, REAR = 4, BL = 5, LEFT = 6, FL = 7
/** The bones that move together closely enough to darken each other: trunk with arms, and each leg. */
const NEAR = [0xffffffff, 0xfc2, 0xc, 0xc, 0x30, 0x30, 0xfc2, 0xfc2, 0xfc2, 0xfc2, 0xfc2, 0xfc2, 0x1000, 0x2000, 0x4000]

/** The shared sticks and beams run clockwise, and so do slivers in tight bends: turn every triangle to the side its normals show. */
const turnOut = ({ position: p, normal: n, shade, bones }) => {
  const swap = (list, i, j) => { [list[i], list[j]] = [list[j], list[i]] }
  for (let i = 0; i < p.length; i += 9) {
    const c = cross([p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]])
    if (dot(c, [n[i] + n[i + 3] + n[i + 6], n[i + 1] + n[i + 4] + n[i + 7], n[i + 2] + n[i + 5] + n[i + 8]]) < 0) {
      for (let a = i + 3; a < i + 6; a++) { swap(p, a, a + 3); swap(n, a, a + 3) }
      swap(shade, i / 3 + 1, i / 3 + 2); swap(bones, i / 3 + 1, i / 3 + 2)
    }
  }
}
/** What is seen from far away. */
class Far extends Figure { geometry() { turnOut(this); return super.geometry() } }

/** Builds machines: chamfered blocks, armour plates, turned parts, hoses and rams. Close up everything has its bevels and
    bolts; at middle distance the same calls leave only what still shows. */
class Machine extends Figure {
  /** `round`: how many of the sides asked for round parts get; `reach`: how far corners look for what darkens them. */
  constructor(detail, round = 1, reach = 0.2) {
    super()
    this.fine = detail > 1
    this.sides = (n) => Math.max(Math.round(n * round * (detail > 1 ? 1 : 0.6)), detail > 1 ? 5 : 4)
    this.bone = 0
    /** A point inside what is being built: every flat piece turns its front away from it. */
    this.heart = [0, 0, 0]
    this.reach = reach
    /** Without its bright edges a small plate would look darker from further off. */
    this.clear = round < 1 ? 1.12 : 1
  }

  fill() { while (this.bones.length < this.stuff.length) this.bones.push(this.bone) }
  /** As in Figure, but one part may be built inside another. */
  part(bone, make) {
    this.fill()
    const was = this.bone
    this.bone = bone; make(); this.fill()
    this.bone = was
    return this
  }

  /** Build in directions of one's own: `up` becomes y and `side` as nearly as possible z. */
  set(at, up, side, make) {
    const was = this.frame, heart = this.heart, y = unit(up), z = unit(add(side, y, -dot(side, y))), x = cross(y, z)
    this.frame = (a, b, c) => was(...[0, 1, 2].map((i) => at[i] + x[i] * a + y[i] * b + z[i] * c))
    make()
    this.frame = was; this.heart = heart
  }

  /** A flat piece of three or more corners that faces away from `heart`. */
  flat(ps, stuff, shade = 1, heart = this.heart) {
    const n = cross(sub(ps[1], ps[0]), sub(ps[ps.length - 1], ps[0]))
    const out = dot(n, sub(middle(ps), heart)) < 0 ? [...ps].reverse() : ps
    for (let k = 1; k < out.length - 1; k += 2) this.face(k + 2 < out.length ? [out[0], out[k], out[k + 1], out[k + 2]] : [out[0], out[k], out[k + 1]], stuff, shade)
  }

  /** A piece with a direction of its own at each corner, so that it looks round. `bones`: one for each corner. */
  soft(ps, ns, stuff, shade = 1, bones = null) {
    const n = cross(sub(ps[1], ps[0]), sub(ps[2], ps[0])), m = cross(sub(ps[2], ps[0]), sub(ps[3], ps[0]))
    const wrong = dot(add(n, m), add(ns[0], ns[2])) < 0, o = this.frame(0, 0, 0)
    this.fill()
    for (const [t, long] of [[[0, 1, 2], n], [[0, 2, 3], m]]) {
      if (Math.hypot(...long) < 1e-9) continue
      for (const i of wrong ? [t[0], t[2], t[1]] : t) {
        this.position.push(...this.frame(...ps[i])); this.normal.push(...sub(this.frame(...ns[i]), o))
        this.stuff.push(stuff); this.shade.push(shade); this.bones.push(bones ? bones[i] : this.bone)
      }
    }
  }

  /** A block with its edges cut off and worn bright. `bend` moves its eight corners. */
  slab(x0, y0, z0, x1, y1, z1, stuff, cut = 0.006, bend = null, shade = 1) {
    const c = Array.from({ length: 8 }, (_, i) => { const p = [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]; return bend ? bend(p) : p })
    const heart = middle(c), faces = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]]
    if (!this.fine || !cut) { for (const f of faces) this.flat(f.map((i) => c[i]), stuff, shade, heart); return }
    // Each corner becomes three, one on each face that meets there.
    const at = (i, axis) => [0, 1, 2].reduce((p, a) => (a === axis ? p : add(p, unit(sub(c[i ^ (1 << a)], c[i])), cut)), c[i])
    faces.forEach((f, k) => this.flat(f.map((i) => at(i, k >> 1)), stuff, shade, heart))
    for (let a = 0; a < 3; a++) for (let i = 0; i < 8; i++) if (!(i & (1 << a))) { const j = i | (1 << a), [p, q] = [0, 1, 2].filter((k) => k !== a); this.flat([at(i, p), at(j, p), at(j, q), at(i, q)], EDGE, shade, heart) }
  }

  /** A bar from one point to another, `wide` and `deep` half its thickness; `side` says which way is wide. Ends that nobody sees stay open. */
  bar(a, b, wide, deep, stuff, side = null, closed = true) {
    const d = unit(sub(b, a)), s = side ? unit(add(side, d, -dot(side, d))) : across(d)[0], t = cross(d, s)
    const at = (o, i, j) => add(add(o, s, i * wide), t, j * deep), heart = between(a, b, 0.5), r = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    r.forEach((p, k) => { const q = r[(k + 1) % 4]; this.flat([at(a, ...p), at(a, ...q), at(b, ...q), at(b, ...p)], stuff, 1, heart) })
    if (closed) for (const o of [a, b]) this.flat(r.map((p) => at(o, ...p)), stuff, 1, heart)
  }

  /** Something turned on a lathe: from `a` along `axis`, through [how far, radius, stuff] after [how far, radius, stuff].
      Shallow corners look round and sharp ones sharp. */
  turned(a, axis, profile, sides, stuff, shade = 1) {
    let p = profile
    const most = Math.max(...p.map((k) => k[1])), n = this.sides(sides)
    // From further off the small steps go.
    if (!this.fine) p = p.reduce((list, k, i) => {
      const was = list[list.length - 1], next = p[i + 1]
      if (was && next && (k[2] ?? stuff) === (next[2] ?? stuff) && k[1] > 0) {
        const t = next[0] === was[0] ? 0.5 : (k[0] - was[0]) / (next[0] - was[0])
        if (Math.abs(was[1] + (next[1] - was[1]) * t - k[1]) < most * (sides > 22 ? 0.08 : 0.24)) return list
      }
      return [...list, k]
    }, [])
    const d = unit(axis), [s, t] = across(d), dirs = Array.from({ length: n + 1 }, (_, k) => { const w = (k / n) * Math.PI * 2; return add(add([0, 0, 0], s, Math.cos(w)), t, Math.sin(w)) })
    const slope = p.slice(1).map((k, i) => { const l = k[0] - p[i][0], r = k[1] - p[i][1], h = Math.hypot(l, r) || 1; return [l / h, -r / h] })
    const blend = (i, j) => { const u = slope[i], v = slope[j]; if (!v || u[0] * v[0] + u[1] * v[1] < 0.55) return u; const h = Math.hypot(u[0] + v[0], u[1] + v[1]); return [(u[0] + v[0]) / h, (u[1] + v[1]) / h] }
    for (let i = 0; i < slope.length; i++) {
      const e = [p[i], p[i + 1]], m = [blend(i, i - 1), blend(i, i + 1)]
      const at = (k, w) => add(add(a, d, e[k][0]), dirs[w], e[k][1]), way = (k, w) => add(add([0, 0, 0], dirs[w], m[k][0]), d, m[k][1])
      for (let w = 0; w < n; w++) this.soft([at(0, w), at(0, w + 1), at(1, w + 1), at(1, w)], [way(0, w), way(0, w + 1), way(1, w + 1), way(1, w)], e[1][2] ?? stuff, shade)
    }
  }
  /** A plain round bar between two points, closed at both ends. */
  round(a, b, r, sides, stuff, shade = 1) { const l = Math.hypot(...sub(b, a)); this.turned(a, sub(b, a), [[0, 0], [0, r], [l, r], [l, 0]], sides, stuff, shade) }

  /** A hose, cable or bent pipe through some points. `bones`: one for each point, so that it stretches over a joint. */
  tube(points, r, sides, stuff, smooth = 2, bones = null, shade = 1) {
    const n = this.fine ? this.sides(sides) - 1 : 3, k = this.fine ? smooth : 1, path = [], own = []
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b, c, d] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]]
      for (let j = i ? 1 : 0; j <= k; j++) {
        const t = j / k, tt = t * t, ttt = tt * t
        path.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * tt + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * ttt)))
        own.push(bones ? bones[t < 0.5 ? i : i + 1] : this.bone)
      }
    }
    let s = null
    const rings = path.map((p, i) => {
      const d = unit(sub(path[i + 1] ?? p, path[i - 1] ?? p))
      s = s ? unit(add(s, d, -dot(s, d))) : across(d)[0]
      const t = cross(d, s)
      return Array.from({ length: n + 1 }, (_, w) => { const a = (w / n) * Math.PI * 2; return add(add([0, 0, 0], s, Math.cos(a)), t, Math.sin(a)) })
    })
    for (let i = 0; i < path.length - 1; i++) for (let w = 0; w < n; w++) {
      const q = [[i, w], [i, w + 1], [i + 1, w + 1], [i + 1, w]]
      this.soft(q.map(([u, v]) => add(path[u], rings[u][v], r)), q.map(([u, v]) => rings[u][v]), stuff, shade, q.map(([u]) => own[u]))
    }
  }

  /** A hydraulic ram whose foot sits on this bone and whose rod ends on another: it stretches as the joint bends. */
  ram(a, b, bone, r, sides = 10, stuff = GUNMETAL) {
    const d = unit(sub(b, a)), l = Math.hypot(...sub(b, a)), n = this.fine ? this.sides(sides) - 1 : 4
    if (this.fine) {
      this.turned(add(a, d, -r), d, [[0, r], [l * 0.5, r], [l * 0.5, r * 1.2], [l * 0.5 + r * 0.8, r * 1.2], [l * 0.5 + r * 0.8, 0]], sides, stuff)
      this.bar(add(a, Z, -r * 1.5), add(a, Z, r * 1.5), r * 0.55, r * 0.55, STEEL, null, false)
      this.part(bone, () => this.bar(add(b, Z, -r * 1.5), add(b, Z, r * 1.5), r * 0.7, r * 0.7, stuff, null, false))
    } else this.turned(a, d, [[0, r], [l * 0.55, r]], 8, stuff)
    const from = add(a, d, l * 0.45), [s, t] = across(d)
    const dirs = Array.from({ length: n + 1 }, (_, w) => { const k = (w / n) * Math.PI * 2; return add(add([0, 0, 0], s, Math.cos(k)), t, Math.sin(k)) })
    for (let w = 0; w < n; w++) this.soft([add(from, dirs[w], r * 0.5), add(from, dirs[w + 1], r * 0.5), add(b, dirs[w + 1], r * 0.5), add(b, dirs[w], r * 0.5)], [dirs[w], dirs[w + 1], dirs[w + 1], dirs[w]], ROD, 1, [this.bone, this.bone, bone, bone])
  }

  /** A bolt with a flat-sided head, close up only. */
  bolt(p, n, r, stuff = GUNMETAL) {
    if (!this.fine) return
    const m = r < 0.0075 ? 5 : 6, e = (Math.PI * 2) / m, d = unit(n), [s, t] = across(d), at = (k, w, up) => add(add(add(p, s, Math.cos(k * e) * w), t, Math.sin(k * e) * w), d, up)
    for (let k = 0; k < m; k++) this.flat([at(k + 0.5, r * 0.95, 0), at(k + 1, r * 0.86, r * 0.75), at(k, r * 0.86, r * 0.75)], stuff, 1, add(p, d, -r))
    this.flat(Array.from({ length: m }, (_, k) => at(k, r * 0.86, r * 0.75)), stuff, 1, p)
  }
  /** Bolts in a circle of radius `wide` round an axis. */
  bolts(centre, axis, wide, n, r, stuff = GUNMETAL) {
    if (!this.fine) return
    const [s, t] = across(unit(axis))
    turns(n, (a) => this.bolt(add(add(centre, s, Math.cos(a) * wide), t, Math.sin(a) * wide), axis, r, stuff))
  }

  /** An armour plate laid on the shape given by its corners, with a gap to its neighbours and worn, sloping edges. It is
      held by `bolts` at the corners or by two `studs`, one at each end. */
  panel(ps, stuff, { gap = 0.005, thick = 0.012, bolts = 0, studs = 0, shade = 1, lift = 0 } = {}) {
    let c = ps, n = unit(cross(sub(c[2], c[0]), sub(c[3] ?? c[1], c[1] === c[3] ? c[0] : c[1])))
    if (c.length === 3) n = unit(cross(sub(c[1], c[0]), sub(c[2], c[0])))
    if (dot(n, sub(middle(c), this.heart)) < 0) { c = [...c].reverse(); n = n.map((k) => -k) }
    const inset = (list, d) => list.map((p, i) => { const e = unit(sub(list[(i + 1) % list.length], p)), f = unit(sub(list[(i + list.length - 1) % list.length], p)); return add(p, add(e, f), d / Math.max(Math.hypot(...cross(e, f)), 0.3)) })
    if (!this.fine) { this.flat(c.map((p) => add(p, n, thick + lift)), stuff, shade * this.clear); return }
    const foot = inset(c, gap).map((p) => add(p, n, lift)), top = inset(c, gap + Math.min(thick * 0.7, 0.008 + thick * 0.2)).map((p) => add(p, n, thick + lift))
    foot.forEach((p, i) => { const j = (i + 1) % foot.length; this.face([p, foot[j], top[j], top[i]], EDGE, shade) })
    this.flat(top, stuff, shade)
    if (bolts) for (const p of inset(top, bolts * 1.9)) this.bolt(p, n, bolts)
    if (studs) { const i = inset(top, studs * 1.7); for (const k of [0, 2]) this.bolt(between(i[k], i[k + 1], 0.5), n, studs) }
  }

  /** A line of welding on the sheet with these four corners, bead by bead, from one place to another. Places count from
      0 to 1 along the first edge and across; `lift` is how thick the plate there is. */
  weld(ps, from, to, lift = 0, r = 0.013) {
    if (!this.fine) return
    let n = unit(cross(sub(ps[2], ps[0]), sub(ps[3], ps[1])))
    if (dot(n, sub(middle(ps), this.heart)) < 0) n = n.map((k) => -k)
    const at = ([u, v]) => add(between(between(ps[0], ps[1], u), between(ps[3], ps[2], u), v), n, lift), a = at(from), b = at(to)
    const long = Math.hypot(...sub(b, a)), s = unit(cross(n, sub(b, a))), m = Math.ceil(long / 0.075)
    for (let i = 0; i < m; i++) {
      const p = between(a, b, i / m), q = between(a, b, (i + 1) / m)
      for (const k of SIDES) this.flat([add(p, s, k * r), add(q, s, k * r * 0.8), add(q, n, r * 0.3), add(p, n, r * 0.85)], STEEL, 0.9, add(p, n, -1))
    }
  }

  /** Flat sheets from ring to ring, only those facets that `which` names. */
  shell(rings, stuff, which = [0, 1, 2, 3, 4, 5, 6, 7], shade = 1) {
    for (let j = 0; j < rings.length - 1; j++) for (const i of which) { const k = (i + 1) % rings[j].length; this.flat([rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i]], stuff, shade) }
  }
  /** Rings a little larger all round, for shapes seen from further off that need no plates on a hull. `z`: their middle. */
  grown(rings, d, z = 0) { return rings.map((r) => r.map(([x, y, w]) => { const l = Math.hypot(x, w - z) || 1; return [x + (x / l) * d, y, w + ((w - z) / l) * d] })) }
  /** The same as armour plates. */
  plates(rings, stuff, which, how) {
    for (let j = 0; j < rings.length - 1; j++) for (const i of which) { const k = (i + 1) % rings[j].length; this.panel([rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i]], stuff, how) }
  }

  /** Facets seen from middle distance: worn edges with a plate on each, so that the seams still show. */
  seamed(rings, stuff, which, shade = 1) {
    this.shell(rings, EDGE, which, 0.8)
    for (let j = 0; j < rings.length - 1; j++) for (const i of which) {
      const k = (i + 1) % rings[j].length, c = [rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i]], heart = middle(c)
      let n = unit(cross(sub(c[2], c[0]), sub(c[3], c[1]))); if (dot(n, sub(heart, this.heart)) < 0) n = n.map((v) => -v)
      this.flat(c.map((p) => { const d = sub(heart, p), l = Math.hypot(...d); return add(add(p, d, 0.013 / l), n, 0.008) }), stuff, shade)
    }
  }

  /** A smooth skin through rows of points; `inside` answers a point behind each row. */
  skin(rows, inside, stuff, shade = 1) {
    const last = rows.length - 1, wide = rows[0].length - 1, round = Math.hypot(...sub(rows[0][0], rows[0][wide])) < 1e-6
    const way = rows.map((r, j) => r.map((p, i) => {
      const u = sub(r[i < wide ? i + 1 : round ? 1 : i], r[i ? i - 1 : round ? wide - 1 : i]), v = sub(rows[Math.min(j + 1, last)][i], rows[Math.max(j - 1, 0)][i]), n = unit(cross(u, v))
      return dot(n, sub(p, inside(j))) < 0 ? n.map((k) => -k) : n
    }))
    for (let j = 0; j < last; j++) for (let i = 0; i < wide; i++) this.soft([rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]], [way[j][i], way[j][i + 1], way[j + 1][i + 1], way[j + 1][i]], stuff, shade)
    return way
  }

  /** A rounded sheet through ovals [height, how far to the front, to the back, to each side, x, z], all round or from angle
      `a0` to `a1` (0 is the front, a quarter turn is z). `ridge` draws the front out to an edge, `p` below 1 squares the
      corners, `lip` turns the rim inwards, `cap` closes the top. */
  loft(ovals, stuff, { a0 = 0, a1 = Math.PI * 2, n = 16, lip = 0, ridge = 0, p = 1, cap = false, shade = 1 } = {}) {
    const m = this.fine ? n : Math.max(Math.round(n * 0.55), 3), blunt = (v) => Math.sign(v) * Math.abs(v) ** p
    const at = ([y, f, k, w, x = 0, z = 0], a, less = 0) => { const c = blunt(Math.cos(a)), s = blunt(Math.sin(a)), q = c > 0 ? f * (1 + ridge * Math.max(Math.cos(a), 0) ** 10) : k; return [x + c * Math.max(q - less, 0), y, z + s * Math.max(w - less, 0)] }
    const angle = (i) => a0 + ((a1 - a0) * i) / m, all = Array.from({ length: m + 1 }, (_, i) => angle(i))
    const rows = ovals.map((o) => all.map((a) => at(o, a))), mid = (j) => { const [y, , , , x = 0, z = 0] = ovals[j]; return [x, y, z] }
    this.skin(rows, mid, stuff, shade)
    const end = ovals.length - 1
    if (cap) this.flat(rows[end].slice(0, m), stuff, shade, mid(0))
    if (!lip || !this.fine) return
    for (const j of cap ? [0] : [0, end]) { const heart = mid(j ? 0 : end); for (let i = 0; i < m; i++) this.flat([rows[j][i], rows[j][i + 1], at(ovals[j], all[i + 1], lip), at(ovals[j], all[i], lip)], EDGE, shade, heart) }
    if (a1 - a0 < 6.28) for (const [i, k] of [[0, 1], [m, m - 1]]) for (let j = 0; j < end; j++) this.flat([rows[j][i], rows[j + 1][i], at(ovals[j + 1], all[i], lip), at(ovals[j], all[i], lip)], EDGE, shade, rows[j][k])
  }

  /** Part of a ball or a bell round an axis along z: [how far out, radius] from angle `a0` to `a1`, on side `s`. */
  ball(centre, s, profile, a0, a1, n, stuff) {
    const m = this.fine ? n : Math.ceil(n * 0.6), p = this.fine ? profile : profile.filter((_, i) => i % 2 === 0), rows = p.map(([z, r]) => Array.from({ length: m + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / m; return add(centre, [Math.cos(a) * r, Math.sin(a) * r, s * z]) }))
    this.skin(rows, () => add(centre, [0, 0, s * p[0][0]]), stuff)
    if (this.fine) rows[0].slice(0, m).forEach((q, i) => { const k = (v) => [centre[0] + (v[0] - centre[0]) * 0.9, centre[1] + (v[1] - centre[1]) * 0.9, v[2]]; this.flat([q, rows[0][i + 1], k(rows[0][i + 1]), k(q)], EDGE, 1, add(centre, [0, 0, s])) })
  }

  /** A flat spring: a band along some points, each with half its width. */
  strip(points, side, wide, thick, stuff) {
    const p = this.fine ? points : points.filter((_, i) => i % 2 === 0 || i === points.length - 1), w = this.fine ? wide : wide.filter((_, i) => i % 2 === 0 || i === points.length - 1)
    const up = p.map((_, i) => unit(cross(side, sub(p[Math.min(i + 1, p.length - 1)], p[Math.max(i - 1, 0)])))), at = (i, s, t) => add(add(p[i], side, s * w[i]), up[i], t * thick)
    for (let i = 0; i < p.length - 1; i++) {
      for (const t of SIDES) this.soft([at(i, -1, t), at(i, 1, t), at(i + 1, 1, t), at(i + 1, -1, t)], [i, i, i + 1, i + 1].map((k) => up[k].map((c) => c * t)), stuff)
      for (const s of SIDES) this.flat([at(i, s, -1), at(i, s, 1), at(i + 1, s, 1), at(i + 1, s, -1)], EDGE, 1, p[i])
    }
    for (const i of [0, p.length - 1]) this.flat([at(i, -1, -1), at(i, 1, -1), at(i, 1, 1), at(i, -1, 1)], EDGE, 1, p[i ? i - 1 : 1])
  }

  /** A curved sheet round an axis along z, from angle `a0` to `a1` counted from the front over the top. */
  hood(x, y, r, z0, z1, a0, a1, steps, thick, stuff, drop = 0) {
    const n = this.fine ? steps : Math.max(steps >> 1, 2), at = (k, q, z, less = 0) => { const a = a0 + ((a1 - a0) * k) / n; return [x + Math.cos(a) * (q - less), y + Math.sin(a) * (q - less), z] }
    const way = (k) => { const a = a0 + ((a1 - a0) * k) / n; return [Math.cos(a), Math.sin(a), 0] }, inside = [x, y, (z0 + z1) / 2], cut = this.fine ? thick * 0.6 * Math.sign(z1 - z0) : 0
    const outer = Math.abs(z1) > Math.abs(z0) ? drop : 0, inner = drop - outer
    for (let k = 0; k < n; k++) {
      const u = way(k), v = way(k + 1)
      this.soft([at(k, r, z0 + cut, inner), at(k + 1, r, z0 + cut, inner), at(k + 1, r, z1 - cut, outer), at(k, r, z1 - cut, outer)], [u, v, v, u], stuff)
      if (!this.fine) continue
      this.soft([at(k, r - thick, z0), at(k + 1, r - thick, z0), at(k + 1, r - thick, z1, outer), at(k, r - thick, z1, outer)], [u, v, v, u].map((d) => d.map((c) => -c)), GUNMETAL, 0.6)
      for (const [z, c, less] of [[z0, cut, inner], [z1, -cut, outer]]) this.flat([at(k, r - thick, z, less), at(k + 1, r - thick, z, less), at(k + 1, r, z + c, less), at(k, r, z + c, less)], EDGE, 1, inside)
    }
    if (this.fine) for (const k of [0, n]) { const a = k ? a1 : a0; this.flat([at(k, r - thick, z0, inner), at(k, r - thick, z1, outer), at(k, r, z1 - cut, outer), at(k, r, z0 + cut, inner)], EDGE, 1, add(at(k, r, (z0 + z1) / 2), [-Math.sin(a), Math.cos(a), 0], k ? -0.1 : 0.1)) }
  }

  /** A vent: a dark hole with a frame and sloping slats. `u` runs along the slats, `v` across them; it looks away from `heart`. */
  grille(o, u, v, n, stuff = STEEL, deep = 0.012) {
    let out = unit(cross(u, v))
    if (dot(out, sub(add(add(o, u, 0.5), v, 0.5), this.heart)) < 0) out = out.map((k) => -k)
    const at = (a, b, h) => add(add(add(o, u, a), v, b), out, h), heart = at(0.5, 0.5, -1)
    this.flat([at(0, 0, 0.001), at(1, 0, 0.001), at(1, 1, 0.001), at(0, 1, 0.001)], DARK, 1, heart)
    const count = this.fine ? n : Math.ceil(n / 2)
    for (let k = 0; k < count; k++) {
      const b = (k + 0.12) / count, e = (k + 0.78) / count
      this.flat([at(0, b, deep), at(1, b, deep), at(1, e, 0.002), at(0, e, 0.002)], stuff, 1, heart)
      if (this.fine) this.flat([at(0, b, deep), at(1, b, deep), at(1, b, deep * 0.4), at(0, b, deep * 0.4)], EDGE, 0.8, at(0.5, 1, 0))
    }
    if (!this.fine) return
    const w = deep * 0.45
    for (const b of [0, 1]) this.bar(at(-0.01, b, deep * 0.5), at(1.01, b, deep * 0.5), w, deep * 0.7, stuff, v)
    for (const a of [0, 1]) this.bar(at(a, 0, deep * 0.5), at(a, 1, deep * 0.5), w, deep * 0.7, stuff, u)
  }

  /** An eye or a lamp in its housing: `glass` is LENS or EYE. */
  eye(at, axis, r, glass = LENS, sides = 14, stuff = GUNMETAL) {
    this.turned(at, axis, [[0, r * 1.3], [r * 1.1, r * 1.3], [r * 1.1, r * 1.02], [r * 0.6, r * 0.96, DARK], [r * 0.8, 0, glass]], sides, stuff)
  }

  /** Cartridges side by side along a path, each lying along `way`. */
  belt(points, way, long, r, n) {
    if (!this.fine) { this.tube(points, long * 0.45, 4, STEEL, 1, null, 0.7); return }
    for (let k = 0; k < n; k++) {
      const t = (k / (n - 1)) * (points.length - 1.0001), i = Math.floor(t), p = between(points[i], points[i + 1], t - i)
      this.turned(add(p, way, -long / 2), way, [[0, 0], [0, r], [long * 0.7, r], [long, 0]], 5, STEEL)
      if (k) { const q = between(points[Math.floor(((k - 1) / (n - 1)) * (points.length - 1.0001))], points[Math.floor(((k - 1) / (n - 1)) * (points.length - 1.0001)) + 1], (((k - 1) / (n - 1)) * (points.length - 1.0001)) % 1); this.bar(add(q, way, -long * 0.12), add(p, way, -long * 0.12), long * 0.1, r * 0.8, GUNMETAL, way) }
    }
  }

  /** Darken what lies deep between other parts: each corner looks round itself in a coarse grid of what is filled. */
  settle() {
    const p = this.position, n = this.normal, reach = this.reach, cell = reach / 9, lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]
    for (let i = 0; i < p.length; i++) { const a = i % 3; if (p[i] < lo[a]) lo[a] = p[i]; if (p[i] > hi[a]) hi[a] = p[i] }
    const w = lo.map((l, a) => Math.ceil((hi[a] - l) / cell) + 2), full = new Uint16Array(w[0] * w[1] * w[2])
    const place = (x, y, z) => { const i = ((x - lo[0]) / cell) | 0, j = ((y - lo[1]) / cell) | 0, k = ((z - lo[2]) / cell) | 0; return x < lo[0] || y < lo[1] || z < lo[2] || i >= w[0] || j >= w[1] || k >= w[2] ? -1 : i + w[0] * (j + w[1] * k) }
    for (let i = 0; i < p.length; i += 9) {
      const a = [p[i], p[i + 1], p[i + 2]], u = [p[i + 3] - a[0], p[i + 4] - a[1], p[i + 5] - a[2]], v = [p[i + 6] - a[0], p[i + 7] - a[1], p[i + 8] - a[2]], bit = 1 << this.bones[i / 3]
      const s = Math.max(Math.ceil(Math.hypot(...u) / cell * 1.4), 1), t = Math.max(Math.ceil(Math.hypot(...v) / cell * 1.4), 1)
      for (let j = 0; j <= s; j++) for (let k = 0; k <= t; k++) { const e = j / s, f = k / t; if (e + f <= 1.001) full[place(a[0] + u[0] * e + v[0] * f, a[1] + u[1] * e + v[1] * f, a[2] + u[2] * e + v[2] * f)] |= bit }
    }
    const looks = Array.from({ length: 20 }, (_, i) => { const y = 1 - (i + 0.5) / 10, a = i * 2.39996, r = Math.sqrt(1 - y * y); return [r * Math.cos(a), y, r * Math.sin(a)] })
    const steps = [2, 3.2, 5, 7.5].map((k) => k * cell), weight = [1, 0.85, 0.6, 0.35], known = new Map(), [lx, ly, lz] = lo, [wx, wy, wz] = w, R = Math.round
    for (let i = 0; i < p.length; i += 3) {
      const near = NEAR[this.bones[i / 3]], key = (((R(p[i] * 500) + 4096) * 8192 + R(p[i + 1] * 500) + 4096) * 8192 + R(p[i + 2] * 500) + 4096) * 343 + (R(n[i] * 3) + 3) * 49 + (R(n[i + 1] * 3) + 3) * 7 + R(n[i + 2] * 3) + 3
      let open = known.get(key)
      if (open === undefined) {
        let sum = 0, hit = 0
        const x = p[i] + n[i] * cell * 0.9, y = p[i + 1] + n[i + 1] * cell * 0.9, z = p[i + 2] + n[i + 2] * cell * 0.9
        for (const d of looks) {
          const c = d[0] * n[i] + d[1] * n[i + 1] + d[2] * n[i + 2]
          if (c < 0.2) continue
          sum += c
          for (let k = 0; k < 4; k++) {
            const a = x + d[0] * steps[k] - lx, b = y + d[1] * steps[k] - ly, e = z + d[2] * steps[k] - lz
            if (a < 0 || b < 0 || e < 0) continue
            const u = (a / cell) | 0, v = (b / cell) | 0, t = (e / cell) | 0
            if (u < wx && v < wy && t < wz && full[u + wx * (v + wy * t)] & near) { hit += c * weight[k]; break }
          }
        }
        known.set(key, open = 1 - 0.75 * hit / (sum || 1))
      }
      // Below a half the sun is taken for shut out.
      const own = this.shade[i / 3]
      this.shade[i / 3] = own < 0.5 ? own : Math.max(own * (0.2 + 0.85 * open), 0.51)
    }
  }

  finish() { this.fill(); this.settle(); turnOut(this); return this }
  geometry() { this.finish(); return super.geometry() }
}

// --- Soldiers -----------------------------------------------------------------------------------------------------

/** One leg: a motor at the hip, a plated thigh open behind, a forked knee with two rams, and a foot with three toes. */
function leg(b, side) {
  const z = side * 0.15, f = b.fine, thigh = side < 0 ? 2 : 4, out = (k) => z + side * k, open = [FL, FRONT, FR, RIGHT, LEFT]
  b.part(thigh, () => {
    b.heart = [0, 0.8, z]
    b.turned([0, 1.02, out(-0.07)], [0, 0, side], [[0, 0], [0, 0.06], [0.024, 0.078], [0.112, 0.078], [0.13, 0.066, STEEL], [0.13, 0.036, STEEL], [0.122, 0.018, DARK], [0.142, 0.018, ROD], [0.142, 0, ROD]], 16, GUNMETAL)
    b.bolts([0, 1.02, out(0.06)], [0, 0, side], 0.051, 6, 0.0065)
    b.turned([0, 0.98, z], DOWN, [[0, 0.05], [0.07, 0.034], [0.4, 0.032]], 9, GUNMETAL)
    const rings = [ring(0.955, 0.056, -0.05, 0.05, 0.5, 0.7), ring(0.84, 0.084, -0.056, 0.064, 0.5, 0.7), ring(0.655, 0.064, -0.05, 0.054, 0.5, 0.7)].map((r) => r.map(([x, y, w]) => [x, y, w + z]))
    b.shell(rings, GUNMETAL, open, 0.7)
    b.plates(rings, STEEL, [FL, FR], { thick: 0.011 }); b.plates(rings, STEEL, [FRONT], { thick: 0.013, studs: 0.0065 })
    b.plates([rings[0].map((p, i) => between(p, rings[1][i], 0.3)), rings[2]], STEEL, [side < 0 ? LEFT : RIGHT], { thick: 0.016, gap: 0.004, bolts: 0.0075 })
    if (f) {
      b.plates([rings[0], rings[2]], PLATE, [side < 0 ? RIGHT : LEFT], { thick: 0.006, studs: 0.007 })
      // A band where the plates are bolted to the frame, and a cable clipped to the outside.
      b.slab(-0.05, 0.735, out(0.073), 0.03, 0.765, out(0.086), GUNMETAL, 0)
      b.tube([[-0.02, 0.96, out(0.06)], [-0.052, 0.9, out(0.082)], [-0.05, 0.75, out(0.092)], [-0.06, 0.64, out(0.06)]], 0.007, 5, HOSE)
    }
    // The fork of the knee.
    for (const s of SIDES) {
      b.slab(-0.03, 0.54, z + s * 0.036, 0.034, 0.69, z + s * 0.05, STEEL, 0, ([x, y, w]) => [x * (y > 0.6 ? 1.1 : 0.9), y, w])
      b.turned([0, 0.54, z + s * 0.034], [0, 0, s], s === side ? [[0, 0.047], [0.018, 0.047], [0.018, 0.024], [0.03, 0.022], [0.03, 0]] : [[0, 0.047], [0.018, 0.047], [0.018, 0]], 13, STEEL)
    }
    for (const s of f ? SIDES : []) b.ram([-0.052, 0.86, z + s * 0.026], [-0.066, 0.425, z + s * 0.026], thigh + 1, 0.0145, 10)
    if (!f) b.ram([-0.06, 0.86, z], [-0.066, 0.425, z], thigh + 1, 0.022)
    if (f) for (const s of [side]) b.tube([[-0.03, 0.76, z + s * 0.045], [-0.075, 0.66, z + s * 0.052], [-0.098, 0.54, z + s * 0.05], [-0.075, 0.43, z + s * 0.044], [-0.035, 0.36, z + s * 0.036]], 0.0095, 6, HOSE, 2, [thigh, thigh, thigh + 1, thigh + 1, thigh + 1])
  })
  b.part(thigh + 1, () => {
    b.heart = [-0.01, 0.3, z]
    b.turned([0, 0.54, z - 0.034], Z, [[0, 0.043], [0.068, 0.043]], 12, GUNMETAL)
    b.turned([0, 0.52, z], [-0.05, -1, 0], [[0, 0.036], [0.05, 0.026], [0.42, 0.028]], 9, GUNMETAL)
    // Knee guard: a curved plate with a raised boss.
    b.hood(0, 0.54, 0.078, z - 0.05, z + 0.05, -1.15, 0.85, 5, 0.013, STEEL)
    if (f) { b.turned([0.072, 0.54, z], X, [[0, 0.026], [0.012, 0.022], [0.012, 0]], 10, GUNMETAL); for (const s of SIDES) b.bolt([0.05, 0.6, z + s * 0.034], [0.6, 0.8, 0], 0.006) }
    const rings = [ring(0.475, 0.052, -0.034, 0.045, 0.62, 0.7), ring(0.36, 0.066, -0.046, 0.057, 0.55, 0.7), ring(0.15, 0.036, -0.04, 0.036, 0.62, 0.7)].map((r) => r.map(([x, y, w]) => [x, y, w + z]))
    b.shell(rings, GUNMETAL, open, 0.7)
    b.plates(rings, STEEL, [FL, FR], { thick: 0.011 })
    b.plates([rings[0], rings[2]], STEEL, [FRONT], { thick: 0.014, gap: 0.002, studs: 0.0075, lift: 0.006 })
    b.plates(rings, PLATE, [side < 0 ? LEFT : RIGHT], { thick: 0.012, bolts: 0.006 })
    // The calf: a motor that works the heel by a rod.
    b.turned([-0.05, 0.4, z], [-0.02, -1, 0], [[0, 0.012], [0.02, 0.028], [0.13, 0.028], [0.13, 0.033], [0.15, 0.033], [0.15, 0]], 12, STEEL)
    if (f) for (const y of [0.32]) b.turned([-0.051, y, z], DOWN, [[0, 0.028], [0, 0.034], [0.01, 0.034], [0.01, 0.028]], 12, GUNMETAL)
    b.turned([-0.054, 0.26, z], [-0.13, -1, 0], [[0, 0.009], [0.19, 0.009]], 7, ROD)
    if (f) { for (const s of [side]) b.tube([[0.0, 0.36, z + s * 0.055], [-0.03, 0.24, z + s * 0.05], [-0.02, 0.13, z + s * 0.045], [0.02, 0.075, z + s * 0.04]], 0.0055, 5, HOSE); b.slab(-0.012, 0.2, out(0.044), 0.02, 0.27, out(0.058), GUNMETAL, 0) }
    // Ankle, heel, instep and toes, each a block of its own.
    b.turned([-0.012, 0.095, z - 0.054], Z, [[0, 0], [0, 0.018], [0.013, 0.018], [0.013, 0.034], [0.095, 0.034], [0.095, 0.018], [0.108, 0.018], [0.108, 0]], 10, GUNMETAL)
    for (const s of SIDES) b.slab(-0.05, 0.03, z + s * 0.04, 0.03, 0.115, z + s * 0.054, STEEL, 0, ([x, y, w]) => [y > 0.1 ? x * 0.6 - 0.005 : x, y, w])
    b.slab(-0.075, 0.018, z - 0.05, 0.125, 0.085, z + 0.05, STEEL, 0.007, ([x, y, w]) => [y > 0.05 && x > 0 ? 0.055 : x, x > 0 && y > 0.05 ? 0.078 : y, z + (w - z) * (y > 0.05 ? 0.72 : 1.1)])
    b.slab(-0.145, 0.006, z - 0.042, -0.07, 0.066, z + 0.042, STEEL, 0.007, ([x, y, w]) => [y > 0.05 && x < -0.1 ? -0.125 : x, y, w])
    b.panel([[0.06, 0.081, z - 0.032], [0.06, 0.081, z + 0.032], [0.122, 0.026, z + 0.05], [0.122, 0.026, z - 0.05]], PLATE, { thick: 0.012, studs: 0.006 })
    if (f) b.round([0.13, 0.034, z - 0.066], [0.13, 0.034, z + 0.066], 0.013, 8, GUNMETAL)
    for (const t of f ? [-0.046, 0, 0.046] : [-0.036, 0.036]) {
      const w = f ? 0.019 : 0.03
      b.slab(0.13, 0.004, z + t - w, 0.262, 0.048, z + t + w, f && !t ? STEEL : GUNMETAL, 0, ([x, y, v]) => [x > 0.2 && y < 0.02 ? 0.27 : x, x > 0.2 ? (y > 0.02 ? 0.028 : -0.006) : y, z + t * (x > 0.2 ? 1.18 : 1) + (v - z - t) * (x > 0.2 ? 0.8 : 1)])
    }
    if (f) for (const x of [-0.12, 0.04]) b.slab(x, -0.008, z - 0.044, x + 0.022, 0.02, z + 0.044, GUNMETAL, 0)
  })
}
const between1 = (a, b, t) => a.map((p, i) => between(p, b[i], t))

/** Pelvis, spine and the plated chest; both shoulders; the pack with its cooling fins and exhausts. */
function trunk(b, role) {
  const f = b.fine
  b.part(1, () => {
    b.heart = [0, 1.03, 0]
    b.slab(-0.07, 0.965, -0.078, 0.066, 1.075, 0.078, GUNMETAL, 0.01)
    for (const s of SIDES) b.turned([0, 1.02, s * 0.05], [0, 0, s], [[0, 0.07], [0.034, 0.07], [0.034, 0.05], [0.06, 0.05]], 12, STEEL)
    // Plates that hang before and behind, narrow enough for the thighs to pass.
    b.panel([[0.068, 1.07, -0.056], [0.068, 1.07, 0.056], [0.062, 0.925, 0.03], [0.062, 0.925, -0.03]], STEEL, { thick: 0.014, studs: 0.008 })
    b.panel([[-0.072, 1.07, -0.06], [-0.072, 1.07, 0.06], [-0.066, 0.93, 0.036], [-0.066, 0.93, -0.036]], PLATE, { thick: 0.014, studs: 0.008 })
    // The spine: bones of steel round a core, two rams and bundles of cable beside it.
    b.heart = [0, 1.14, 0]
    b.turned([-0.02, 1.06, 0], Y, [[0, 0.046], [0.17, 0.05]], 10, GUNMETAL, 0.8)
    row(f ? 4 : 2, 1.087, 1.193, (y) => {
      b.slab(-0.105, y - 0.009, -0.03, -0.045, y + 0.009, 0.03, STEEL, 0, ([x, w, v]) => [x, w + (x < -0.08 ? -0.008 : 0), v])
      if (f) b.turned([-0.02, y - 0.008, 0], Y, [[0, 0.046], [0, 0.056], [0.014, 0.056], [0.014, 0.046]], 10, STEEL)
    })
    // Three lames over the belly, each tucked under the one above.
    row(f ? 3 : 2, 1.095, 1.185, (y, k) => b.slab(f ? 0.03 : -0.05, y - (f ? 0.02 : 0.045), -0.078 - k * 0.008, 0.066 + k * 0.008, y + (f ? 0.024 : 0.05), 0.078 + k * 0.008, k % 2 ? STEEL : PLATE, 0.005, ([x, h, v]) => [x > 0.05 ? x - Math.abs(v) * 0.05 + (h > y ? -0.008 : 0.004) : x, h, x > 0.05 ? v * 0.62 : v]))
    if (f) for (const s of SIDES) {
      b.ram([-0.02, 1.075, s * 0.088], [-0.03, 1.235, s * 0.098], 1, 0.013, 8)
      b.tube([[-0.05, 1.05, s * 0.06], [-0.075, 1.12, s * 0.078], [-0.07, 1.17, s * 0.075], [-0.06, 1.24, s * 0.09]], 0.012, 6, HOSE)
      b.tube([[-0.04, 1.06, s * 0.07], [-0.06, 1.13, s * 0.098], [-0.05, 1.18, s * 0.096], [-0.04, 1.24, s * 0.1]], 0.007, 5, HOSE)
    }
    // The chest: a dark hull with plates bolted on, gaps between them.
    b.heart = [0, 1.4, 0]
    const r = [ring(1.205, 0.078, -0.095, 0.115, 0.45, 0.8), ring(1.3, 0.126, -0.115, 0.165, 0.4, 0.8), ring(1.415, 0.158, -0.12, 0.2, 0.3, 0.8), ring(1.52, 0.112, -0.12, 0.192, 0.34, 0.8), ring(1.572, 0.05, -0.1, 0.12, 0.6, 0.8)]
    b.shell(r, GUNMETAL, undefined, 0.75)
    b.flat(r[0], GUNMETAL, 0.6); b.flat(r[4], GUNMETAL)
    b.plates([r[0], r[1]], PLATE, [FL, FRONT, FR, RIGHT, LEFT], { thick: 0.01 })
    b.plates([r[1], between1(r[1], r[2], 0.72)], PLATE, [FL, FR], { thick: 0.012, gap: 0.004, studs: 0.007 })
    b.plates([between1(r[1], r[2], 0.72), r[3]], STEEL, [FL, FR], { thick: 0.024, gap: 0.003, bolts: 0.008 })
    b.plates([between1(r[1], r[2], 0.3), r[3]], PLATE, [FRONT], { thick: 0.03, gap: 0.001 })
    b.plates([r[1], between1(r[2], r[3], 0.2)], STEEL, [RIGHT, LEFT], { thick: 0.012, studs: 0.008 })
    b.plates([r[3], r[4]], STEEL, [FL, FRONT, FR, LEFT, RIGHT], { thick: 0.014 })
    if (f) {
      // A vent on one breast, a service hatch on the other, a dim status lamp on the keel.
      const o = between(r[1][1], r[2][1], 0.35), u = sub(between(r[1][2], r[2][2], 0.35), o), v = sub(between(r[1][1], r[2][1], 0.8), o), n = unit(cross(v, u))
      b.grille(add(add(o, u, 0.72), n, 0.018), add([0, 0, 0], u, -0.5), v, 4, GUNMETAL, 0.007)
      const m = (p) => [p[0], p[1], -p[2]], q = [[0.2, 0.05], [0.75, 0.05], [0.75, 0.85], [0.2, 0.85]].map(([i, j]) => add(m(add(add(o, u, i), v, j)), m(n), 0.018))
      b.panel(q, PLATE, { thick: 0.007, gap: 0, bolts: 0.005 })
      b.eye([0.133, 1.475, 0], [1, 0.5, 0], 0.009, EYE, 8)
      for (const s of SIDES) {
        b.tube([[0.09, 1.25, s * 0.115], [0.07, 1.23, s * 0.155], [0, 1.25, s * 0.178], [-0.09, 1.29, s * 0.165], [-0.14, 1.32, s * 0.13]], 0.011, 6, HOSE)
        b.turned([0.098, 1.252, s * 0.1], [-0.2, -0.2, s], [[0, 0.017], [0.022, 0.017], [0.022, 0]], 8, STEEL)
      }
    }
    // The collar the neck turns in.
    b.turned([-0.012, 1.555, 0], Y, [[0, 0.085], [0.032, 0.078], [0.034, 0.05], [0.02, 0.045, DARK]], 14, STEEL)
    for (const s of SIDES) shoulder(b, s, role)
    pack(b, role)
  })
}

/** What stays on the trunk of a shoulder: the bearing and layered guards over it. */
function shoulder(b, s, role) {
  b.turned([0, 1.5, s * 0.15], [0, 0, s], [[0, 0.064], [0.045, 0.064], [0.045, 0.054], [0.08, 0.054], [0.08, 0]], 12, GUNMETAL)
  // The one who carries a launcher on the right shoulder has a low guard and a saddle there.
  if (role === ROLE.ROCKET && s > 0) {
    b.hood(0, 1.5, 0.082, 0.275, 0.35, 0.1, 3.0, 6, 0.012, STEEL)
    b.slab(-0.09, 1.565, 0.16, 0.06, 1.58, 0.24, HOSE, 0.004)
    return
  }
  b.hood(0, 1.5, 0.117, s * 0.19, s * 0.345, 0.45, 2.75, 7, 0.014, STEEL, 0.018)
  if (!b.fine) return
  b.hood(0, 1.5, 0.102, s * 0.215, s * 0.335, 0.0, 0.62, 2, 0.01, PLATE, 0.01); b.hood(0, 1.5, 0.102, s * 0.215, s * 0.335, 2.6, 3.2, 2, 0.01, PLATE, 0.01)
  b.hood(0, 1.5, 0.127, s * 0.205, s * 0.27, 1.0, 2.2, 4, 0.012, PLATE, 0.004)
  for (const a of [0.62, 2.58]) for (const k of [0.215, 0.3]) b.bolt([Math.cos(a) * 0.113, 1.5 + Math.sin(a) * 0.113, s * k], [Math.cos(a), Math.sin(a), 0], 0.0075)
}

/** The pack: engine, cooling fins, exhausts, and what each trade carries. */
function pack(b, role) {
  const f = b.fine
  b.slab(-0.235, 1.24, -0.145, -0.115, 1.545, 0.145, GUNMETAL, 0.012, ([x, y, z]) => [x, y, z * (y < 1.4 ? 0.86 : 1)])
  b.heart = [-0.17, 1.4, 0]
  if (f) for (const s of SIDES) { b.panel([[-0.13, 1.28, s * 0.129], [-0.225, 1.28, s * 0.129], [-0.225, 1.52, s * 0.144], [-0.13, 1.52, s * 0.144]], PLATE, { thick: 0.01, studs: 0.008 }); }
  if (role === ROLE.RIFLE || role === ROLE.MACHINE_GUN) {
    // Cooling fins.
    row(f ? 9 : 4, -0.115, 0.115, (z) => b.slab(-0.285, 1.265, z - (f ? 0.0045 : 0.01), -0.225, 1.5, z + (f ? 0.0045 : 0.01), STEEL, 0, ([x, y, w]) => [x < -0.25 && y > 1.4 ? -0.265 : x, y, w]))
    if (f) for (const y of [1.3, 1.46]) b.round([-0.272, y, -0.128], [-0.272, y, 0.128], 0.006, 5, GUNMETAL)
  }
  for (const s of role === ROLE.ROCKET ? [-1] : SIDES) {
    // Exhaust pipes, burnt brown, with a guard round the hot part.
    b.turned([-0.185, 1.5, s * 0.105], [-0.12, 1, 0], [[0, 0.024], [0.13, 0.019], [0.135, 0.024], [0.155, 0.024], [0.155, 0.018], [0.13, 0, DARK]], 11, PLATE, 0.85)
    if (f) for (const k of [0.08]) b.turned([-0.185 - 0.12 * k, 1.5 + k, s * 0.105], [-0.12, 1, 0], [[0, 0.019], [0, 0.03], [0.01, 0.03], [0.01, 0.019]], 11, STEEL)
  }
  if (f) { b.tube([[-0.18, 1.548, -0.04], [-0.18, 1.585, -0.032], [-0.18, 1.585, 0.032], [-0.18, 1.548, 0.04]], 0.0065, 5, STEEL, 2); b.turned([-0.215, 1.54, 0.03], Y, [[0, 0.012], [0.03, 0.01], [0.035, 0.0045], [0.42, 0.0022]], 5, GUNMETAL) }
  else b.turned([-0.215, 1.54, 0.03], Y, [[0, 0.004], [0.42, 0.002]], 4, GUNMETAL)
  if (role === ROLE.MACHINE_GUN) {
    // A bin of ammunition on the left flank, its lid clamped down.
    b.slab(-0.25, 1.16, -0.255, -0.03, 1.36, -0.16, b.bin, 0.008)
    b.slab(-0.256, 1.345, -0.261, -0.024, 1.375, -0.154, STEEL, 0.005)
    if (f) { for (const x of [-0.2, -0.08]) b.slab(x - 0.012, 1.19, -0.265, x + 0.012, 1.385, -0.25, GUNMETAL, 0) }
  }
  if (role === ROLE.ROCKET) {
    // Three spare rockets in a rack.
    for (const z of [-0.085, 0, 0.085]) {
      b.turned([-0.285, 1.16, z], Y, [[0, 0], [0, 0.036], [0.4, 0.036], [0.4, 0.041], [0.43, 0.041], [0.43, 0.03, b.bin], [0.5, 0.026, b.bin], [0.565, 0, b.bin]], 12, PLATE)
    }
    b.slab(-0.33, 1.24, -0.13, -0.225, 1.262, 0.13, STEEL, 0.004); b.slab(-0.33, 1.42, -0.13, -0.225, 1.442, 0.13, STEEL, 0.004)
  }
  if (role === ROLE.SAPPER) {
    // A tank, a stack of charges, a crowbar and a spade: he builds and breaks.
    b.turned([-0.29, 1.22, 0.075], Y, [[0, 0], [0.025, 0.05], [0.04, 0.055], [0.26, 0.055], [0.3, 0.025], [0.3, 0.014, STEEL], [0.33, 0.014, STEEL], [0.33, 0, STEEL]], 14, b.bin)
    if (f) { for (const y of [1.29, 1.42]) b.turned([-0.29, y, 0.075], Y, [[0, 0.055], [0, 0.06], [0.018, 0.06], [0.018, 0.055]], 14, STEEL); b.tube([[-0.29, 1.54, 0.075], [-0.28, 1.6, 0.05], [-0.22, 1.6, 0.02], [-0.19, 1.54, 0.0]], 0.008, 6, HOSE) }
    for (const y of [1.25, 1.31, 1.37]) b.turned([-0.29, y, -0.065], Y, [[0, 0], [0, 0.066], [0.034, 0.068], [0.048, 0.052], [0.048, 0]], 14, y === 1.31 ? STEEL : PLATE)
    const top = b.tall ? 1.98 : 1.6
    b.round([-0.255, 1.18, -0.155], [-0.2, top, -0.115], 0.011, 7, GUNMETAL)
    b.slab(-0.27, 1.05, -0.225, -0.25, 1.24, -0.09, STEEL, 0.004, ([x, y, z]) => [x, y, y < 1.1 ? -0.157 + (z + 0.157) * 0.55 : z])
    if (f) { b.bar([-0.2, top, -0.155], [-0.2, top, -0.075], 0.01, 0.01, GUNMETAL); for (const y of [1.3, 1.5]) b.slab(-0.262, y, -0.17, -0.2, y + 0.022, -0.12, STEEL, 0) }
  }
}

/** The head: a low armoured shell round a cluster of lenses. Each trade sees in its own way. */
function head(b, role) {
  const f = b.fine
  b.part(11, () => {
    // Rings of the neck, with cables down to the collar.
    b.turned([-0.012, 1.55, 0], Y, [[0, 0.036], [0.026, 0.036], [0.026, 0.046], [0.044, 0.046], [0.044, 0.036], [0.056, 0.036], [0.056, 0.046], [0.074, 0.046], [0.074, 0.038], [0.1, 0.044]], 11, GUNMETAL)
    if (f) for (const [x, z, r] of [[0.03, 0.042, 0.008], [-0.055, 0.036, 0.011]]) for (const s of SIDES) b.tube([[x * 0.9, 1.56, z * s], [x * 1.25, 1.61, z * s * 1.15], [x, 1.665, z * s * 0.9]], r, 5, HOSE)
    b.heart = [0, 1.74, 0]
    const r = [ring(1.65, 0.07, -0.06, 0.05, 0.6), ring(1.69, 0.095, -0.09, 0.07, 0.6), ring(1.765, 0.094, -0.108, 0.078, 0.6), ring(1.81, 0.066, -0.095, 0.066, 0.6), ring(1.832, 0.03, -0.07, 0.044, 0.6)]
    b.shell(r, GUNMETAL, undefined, 0.8); b.flat(r[0], GUNMETAL, 0.6)
    b.plates([r[1], r[2]], STEEL, [RIGHT, LEFT, BR, BL], { thick: 0.01 })
    // The cap is one sheet in front and one behind, not a chequerboard.
    b.plates([r[2], r[3]], STEEL, [FL, FRONT, FR, RIGHT, LEFT, BR, BL, REAR], { thick: 0.01, gap: 0.0015 })
    b.shell([r[3], r[4]].map((q) => q.map(([x, y, z]) => [x * 1.03, y + 0.007, z * 1.03])), STEEL)
    b.flat(r[4].map(([x, y, z]) => [x * 1.03, y + 0.007, z * 1.03]), STEEL)
    // Brow and jaw stand out before the eyes.
    b.slab(0.03, 1.765, -0.076, 0.13, 1.782, 0.076, STEEL, 0.004, ([x, y, z]) => [x, y + (x > 0.1 ? -0.006 : 0.004), z * (x > 0.1 ? 0.72 : 1)])
    b.slab(0.05, 1.648, -0.05, 0.124, 1.692, 0.05, STEEL, 0.006, ([x, y, z]) => [x > 0.1 && y < 1.66 ? 0.1 : x, y, z * (x > 0.1 ? 0.7 : 1)])
    b.slab(0.07, 1.69, -0.058, 0.098, 1.768, 0.058, DARK, 0)
    if (role === ROLE.RIFLE) { b.eye([0.092, 1.728, 0.024], X, 0.021, LENS, 17); b.eye([0.092, 1.736, -0.024], X, 0.013); b.slab(0.094, 1.7, -0.045, 0.104, 1.707, -0.006, EYE, 0) }
    if (role === ROLE.MACHINE_GUN) {
      // A heavy mask with one slit, for somebody who stands in the open.
      b.slab(0.085, 1.66, -0.07, 0.135, 1.725, 0.07, PLATE, 0.006, ([x, y, z]) => [x - (x > 0.1 ? Math.abs(z) * 0.4 + (y < 1.7 ? 0.018 : 0) : 0), y, z])
      b.slab(0.092, 1.732, -0.048, 0.1, 1.746, 0.048, EYE, 0)
      if (f) for (const z of SIDES) b.eye([0.09, 1.74, z * 0.03], X, 0.01, LENS, 8)
    }
    if (role === ROLE.ROCKET) { b.eye([0.09, 1.73, -0.018], X, 0.03, LENS, 14, STEEL); b.eye([0.09, 1.742, 0.034], X, 0.011); b.slab(0.094, 1.7, 0.02, 0.104, 1.707, 0.048, EYE, 0) }
    if (role === ROLE.SAPPER) { for (const s of SIDES) b.eye([0.092, 1.73, s * 0.026], X, 0.018); b.slab(-0.02, 1.835, -0.026, 0.05, 1.875, 0.026, GUNMETAL, 0.004); b.eye([0.05, 1.855, 0], X, 0.018, EYE) }
    // Ears: a round housing on each side; the left one carries an aerial.
    for (const s of f ? SIDES : []) b.turned([-0.022, 1.73, s * 0.074], [0, 0, s], [[0, 0.038], [0.014, 0.036], [0.016, 0.028], [0.026, 0.026], [0.026, 0.012, DARK], [0.03, 0]], 12, GUNMETAL)
    if (!f) return
    for (const y of [1.664, 1.676]) b.slab(0.112, y - 0.002, -0.026, 0.1262, y + 0.002, 0.026, DARK, 0)
    b.slab(-0.09, 1.822, -0.013, 0.03, 1.842, 0.013, PLATE, 0.004, ([x, y, z]) => [x, y + (x < -0.05 ? -0.012 : 0), z])
    b.turned([-0.03, 1.75, -0.094], [-0.12, 1, -0.05], [[0, 0.006], [0.03, 0.005], [0.03, 0.0028], [0.17, 0.0018]], 5, GUNMETAL)
    b.grille([-0.112, 1.7, 0.034], [0, 0, -0.068], [0, 0.055, 0], 4, GUNMETAL, 0.007)
  })
}

const ELBOW_R = [0.08, 1.25, 0.29], ELBOW_L = [0.18, 1.27, -0.24], HAND_R = [0.3, 1.36, 0.12], HAND_L = [0.52, 1.34, 0.06]
/** How an arm is dressed: how large its drum, hinges and hands are, its ram (0 for none), and what covers both halves. In the
    arm's own directions y runs from the elbow to the shoulder and z outwards. This is the first style's. */
const slim = {
  drum: 1, hinge: 1, big: 1, ram: 0.0125,
  upper: (b, a) => {
    const r = [ring(-0.055, 0.046, -0.046, 0.044, 0.55), ring(-a * 0.52, 0.052, -0.05, 0.05, 0.55), ring(-a + 0.06, 0.04, -0.038, 0.04, 0.55)]
    b.shell([r[0], r[2]], GUNMETAL, undefined, 0.75)
    b.plates(r, STEEL, [FL, FRONT, FR], { thick: 0.009, gap: 0.003 }); b.plates([r[0], r[2]], STEEL, [BR, REAR, BL], { thick: 0.012, gap: 0.003 }); b.plates([r[0], r[2]], PLATE, [RIGHT], { thick: 0.014, studs: 0.0065 })
  },
  lower: (b, l) => {
    const r = [ring(-0.04, 0.036, -0.036, 0.034, 0.55), ring(-l * 0.4, 0.044, -0.044, 0.044, 0.55), ring(-l * 0.76, 0.031, -0.031, 0.033, 0.55)]
    b.shell([r[0], r[2]], GUNMETAL, undefined, 0.75)
    b.plates(r, STEEL, [FL, FRONT, FR], { thick: 0.009, gap: 0.003 }); b.plates([r[0], r[2]], STEEL, [BL, REAR, BR], { thick: 0.012, gap: 0.003 })
    b.plates([r[0], r[2]], PLATE, [RIGHT], { thick: 0.015, studs: 0.0065 })
  },
}
/** An arm: upper and lower half share a hinge at the elbow, and a ram works it. The hand closes round `hold`. */
function arm(b, from, elbow, hand, bone, side, hold, sleeve = slim) {
  const f = b.fine, up = sub(from, elbow), low = sub(elbow, hand), a = Math.hypot(...up), l = Math.hypot(...low)
  // The hinge lies square to both halves, its outer end away from the body.
  let hinge = unit(cross(up, low))
  if (hinge[2] * side < 0) hinge = hinge.map((k) => -k)
  // In the arm's own directions the outside of the elbow points along -x or x.
  const bend = Math.sign(dot(cross(unit(up), hinge), low)) || 1
  b.part(bone, () => {
    const d = sleeve.drum, h = sleeve.hinge
    b.turned([0, 1.5, side * 0.232], [0, 0, side], [[0, 0], [0, 0.056 * d], [0.066, 0.056 * d], [0.08, 0.046 * d, STEEL], [0.08, 0.024, STEEL], [0.072, 0.012, DARK], [0.09, 0.012, ROD], [0.09, 0, ROD]], 14, GUNMETAL)
    b.set(from, up, hinge, () => {
      b.heart = [0, -a * 0.5, 0]
      if (sleeve === slim || (f && sleeve !== rods)) b.turned([0, 0, 0], DOWN, [[0, 0.034], [a * 0.5, 0.028], [a, 0.032]], 8, GUNMETAL)
      sleeve.upper(b, a)
      if (!f && sleeve !== slim) { b.turned([0, -a, -0.038 * h], Z, [[0, 0], [0, 0.036 * h], [0.076 * h, 0.036 * h], [0.076 * h, 0]], 9, STEEL); return }
      for (const s of SIDES) {
        b.slab(-0.022 * h, -a - 0.005, s * 0.027 * h, 0.022 * h, -a + 0.085, s * 0.039 * h, STEEL, 0)
        b.turned([0, -a, s * 0.026 * h], [0, 0, s], s > 0 ? [[0, 0.036 * h], [0.016, 0.036 * h], [0.016, 0.018], [0.026, 0.016], [0.026, 0]] : [[0, 0.036 * h], [0.016, 0.036 * h], [0.016, 0]], 13, STEEL)
      }
    })
  })
  const own = (k, w, z) => { const u = unit(up), h = hinge, x = cross(u, h); return add(add(add(from, u, -k), x, w * bend), h, z) }
  const far = (k, w, z) => { const u = unit(low), h = hinge, x = cross(u, h); return add(add(add(elbow, u, -k), x, w * bend), h, z) }
  // The ram and the cables cross the joint, so each end goes with its own half.
  const h = sleeve.hinge, big = sleeve.big
  b.part(bone, () => {
    if (f && sleeve.ram) b.ram(own(0.09, 0.058 * h, 0), far(0.075, 0.034 * h, 0), bone + 1, sleeve.ram, 8)
    if (f) b.tube([own(a * 0.45, -0.05 * h, 0.012), own(a - 0.03, -0.056 * h, 0.01), far(0.03, -0.054 * h, 0.008), far(0.11, -0.046 * h, 0.012)], 0.0085, 5, HOSE, 2, [bone, bone, bone + 1, bone + 1])
  })
  b.part(bone + 1, () => b.set(elbow, low, hinge, () => {
    b.heart = [0, -l * 0.5, 0]
    if (f || sleeve === slim) {
      b.turned([0, 0, -0.026 * h], Z, [[0, 0.031 * h], [0.052 * h, 0.031 * h]], 10, GUNMETAL)
      b.turned([0, 0, 0], DOWN, [[0, 0.022], [l * 0.8, 0.02], [l * 0.8, 0.03], [l * 0.88, 0.03], [l * 0.88, 0.021 * big], [l - 0.01, 0.021 * big]], 9, GUNMETAL)
    } else b.bar([0, -l * 0.7, 0], [0, -l + 0.01, 0], 0.02 * big, 0.02 * big, GUNMETAL, null, false)
    sleeve.lower(b, l)
    if (f) b.round([0, -l * 0.3, -0.05], [0, -l * 0.86, -0.034], 0.006, 6, ROD)
  }))
  b.part(bone + 1, () => {
    // The palm, then fingers bent round what it holds.
    const { at, along, wide, from: a0, to: a1 } = hold, [u, v] = [hold.u, cross(along, hold.u)]
    const point = (t, r, k) => add(add(add(at, along, k), u, Math.cos(t) * r), v, Math.sin(t) * r)
    const m = a0 + Math.sign(a0 - a1) * 0.25, palm = point(m, wide + 0.016, 0)
    b.round(hand, palm, 0.02 * big, 8, GUNMETAL)
    const n = unit(sub(palm, at)), side2 = cross(along, n)
    b.set(palm, along, n, () => b.slab(-0.03 * big, -0.034 * big, -0.012, 0.03 * big, 0.034 * big, 0.012, STEEL, 0))
    if (!f) { for (const [p, q] of [[a0, (a0 + a1) / 2], [(a0 + a1) / 2, a1]]) b.bar(point(p, wide + 0.01, 0), point(q, wide + 0.01, 0), 0.03, 0.007, STEEL, along); return }
    for (const k of [-0.022 * big, 0, 0.022 * big]) {
      const w = [0, 0.36, 0.7, 1].map((t) => point(a0 + (a1 - a0) * t, wide + 0.012, k))
      for (let i = 0; i < 3; i++) b.bar(w[i], w[i + 1], 0.0085 * big, 0.008 * big, i % 2 ? STEEL : GUNMETAL, along, i > 1)
    }
    const back = Math.sign(a0 - a1), t = [0.35, 1.0, 1.7].map((q) => point(a0 + back * q, wide + 0.014, 0.012))
    for (let i = 0; i < 2; i++) b.bar(t[i], t[i + 1], 0.009, 0.008, i ? STEEL : GUNMETAL, along)
    b.panel([[-0.024, -0.03], [0.024, -0.03], [0.024, 0.03], [-0.024, 0.03]].map(([p, q]) => add(add(add(palm, side2, p), along, q), n, 0.012)), PLATE, { thick: 0.007, gap: 0.002 })
  })
}

/** Where each hand closes: the middle of the grip, its direction, its thickness, and from where to where the fingers go. */
const GRIPS = {
  [ROLE.RIFLE]: [{ at: [0.3, 1.33, 0.1], along: Y, u: X, wide: 0.022, from: -1.1, to: 2.4 }, { at: [0.55, 1.4, 0.1], along: X, u: Y, wide: 0.034, from: -2.5, to: -5.0 }],
  [ROLE.MACHINE_GUN]: [{ at: [0.3, 1.32, 0.1], along: Y, u: X, wide: 0.022, from: -1.1, to: 2.4 }, { at: [0.55, 1.385, 0.1], along: X, u: Y, wide: 0.052, from: -2.5, to: -4.6 }],
  [ROLE.ROCKET]: [{ at: [0.3, 1.4, 0.16], along: Y, u: X, wide: 0.022, from: -1.1, to: 2.4 }, { at: [0.52, 1.4, 0.12], along: Y, u: X, wide: 0.022, from: 2.2, to: -1.2 }],
  [ROLE.SAPPER]: [{ at: [0.3, 1.375, 0.1], along: X, u: Y, wide: 0.02, from: 1.9, to: 5.0 }, { at: [0.54, 1.37, 0.09], along: X, u: Y, wide: 0.02, from: -2.2, to: -5.2 }],
}

/** Everything in the hands, on the bone of the weapon. */
function arms(b, role) {
  const f = b.fine, y = 1.4, z = 0.1
  b.heart = [0.5, y, z]
  const grip = (x, y0, y1, w) => { b.slab(x - 0.022, y0, w - 0.015, x + 0.022, y1, w + 0.015, HOSE, 0.005, ([px, py, pz]) => [px + (py < (y0 + y1) / 2 ? -0.018 : 0), py, pz]) }
  if (role === ROLE.RIFLE) {
    b.slab(0.16, 1.362, z - 0.026, 0.5, 1.44, z + 0.026, GUNMETAL, 0.006, ([x, py, pz]) => [x, x < 0.3 && py < 1.4 ? 1.378 : py, pz])
    b.slab(0.5, 1.37, z - 0.028, 0.79, 1.434, z + 0.028, PLATE, 0.009)
    b.slab(0.19, 1.44, z - 0.012, 0.76, 1.452, z + 0.012, STEEL, 0.003)
    b.turned([0.79, y, z], X, [[0, 0.022], [0.012, 0.022], [0.012, 0.0135], [0.2, 0.0125], [0.2, 0.021], [0.215, 0.023], [0.285, 0.023], [0.29, 0.018], [0.29, 0.009], [0.25, 0.008, DARK], [0.25, 0, DARK]], 12, STEEL)
    // The magazine leans forward, ribbed so that wet steel fingers can hold it.
    b.slab(0.365, 1.225, z - 0.015, 0.445, 1.366, z + 0.015, STEEL, 0.004, ([x, py, pz]) => [x + (py < 1.3 ? 0.028 : 0), py + (py < 1.3 && x > 0.4 ? 0.014 : 0), pz])
    grip(0.3, 1.275, 1.365, z)
    b.slab(0.25, 1.462, z - 0.02, 0.385, 1.51, z + 0.02, GUNMETAL, 0.006); b.eye([0.38, 1.486, z], X, 0.0145, LENS, 10)
    if (!f) return
    row(8, 0.42, 0.75, (x) => b.slab(x - 0.011, 1.452, z - 0.012, x + 0.011, 1.459, z + 0.012, STEEL, 0))
    for (const x of [0.28, 0.35]) b.slab(x - 0.012, 1.448, z - 0.015, x + 0.012, 1.466, z + 0.015, STEEL, 0)
    for (const s of SIDES) {
      for (const [n, y0, y1] of [[4, 1.386, 1.4], [3, 1.409, 1.422]]) row(n, n > 3 ? 0.54 : 0.572, n > 3 ? 0.75 : 0.718, (x) => b.flat([[x - 0.02, y0, z + s * 0.0285], [x + 0.02, y0, z + s * 0.0285], [x + 0.02, y1, z + s * 0.0285], [x - 0.02, y1, z + s * 0.0285]], DARK))
      for (const x of [0.2, 0.475]) b.turned([x, 1.41, z + s * 0.024], [0, 0, s], [[0, 0.008], [0.006, 0.007], [0.006, 0]], 8, STEEL)
      b.slab(0.215, 1.385, z + s * 0.025, 0.27, 1.4, z + s * 0.031, STEEL, 0)
      row(3, 1.026, 1.066, (x) => b.flat([[x - 0.005, 1.386, z + s * 0.0235], [x + 0.005, 1.386, z + s * 0.0235], [x + 0.005, 1.414, z + s * 0.0235], [x - 0.005, 1.414, z + s * 0.0235]], DARK))
    }
    b.slab(0.36, 1.405, z + 0.025, 0.44, 1.43, z + 0.0275, DARK, 0); b.slab(0.36, 1.399, z + 0.025, 0.45, 1.405, z + 0.032, STEEL, 0)
    b.round([0.33, 1.425, z - 0.02], [0.33, 1.425, z - 0.055], 0.006, 6, STEEL)
    row(3, 1.255, 1.325, (h) => b.slab(0.376 + (1.36 - h) * 0.2, h - 0.004, z - 0.018, 0.436 + (1.36 - h) * 0.2, h + 0.004, z + 0.018, GUNMETAL, 0))
    b.tube([[0.325, 1.362, z], [0.33, 1.335, z], [0.36, 1.332, z], [0.368, 1.362, z]], 0.0035, 4, STEEL, 2)
    b.round([0.8, 1.424, z], [0.93, 1.424, z], 0.006, 6, GUNMETAL); b.slab(0.915, 1.386, z - 0.012, 0.935, 1.45, z + 0.012, GUNMETAL, 0.003)
    b.slab(0.6, 1.345, z - 0.014, 0.76, 1.37, z + 0.014, GUNMETAL, 0.004); b.eye([0.755, 1.357, z], X, 0.0095, EYE, 8)
    b.round([0.09, 1.41, z], [0.165, 1.41, z], 0.013, 8, ROD); b.slab(0.115, 1.375, z - 0.02, 0.135, 1.43, z + 0.02, STEEL, 0)
    return
  }
  if (role === ROLE.MACHINE_GUN) {
    b.slab(0.12, 1.335, z - 0.04, 0.63, 1.445, z + 0.04, GUNMETAL, 0.008, ([x, py, pz]) => [x, x < 0.3 && py < 1.4 ? 1.36 : py, pz])
    b.slab(0.33, 1.445, z - 0.042, 0.6, 1.475, z + 0.042, PLATE, 0.007)
    // A cooling jacket with rows of holes round the barrel.
    b.turned([0.63, y, z], X, [[0, 0.05], [0.03, 0.05], [0.03, 0.043], [0.51, 0.041], [0.51, 0.047], [0.545, 0.047], [0.55, 0.017], [0.6, 0.017], [0.605, 0.026], [0.68, 0.03], [0.68, 0.018], [0.62, 0, DARK]], 20, STEEL)
    grip(0.3, 1.255, 1.35, z)
    b.slab(0.345, 1.13, z - 0.045, 0.47, 1.325, z + 0.085, b.bin, 0.007); b.slab(0.34, 1.31, z - 0.05, 0.475, 1.335, z + 0.09, STEEL, 0.004)
    b.belt([[0.41, 1.33, z + 0.055], [0.41, 1.385, z + 0.082], [0.41, 1.44, z + 0.085], [0.41, 1.484, z + 0.055], [0.41, 1.49, z + 0.015], [0.41, 1.47, z - 0.01]], X, 0.075, 0.009, 10)
    if (!f) { for (const s of SIDES) b.bar([1.04, y - 0.03, z], [0.78, 1.31, z + s * 0.05], 0.008, 0.008, GUNMETAL); return }
    turns(6, (a, k) => row(k % 2 ? 6 : 5, 0.69 + (k % 2 ? 0 : 0.035), 1.1 - (k % 2 ? 0 : 0.035), (x) => { const n = [0, Math.cos(a), Math.sin(a)], t = [0, -Math.sin(a), Math.cos(a)], c = add([x, y, z], n, 0.0432); b.flat([[-0.017, 0], [0, 0.011], [0.017, 0], [0, -0.011]].map(([p, q]) => add(add(c, X, p), t, q)), DARK, 1, [x, y, z]) }))
    b.round([0.63, 1.335, z], [1.12, 1.335, z], 0.011, 8, ROD); for (const x of [1.1]) b.slab(x - 0.012, 1.325, z - 0.02, x + 0.012, 1.37, z + 0.02, GUNMETAL, 0)
    // Folded legs of the bipod, a carrying handle, sights, a buffer behind.
    for (const s of SIDES) { b.round([1.1, 1.35, z + s * 0.025], [0.72, 1.312, z + s * 0.045], 0.0075, 6, STEEL); b.slab(0.69, 1.3, z + s * 0.035, 0.725, 1.325, z + s * 0.055, STEEL, 0) }
    b.tube([[0.5, 1.475, z - 0.03], [0.5, 1.525, z - 0.035], [0.6, 1.53, z - 0.035], [0.62, 1.475, z - 0.03]], 0.008, 5, HOSE, 2)
    b.slab(0.22, 1.445, z - 0.018, 0.31, 1.5, z + 0.018, GUNMETAL, 0.005); b.eye([0.305, 1.475, z], X, 0.0125, LENS, 10); b.slab(1.145, 1.44, z - 0.004, 1.165, 1.485, z + 0.004, STEEL, 0)
    b.round([0.05, 1.4, z], [0.125, 1.4, z], 0.022, 10, ROD); b.slab(0.03, 1.36, z - 0.03, 0.052, 1.44, z + 0.03, STEEL, 0.005)
    for (const s of SIDES) { for (const x of [0.17, 0.56]) b.turned([x, 1.41, z + s * 0.038], [0, 0, s], [[0, 0.009], [0.007, 0.008], [0.007, 0]], 8, STEEL); b.slab(0.2, 1.38, z + s * 0.039, 0.33, 1.395, z + s * 0.045, STEEL, 0) }
    for (const x of [0.36, 0.45]) b.slab(x - 0.006, 1.15, z - 0.052, x + 0.006, 1.34, z + 0.092, GUNMETAL, 0)
    return
  }
  if (role === ROLE.ROCKET) {
    const w = 0.2, h = 1.54
    b.turned([-0.72, h, w], X, [[0, 0.072], [0, 0.098], [0.02, 0.1], [0.16, 0.062], [0.17, 0.068], [0.2, 0.068], [0.2, 0.06], [1.38, 0.06], [1.38, 0.071], [1.47, 0.071], [1.47, 0.054]], 18, PLATE)
    b.turned([-0.7, h, w], X, [[0, 0.092, DARK], [0.14, 0.05, DARK], [0.14, 0, DARK]], 12, DARK)
    // The warhead waits in the muzzle.
    b.turned([0.7, h, w], X, [[0, 0.03, STEEL], [0.06, 0.05], [0.12, 0.078], [0.2, 0.08], [0.205, 0.073, STEEL], [0.225, 0.073, STEEL], [0.35, 0.034], [0.36, 0.016, STEEL], [0.4, 0, STEEL]], 18, b.bin)
    b.slab(0.16, 1.47, w - 0.03, 0.62, 1.49, w + 0.02, GUNMETAL, 0.005)
    b.set([0.3, 1.33, 0.155], [0, 1, 0.22], Z, () => b.slab(-0.022, 0, -0.016, 0.022, 0.145, 0.016, HOSE, 0.005)); b.set([0.52, 1.33, 0.1], [0, 1, 0.5], Z, () => b.slab(-0.02, 0, -0.016, 0.02, 0.165, 0.016, HOSE, 0.005))
    b.slab(0.2, 1.555, 0.1, 0.36, 1.625, 0.145, GUNMETAL, 0.006); b.eye([0.355, 1.592, 0.122], X, 0.02, LENS, 12)
    if (!f) return
    for (const x of [-0.36, 0.02, 0.44]) b.turned([x, h, w], X, [[0, 0.06], [0, 0.066], [0.022, 0.066], [0.022, 0.06]], 16, STEEL)
    b.slab(-0.12, 1.6, w - 0.012, 0.5, 1.612, w + 0.012, STEEL, 0.003); b.slab(0.52, 1.6, w - 0.004, 0.55, 1.66, w + 0.004, STEEL, 0)
    b.slab(0.24, 1.43, w - 0.045, 0.44, 1.475, w + 0.0, GUNMETAL, 0.005); b.eye([0.205, 1.592, 0.122], BACK, 0.013, LENS, 8)
    b.tube([[-0.5, 1.6, w + 0.03], [-0.3, 1.59, w + 0.055], [0, 1.57, w + 0.066], [0.24, 1.49, w + 0.03]], 0.007, 5, HOSE)
    turns(6, (a) => b.bolt(add([0.71, h, w], [0, Math.cos(a), Math.sin(a)], 0.07), [0, Math.cos(a), Math.sin(a)], 0.006)); turns(4, (a) => { const n = [0, Math.cos(a + 0.785), Math.sin(a + 0.785)]; b.bar(add([-0.66, h, w], n, 0.092), add([-0.52, h, w], n, 0.066), 0.004, 0.012, STEEL, cross(X, n)) })
    b.round([0.33, 1.44, w - 0.05], [0.33, 1.44, w - 0.075], 0.008, 6, STEEL)
    return
  }
  // The sapper's tool: a driven spade on a steel shaft, with a motor behind the hands and rams that tilt the blade.
  b.turned([0.02, 1.375, z], X, [[0, 0], [0, 0.03], [0.02, 0.042], [0.055, 0.042], [0.055, 0.035], [0.075, 0.035], [0.075, 0.042], [0.16, 0.042], [0.2, 0.0175], [0.94, 0.0175, STEEL], [0.94, 0.03], [1.0, 0.03], [1.0, 0]], 12, GUNMETAL)
  b.set([1.0, 1.375, z], [-1, 0.12, 0], Z, () => {
    b.heart = [0.5, -0.15, 0]
    // A dished blade: three sheets with a toothed edge.
    const c = (s, k, t) => [Math.abs(s) * 0.03 + t, -k, s * (0.115 - k * 0.12)]
    for (const [p, q] of [[-1, -0.4], [-0.4, 0.4], [0.4, 1]]) { b.flat([c(p, 0, 0), c(q, 0, 0), c(q, 0.27, 0), c(p, 0.27, 0)], STEEL, 1, [-1, 0, 0]); b.flat([c(p, 0, -0.012), c(q, 0, -0.012), c(q, 0.27, -0.002), c(p, 0.27, -0.002)], PLATE, 1, [1, 0, 0]) }
    b.bar([-0.004, 0, -0.118], [-0.004, 0, 0.118], 0.012, 0.012, GUNMETAL)
    if (!f) return
    for (const s of SIDES) b.bar(c(s, 0, -0.005), c(s, 0.27, -0.002), 0.005, 0.008, EDGE)
    row(5, -0.8, 0.8, (s) => b.slab(Math.abs(s) * 0.03 - 0.005, -0.3, s * 0.083 - 0.011, Math.abs(s) * 0.03 + 0.003, -0.262, s * 0.083 + 0.011, EDGE, 0, ([x, y, w]) => [x, y, y < -0.28 ? s * 0.083 : w]))
    for (const s of SIDES) { b.bolt([-0.013, -0.035, s * 0.05], BACK, 0.008); b.bar([-0.014, -0.01, s * 0.045], [-0.007, -0.2, s * 0.03], 0.005, 0.006, STEEL) }
  })
  if (!f) return
  for (const s of SIDES) { b.ram([0.72, 1.385, z + s * 0.035], [1.0, 1.4, z + s * 0.06], 6, 0.011, 8); b.slab(0.7, 1.36, z + s * 0.014, 0.745, 1.4, z + s * 0.046, GUNMETAL, 0.004) }
  b.turned([0.64, 1.375, z], X, [[0, 0.0175], [0, 0.027], [0.03, 0.027], [0.03, 0.0175]], 10, GUNMETAL)
  b.tube([[0.15, 1.415, z], [0.24, 1.44, z + 0.01], [0.42, 1.415, z + 0.006], [0.6, 1.415, z], [0.72, 1.4, z + 0.03]], 0.007, 5, HOSE); b.tube([[0.02, 1.38, z - 0.03], [-0.03, 1.35, z - 0.05], [0.0, 1.3, z - 0.03], [0.08, 1.335, z - 0.015]], 0.009, 6, HOSE)
  b.slab(0.09, 1.41, z - 0.02, 0.17, 1.435, z + 0.02, STEEL, 0); b.eye([0.66, 1.425, z], X, 0.012, EYE, 8)
}

// --- The other styles of soldier ------------------------------------------------------------------------------------
// They share the joints of the first one: hips at 1.02, knees at 0.54, shoulders at 1.5, and the places of both hands.

/** Points at the hip, the knee and so on lie `k` outwards of the middle of the leg. */
const outward = (z, side) => (k) => z + side * k
/** A ring moved sideways, for a leg. */
const legRing = (z, y, front, back, wide, kf = 0.5, kb = 0.7) => ring(y, front, back, wide, kf, kb, 0, z)

/** Style 1. A thick, angular leg: a boxed thigh, a knee like a ploughshare, a flared shin and a broad split foot. */
function heavyLeg(b, side) {
  const z = side * 0.165, o = outward(z, side), f = b.fine, thigh = side < 0 ? 2 : 4, outside = side < 0 ? LEFT : RIGHT, inside = side < 0 ? RIGHT : LEFT
  b.part(thigh, () => {
    b.heart = [0, 0.8, z]
    b.turned([0, 1.02, o(-0.085)], [0, 0, side], [[0, 0], [0, 0.076], [0.02, 0.1], [0.15, 0.1], [0.172, 0.082, STEEL], [0.172, 0.05, STEEL], [0.158, 0.034, DARK], [0.18, 0.03, ROD], [0.18, 0, ROD]], 20, GUNMETAL)
    b.bolts([0, 1.02, o(0.087)], [0, 0, side], 0.066, 7, 0.008)
    const r = [legRing(z, 0.97, 0.1, -0.075, 0.076), legRing(z, 0.835, 0.135, -0.1, 0.098), legRing(z, 0.655, 0.1, -0.055, 0.084)]
    if (!f) { const g = b.grown(r, 0.013, z); b.seamed(g, STEEL, [FL, FRONT, FR], 1.08); b.seamed([g[0], g[2]], PLATE, [outside], 1.1); b.shell([g[0], g[2]], PLATE, [inside], 1.1); b.shell([r[0], r[2]], GUNMETAL, [BR, REAR, BL], 0.7); b.flat(g[2], GUNMETAL, 0.6) }
    if (f) { b.shell(r, GUNMETAL, undefined, 0.7); b.flat(r[2], GUNMETAL, 0.6)
    b.plates(r, STEEL, [FL, FR], { thick: 0.018 }); b.plates([r[0], r[1]], STEEL, [FRONT], { thick: 0.024, bolts: 0.008 }); b.plates([r[1], r[2]], PLATE, [FRONT], { thick: 0.018, studs: 0.008 })
    b.plates([r[0], r[2]], PLATE, [outside], { thick: 0.026, bolts: 0.01 })
      b.plates([r[0], r[2]], PLATE, [inside], { thick: 0.008, studs: 0.008 }); b.plates(r, PLATE, [BR, BL], { thick: 0.012 })
      // A step to climb by, and a pipe down the outside.
      b.tube([[-0.055, 0.88, o(0.118)], [-0.055, 0.88, o(0.15)], [0.055, 0.88, o(0.15)], [0.055, 0.88, o(0.118)]], 0.009, 6, STEEL, 2)
      b.tube([[-0.07, 1.0, o(0.05)], [-0.1, 0.93, o(0.09)], [-0.09, 0.8, o(0.115)], [-0.075, 0.68, o(0.09)]], 0.011, 6, HOSE)
    }
    for (const s of SIDES) {
      b.slab(-0.048, 0.5, z + s * 0.068, 0.05, 0.69, z + s * 0.09, STEEL, 0, ([x, y, w]) => [x * (y > 0.6 ? 1.1 : 0.82), y, w])
      b.turned([0, 0.54, z + s * 0.062], [0, 0, s], s === side ? [[0, 0.066], [0.036, 0.066], [0.036, 0.036], [0.05, 0.032], [0.05, 0]] : [[0, 0.066], [0.034, 0.066], [0.034, 0]], 16, STEEL)
    }
    for (const s of f ? SIDES : [0]) b.ram([-0.088, 0.885, z + s * 0.042], [-0.1, 0.36, z + s * 0.042], thigh + 1, f ? 0.021 : 0.03, 11)
  })
  b.part(thigh + 1, () => {
    b.heart = [0, 0.3, z]
    b.turned([0, 0.54, z - 0.06], Z, [[0, 0.058], [0.12, 0.058]], 14, GUNMETAL)
    if (f) b.turned([0, 0.52, z], [-0.02, -1, 0], [[0, 0.05], [0.09, 0.045]], 10, GUNMETAL)
    // The knee: a thick block, drawn forward to an edge.
    b.slab(0.045, 0.455, z - 0.076, 0.15, 0.63, z + 0.076, STEEL, 0.009, ([x, y, w]) => [x > 0.1 ? 0.148 : x, x > 0.1 ? 0.54 + (y - 0.54) * 0.5 : y, z + (w - z) * (x > 0.1 ? 0.62 : 1)])
    if (f) for (const s of SIDES) b.bolt([0.148, 0.54, z + s * 0.025], X, 0.01)
    const r = [legRing(z, 0.46, 0.078, -0.04, 0.074), legRing(z, 0.3, 0.115, -0.1, 0.1), legRing(z, 0.13, 0.088, -0.092, 0.088)]
    if (!f) { const g = b.grown(r, 0.012, z); b.seamed(g, STEEL, [FL, FRONT, FR], 1.08); b.seamed(g, PLATE, [outside], 1.1); b.shell(g, PLATE, [inside, BR, BL, REAR], 1.1); b.flat(g[0], GUNMETAL, 0.7); b.flat(g[2], GUNMETAL, 0.6) }
    if (f) { b.shell(r, GUNMETAL, undefined, 0.7); b.flat(r[0], GUNMETAL, 0.7); b.flat(r[2], GUNMETAL, 0.6)
    b.plates(r, STEEL, [FL, FR], { thick: 0.016 }); b.plates([r[0], r[1]], STEEL, [FRONT], { thick: 0.016 }); b.plates([r[1], r[2]], STEEL, [FRONT], { thick: 0.026, bolts: 0.009 })
    b.plates(r, PLATE, [outside], { thick: 0.02, bolts: 0.008 })
      b.plates(r, PLATE, [inside], { thick: 0.01 }); b.plates(r, PLATE, [BR, BL], { thick: 0.014 })
      const [p, q, s] = [r[1][4], r[1][5], r[2][4]].map((k) => [...k])
      b.grille(between(p, q, 0.12), sub(between(p, q, 0.88), between(p, q, 0.12)), add([0, 0, 0], sub(s, p), 0.8), 5, GUNMETAL, 0.014)
    }
    // The foot: heel, instep and two broad toes, hinged across.
    b.turned([-0.01, 0.105, z - 0.082], Z, [[0, 0], [0, 0.04], [0.164, 0.04], [0.164, 0]], 12, GUNMETAL)
    b.slab(-0.175, 0, z - 0.075, -0.07, 0.105, z + 0.075, STEEL, 0.009, ([x, y, w]) => [x < -0.1 && y > 0.05 ? -0.135 : x, y, w])
    b.slab(-0.075, 0.012, z - 0.1, 0.12, 0.14, z + 0.1, STEEL, 0.009, ([x, y, w]) => [y > 0.1 ? x * 0.62 : x, x > 0.05 && y > 0.1 ? 0.115 : y, z + (w - z) * (y > 0.1 ? 0.72 : 1)])
    if (f) { b.round([0.122, 0.042, z - 0.108], [0.122, 0.042, z + 0.108], 0.02, 10, GUNMETAL); b.slab(-0.06, -0.012, z - 0.085, 0.1, 0.014, z + 0.085, HOSE, 0); for (const s of SIDES) b.bolt([0.05, 0.122, z + s * 0.045], [0.25, 1, 0], 0.01) }
    for (const t of SIDES) b.slab(0.125, -0.006, z + t * 0.055 - 0.047, 0.29, 0.076, z + t * 0.055 + 0.047, f ? PLATE : STEEL, 0.007, ([x, y, w]) => [x > 0.2 && y > 0.04 ? 0.25 : x, x > 0.2 && y > 0.04 ? 0.044 : y, z + (w - z) * (x > 0.2 ? 0.94 : 1)])
  })
}

/** A sleeve of plates for `arm`: `k` times as thick as the first style's, `flat` how much of each side is left flat. */
const plated = (k, flat, outer = PLATE) => ({
  drum: 1 + (k - 1) * 0.35, hinge: 1 + (k - 1) * 0.6, big: 1 + (k - 1) * 0.5, ram: 0.0125 * k,
  upper: (b, a) => {
    const r = [ring(-0.045, 0.046 * k, -0.046 * k, 0.044 * k, flat), ring(-a * 0.5, 0.054 * k, -0.052 * k, 0.05 * k, flat), ring(-a + 0.055, 0.042 * k, -0.04 * k, 0.04 * k, flat)]
    if (!b.fine) { const g = b.grown([r[0], r[2]], 0.014); b.shell(g, STEEL, [FL, FRONT, FR, BR, REAR, BL], 1.05); b.shell(g, outer, [RIGHT, LEFT], 1.1); return }
    b.shell([r[0], r[2]], GUNMETAL, undefined, 0.75)
    b.plates(r, STEEL, [FL, FRONT, FR], { thick: 0.01, gap: 0.003 }); b.plates([r[0], r[2]], STEEL, [BR, REAR, BL], { thick: 0.012, gap: 0.003 }); b.plates([r[0], r[2]], outer, [RIGHT], { thick: 0.018, bolts: b.fine ? 0.007 : 0 })
  },
  lower: (b, l) => {
    const r = [ring(-0.045, 0.036 * k, -0.036 * k, 0.034 * k, flat), ring(-l * 0.36, 0.05 * k, -0.05 * k, 0.048 * k, flat), ring(-l * 0.8, 0.036 * k, -0.036 * k, 0.036 * k, flat)]
    if (!b.fine) { const g = b.grown(r, 0.014); b.shell(g, STEEL, [FL, FRONT, FR], 1.05); b.shell([g[0], g[2]], STEEL, [BL, REAR, BR], 1.05); b.shell(g, outer, [RIGHT, LEFT], 1.1); b.flat(g[2], GUNMETAL, 0.6); return }
    b.shell(r, GUNMETAL, undefined, 0.75); b.flat(r[2], GUNMETAL, 0.6)
    b.plates(r, STEEL, [FL, FRONT, FR], { thick: 0.01, gap: 0.003 }); b.plates([r[0], r[2]], STEEL, [BL, REAR, BR], { thick: 0.012, gap: 0.003 })
    b.plates(r, outer, [RIGHT], { thick: 0.018, bolts: b.fine ? 0.006 : 0 })
  },
})

/** Style 1. A hull like the bow of a ship on a narrow waist, slabs over the shoulders, a hump of an engine behind. */
function heavyTrunk(b, role) {
  const f = b.fine
  b.part(1, () => {
    b.heart = [0, 1.03, 0]
    b.slab(-0.1, 0.945, -0.09, 0.085, 1.085, 0.09, GUNMETAL, 0.012)
    b.slab(0.06, 0.86, -0.062, 0.118, 1.1, 0.062, STEEL, 0.009, ([x, y, z]) => [y < 0.9 ? x - 0.03 : x, y, z * (y < 0.9 ? 0.55 : 1)])
    b.panel([[-0.103, 1.08, -0.08], [-0.103, 1.08, 0.08], [-0.09, 0.9, 0.05], [-0.09, 0.9, -0.05]], PLATE, { thick: 0.018, bolts: 0.009 })
    b.turned([-0.01, 1.07, 0], Y, [[0, 0.115], [0.025, 0.115], [0.025, 0.095], [0.055, 0.095], [0.055, 0.115], [0.08, 0.115], [0.08, 0.095], [0.13, 0.1]], 16, GUNMETAL, 0.85)
    for (const s of f ? SIDES : []) { b.ram([0.03, 1.03, s * 0.118], [0.05, 1.24, s * 0.125], 1, 0.018, 9); b.tube([[-0.07, 1.04, s * 0.08], [-0.1, 1.1, s * 0.12], [-0.09, 1.17, s * 0.12], [-0.08, 1.24, s * 0.1]], 0.014, 6, HOSE) }
    // The hull: every plate stands on edge towards the enemy.
    b.heart = [0, 1.4, 0]
    const r = [ring(1.155, 0.1, -0.1, 0.12, 0.35, 0.8), ring(1.275, 0.155, -0.15, 0.17, 0.18, 0.8), ring(1.445, 0.215, -0.16, 0.2, 0.1, 0.8), ring(1.555, 0.175, -0.16, 0.222, 0.3, 0.8), ring(1.605, 0.12, -0.14, 0.2, 0.55, 0.8)]
    b.shell(r, GUNMETAL, undefined, 0.75); b.flat(r[0], GUNMETAL, 0.6); b.flat(r[4], GUNMETAL, 0.8)
    b.plates([r[0], r[1]], PLATE, [FL, FR, FRONT, LEFT, RIGHT], { thick: 0.016 })
    b.plates([r[1], r[2]], STEEL, [FL, FR], { thick: 0.024, gap: 0.004, bolts: 0.01 })
    b.plates([r[2], r[3]], STEEL, [FL, FR], { thick: 0.03, gap: 0.004, bolts: 0.01 })
    b.plates([r[1], r[3]], PLATE, [LEFT, RIGHT], { thick: 0.014, studs: 0.01 })
    b.plates([r[3], r[4]], STEEL, [FL, FRONT, FR, LEFT, RIGHT], { thick: 0.016 })
    // The beam down the bow.
    b.slab(0.13, 1.2, -0.024, 0.262, 1.565, 0.024, PLATE, 0.008, ([x, y, z]) => [x > 0.2 ? (y > 1.5 ? 0.222 : 0.17) : x, y, z])
    b.slab(0.15, 1.4, -0.026, 0.268, 1.47, 0.026, PLATE, 0.008)
    if (f) {
      for (const y of [1.25, 1.36, 1.5]) b.bolt([y > 1.4 ? 0.248 : y > 1.3 ? 0.228 : 0.19, y, 0], X, 0.009)
      for (const s of SIDES) {
        // Welded lifting eyes on the deck.
        b.tube([[0.02, 1.6, s * 0.18], [0.02, 1.632, s * 0.18], [0.07, 1.632, s * 0.18], [0.07, 1.6, s * 0.18]], 0.0075, 5, STEEL, 2)
        b.tube([[0.12, 1.21, s * 0.1], [0.1, 1.185, s * 0.15], [0.0, 1.19, s * 0.175], [-0.1, 1.24, s * 0.17], [-0.15, 1.3, s * 0.13]], 0.013, 6, HOSE)
      }
    }
    // A raised lip in front of the head, and the ring it turns in.
    b.turned([0.01, 1.585, 0], Y, [[0, 0.15], [0.022, 0.15], [0.022, 0.12]], 22, STEEL)
    for (const s of SIDES) heavyShoulder(b, s, role)
    // The engine: a hump that rises behind the head.
    b.heart = [-0.25, 1.45, 0]
    b.slab(-0.34, 1.21, -0.18, -0.14, 1.735, 0.18, GUNMETAL, 0.014, ([x, y, z]) => [x > -0.2 && y > 1.6 ? -0.185 : x + (y < 1.3 ? 0.03 : 0), x > -0.2 && y > 1.6 ? 1.71 : y, z * (y < 1.3 ? 0.8 : 0.94)])
    b.panel([[-0.2, 1.735, -0.14], [-0.2, 1.735, 0.14], [-0.33, 1.74, 0.14], [-0.33, 1.74, -0.14]], STEEL, { thick: 0.014, bolts: 0.009 })
    for (const s of SIDES) {
      if (f) b.panel([[-0.16, 1.32, s * 0.152], [-0.33, 1.32, s * 0.152], [-0.33, 1.69, s * 0.168], [-0.19, 1.69, s * 0.168]], PLATE, { thick: 0.016, bolts: 0.009 })
      // Exhausts, thick as an arm, burnt at the mouth.
      if (role !== ROLE.ROCKET || s < 0) {
        b.turned([-0.3, 1.66, s * 0.12], [-0.2, 1, s * 0.12], [[0, 0.04], [0.05, 0.034], [0.05, 0.042], [0.19, 0.042], [0.19, 0.032], [0.225, 0.032], [0.235, 0.04], [0.27, 0.04], [0.27, 0.03], [0.22, 0, DARK]], 14, PLATE, 0.85)
        if (f) turns(6, (a) => { const [p, q] = across(unit([-0.2, 1, s * 0.12])), d = unit([-0.2, 1, s * 0.12]), c = add(add([-0.3, 1.66, s * 0.12], d, 0.12), add(add([0, 0, 0], p, Math.cos(a)), q, Math.sin(a)), 0.0425); b.flat([add(c, d, -0.045), add(add(c, p, -Math.sin(a) * 0.009), q, Math.cos(a) * 0.009), add(c, d, 0.045), add(add(c, p, Math.sin(a) * 0.009), q, -Math.cos(a) * 0.009)], DARK, 1, add([-0.3, 1.66, s * 0.12], d, 0.12)) })
      }
    }
    if (role === ROLE.RIFLE || role === ROLE.MACHINE_GUN) {
      row(f ? 8 : 4, -0.13, 0.13, (z) => b.slab(-0.43, 1.27, z - (f ? 0.006 : 0.013), -0.33, 1.62, z + (f ? 0.006 : 0.013), STEEL, 0, ([x, y, w]) => [x < -0.4 ? (y > 1.5 ? -0.39 : y < 1.3 ? -0.4 : x) : x, y, w]))
      if (f) for (const y of [1.33, 1.44, 1.55]) b.round([-0.395, y, -0.145], [-0.395, y, 0.145], 0.008, 6, GUNMETAL)
    }
    if (role === ROLE.MACHINE_GUN) for (const s of SIDES) { b.slab(-0.31, 1.14, s * 0.165, -0.08, 1.33, s * 0.285, PLATE, 0.01); b.slab(-0.316, 1.315, s * 0.16, -0.074, 1.345, s * 0.29, STEEL, 0.006); if (f) for (const x of [-0.25, -0.14]) b.slab(x - 0.014, 1.16, s * 0.28, x + 0.014, 1.35, s * 0.296, GUNMETAL, 0) }
    if (role === ROLE.ROCKET) { // Reloads, four across.
      for (const z of [-0.12, -0.04, 0.04, 0.12]) b.turned([-0.375, 1.2, z], Y, [[0, 0], [0, 0.036], [0.34, 0.036], [0.36, 0.031, STEEL], [0.45, 0.016, STEEL], [0.46, 0, STEEL]], 11, PLATE)
      for (const y of [1.27, 1.45]) b.slab(-0.42, y, -0.165, -0.32, y + 0.026, 0.165, STEEL, 0.005)
    }
    if (role === ROLE.SAPPER) {
      // Two gas bottles lying across, and a chain round a drum.
      for (const y of [1.3, 1.44]) b.turned([-0.385, y, -0.2], Z, [[0, 0], [0.012, 0.04], [0.03, 0.058], [0.33, 0.058], [0.36, 0.035], [0.365, 0.018, STEEL], [0.4, 0.018, STEEL], [0.4, 0, STEEL]], 15, PLATE)
      for (const z of [-0.12, 0.08]) b.slab(-0.45, 1.23, z - 0.014, -0.32, 1.51, z + 0.014, STEEL, 0)
      b.turned([-0.375, 1.58, -0.11], Z, [[0, 0], [0, 0.062], [0.014, 0.062], [0.014, 0.036], [0.206, 0.036], [0.206, 0.062], [0.22, 0.062], [0.22, 0]], 16, STEEL)
      if (f) row(6, -0.078, 0.078, (z) => b.turned([-0.375, 1.58, z - 0.011], Z, [[0, 0.036], [0, 0.05], [0.022, 0.05], [0.022, 0.036]], 13, GUNMETAL))
    }
  })
}

/** The slab over a shoulder with a second plate hung from its edge, outside the arm. */
function heavyShoulder(b, s, role) {
  b.turned([0, 1.5, s * 0.17], [0, 0, s], [[0, 0.082], [0.045, 0.082], [0.045, 0.064], [0.07, 0.064], [0.07, 0]], 16, GUNMETAL)
  if (role === ROLE.ROCKET && s > 0) {
    b.hood(0, 1.5, 0.082, 0.275, 0.36, 0.1, 3.0, 6, 0.014, STEEL)
    b.slab(-0.12, 1.555, 0.17, 0.1, 1.585, 0.25, STEEL, 0.006)
    return
  }
  const slope = ([x, y, z]) => [x * (Math.abs(z) > 0.3 ? 0.88 : 1), y - (Math.abs(z) - 0.2) * 0.24, z]
  b.slab(-0.2, 1.6, s * 0.2, 0.2, 1.675, s * 0.43, STEEL, 0.013, slope)
  b.slab(-0.16, 1.335, s * 0.402, 0.16, 1.61, s * 0.432, PLATE, 0.01, ([x, y, z]) => [x * (y < 1.4 ? 0.74 : 1), y, z + s * (y < 1.4 ? 0.012 : 0)])
  // The front and the back are closed by small aprons.
  for (const x of SIDES) b.slab(x * 0.165, 1.53, s * 0.225, x * 0.19, 1.61, s * 0.395, PLATE, 0, ([p, y, z]) => [p, y - (Math.abs(z) - 0.2) * 0.2, z])
  if (!b.fine) {
    b.flat([[-0.13, 1.427, s * 0.446], [0.13, 1.427, s * 0.446], [0.142, 1.59, s * 0.44], [-0.142, 1.59, s * 0.44]], STEEL, 1.1, [0, 1.5, 0])
    b.flat([[-0.13, 1.676, s * 0.235], [0.13, 1.676, s * 0.235], [0.12, 1.642, s * 0.385], [-0.12, 1.642, s * 0.385]], PLATE, 1.15, [0, 1, 0])
    return
  }
  b.slab(-0.13, 1.678, s * 0.235, 0.13, 1.694, s * 0.385, PLATE, 0.006, slope)
  for (const x of SIDES) {
    for (const z of [0.255, 0.365]) b.bolt([x * 0.108, 1.695 - (z - 0.2) * 0.24, s * z], [0, 1, s * 0.24], 0.01)
    b.bolt([x * 0.125, 1.56, s * 0.433], [0, 0, s], 0.012); b.bolt([x * 0.095, 1.38, s * 0.443], [0, 0, s], 0.009)
    b.turned([x * 0.1, 1.575, s * 0.4], [0, 0, s], [[0, 0.016], [0.045, 0.016], [0.045, 0]], 8, GUNMETAL)
  }
}

/** Style 1. No head but a low armoured turret, dark slit all round its front. */
function heavyHead(b, role) {
  const f = b.fine
  b.part(11, () => {
    b.heart = [0, 1.66, 0]
    const at = (y, k) => ring(y, 0.182 * k, -0.135 * k, 0.158 * k, 0.5, 0.65), r = [at(1.6, 0.86), at(1.642, 1), at(1.644, 0.86), at(1.678, 0.86), at(1.676, 1.03), at(1.72, 0.94), at(1.742, 0.7)]
    b.shell([r[0], r[1]], GUNMETAL, undefined, 0.7); b.plates([r[0], r[1]], STEEL, [FL, FRONT, FR, LEFT, RIGHT, BL, BR, REAR], { thick: 0.012, gap: 0.002 })
    b.flat(r[1], GUNMETAL, 0.7)
    b.shell([r[2], r[3]], DARK)
    b.flat(r[4], GUNMETAL, 0.5, [0, 2, 0]); b.shell([r[4], r[5], r[6]], GUNMETAL, undefined, 0.7)
    b.plates([r[4], r[5]], STEEL, [FL, FRONT, FR, LEFT, RIGHT, BL, BR, REAR], { thick: 0.014, gap: 0.002, studs: 0 })
    b.plates([r[5], r[6]], STEEL, [FL, FRONT, FR, LEFT, RIGHT, BL, BR, REAR], { thick: 0.01, gap: 0.002 })
    b.flat(r[6].map(([x, y, z]) => [x, y + 0.008, z]), PLATE)
    // What it sees with, deep in the slit.
    const eyes = { [ROLE.RIFLE]: [0.03], [ROLE.MACHINE_GUN]: [-0.045, 0.045], [ROLE.ROCKET]: [-0.02], [ROLE.SAPPER]: [-0.05, 0, 0.05] }[role]
    for (const z of eyes) b.eye([0.15, 1.661, z], X, 0.0125, LENS, 10)
    b.slab(0.156, 1.657, role === ROLE.ROCKET ? 0.02 : -0.012, 0.159, 1.664, role === ROLE.ROCKET ? 0.05 : 0.012, EYE, 0)
    if (!f) return
    for (const s of SIDES) b.slab(0.09, 1.64, s * 0.104 - 0.006, 0.142, 1.682, s * 0.104 + 0.006, STEEL, 0)
    // A periscope, a hatch, a stub of an aerial.
    b.slab(-0.03, 1.748, 0.035, 0.03, 1.79, 0.085, GUNMETAL, 0.005, ([x, y, z]) => [y > 1.77 && x < 0 ? -0.005 : x, y, z]); b.eye([0.028, 1.77, 0.06], X, 0.011, LENS, 8)
    b.turned([0.0, 1.748, -0.035], Y, [[0, 0.046], [0.01, 0.043], [0.014, 0.02], [0.014, 0]], 14, STEEL)
    b.turned([-0.09, 1.74, -0.05], [-0.2, 1, 0], [[0, 0.013], [0.03, 0.011], [0.035, 0.005], [0.22, 0.003]], 6, GUNMETAL)
    for (const s of SIDES) b.bolt([0.06, 1.752, s * 0.075], Y, 0.007)
  })
}

/** Style 2. An open leg: two rods and a strut, a naked piston, and a sprung blade to run on instead of a foot. */
function scoutLeg(b, side) {
  const z = side * 0.14, o = outward(z, side), f = b.fine, thigh = side < 0 ? 2 : 4
  b.part(thigh, () => {
    b.heart = [0, 0.8, z]
    b.turned([0, 1.02, o(-0.045)], [0, 0, side], [[0, 0], [0, 0.05], [0.014, 0.062], [0.08, 0.062], [0.094, 0.048, STEEL], [0.094, 0.024, STEEL], [0.086, 0.018, DARK], [0.11, 0.018, ROD], [0.11, 0, ROD]], 17, GUNMETAL)
    b.bolts([0, 1.02, o(0.05)], [0, 0, side], 0.038, 5, 0.006)
    for (const s of SIDES) b.round([0.022, 0.985, z + s * 0.031], [0.014, 0.55, z + s * 0.029], 0.0125, 8, STEEL)
    b.bar([-0.036, 0.97, z], [-0.03, 0.62, z], 0.02, 0.008, GUNMETAL, Z)
    // The motor between the rods, and what ties them together.
    b.turned([0.0, 0.94, z], [0.02, -1, 0], [[0, 0], [0, 0.021], [0.03, 0.025], [0.15, 0.025], [0.16, 0.018, STEEL], [0.2, 0.018, STEEL], [0.2, 0.01, ROD], [0.34, 0.01, ROD]], 12, GUNMETAL)
    for (const y of f ? [0.905, 0.765, 0.64] : [0.8]) b.slab(-0.044, y - 0.011, z - 0.045, 0.036, y + 0.011, z + 0.045, STEEL, 0, ([x, h, w]) => [x, h, z + (w - z) * (x < 0 ? 0.55 : 1)])
    if (f) { b.bar([-0.034, 0.885, z], [0.016, 0.78, z + 0.028], 0.006, 0.004, STEEL); b.bar([-0.034, 0.885, z], [0.016, 0.78, z - 0.028], 0.006, 0.004, STEEL) }
    b.heart = [0, 0.8, z]
    b.panel([[0.04, 0.955, z - 0.04], [0.04, 0.955, z + 0.04], [0.045, 0.79, z + 0.03], [0.045, 0.79, z - 0.03]], PLATE, { thick: 0.012, studs: 0.007 })
    for (const s of SIDES) {
      b.slab(-0.022, 0.525, z + s * 0.034, 0.026, 0.655, z + s * 0.044, STEEL, 0)
      b.turned([0, 0.54, z + s * 0.031], [0, 0, s], s === side ? [[0, 0.038], [0.016, 0.038], [0.016, 0.02], [0.028, 0.018], [0.028, 0]] : [[0, 0.038], [0.016, 0.038], [0.016, 0]], 13, STEEL)
    }
    b.ram([-0.06, 0.93, z], [-0.068, 0.4, z], thigh + 1, 0.0155, 11)
    if (f) {
      b.bar([-0.036, 0.94, z - 0.02], [-0.036, 0.94, z + 0.02], 0.01, 0.02, STEEL)
      b.tube([[0.0, 0.97, o(0.05)], [-0.03, 0.85, o(0.058)], [-0.05, 0.66, o(0.06)], [-0.07, 0.54, o(0.056)], [-0.05, 0.42, o(0.044)], [-0.03, 0.34, o(0.03)]], 0.008, 6, HOSE, 2, [thigh, thigh, thigh, thigh + 1, thigh + 1, thigh + 1])
      b.tube([[0.0, 0.97, o(-0.04)], [-0.045, 0.82, o(-0.048)], [-0.035, 0.66, o(-0.046)], [-0.005, 0.6, o(-0.036)]], 0.006, 5, HOSE)
    }
  })
  b.part(thigh + 1, () => {
    b.heart = [-0.02, 0.4, z]
    b.turned([0, 0.54, z - 0.03], Z, [[0, 0.036], [0.06, 0.036]], 12, GUNMETAL)
    b.hood(0, 0.54, 0.055, z - 0.028, z + 0.028, -1.1, 0.9, 5, 0.01, STEEL)
    // A slanting strut from the knee down to the clamp that holds the blade.
    for (const s of SIDES) b.round([0.012, 0.52, z + s * 0.02], [-0.036, 0.285, z + s * 0.022], 0.0105, 7, STEEL)
    b.bar([0.0, 0.5, z], [-0.04, 0.3, z], 0.013, 0.011, GUNMETAL, Z)
    b.panel([[0.052, 0.475, z - 0.028], [0.052, 0.475, z + 0.028], [0.004, 0.31, z + 0.022], [0.004, 0.31, z - 0.022]], PLATE, { thick: 0.01, studs: 0.006 })
    b.slab(-0.062, 0.25, z - 0.036, -0.008, 0.325, z + 0.036, STEEL, 0.006, ([x, y, w]) => [x + (y - 0.29) * 0.3, y, w])
    if (f) for (const s of SIDES) for (const y of [0.268, 0.308]) b.bolt([-0.034, y, z + s * 0.036], [0, 0, s], 0.0065)
    const blade = [[-0.032, 0.315], [-0.066, 0.235], [-0.088, 0.155], [-0.074, 0.082], [-0.022, 0.03], [0.06, 0.009], [0.16, 0.004], [0.235, 0.016], [0.275, 0.036]]
    b.strip(blade.map(([x, y]) => [x, y, z]), Z, [0.026, 0.028, 0.03, 0.033, 0.037, 0.041, 0.043, 0.036, 0.024], 0.0075, STEEL)
    b.ram([0.0, 0.45, z], [-0.012, 0.03, z], thigh + 1, 0.0135, 10)
    // A rubber sole, and a spur behind for standing.
    b.slab(0.02, -0.008, z - 0.034, 0.22, 0.005, z + 0.034, HOSE, 0, ([x, y, w]) => [x, y + (x > 0.1 ? 0 : 0.004), w])
    b.bar([-0.075, 0.09, z], [-0.135, 0.004, z], 0.014, 0.008, GUNMETAL, Z)
    if (f) { b.slab(-0.095, 0.08, z - 0.038, -0.045, 0.108, z + 0.038, GUNMETAL, 0.004); for (const s of SIDES) b.bar([0.2, 0.012, z + s * 0.02], [0.3, 0.02, z + s * 0.03], 0.008, 0.007, EDGE, Z) }
  })
}

/** A sleeve of rods for the thin arms of the scout. */
const rods = {
  drum: 0.78, hinge: 0.82, big: 0.85, ram: 0.0105,
  upper: (b, a) => {
    for (const s of SIDES) b.round([s * 0.018, -0.03, -0.004], [s * 0.014, -a + 0.05, -0.004], 0.0105, 7, STEEL)
    b.heart = [0, -a / 2, 0]
    b.panel([[-0.03, -0.055, 0.02], [0.03, -0.055, 0.02], [0.022, -a + 0.09, 0.02], [-0.022, -a + 0.09, 0.02]], PLATE, { thick: 0.012, studs: 0.0055 })
    if (b.fine) for (const y of [0.35, 0.62]) b.slab(-0.031, -a * y - 0.008, -0.02, 0.031, -a * y + 0.008, 0.018, GUNMETAL, 0)
  },
  lower: (b, l) => {
    for (const s of SIDES) b.round([s * 0.017, -0.03, 0], [s * 0.012, -l * 0.84, 0], 0.0095, 7, STEEL)
    b.turned([0, -l * 0.2, 0], DOWN, [[0, 0], [0, 0.017], [l * 0.3, 0.017], [l * 0.3, 0]], 9, GUNMETAL)
    b.heart = [0, -l / 2, -0.02]
    b.panel([[-0.03, -0.05, 0.018], [0.03, -0.05, 0.018], [0.018, -l * 0.7, 0.018], [-0.018, -l * 0.7, 0.018]], PLATE, { thick: 0.01, studs: 0.0055 })
    if (b.fine) b.slab(-0.028, -l * 0.8, -0.016, 0.028, -l * 0.74, 0.016, GUNMETAL, 0)
  },
}

/** Style 2. A spine, a few ribs, and what they were built to carry in between. */
function scoutTrunk(b, role) {
  const f = b.fine
  b.part(1, () => {
    b.heart = [0, 1.03, 0]
    b.turned([0, 1.02, -0.1], Z, [[0, 0], [0, 0.034], [0.05, 0.034], [0.05, 0.05], [0.06, 0.05], [0.06, 0.034], [0.14, 0.034], [0.14, 0.05], [0.15, 0.05], [0.15, 0.034], [0.2, 0.034], [0.2, 0]], 13, GUNMETAL)
    b.slab(-0.055, 0.975, -0.036, 0.05, 1.075, 0.036, STEEL, 0.008, ([x, y, z]) => [y < 1 ? x * 0.7 : x, y, z])
    if (f) { b.slab(0.05, 0.99, -0.024, 0.062, 1.06, 0.024, PLATE, 0.004); for (const s of SIDES) b.tube([[-0.03, 1.06, s * 0.03], [-0.07, 1.0, s * 0.045], [-0.05, 0.95, s * 0.07], [-0.02, 0.985, s * 0.1]], 0.008, 5, HOSE) }
    // The spine, bone by bone.
    const back = [[-0.015, 1.06], [-0.04, 1.14], [-0.062, 1.24], [-0.068, 1.34], [-0.056, 1.44], [-0.03, 1.53]].map(([x, y]) => [x, y, 0])
    b.tube(back, 0.021, 7, GUNMETAL, 2)
    row(f ? 9 : 4, 0.02, 0.93, (t) => {
      const k = Math.min(Math.floor(t * 5), 4), p = between(back[k], back[k + 1], t * 5 - k), d = sub(back[k + 1], back[k])
      b.set(p, d, Z, () => { b.slab(-0.028, -0.014, -0.034, 0.03, 0.014, 0.034, STEEL, 0, ([x, y, z]) => [x, y, x < 0 ? z * 0.8 : z]); if (f) b.slab(-0.064, -0.016, -0.007, -0.026, 0.008, 0.007, GUNMETAL, 0) })
    })
    if (f) for (const s of SIDES) b.ram([-0.01, 1.07, s * 0.05], [-0.035, 1.27, s * 0.055], 1, 0.0115, 8)
    // The cell that feeds it, in its cage.
    b.turned([0.022, 1.165, 0], Y, [[0, 0], [0, 0.044], [0.02, 0.058, STEEL], [0.045, 0.058, STEEL], [0.045, 0.052], [0.215, 0.052], [0.215, 0.058, STEEL], [0.245, 0.058, STEEL], [0.26, 0.036], [0.28, 0.02], [0.28, 0]], 17, PLATE)
    if (f) for (const y of [1.25, 1.3, 1.35]) b.turned([0.022, y, 0], Y, [[0, 0.052], [0, 0.0565], [0.008, 0.0565], [0.008, 0.052]], 17, GUNMETAL)
    row(f ? 4 : 2, f ? 1.19 : 1.23, f ? 1.42 : 1.38, (y, k) => { const w = 0.095 + (y - 1.19) * 0.17, x = 0.085 + (y - 1.19) * 0.09; for (const s of SIDES) b.tube([[-0.06, y + 0.01, s * 0.02], [-0.045, y + 0.012, s * w * 0.8], [0.02, y, s * w], [0.075, y - 0.016, s * w * 0.62], [x + 0.012, y - 0.022, s * 0.012]], 0.0095, 6, k % 2 ? GUNMETAL : STEEL, 2) })
    b.slab(0.088, 1.15, -0.02, 0.112, 1.45, 0.02, STEEL, 0.005, ([x, y, z]) => [x + (y - 1.19) * 0.09, y, z * (y > 1.3 ? 1.35 : 0.8)])
    // The yoke: a tube from shoulder to shoulder, struts, and two small breast plates.
    b.turned([-0.012, 1.5, -0.185], Z, [[0, 0.026], [0.37, 0.026]], 11, GUNMETAL)
    b.heart = [0, 1.45, 0]
    for (const s of SIDES) {
      b.panel([[0.13, 1.425, s * 0.022], [0.098, 1.535, s * 0.03], [0.045, 1.535, s * 0.165], [0.068, 1.405, s * 0.15]], STEEL, { thick: 0.014, bolts: 0.007 })
      if (f) b.bar([-0.055, 1.42, s * 0.015], [-0.02, 1.49, s * 0.16], 0.009, 0.009, STEEL); if (f) b.bar([0.1, 1.44, 0], [0.0, 1.5, s * 0.15], 0.009, 0.009, STEEL)
      if (f) { b.bar([-0.065, 1.3, s * 0.012], [-0.02, 1.48, s * 0.17], 0.006, 0.006, GUNMETAL); b.tube([[-0.05, 1.18, s * 0.03], [-0.02, 1.25, s * 0.075], [0.0, 1.36, s * 0.085], [-0.02, 1.47, s * 0.09]], 0.009, 5, HOSE); b.tube([[0.03, 1.17, s * 0.045], [0.06, 1.14, s * 0.07], [0.01, 1.12, s * 0.075], [-0.03, 1.09, s * 0.04]], 0.007, 5, HOSE) }
      b.turned([0, 1.5, s * 0.17], [0, 0, s], [[0, 0.038], [0.01, 0.05], [0.042, 0.05], [0.05, 0.036], [0.075, 0.036]], 14, STEEL)
      if (role !== ROLE.ROCKET || s < 0) b.hood(0, 1.5, 0.084, s * 0.2, s * 0.315, 0.55, 2.5, 6, 0.011, STEEL, 0.012)
    }
    b.turned([-0.01, 1.515, 0], Y, [[0, 0.034], [0.012, 0.05], [0.036, 0.05], [0.042, 0.03], [0.03, 0.022, DARK]], 13, STEEL)
    // A flat wireless set on its back, with two long whips.
    b.slab(-0.175, 1.22, -0.075, -0.105, 1.475, 0.075, GUNMETAL, 0.009, ([x, y, z]) => [x + (y > 1.4 ? 0.012 : 0), y, z])
    b.heart = [-0.14, 1.35, 0]
    b.panel([[-0.173, 1.24, -0.065], [-0.173, 1.24, 0.065], [-0.166, 1.46, 0.065], [-0.166, 1.46, -0.065]], PLATE, { thick: 0.01, bolts: 0.006 })
    for (const s of SIDES) b.turned([-0.14, 1.47, s * 0.052], [-0.16, 1, s * 0.05], [[0, 0.013], [0.05, 0.012], [0.055, 0.006], [s < 0 ? 0.66 : 0.46, 0.0028], [s < 0 ? 0.66 : 0.46, 0]], f ? 7 : 6, GUNMETAL)
    if (f) { b.grille([-0.186, 1.28, -0.042], [0, 0, 0.084], [0, 0.07, 0], 4, GUNMETAL, 0.007); b.turned([-0.183, 1.41, -0.035], BACK, [[0, 0.013], [0.012, 0.012], [0.012, 0]], 9, STEEL); b.turned([-0.183, 1.41, 0.01], BACK, [[0, 0.009], [0.01, 0.008], [0.01, 0]], 8, STEEL) }
    if (role === ROLE.MACHINE_GUN) for (const s of SIDES) b.turned([-0.2, 1.24, s * 0.115], Y, [[0, 0], [0, 0.044], [0.16, 0.044], [0.16, 0.049, STEEL], [0.18, 0.049, STEEL], [0.18, 0.02, STEEL], [0.2, 0, STEEL]], 14, PLATE)
    if (role === ROLE.ROCKET) for (const z of [-0.105, -0.045, 0.02]) b.turned([-0.215, 1.12, z], [-0.05, 1, 0], [[0, 0], [0, 0.026], [0.36, 0.026], [0.36, 0.03, STEEL], [0.38, 0.03, STEEL], [0.42, 0.02], [0.47, 0]], 10, PLATE)
    if (role === ROLE.SAPPER) {
      // A coil of cable on a reel, and charges on a belt.
      b.turned([-0.225, 1.36, -0.07], Z, [[0, 0], [0, 0.1], [0.012, 0.1], [0.012, 0.084, HOSE], [0.03, 0.09, HOSE], [0.05, 0.083, HOSE], [0.07, 0.09, HOSE], [0.09, 0.083, HOSE], [0.11, 0.09, HOSE], [0.128, 0.084, HOSE], [0.128, 0.1], [0.14, 0.1], [0.14, 0]], 18, STEEL)
      for (const s of SIDES) b.slab(-0.05, 1.075, s * 0.075, 0.05, 1.15, s * 0.115, PLATE, 0.006)
    }
  })
}

/** Style 2. An eye on a mast. */
function scoutHead(b, role) {
  const f = b.fine
  b.part(11, () => {
    b.turned([-0.01, 1.54, 0], [0.04, 1, 0], [[0, 0.03], [0.02, 0.03], [0.02, 0.019], [0.07, 0.019], [0.07, 0.027, STEEL], [0.09, 0.027, STEEL], [0.09, 0.016, ROD], [0.17, 0.016, ROD]], 11, GUNMETAL)
    if (f) for (const s of SIDES) b.tube([[-0.025, 1.555, s * 0.022], [-0.05, 1.6, s * 0.03], [-0.045, 1.66, s * 0.028], [-0.02, 1.71, s * 0.02]], 0.007, 5, HOSE)
    b.slab(-0.035, 1.69, -0.03, 0.04, 1.715, 0.03, STEEL, 0.005)
    // One long tube with a lens in it, under a visor.
    const y = 1.765
    b.turned([-0.115, y, 0], X, [[0, 0], [0, 0.03, STEEL], [0.012, 0.043], [0.05, 0.05], [0.13, 0.05], [0.13, 0.059, STEEL], [0.16, 0.062, STEEL], [0.232, 0.064, STEEL], [0.232, 0.054, EDGE], [0.17, 0.05, DARK], [0.185, 0.03, LENS], [0.19, 0, LENS]], 21, GUNMETAL)
    b.heart = [0.05, y, 0]
    b.set([0, y, 0], X, [0, 0, 1], () => b.loft([[-0.03, 0.07, 0.074, 0.073], [0.15, 0.07, 0.074, 0.073]], STEEL, { a0: 1.75, a1: 4.53, n: 8 }))
    if (f) { for (const k of [0.018, 0.032]) b.turned([-0.115 + k, y, 0], X, [[0, 0.045], [0, 0.053], [0.006, 0.053], [0.006, 0.045]], 17, STEEL); b.turned([-0.07, y + 0.045, 0.02], [-0.1, 1, 0.05], [[0, 0.007], [0.02, 0.006], [0.02, 0.003], [0.13, 0.002]], 5, GUNMETAL) }
    // A second, smaller sense on one side; those with launchers measure distance with a long bar.
    if (role === ROLE.ROCKET) { b.turned([0.0, y + 0.075, -0.135], Z, [[0, 0], [0, 0.021], [0.27, 0.021], [0.27, 0]], 11, GUNMETAL); for (const s of SIDES) b.eye([0.012, y + 0.075, s * 0.115], X, 0.0125, LENS, 9); b.slab(-0.012, y + 0.045, -0.02, 0.02, y + 0.075, 0.02, STEEL, 0) }
    else {
      b.slab(-0.05, y - 0.028, 0.05, 0.05, y + 0.022, 0.09, PLATE, 0.005); b.eye([0.05, y - 0.002, 0.071], X, 0.0125, role === ROLE.SAPPER ? EYE : LENS, 10)
      if (role === ROLE.MACHINE_GUN) { b.slab(-0.05, y - 0.028, -0.09, 0.05, y + 0.022, -0.05, PLATE, 0.005); b.eye([0.05, y - 0.002, -0.071], X, 0.0125, LENS, 10) }
    }
    b.slab(0.096, y - 0.084, -0.012, 0.112, y - 0.06, 0.012, EYE, 0)
  })
}

/** Style 3. A knight's leg: rounded plates over thigh and shin, a winged knee, a pointed shoe of overlapping lames. */
function guardLeg(b, side) {
  const z = side * 0.155, o = outward(z, side), f = b.fine, thigh = side < 0 ? 2 : 4
  b.part(thigh, () => {
    b.heart = [0, 0.8, z]
    b.turned([0, 1.02, o(-0.075)], [0, 0, side], [[0, 0], [0, 0.07], [0.145, 0.07], [0.145, 0]], 14, GUNMETAL)
    b.turned([0, 0.98, z], DOWN, [[0, 0.045], [0.42, 0.036]], 9, GUNMETAL)
    // Plates before and beside; behind, the works lie open.
    b.loft([[0.965, 0.08, 0.07, 0.074, 0, z], [0.88, 0.098, 0.08, 0.085, 0, z], [0.79, 0.095, 0.077, 0.082, 0, z]], STEEL, { a0: -2, a1: 2, n: 11, lip: 0.012, ridge: 0.1 })
    b.loft([[0.8, 0.084, 0.068, 0.073, 0, z], [0.7, 0.08, 0.06, 0.068, 0, z], [0.63, 0.074, 0.05, 0.064, 0, z]], STEEL, { a0: -2, a1: 2, n: 11, lip: 0.01, ridge: 0.1 })
    b.turned([-0.03, 0.93, z], [-0.03, -1, 0], [[0, 0.02], [0.01, 0.036], [0.17, 0.036], [0.18, 0.024], [0.27, 0.022]], 13, GUNMETAL)
    // Lames that hang from the belt and swing with the thigh: flat plates, folded twice.
    b.heart = [-0.1, 0.9, z]
    for (const [k, y0, y1, d] of [[0, 1.07, 0.965, 0.112], [1, 0.968, 0.868, 0.124], [2, 0.871, 0.76, 0.136]]) {
      const w = 0.05, W = 0.094 + k * 0.004, t = k > 1 ? 0.8 : 1, how = { thick: 0.013, gap: 0.002 }
      b.panel([[d - 0.006, y0, z - w], [d - 0.006, y0, z + w], [d + 0.008, y1, z + w * t], [d + 0.008, y1, z - w * t]], STEEL, { ...how, studs: k ? 0.0085 : 0 })
      for (const s of SIDES) b.panel([[d - 0.006, y0, z + s * w], [d - 0.062, y0, z + s * W], [d - 0.05, y1 + (k > 1 ? 0.03 : 0), z + s * W * (k > 1 ? 0.94 : 1)], [d + 0.008, y1, z + s * w * t]], k > 1 ? STEEL : PLATE, how)
      if (!f && k < 2) { const e = d + 0.027, q = (x, w) => [[x, y1 + 0.007, z + w], [x, y1 - 0.007, z + w]]; for (const [m, v] of [[[e, -w], [e, w]], [[e, w], [e - 0.058, W + 0.004]], [[e, -w], [e - 0.058, -W - 0.004]]]) { const [g, h] = q(...m), [i, j] = q(...v); b.flat([g, i, j, h], EDGE, 0.7) } }
    }
    if (f) for (const y of [0.915, 0.72]) b.loft([[y + 0.013, 0.103 - (0.92 - y) * 0.1, 0.085 - (0.92 - y) * 0.1, 0.09 - (0.92 - y) * 0.1, 0, z], [y - 0.013, 0.103 - (0.92 - y) * 0.1, 0.085 - (0.92 - y) * 0.1, 0.09 - (0.92 - y) * 0.1, 0, z]], HOSE, { n: 9, a0: 1.5, a1: 4.78 })
    for (const s of SIDES) {
      b.slab(-0.03, 0.54, z + s * 0.038, 0.034, 0.66, z + s * 0.052, STEEL, 0)
      b.turned([0, 0.54, z + s * 0.036], [0, 0, s], [[0, 0.046], [0.018, 0.046], [0.018, 0]], 13, GUNMETAL)
    }
    b.ram([-0.062, 0.7, z], [-0.074, 0.43, z], thigh + 1, 0.016, 10)
  })
  b.part(thigh + 1, () => {
    b.heart = [0, 0.3, z]
    b.turned([0, 0.54, z - 0.036], Z, [[0, 0.042], [0.072, 0.042]], 12, GUNMETAL)
    // The knee: a domed cop with lames above and below, and a wing outside.
    b.hood(0, 0.54, 0.086, z - 0.056, z + 0.056, -0.72, 0.72, 5, 0.012, STEEL)
    b.hood(0, 0.54, 0.077, z - 0.052, z + 0.052, 0.55, 1.15, 2, 0.01, PLATE); b.hood(0, 0.54, 0.077, z - 0.052, z + 0.052, -1.25, -0.6, 2, 0.01, PLATE)
    b.turned([0, 0.54, o(0.054)], [0, 0, side], [[0, 0.074], [0.006, 0.074], [0.014, 0.05], [0.022, 0.024], [0.03, 0.022], [0.034, 0]], 15, STEEL)
    if (f) b.turned([0.084, 0.54, z], X, [[0, 0.02], [0.012, 0.012], [0.014, 0]], 8, STEEL)
    b.turned([0, 0.51, z], DOWN, [[0, 0.036], [0.42, 0.034]], 9, GUNMETAL)
    const greave = [[0.475, 0.064, 0.05, 0.06, 0, z], [0.36, 0.08, 0.072, 0.074, 0, z], [0.22, 0.063, 0.056, 0.058, 0, z], [0.115, 0.068, 0.06, 0.063, 0, z]]
    b.loft(greave, STEEL, { a0: -1.95, a1: 1.95, n: 11, lip: 0.011, ridge: 0.2 }); b.loft(greave.slice(0, 3).map(([y, p, k, w, x, c]) => [y - 0.03, p, k - 0.004, w - 0.006, x, c]), PLATE, { a0: 2.1, a1: 4.18, n: 7, lip: 0.008 })
    if (f) {
      // Buckles, a guard riveted low on the shin.
      for (const y of [0.41, 0.2]) b.slab(-0.05, y - 0.013, o(y > 0.3 ? 0.064 : 0.046), 0.005, y + 0.013, o(y > 0.3 ? 0.08 : 0.064), GUNMETAL, 0.003)
      b.loft([[0.235, 0.076, 0.05, 0.07, 0, z], [0.13, 0.08, 0.06, 0.074, 0, z]], PLATE, { a0: -1, a1: 1, n: 8, lip: 0.008, ridge: 0.2 })
      for (const k of [-0.7, 0.7]) for (const y of [0.215, 0.15]) b.bolt([0.079 * Math.cos(k), y, z + 0.073 * Math.sin(k)], [Math.cos(k), 0, Math.sin(k)], 0.0065)
    }
    // The boot: a sole, a heel and lames that overlap towards a blunt toe.
    b.slab(-0.11, -0.004, z - 0.062, 0.2, 0.03, z + 0.062, GUNMETAL, 0.006); b.slab(-0.135, 0.0, z - 0.056, -0.04, 0.105, z + 0.056, STEEL, 0.009, ([x, y, w]) => [x < -0.1 && y > 0.05 ? -0.1 : x, y, w])
    b.set([0, 0.004, z], X, Z, () => {
      const shoe = [[-0.055, 0.13, 0.062], [0.055, 0.112, 0.068], [0.04, 0.1, 0.066], [0.115, 0.086, 0.07], [0.1, 0.076, 0.068], [0.175, 0.064, 0.068], [0.16, 0.056, 0.066], [0.235, 0.046, 0.06], [0.264, 0.022, 0.05]]
      for (const [i, j] of [[0, 1], [2, 3], [4, 5], [6, 8]]) b.loft(shoe.slice(i, j + 1).map(([x, h, w]) => [x, h, h, w]), i === 4 ? PLATE : STEEL, { a0: Math.PI / 2, a1: Math.PI * 1.5, n: 7, lip: 0.007, p: 0.72, cap: j > 7 })
    })
  })
}

/** A sleeve of rounded plates. */
const tubes = {
  drum: 1.05, hinge: 1.05, big: 1.12, ram: 0,
  upper: (b, a) => {
    b.loft([[-0.04, 0.058, 0.058, 0.055], [-a * 0.55, 0.055, 0.055, 0.054], [-a + 0.05, 0.047, 0.047, 0.046]], STEEL, { n: 12, lip: 0.009 })
    if (b.fine) b.loft([[-a * 0.42, 0.061, 0.061, 0.059], [-a * 0.55, 0.061, 0.061, 0.059]], PLATE, { n: 12, lip: 0.006 })
  },
  lower: (b, l) => {
    // The elbow's own cop, then a gauntlet that widens towards the hand.
    b.loft([[-0.045, 0.045, 0.045, 0.043], [-l * 0.4, 0.052, 0.052, 0.05], [-l * 0.62, 0.043, 0.043, 0.042]], STEEL, { n: 12, lip: 0.008 })
    b.loft([[-l * 0.55, 0.049, 0.049, 0.047], [-l * 0.7, 0.047, 0.047, 0.045], [-l * 0.86, 0.058, 0.058, 0.055]], PLATE, { n: 12, lip: 0.008 })
    b.turned([0, 0, 0.026], Z, [[0, 0.056], [0.006, 0.056], [0.016, 0.034], [0.026, 0.02], [0.03, 0]], 14, STEEL)
  },
}

/** Style 3. A breastplate with a ridge, lames over the belly, a skirt of plates and shoulders as broad as a door. */
function guardTrunk(b, role) {
  const f = b.fine
  b.part(1, () => {
    b.heart = [0, 1.03, 0]
    b.slab(-0.08, 0.95, -0.075, 0.075, 1.08, 0.075, GUNMETAL, 0.01)
    b.turned([-0.01, 1.05, 0], Y, [[0, 0.08], [0.15, 0.085]], 12, GUNMETAL, 0.8)
    // Belly: four lames, each a little wider than the one below.
    row(f ? 3 : 2, 1.08, 1.175, (y, k) => { const u = (y - 1.075) * 0.22, h = f ? 0.031 : 0.05; b.loft([[y - h, 0.106 + u, 0.1 + u, 0.14 + u], [y + h, 0.1 + u, 0.094 + u, 0.134 + u]], k % 2 ? STEEL : PLATE, { n: 15, lip: 0.008, ridge: 0.06 }) })
    // The skirt: outside each hip, behind, and a narrow one in front. The thighs carry the rest.
    b.heart = [0, 1, 0]
    for (const s of SIDES) for (const [y0, y1, z0, z1, w] of [[1.105, 0.99, 0.232, 0.268, 0.085], [0.995, 0.885, 0.268, 0.286, 0.092], [0.89, 0.765, 0.286, 0.3, 0.096]]) b.panel([[-w, y0, s * z0], [w, y0, s * z0], [w * (y1 < 0.8 ? 0.78 : 1.03), y1, s * z1], [-w * (y1 < 0.8 ? 0.78 : 1.03), y1, s * z1]], y0 < 1 && y0 > 0.9 ? PLATE : STEEL, { thick: 0.014, gap: 0.001, studs: 0.0095 })
    for (const s of SIDES) b.bar([0, 1.1, s * 0.15], [0, 1.09, s * 0.236], 0.05, 0.009, GUNMETAL, X, false)
    for (const [y0, y1, x0, x1] of [[1.085, 0.985, 0.13, 0.172], [0.99, 0.87, 0.172, 0.205]]) {
      b.panel([[-x0, y0, -0.075], [-x0, y0, 0.075], [-x1, y1, 0.08], [-x1, y1, -0.08]], STEEL, { thick: 0.014, gap: 0.002, studs: 0.0085 })
      for (const s of SIDES) b.panel([[-x0, y0, s * 0.075], [-x0 + 0.055, y0, s * 0.15], [-x1 + 0.055, y1, s * 0.16], [-x1, y1, s * 0.08]], PLATE, { thick: 0.014, gap: 0.002 })
    }
    b.slab(0.095, 0.95, -0.052, 0.122, 1.09, 0.052, STEEL, 0.006); b.slab(0.1, 0.81, -0.045, 0.126, 0.965, 0.045, PLATE, 0.006, ([x, y, z]) => [x, y, y < 0.9 ? z * 0.6 : z])
    b.loft([[1.125, 0.126, 0.12, 0.178], [1.09, 0.13, 0.124, 0.184]], HOSE, { n: 16, lip: 0.006 })
    if (f) { for (const s of SIDES) b.bolt([0.123, 1.055, s * 0.03], X, 0.009); b.slab(0.12, 1.088, -0.03, 0.138, 1.128, 0.03, STEEL, 0.005) }
    // Breast and back.
    b.heart = [0, 1.4, 0]
    const front = [[1.175, 0.112, 0, 0.142], [1.28, 0.148, 0, 0.172], [1.39, 0.168, 0, 0.192], [1.48, 0.142, 0, 0.188], [1.555, 0.084, 0, 0.14]], behind = front.map(([y, , , w], i) => [y, 0, [0.1, 0.12, 0.128, 0.12, 0.09][i], w - 0.002])
    b.loft(front, STEEL, { a0: -1.62, a1: 1.62, n: 16, lip: 0.012, ridge: 0.14 }); b.loft(f ? behind : [behind[0], behind[2], behind[4]], PLATE, { a0: 1.5, a1: 4.78, n: 9, lip: 0.01 })
    b.flat([[0.08, 1.553, -0.05], [0.08, 1.553, 0.05], [-0.08, 1.553, 0.07], [-0.08, 1.553, -0.07]], GUNMETAL, 0.8)
    if (f) {
      // A turned rim at the neck, riveted straps down both sides, a second plate low on the breast.
      b.loft([[1.175, 0.122, 0, 0.15], [1.235, 0.143, 0, 0.166], [1.285, 0.158, 0, 0.174]], PLATE, { a0: -1.15, a1: 1.15, n: 11, lip: 0.008, ridge: 0.14 })
      for (const s of SIDES) { for (const y of [1.25, 1.36]) { b.slab(-0.05, y - 0.014, s * (y > 1.3 ? 0.186 : 0.164), 0.05, y + 0.014, s * (y > 1.3 ? 0.202 : 0.178), HOSE, 0); b.bolt([0.035, y, s * (y > 1.3 ? 0.202 : 0.178)], [0, 0, s], 0.007) } for (const k of [0.35, 0.8]) b.bolt([0.158 * Math.cos(k), 1.262, s * 0.176 * Math.sin(k)], [Math.cos(k), 0.1, s * Math.sin(k)], 0.007) }
    }
    // The collar, in two steps.
    b.loft([[1.545, 0.1, 0.1, 0.115], [1.59, 0.09, 0.09, 0.09]], STEEL, { n: 14, lip: 0.008 }); b.loft([[1.58, 0.082, 0.082, 0.08], [1.645, 0.086, 0.084, 0.084]], PLATE, { n: 14, lip: 0.01 })
    for (const s of SIDES) guardShoulder(b, s, role)
    pack(b, role)
  })
}
function guardShoulder(b, s, role) {
  b.turned([0, 1.5, s * 0.15], [0, 0, s], [[0, 0.064], [0.045, 0.064], [0.045, 0.054], [0.08, 0.054], [0.08, 0]], 12, GUNMETAL)
  // A round plate that guards the armpit.
  b.turned([0.115, 1.45, s * 0.2], [1, 0, s * 0.35], [[0, 0.056], [0.008, 0.055], [0.016, 0.03], [0.026, 0.022], [0.03, 0]], 13, PLATE)
  if (role === ROLE.ROCKET && s > 0) { b.hood(0, 1.5, 0.082, 0.275, 0.37, 0.1, 3.0, 6, 0.012, STEEL); b.slab(-0.09, 1.565, 0.16, 0.06, 1.58, 0.24, HOSE, 0.004); return }
  // From the neck outwards each lame lies under the last and a little lower.
  b.hood(0, 1.495, 0.158, s * 0.165, s * 0.285, 0.12, 3.02, 9, 0.013, STEEL, 0.012)
  b.hood(0, 1.49, 0.147, s * 0.275, s * 0.365, 0.05, 3.09, 8, 0.012, STEEL, 0.012)
  b.hood(0, 1.482, 0.138, s * 0.355, s * 0.44, -0.05, 3.19, 8, 0.012, STEEL, 0.03)
  // A plate stands up beside the neck on the side of the shield.
  if (s < 0) b.slab(-0.11, 1.635, s * 0.182, 0.125, 1.765, s * 0.197, STEEL, 0.005, ([x, y, z]) => [x * (y > 1.7 ? 0.8 : 1), y - (y > 1.7 && x < 0 ? 0.035 : 0), z + s * (y > 1.7 ? 0.03 : 0)])
  if (!b.fine) return
  b.hood(0, 1.495, 0.167, s * 0.165, s * 0.19, 0.2, 2.94, 9, 0.012, STEEL)
  for (const a of [0.55, 1.57, 2.59]) for (const [k, r] of [[0.268, 0.146], [0.35, 0.134]]) b.bolt([Math.cos(a) * r, 1.493 + Math.sin(a) * r, s * k], [Math.cos(a), Math.sin(a), 0], 0.0075)
}

/** Style 3. A helm like a bucket with a flat plate for a face. */
function guardHead(b, role) {
  const f = b.fine
  b.part(11, () => {
    b.turned([-0.005, 1.55, 0], Y, [[0, 0.045], [0.13, 0.042]], 11, GUNMETAL)
    b.heart = [0, 1.75, 0]
    b.loft([[1.655, 0.094, 0.096, 0.082], [1.72, 0.105, 0.108, 0.09], [1.8, 0.105, 0.106, 0.09]], STEEL, { n: 16, lip: 0.01, p: 0.78 })
    b.loft([[1.795, 0.112, 0.113, 0.097], [1.825, 0.11, 0.111, 0.095]], PLATE, { n: 16, lip: 0.008, p: 0.78 })
    b.loft([[1.82, 0.102, 0.104, 0.088], [1.872, 0.084, 0.09, 0.074]], STEEL, { n: 16, p: 0.78, cap: true })
    // The face: one thick plate, a ridge down the middle, a slit, holes to cool what is behind.
    b.slab(0.088, 1.645, -0.066, 0.122, 1.832, 0.066, PLATE, 0.008, ([x, y, z]) => [x + (y < 1.7 ? -0.012 : 0), y, z * (y < 1.7 ? 0.82 : 1)])
    b.slab(0.112, 1.65, -0.0085, 0.134, 1.84, 0.0085, STEEL, 0.003, ([x, y, z]) => [x + (y < 1.7 ? -0.012 : 0), y, z])
    const open = { [ROLE.RIFLE]: SIDES, [ROLE.MACHINE_GUN]: SIDES, [ROLE.ROCKET]: [1], [ROLE.SAPPER]: SIDES }[role]
    for (const s of open) { b.slab(0.119, 1.768, s * 0.012, 0.1235, 1.783, s * 0.056, DARK, 0); if (f) b.slab(0.1215, 1.772, s * 0.026, 0.1242, 1.779, s * 0.042, EYE, 0) }
    if (role === ROLE.ROCKET) b.eye([0.115, 1.775, -0.036], X, 0.019, LENS, 13, STEEL)
    if (role === ROLE.SAPPER) { b.slab(-0.02, 1.872, -0.024, 0.045, 1.905, 0.024, GUNMETAL, 0.004); b.eye([0.045, 1.889, 0], X, 0.0155, EYE, 11) }
    if (role === ROLE.MACHINE_GUN) b.slab(0.1, 1.785, -0.074, 0.15, 1.8, 0.074, STEEL, 0.004, ([x, y, z]) => [x, y, x > 0.12 ? z * 0.8 : z])
    if (!f) return
    for (const s of SIDES) {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const y = 1.685 + j * 0.02, h = 0.018 + i * 0.013, x = 0.1225 - (1.8 - y) * 0.064 + 0.0015; b.flat([[x, y - 0.0045, s * h], [x, y, s * (h + 0.0045)], [x, y + 0.0045, s * h], [x, y, s * (h - 0.0045)]], DARK, 1, [0, 1.7, 0]) }
      b.bolt([0.122, 1.815, s * 0.05], X, 0.006); b.bolt([0.116, 1.735, s * 0.056], X, 0.006)
      b.turned([-0.005, 1.765, s * 0.085], [0, 0, s], [[0, 0.028], [0.014, 0.026], [0.02, 0.012], [0.02, 0]], 12, GUNMETAL)
    }
    b.slab(-0.085, 1.868, -0.007, 0.075, 1.888, 0.007, STEEL, 0.003)
    b.grille([-0.112, 1.69, 0.036], [0, 0, -0.072], [0, 0.06, 0], 4, GUNMETAL, 0.007)
  })
}

/** Style 3. The shield on the left forearm, slightly bowed, its lower corner cut away for the knee. */
function guardShield(b) {
  const f = b.fine
  b.part(8, () => {
    // It stands upright along the forearm, a hand's breadth in front of it.
    b.set([0.36, 1.37, -0.2], Y, [0.72, 0, 0.69], () => {
      // Here z runs along the shield towards the hand, and x away from the arm or to it.
      const x = Math.sign(b.frame(1, 0, 0)[0] - b.frame(0, 0, 0)[0]) || 1, out = (k) => x * k
      b.heart = [out(-0.6), 0, 0]
      const zs = [-0.31, -0.19, 0, 0.17, 0.27], dish = (z) => 0.035 - z * z * 0.55, top = [0.27, 0.335, 0.35, 0.33, 0.26], low = [-0.3, -0.37, -0.36, -0.29, -0.2]
      const at = (i, y, d) => [out(dish(zs[i]) + d), y, zs[i]]
      for (let i = 0; i < 4; i++) for (const [y0, y1, s] of [[0, 1, PLATE]]) {
        const p = [at(i, low[i], 0), at(i + 1, low[i + 1], 0), at(i + 1, top[i + 1], 0), at(i, top[i], 0)]
        b.panel(p, s, { thick: 0.016, gap: 0.001, bolts: 0 })
        b.flat(p, GUNMETAL, 0.75, [out(0.8), 0, 0])
      }
      // A rim all round, a band across, and the slit he looks through when he crouches behind it.
      const rim = [...zs.map((_, i) => at(i, top[i], 0.008)), ...zs.map((_, i) => at(4 - i, low[4 - i], 0.008))]
      rim.forEach((p, i) => b.bar(p, rim[(i + 1) % rim.length], 0.013, 0.013, STEEL, X, false))
      for (let i = 0; i < 4; i++) b.bar(at(i, -0.05, 0.018), at(i + 1, -0.05, 0.018), 0.03, 0.007, STEEL, Y, false)
      b.slab(out(dish(0) + 0.014), 0.215, -0.1, out(dish(0) + 0.024), 0.245, 0.08, DARK, 0)
      b.slab(out(-0.075), -0.08, -0.07, out(0.03), -0.015, -0.03, GUNMETAL, 0); b.slab(out(-0.075), -0.05, 0.07, out(0.03), 0.015, 0.11, GUNMETAL, 0)
      if (!f) return
      b.slab(out(dish(0) + 0.014), 0.25, -0.115, out(dish(0) + 0.036), 0.263, 0.095, STEEL, 0.003)
      for (let i = 0; i < 5; i++) { b.bolt(at(i, -0.05, 0.025), [out(1), 0, zs[i] * 0.6], 0.011); if (i % 2) for (const y of [0.17, -0.22]) b.bolt(at(i, y, 0.016), [out(1), 0, zs[i] * 0.6], 0.009) }
    })
  })
}

/** Style 4. The old make: cast pipes for legs, rings of rivets, drums for joints, boots with soles of lead. */
function oldLeg(b, side) {
  const z = side * 0.155, o = outward(z, side), f = b.fine, thigh = side < 0 ? 2 : 4
  b.part(thigh, () => {
    b.turned([0, 1.02, o(-0.08)], [0, 0, side], [[0, 0], [0, 0.082], [0.012, 0.09], [0.13, 0.09], [0.13, 0.1, PLATE], [0.15, 0.1, PLATE], [0.15, 0.078], [0.162, 0.05], [0.162, 0.03, DARK], [0.175, 0.028], [0.175, 0]], 21, STEEL)
    b.bolts([0, 1.02, o(0.069)], [0, 0, side], 0.088, 7, 0.0075, STEEL)
    b.turned([0, 0.95, z], DOWN, [[0, 0.066], [0.0, 0.08, PLATE], [0.03, 0.08, PLATE], [0.03, 0.066], [0.2, 0.064], [0.2, 0.077, PLATE], [0.23, 0.077, PLATE], [0.23, 0.064], [0.315, 0.06], [0.33, 0.04]], 18, STEEL)
    if (f) { turns(7, (a) => { b.bolt([Math.cos(a) * 0.073, 0.92, z + Math.sin(a) * 0.073], DOWN, 0.0065, STEEL); b.bolt([Math.cos(a) * 0.0705, 0.75, z + Math.sin(a) * 0.0705], Y, 0.006, STEEL) }); b.tube([[-0.02, 0.96, o(0.086)], [-0.05, 0.9, o(0.1)], [-0.05, 0.77, o(0.095)], [-0.03, 0.69, o(0.06)]], 0.013, 7, HOSE) }
    for (const s of SIDES) b.slab(-0.04, 0.515, z + s * 0.055, 0.04, 0.68, z + s * 0.074, GUNMETAL, 0, ([x, y, w]) => [x * (y > 0.6 ? 0.8 : 1), y, w])
    b.ram([-0.086, 0.85, z], [-0.092, 0.37, z], thigh + 1, 0.023, 12)
    if (f) b.slab(-0.1, 0.83, z - 0.034, -0.05, 0.875, z + 0.034, GUNMETAL, 0.004)
  })
  b.part(thigh + 1, () => {
    // The knee: a drum across with bolted covers, and a plate before it.
    b.turned([0, 0.54, z - 0.054], Z, [[0, 0], [0, 0.068], [0.108, 0.068], [0.108, 0]], 18, STEEL)
    for (const s of f ? SIDES : [side]) { b.turned([0, 0.54, z + s * 0.074], [0, 0, s], [[0, 0.056], [0.014, 0.054], [0.02, 0.036], [0.02, 0.018, GUNMETAL], [0.032, 0.018, GUNMETAL], [0.032, 0, GUNMETAL]], 16, PLATE) }
    b.slab(0.05, 0.48, z - 0.046, 0.088, 0.605, z + 0.046, PLATE, 0.007, ([x, y, w]) => [x - (x > 0.06 && Math.abs(y - 0.54) > 0.05 ? 0.012 : 0), y, w]); if (f) for (const s of SIDES) for (const y of [0.515, 0.575]) b.bolt([0.082, y, z + s * 0.028], X, 0.008)
    // The shin: one straight casting between two flanges.
    b.turned([0, 0.485, z], DOWN, [[0, 0.05], [0.01, 0.062], [0.03, 0.062], [0.03, 0.084, PLATE], [0.06, 0.084, PLATE], [0.06, 0.066], [0.24, 0.072], [0.27, 0.084], [0.27, 0.096, PLATE], [0.305, 0.096, PLATE], [0.305, 0.07]], 20, STEEL)
    if (f) { turns(7, (a) => { b.bolt([Math.cos(a) * 0.076, 0.425, z + Math.sin(a) * 0.076], DOWN, 0.0065, STEEL); b.bolt([Math.cos(a) * 0.086, 0.215, z + Math.sin(a) * 0.086], Y, 0.007, STEEL) }); b.slab(-0.022, 0.27, o(0.062), 0.022, 0.38, o(0.082), PLATE, 0.005); for (const y of [0.29, 0.36]) b.bolt([0, y, o(0.082)], [0, 0, side], 0.007) }
    for (const s of f ? SIDES : []) b.round([0.066, 0.44, z + s * 0.062], [0.066, 0.2, z + s * 0.062], 0.009, 7, ROD)
    b.turned([-0.005, 0.2, z], DOWN, [[0, 0.058], [0.1, 0.066]], 10, GUNMETAL)
    // The boot.
    b.loft([[0.03, 0.225, 0.125, 0.098, 0.01, z], [0.085, 0.215, 0.12, 0.094, 0.01, z], [0.118, 0.15, 0.105, 0.078, 0, z], [0.15, 0.08, 0.09, 0.07, 0, z]].filter((_, i) => f || i !== 2), STEEL, { n: f ? 16 : 13, p: 0.62, cap: true })
    b.loft([[-0.008, 0.236, 0.134, 0.106, 0.01, z], [0.034, 0.236, 0.134, 0.106, 0.01, z]], PLATE, { n: f ? 16 : 13, p: 0.62, cap: true })
    if (f) { b.loft([[0.03, 0.234, 0, 0.105, 0.01, z], [0.09, 0.226, 0, 0.101, 0.01, z], [0.118, 0.175, 0, 0.09, 0.01, z]], PLATE, { a0: -0.72, a1: 0.72, n: 6, p: 0.62, lip: 0.008 }); for (const s of SIDES) for (const x of [-0.06, 0.02, 0.1]) b.bolt([x, 0.034, z + s * 0.1], Y, 0.009, STEEL) }
  })
}

/** A sleeve of pipe with ribs, like the arm of a diver. */
const pipes = {
  drum: 1.12, hinge: 1.1, big: 1.2, ram: 0.013,
  upper: (b, a) => {
    b.turned([0, -0.03, 0], DOWN, [[0, 0.04], [0.01, 0.054], [0.05, 0.054], [0.052, 0.045, GUNMETAL], [0.07, 0.053, GUNMETAL], [0.088, 0.045, GUNMETAL], [0.106, 0.053, GUNMETAL], [0.124, 0.045, GUNMETAL], [0.126, 0.052], [a - 0.07, 0.05], [a - 0.06, 0.036]], 15, STEEL)
  },
  lower: (b, l) => {
    b.turned([0, -0.035, 0], DOWN, [[0, 0.034], [0.01, 0.045], [l * 0.35, 0.044], [l * 0.35, 0.056, PLATE], [l * 0.42, 0.056, PLATE], [l * 0.42, 0.048], [l * 0.74, 0.066], [l * 0.74, 0.072, PLATE], [l * 0.8, 0.072, PLATE], [l * 0.8, 0.03, GUNMETAL]], 16, STEEL)
    if (b.fine) turns(6, (t) => b.bolt([Math.cos(t) * 0.055, -0.035 - l * 0.385, Math.sin(t) * 0.055], [Math.cos(t), 0, Math.sin(t)], 0.006, STEEL))
  },
}

/** Style 4. A riveted boiler with a door, a stovepipe and tanks across the back. */
function oldTrunk(b, role) {
  const f = b.fine
  b.part(1, () => {
    b.turned([0, 0.94, 0], Y, [[0, 0], [0, 0.07], [0.03, 0.1], [0.12, 0.115], [0.12, 0.128, PLATE], [0.15, 0.128, PLATE], [0.15, 0.105], [0.23, 0.115]], 22, GUNMETAL)
    b.slab(0.09, 0.9, -0.05, 0.12, 1.06, 0.05, STEEL, 0.007, ([x, y, z]) => [y < 0.95 ? x - 0.02 : x, y, z * (y < 0.95 ? 0.6 : 1)])
    const shell = [[0, 0.09], [0.025, 0.14], [0.06, 0.166], [0.1, 0.178], [0.1, 0.188, PLATE], [0.135, 0.188, PLATE], [0.135, 0.18], [0.29, 0.183], [0.29, 0.193, PLATE], [0.325, 0.193, PLATE], [0.325, 0.184], [0.375, 0.176], [0.42, 0.152], [0.45, 0.11], [0.455, 0.08]]
    b.turned([-0.008, 1.14, 0], Y, shell, 30, STEEL)
    b.turned([-0.008, 1.585, 0], Y, [[0, 0.1], [0, 0.112], [0.03, 0.112], [0.03, 0.09, DARK]], 24, PLATE)
    if (f) {
      for (const y of [1.258, 1.448]) turns(14, (a) => b.bolt([-0.008 + Math.cos(a) * (y > 1.3 ? 0.192 : 0.187), y, Math.sin(a) * (y > 1.3 ? 0.192 : 0.187)], [Math.cos(a), 0, Math.sin(a)], 0.0073, STEEL))
      // One seam up the side, where the sheet was closed.
      for (const s of SIDES) { b.bar([-0.02, 1.28, s * 0.182], [-0.02, 1.425, s * 0.184], 0.018, 0.004, PLATE, X); for (const y of [1.3, 1.33, 1.36, 1.39]) b.bolt([-0.02, y, s * 0.187], [0, 0, s], 0.006, STEEL) }
    }
    // The fire door, a little to the left of the gun, and a dead dial over it.
    b.set([0.166, 1.355, -0.058], [1, 0, -0.33], Z, () => {
      b.turned([0, -0.012, 0], Y, [[0, 0.066], [0.022, 0.066], [0.03, 0.056], [0.03, 0.03, GUNMETAL], [0.042, 0.026, GUNMETAL], [0.042, 0, GUNMETAL]], 20, PLATE)
      if (f) { for (const k of SIDES) b.slab(k * 0.03 - 0.009, -0.004, -0.088, k * 0.03 + 0.009, 0.024, -0.03, STEEL, 0); b.round([0, 0.036, 0], [0, 0.036, 0.075], 0.007, 6, ROD); turns(8, (a) => b.bolt([Math.cos(a) * 0.057, 0.016, Math.sin(a) * 0.057], Y, 0.006, STEEL)) }
    })
    b.set([0.163, 1.512, -0.06], [1, 0.45, -0.3], Z, () => b.turned([0, -0.01, 0], Y, [[0, 0.03], [0.028, 0.03], [0.028, 0.025], [0.022, 0.024, GUNMETAL], [0.022, 0, GUNMETAL]], 14, STEEL))
    if (f) { b.set([0.17, 1.505, 0.045], [1, 0.45, 0.25], Z, () => b.turned([0, -0.012, 0], Y, [[0, 0.02], [0.022, 0.02], [0.022, 0.016], [0.018, 0.015, GUNMETAL], [0.018, 0, GUNMETAL]], 12, STEEL)); b.tube([[0.165, 1.49, 0.03], [0.186, 1.46, 0.025], [0.18, 1.42, 0.05], [0.13, 1.4, 0.128]], 0.007, 6, STEEL, 2) }
    for (const s of SIDES) {
      b.turned([0, 1.5, s * 0.15], [0, 0, s], [[0, 0.075], [0.06, 0.075], [0.06, 0.066], [0.09, 0.066], [0.09, 0]], 16, GUNMETAL)
      if (role === ROLE.ROCKET && s > 0) { b.hood(0, 1.5, 0.082, 0.275, 0.35, 0.1, 3.0, 6, 0.012, STEEL); b.slab(-0.09, 1.565, 0.16, 0.06, 1.58, 0.24, HOSE, 0.004); continue }
      // Half a ball over each shoulder.
      const cap = [[0.205, 0.128], [0.262, 0.128], [0.31, 0.108], [0.342, 0.072], [0.355, 0.03]]
      b.ball([0, 1.5, 0], s, cap, 0.18, 2.96, 9, STEEL)
      b.hood(0, 1.5, 0.134, s * 0.2, s * 0.226, 0.15, 2.99, 8, 0.012, PLATE)
      if (f) for (const a of [0.45, 1.0, 1.57, 2.14, 2.69]) b.bolt([Math.cos(a) * 0.134, 1.5 + Math.sin(a) * 0.134, s * 0.213], [Math.cos(a), Math.sin(a), 0], 0.0075, STEEL)
    }
    // Two tanks across the back, strapped down, and the pipe that carries off the smoke.
    b.slab(-0.2, 1.2, -0.12, -0.13, 1.53, 0.12, GUNMETAL, 0.01)
    if (role !== ROLE.ROCKET) for (const y of role === ROLE.SAPPER ? [1.46] : [1.29, 1.45]) {
      b.turned([-0.262, y, -0.21], Z, [[0, 0], [0.01, 0.04], [0.03, 0.068], [0.05, 0.075], [0.37, 0.075], [0.39, 0.068], [0.41, 0.04], [0.42, 0]], 19, PLATE)
      if (f) for (const z of [-0.11, 0.11]) b.turned([-0.262, y, z - 0.013], Z, [[0, 0.075], [0, 0.081], [0.026, 0.081], [0.026, 0.075]], 19, STEEL)
    }
    b.tube([[-0.15, 1.52, -0.09], [-0.2, 1.58, -0.12], [-0.225, 1.64, -0.13], [-0.23, 1.7, -0.13]], 0.042, 12, PLATE, 2, null, 0.85)
    b.turned([-0.23, 1.69, -0.13], [-0.1, 1, 0], [[0, 0.042], [0.0, 0.052], [0.028, 0.052], [0.028, 0.041], [0.1, 0.041], [0.1, 0.047], [0.115, 0.047], [0.115, 0.041], [0.24, 0.041], [0.24, 0.033, DARK], [0.19, 0, DARK]], 16, PLATE, 0.85)
    if (f) turns(5, (a) => b.bar([-0.237 + Math.cos(a) * 0.05, 1.735, -0.13 + Math.sin(a) * 0.05], [-0.253 + Math.cos(a) * 0.05, 1.885, -0.13 + Math.sin(a) * 0.05], 0.008, 0.003, STEEL, [-Math.sin(a), 0, Math.cos(a)]))
    if (f) { b.tube([[-0.26, 1.3, 0.2], [-0.24, 1.32, 0.235], [-0.18, 1.38, 0.225], [-0.12, 1.4, 0.15]], 0.011, 6, STEEL, 2); b.turned([-0.2, 1.545, 0.09], Y, [[0, 0.016], [0.05, 0.016], [0.05, 0.026], [0.062, 0.026], [0.062, 0]], 9, STEEL) }
    if (role === ROLE.MACHINE_GUN) { b.slab(-0.2, 1.1, -0.28, 0.0, 1.27, -0.175, PLATE, 0.008); b.slab(-0.206, 1.255, -0.286, 0.006, 1.282, -0.17, STEEL, 0.005) }
    if (role === ROLE.ROCKET) for (const z of [-0.05, 0.035, 0.12]) b.turned([-0.245, 1.14, z], Y, [[0, 0], [0, 0.037], [0.38, 0.037], [0.38, 0.042, STEEL], [0.41, 0.042, STEEL], [0.41, 0.03, STEEL], [0.48, 0.026, STEEL], [0.54, 0, STEEL]], 13, PLATE)
    if (role === ROLE.SAPPER) { // Gas for the lance.
      for (const z of [-0.075, 0.085]) b.turned([-0.265, 1.05, z], Y, [[0, 0], [0.01, 0.05], [0.03, 0.063], [0.27, 0.063], [0.31, 0.03], [0.31, 0.018, STEEL], [0.345, 0.018, STEEL], [0.345, 0, STEEL]], 16, z < 0 ? PLATE : STEEL)
    }
  })
}

/** Style 4. A dome sunk in the collar, a slit behind upright bars. */
function oldHead(b, role) {
  const f = b.fine
  b.part(11, () => {
    const lower = [[0, 0.08], [0.02, 0.096], [0.02, 0.113, PLATE], [0.05, 0.113, PLATE], [0.05, 0.106], [0.085, 0.109]], y = 1.592
    b.turned([0.005, y, 0], Y, lower, 26, STEEL)
    b.turned([0.005, y + 0.08, 0], Y, [[0, 0.094], [0.05, 0.094]], 20, DARK)
    b.turned([0.005, y + 0.122, 0], Y, [[0, 0.09], [0, 0.122, PLATE], [0.026, 0.121, PLATE], [0.026, 0.11], [0.062, 0.104], [0.098, 0.084], [0.122, 0.052], [0.132, 0.018], [0.132, 0]], 26, STEEL)
    // Behind and beside, the slit is closed.
    b.loft([[y + 0.08, 0, 0.108, 0.108, 0.005], [y + 0.126, 0, 0.109, 0.109, 0.005]], STEEL, { a0: 1.35, a1: 4.93, n: 13 })
    for (const a of f ? [-1.1, -0.73, -0.36, 0.36, 0.73, 1.1] : [-0.95, -0.35, 0.35, 0.95]) { const d = [Math.cos(a) * 0.109, 0, Math.sin(a) * 0.109]; b.bar(add([0.005, y + 0.078, 0], d), add([0.005, y + 0.128, 0], d), 0.0065, 0.0065, STEEL, [-Math.sin(a), 0, Math.cos(a)], false) }
    if (f) { turns(10, (a) => b.bolt([0.005 + Math.cos(a) * 0.113, y + 0.035, Math.sin(a) * 0.113], [Math.cos(a), 0, Math.sin(a)], 0.0065, STEEL)); turns(10, (a) => b.bolt([0.005 + Math.cos(a) * 0.1215, y + 0.135, Math.sin(a) * 0.1215], [Math.cos(a), 0, Math.sin(a)], 0.0055, STEEL)) }
    const eyes = { [ROLE.RIFLE]: [[0, 0.018]], [ROLE.MACHINE_GUN]: [[-0.045, 0.015], [0.045, 0.015]], [ROLE.ROCKET]: [[-0.018, 0.02], [0.05, 0.012]], [ROLE.SAPPER]: [[0, 0.018]] }[role]
    for (const [w, r] of eyes) b.eye([0.082, y + 0.103, w], [1, 0, w * 5], r, LENS, 13)
    b.slab(0.112, y + 0.056, -0.012, 0.119, y + 0.066, 0.012, EYE, 0)
    for (const s of SIDES) b.turned([-0.01, y + 0.1, s * 0.1], [0, 0, s], [[0, 0.04], [0.02, 0.04], [0.026, 0.03], [0.026, 0.02, GUNMETAL], [0.036, 0.018, GUNMETAL], [0.036, 0, GUNMETAL]], 14, PLATE)
    if (role === ROLE.SAPPER) { b.eye([0.06, y + 0.215, 0], X, 0.022, EYE, 13); b.slab(0.03, y + 0.17, -0.014, 0.066, y + 0.21, 0.014, STEEL, 0) }
    if (role === ROLE.MACHINE_GUN) b.slab(0.09, y + 0.122, -0.08, 0.15, y + 0.136, 0.08, PLATE, 0.004, ([p, h, w]) => [p, h - (p > 0.12 ? 0.008 : 0), p > 0.12 ? w * 0.72 : w])
    if (f) { b.tube([[-0.09, y + 0.18, 0.03], [-0.14, y + 0.15, 0.03], [-0.145, y + 0.07, 0.035], [-0.11, y + 0.02, 0.04]], 0.013, 7, HOSE); b.tube([[-0.02, y + 0.247, -0.028], [-0.02, y + 0.275, -0.026], [-0.02, y + 0.275, 0.026], [-0.02, y + 0.247, 0.028]], 0.007, 5, STEEL, 2) }
  })
}

/** What the other styles hold. Everything sits where the hands and the muzzle flash expect it, whatever it looks like. */
const pistol = (b, x, y0, y1, z) => b.slab(x - 0.022, y0, z - 0.015, x + 0.022, y1, z + 0.015, HOSE, 0.005, ([p, y, w]) => [p + (y < (y0 + y1) / 2 ? -0.018 : 0), y, w])

/** A short automatic gun of heavy calibre, square and thick. */
function heavyRifle(b) {
  const f = b.fine, y = 1.4, z = 0.1
  b.slab(0.2, 1.355, z - 0.037, 0.52, 1.458, z + 0.037, GUNMETAL, 0.009, ([x, h, w]) => [x, x > 0.45 && h > 1.4 ? 1.44 : h, w])
  b.slab(0.27, 1.45, z - 0.026, 0.5, 1.476, z + 0.026, PLATE, 0.006)
  // The jacket: eight flats, holes between them.
  b.turned([0.5, y, z], X, [[0, 0.04], [0.02, 0.043], [0.02, 0.034], [0.26, 0.034], [0.26, 0.042], [0.3, 0.042], [0.3, 0.021]], 15, PLATE)
  b.turned([0.8, y, z], X, [[0, 0.02], [0.16, 0.019], [0.16, 0.036], [0.19, 0.036], [0.19, 0.024], [0.205, 0.024], [0.205, 0.036], [0.235, 0.036], [0.235, 0.024], [0.25, 0.024], [0.25, 0.037], [0.29, 0.037], [0.29, 0.017, DARK], [0.25, 0, DARK]], 14, STEEL)
  b.slab(0.34, 1.19, z - 0.027, 0.465, 1.36, z + 0.027, STEEL, 0.006, ([x, h, w]) => [x + (h < 1.25 ? 0.035 : 0), h + (h < 1.25 && x > 0.4 ? 0.018 : 0), w])
  pistol(b, 0.3, 1.265, 1.36, z)
  b.slab(0.24, 1.476, z - 0.022, 0.4, 1.53, z + 0.022, GUNMETAL, 0.007); b.eye([0.395, 1.503, z], X, 0.0165, LENS, 11)
  if (!f) return
  holes(b, [0.5, y, z], 0.05, 0.24, 0.035, 4, 8, 0.013)
  for (const s of SIDES) { for (const x of [0.23, 0.49]) b.bolt([x, 1.43, z + s * 0.037], [0, 0, s], 0.009); b.slab(0.38, 1.39, z + s * 0.037, 0.46, 1.42, z + s * 0.041, s > 0 ? DARK : STEEL, 0) }
  b.round([0.1, 1.41, z], [0.205, 1.41, z], 0.019, 9, ROD); b.slab(0.1, 1.37, z - 0.026, 0.12, 1.445, z + 0.026, STEEL, 0.004)
  row(4, 1.225, 1.33, (h) => b.slab(0.352 + (1.36 - h) * 0.2, h - 0.005, z - 0.031, 0.455 + (1.36 - h) * 0.2, h + 0.005, z + 0.031, GUNMETAL, 0))
  b.tube([[0.42, 1.478, z - 0.012], [0.43, 1.545, z - 0.03], [0.55, 1.545, z - 0.03], [0.58, 1.442, z - 0.01]], 0.0085, 6, STEEL, 2)
  b.round([0.51, 1.345, z], [0.79, 1.345, z], 0.012, 8, ROD); b.slab(0.775, 1.333, z - 0.018, 0.8, 1.385, z + 0.018, GUNMETAL, 0.004); b.slab(0.99, 1.43, z - 0.004, 1.01, 1.475, z + 0.004, STEEL, 0)
}

/** A long, thin gun for one shot at a time. */
function longRifle(b) {
  const f = b.fine, y = 1.4, z = 0.1
  b.slab(0.18, 1.372, z - 0.02, 0.5, 1.428, z + 0.02, GUNMETAL, 0.006, ([x, h, w]) => [x, x < 0.3 && h < 1.4 ? 1.386 : h, w])
  b.turned([0.5, y, z], X, [[0, 0.03], [0.2, 0.026], [0.2, 0.014, STEEL], [0.7, 0.0115, STEEL], [0.7, 0.019, STEEL], [0.78, 0.021, STEEL], [0.78, 0.01, STEEL], [0.75, 0, DARK]], 12, PLATE)
  b.slab(0.375, 1.27, z - 0.014, 0.44, 1.375, z + 0.014, STEEL, 0.004)
  pistol(b, 0.3, 1.275, 1.375, z)
  b.turned([0.17, 1.492, z], X, [[0, 0.02], [0.05, 0.022], [0.06, 0.015], [0.24, 0.015], [0.27, 0.025], [0.36, 0.026], [0.36, 0.021, DARK], [0.33, 0, LENS]], 13, GUNMETAL)
  if (!f) return
  for (const x of [0.25, 0.39]) { b.turned([x - 0.009, 1.492, z], X, [[0, 0.015], [0, 0.021], [0.018, 0.021], [0.018, 0.015]], 12, STEEL); b.slab(x - 0.011, 1.426, z - 0.012, x + 0.011, 1.476, z + 0.012, STEEL, 0) }
  b.turned([0.33, 1.505, z], [0, 1, 0], [[0, 0.01], [0.018, 0.01], [0.018, 0]], 9, STEEL)
  for (const s of SIDES) b.round([0.7, 1.372, z + s * 0.016], [0.96, 1.36, z + s * 0.02], 0.0055, 5, GUNMETAL)
  b.slab(0.675, 1.36, z - 0.024, 0.7, 1.385, z + 0.024, STEEL, 0.003)
  b.tube([[0.31, 1.41, z + 0.02], [0.32, 1.41, z + 0.045], [0.33, 1.39, z + 0.06]], 0.005, 5, STEEL, 2); b.turned([0.33, 1.388, z + 0.058], [0, -0.3, 1], [[0, 0], [0.004, 0.009], [0.014, 0.009], [0.018, 0]], 8, STEEL)
  b.round([0.08, 1.41, z], [0.19, 1.41, z], 0.01, 7, ROD); b.slab(0.07, 1.375, z - 0.015, 0.09, 1.43, z + 0.015, STEEL, 0.003)
  for (const s of SIDES) row(4, 0.54, 0.66, (x) => b.flat([[x - 0.012, 1.396, z + s * 0.029], [x + 0.012, 1.396, z + s * 0.029], [x + 0.012, 1.404, z + s * 0.029], [x - 0.012, 1.404, z + s * 0.029]], DARK, 1, [x, y, z]))
}

/** Several barrels in a ring that turn before a motor, fed from a drum below. `n` barrels, `k` how large. */
function rotary(b, n, k) {
  const f = b.fine, y = 1.4, z = 0.1, r = 0.03 * k, bore = 0.0115 * (k > 1 ? 1.15 : 1)
  b.slab(0.17, 1.35, z - 0.036, 0.46, 1.45, z + 0.036, GUNMETAL, 0.009, ([x, h, w]) => [x, x < 0.3 && h < 1.4 ? 1.368 : h, w])
  b.turned([0.44, y, z], X, [[0, 0.036], [0.02, 0.054], [0.17, 0.054], [0.19, 0.046, STEEL], [0.215, 0.046, STEEL], [0.215, 0.012, DARK]], 19, PLATE)
  b.turned([0.65, y, z], X, [[0, 0.011], [0.4, 0.011]], 6, GUNMETAL)
  turns(f ? n : Math.min(n, 5), (a) => { const c = [0, Math.cos(a + 0.3) * r, Math.sin(a + 0.3) * r], p = add([0.65, y, z], c); if (f) b.turned(p, X, [[0, bore], [0.46, bore], [0.46, bore * 0.6, DARK], [0.42, 0, DARK]], 9, STEEL); else b.turned(p, X, [[0, bore * 1.1], [0.46, bore * 1.1]], 7, STEEL) })
  for (const x of f ? [0.8, 1.05] : [1.05]) b.turned([x, y, z], X, [[0, 0], [0, r + bore * 1.5], [0.022, r + bore * 1.5], [0.022, 0]], 17, GUNMETAL)
  pistol(b, 0.3, 1.255, 1.355, z)
  // The drum hangs across, below the breech, and feeds up on the outside.
  const R = 0.092 * k, d = [0.425, 1.36 - R * 1.12, z]
  b.turned([d[0], d[1], z - 0.055], Z, [[0, 0], [0, R * 0.3, STEEL], [0.008, R * 0.34], [0.008, R * 0.9], [0.018, R], [0.107, R], [0.117, R * 0.9], [0.117, R * 0.34], [0.127, R * 0.3, STEEL], [0.127, 0, STEEL]], 23, PLATE)
  b.slab(0.375, 1.345, z + 0.02, 0.475, 1.47, z + 0.062, STEEL, 0.006, ([x, h, w]) => [x, h, w - (h > 1.4 ? 0.014 : 0)])
  if (!f) return
  for (const s of [-0.055, 0.0725]) turns(6, (a) => b.bar(add([d[0], d[1], z + s], [Math.cos(a), Math.sin(a), 0], R * 0.36), add([d[0], d[1], z + s], [Math.cos(a), Math.sin(a), 0], R * 0.84), 0.006, 0.004, GUNMETAL, [-Math.sin(a), Math.cos(a), 0], false))
  for (const w of [0.018, 0.05]) b.turned([d[0], d[1], z - 0.055 + w], Z, [[0, R], [0, R + 0.005], [0.01, R + 0.005], [0.01, R]], 23, GUNMETAL)
  b.tube([[0.3, 1.45, z - 0.022], [0.3, 1.515, z - 0.03], [0.44, 1.52, z - 0.03], [0.47, 1.452, z - 0.02]], 0.0095, 6, STEEL, 2)
  b.slab(0.2, 1.45, z - 0.018, 0.275, 1.495, z + 0.018, GUNMETAL, 0.005); b.eye([0.272, 1.474, z], X, 0.0125, LENS, 10)
  turns(6, (a) => b.bolt([0.612, y + Math.cos(a) * 0.049, z + Math.sin(a) * 0.049], X, 0.006))
  b.turned([0.2, 1.4, z - 0.036], [0, 0, -1], [[0, 0.03], [0.03, 0.03], [0.036, 0.02], [0.036, 0]], 13, GUNMETAL)
  b.tube([[0.2, 1.42, z - 0.06], [0.3, 1.44, z - 0.065], [0.4, 1.43, z - 0.06], [0.46, 1.42, z - 0.045]], 0.007, 5, HOSE)
  b.round([0.08, 1.4, z], [0.175, 1.4, z], 0.02, 9, ROD); b.slab(0.07, 1.36, z - 0.028, 0.09, 1.44, z + 0.028, STEEL, 0.005)
}

/** The two handles under a launcher whose underside is at `low` and `w` to the right. */
const handles = (b, low, w) => {
  for (const [x, z] of [[0.3, 0.16], [0.52, 0.12]]) { const top = [x, low, w], foot = [x, 1.33, z - 0.012]; b.bar(foot, add(foot, sub(top, foot), 1.02), 0.02, 0.0155, HOSE, X) }
}
/** Four tubes in a frame. */
function quadLauncher(b) {
  const f = b.fine, h = 1.655, w = 0.3, e = 0.048
  b.slab(-0.3, h - 0.1, w - 0.1, 0.3, h + 0.1, w + 0.1, GUNMETAL, 0.01)
  for (const i of SIDES) for (const j of SIDES) {
    b.turned([-0.38, h + i * e, w + j * e], X, [[0, 0.028, DARK], [0, 0.04], [0.05, 0.044], [0.88, 0.044], [0.88, 0.049, STEEL], [0.93, 0.049, STEEL], [0.93, 0.038, DARK], [0.88, 0.036, DARK]], 14, PLATE)
    b.turned([0.44, h + i * e, w + j * e], X, [[0, 0.034], [0.06, 0.03, OLIVE], [0.13, 0.008, STEEL], [0.13, 0, STEEL]], 12, STEEL)
  }
  b.slab(-0.22, h + 0.096, w - 0.108, -0.14, h + 0.108, w + 0.108, STEEL, 0.003); b.slab(0.18, h + 0.096, w - 0.108, 0.26, h + 0.108, w + 0.108, STEEL, 0.003)
  b.slab(0.14, 1.5, w - 0.12, 0.6, 1.56, w - 0.06, GUNMETAL, 0.007)
  handles(b, 1.52, w - 0.09)
  b.slab(0.2, 1.585, 0.15, 0.36, 1.665, 0.2, GUNMETAL, 0.007); b.eye([0.355, 1.63, 0.175], X, 0.021, LENS, 12)
  if (!f) return
  for (const x of [-0.18, 0.22]) for (const s of SIDES) { b.slab(x - 0.04, h - 0.1, w + s * 0.1, x + 0.04, h + 0.1, w + s * 0.11, STEEL, 0.003); for (const k of SIDES) b.bolt([x, h + k * 0.07, w + s * 0.11], [0, 0, s], 0.009) }
  for (const s of SIDES) b.panel([[-0.12, h - 0.08, w + s * 0.1], [0.16, h - 0.08, w + s * 0.1], [0.16, h + 0.08, w + s * 0.1], [-0.12, h + 0.08, w + s * 0.1]], PLATE, { thick: 0.007, bolts: 0.006 })
  b.tube([[-0.28, h + 0.06, w - 0.1], [-0.2, h + 0.02, w - 0.13], [0.05, h - 0.05, w - 0.13], [0.2, 1.54, w - 0.11]], 0.008, 5, HOSE); b.tube([[-0.02, h + 0.1, w - 0.03], [-0.02, h + 0.145, w - 0.03], [0.12, h + 0.145, w - 0.03], [0.12, h + 0.1, w - 0.03]], 0.009, 6, STEEL, 2)
}
/** One slim tube with a finned rocket that stands out in front of it. */
function slimLauncher(b) {
  const f = b.fine, h = 1.54, w = 0.2
  b.turned([-0.6, h, w], X, [[0, 0.04, DARK], [0, 0.066], [0.02, 0.066], [0.12, 0.044], [1.3, 0.043], [1.3, 0.05], [1.35, 0.05], [1.35, 0.036, DARK]], 15, STEEL)
  b.turned([0.72, h, w], X, [[0, 0.02], [0.08, 0.02], [0.1, 0.036, PLATE], [0.18, 0.062, PLATE], [0.23, 0.062, PLATE], [0.23, 0.056], [0.25, 0.056], [0.25, 0.06, PLATE], [0.39, 0.016, PLATE], [0.43, 0.012], [0.43, 0]], 16, STEEL)
  handles(b, 1.5, w)
  b.slab(0.17, 1.482, w - 0.022, 0.6, 1.502, w + 0.022, GUNMETAL, 0.005)
  b.slab(0.18, 1.56, 0.11, 0.31, 1.615, 0.15, GUNMETAL, 0.006); b.eye([0.305, 1.588, 0.13], X, 0.017, LENS, 11)
  if (!f) return
  for (const x of [-0.3, 0.05, 0.5]) b.turned([x, h, w], X, [[0, 0.043], [0, 0.05], [0.02, 0.05], [0.02, 0.043]], 14, GUNMETAL)
  // A heat guard where the cheek would be.
  b.set([-0.12, h, w], X, Z, () => b.loft([[0, 0.054, 0.054, 0.054], [0.24, 0.054, 0.054, 0.054]], PLATE, { a0: 1.7, a1: 4.58, n: 9, lip: 0.005 }))
  b.tube([[-0.4, 1.585, w], [-0.2, 1.6, w + 0.04], [0.1, 1.57, w + 0.05], [0.25, 1.5, w + 0.02]], 0.006, 5, HOSE); b.slab(0.45, 1.583, w - 0.003, 0.475, 1.635, w + 0.003, STEEL, 0)
}

/** The shaft of a tool: a motor behind the hands and a tube through both. */
const shaft = (b, to, r = 0.019) => {
  b.turned([0.03, 1.375, 0.1], X, [[0, 0], [0, 0.03], [0.02, 0.042], [0.06, 0.042], [0.06, 0.035], [0.08, 0.035], [0.08, 0.042], [0.16, 0.042], [0.2, r], [to - 0.03, r, STEEL]], 13, GUNMETAL)
  if (!b.fine) return
  b.turned([0.66, 1.375, 0.1], X, [[0, r], [0, r + 0.01], [0.03, r + 0.01], [0.03, r]], 11, GUNMETAL)
  b.tube([[0.15, 1.415, 0.1], [0.24, 1.44, 0.11], [0.42, 1.415, 0.108], [0.6, 1.412, 0.1], [0.74, 1.4, 0.11]], 0.007, 5, HOSE)
}
/** A blade as wide as two men, to push earth and wire aside. */
function dozer(b) {
  const f = b.fine, y = 1.375, z = 0.1
  shaft(b, 0.96, 0.022)
  b.slab(0.62, 1.335, z - 0.045, 0.74, 1.415, z + 0.045, GUNMETAL, 0.008)
  for (const s of SIDES) { b.bar([0.7, y, z + s * 0.03], [0.97, y + 0.02, z + s * 0.27], 0.022, 0.014, STEEL, Y); if (f) b.ram([0.72, y + 0.05, z + s * 0.03], [0.97, y + 0.15, z + s * 0.12], 6, 0.016, 10) }
  // The blade: curved, so that earth rolls off it.
  const c = [[1.03, 1.17], [0.985, 1.24], [0.965, 1.33], [0.97, 1.43], [1.0, 1.52]], n = c.length - 1
  b.heart = [0.5, 1.35, z]
  for (let i = 0; i < n; i++) for (const [z0, z1] of f ? [[-0.36, -0.12], [-0.12, 0.12], [0.12, 0.36]] : [[-0.36, 0.36]]) {
    const q = [[c[i][0], c[i][1], z + z0], [c[i][0], c[i][1], z + z1], [c[i + 1][0], c[i + 1][1], z + z1], [c[i + 1][0], c[i + 1][1], z + z0]]
    b.flat(q, STEEL, 1); b.flat(q.map((p) => add(p, X, -0.02)), PLATE, 0.8, [2, 1.35, z])
  }
  for (let i = 0; i < n; i++) for (const s of SIDES) b.slab(c[i][0] - 0.06, c[i][1], z + s * 0.36, c[i][0] + 0.03, c[i + 1][1], z + s * 0.375, PLATE, 0, ([x, h, w]) => [x + (h === c[i + 1][1] ? c[i + 1][0] - c[i][0] : 0), h, w])
  b.bar([0.985, 1.525, z - 0.375], [0.985, 1.525, z + 0.375], 0.02, 0.012, GUNMETAL, X)
  b.bar([1.032, 1.165, z - 0.36], [1.032, 1.165, z + 0.36], 0.03, 0.009, EDGE, Y)
  b.bar([0.945, 1.36, z - 0.3], [0.945, 1.36, z + 0.3], 0.028, 0.018, GUNMETAL, Y)
  row(f ? 7 : 4, -0.31, 0.31, (w) => b.slab(1.02, 1.08, z + w - 0.022, 1.052, 1.19, z + w + 0.022, STEEL, f ? 0.004 : 0, ([x, h, v]) => [x + (h < 1.1 ? 0.028 : 0), h, z + w + (v - z - w) * (h < 1.1 ? 0.45 : 1)]))
  if (f) for (const s of SIDES) for (const h of [1.22, 1.44]) b.bolt([0.975 + (h < 1.3 ? 0.028 : 0.004), h, z + s * 0.24], X, 0.01)
}
/** A toothed disc on a long arm. */
function saw(b) {
  const f = b.fine, z = 0.1, c = [1.05, 1.375, z], r = 0.155, n = f ? 22 : 13
  shaft(b, 0.93, 0.0165)
  b.bar([0.88, 1.375, z - 0.03], [1.06, 1.375, z - 0.03], 0.022, 0.009, STEEL, Y); b.bar([0.88, 1.375, z + 0.03], [1.06, 1.375, z + 0.03], 0.022, 0.009, STEEL, Y)
  b.slab(0.82, 1.345, z - 0.038, 0.92, 1.405, z + 0.038, GUNMETAL, 0.007)
  b.turned([c[0], c[1], z - 0.045], Z, [[0, 0], [0, 0.03], [0.09, 0.03], [0.09, 0]], 13, GUNMETAL)
  for (const s of SIDES) turns(n, (a) => { const e = (Math.PI * 2) / n, at = (q, k) => [c[0] + Math.cos(a + q * e) * r * k, c[1] + Math.sin(a + q * e) * r * k, z + s * (k > 0.95 ? 0.002 : 0.006)], h = [c[0], c[1], z - s]
    b.flat([at(0, 0.2), at(1, 0.2), at(1, 0.8), at(0, 0.8)], STEEL, 1, h); b.flat([at(0, 0.8), at(1, 0.8), at(0.75, 1.02), at(0, 0.9)], EDGE, 1, h) })
  b.set([c[0], c[1], z], Z, X, () => b.loft([[-0.022, 0.172, 0.172, 0.172], [0.022, 0.172, 0.172, 0.172]], PLATE, { a0: 0.45, a1: 2.6, n: 9, lip: f ? 0.03 : 0 }))
  if (f) turns(5, (a) => b.bolt([c[0] + Math.cos(a) * 0.05, c[1] + Math.sin(a) * 0.05, z + 0.006], Z, 0.007))
}
/** Hooked jaws worked by a thick ram: they part wire, rails and doors. */
function jaws(b) {
  const f = b.fine, y = 1.375, z = 0.1
  shaft(b, 0.72)
  b.turned([0.66, y, z], X, [[0, 0.02], [0.01, 0.05], [0.05, 0.056], [0.2, 0.056], [0.2, 0.062, STEEL], [0.225, 0.062, STEEL], [0.225, 0.035]], 17, PLATE)
  b.slab(0.87, y - 0.038, z - 0.04, 1.0, y + 0.038, z + 0.04, GUNMETAL, 0.008); b.turned([0.97, y, z - 0.052], Z, [[0, 0], [0, 0.03], [0.104, 0.03], [0.104, 0]], 13, STEEL)
  for (const s of SIDES) {
    const p = [[0.95, 0.018, 0.036], [1.05, 0.085, 0.034], [1.16, 0.1, 0.028], [1.25, 0.066, 0.02], [1.3, 0.022, 0.008]]
    for (let i = 0; i < 4; i++) { const [u, v] = [p[i], p[i + 1]]; b.slab(u[0], y + s * (u[1] - u[2]), z - 0.018, v[0], y + s * (u[1] + u[2]), z + 0.018, i > 2 ? EDGE : STEEL, f ? 0.005 : 0, ([x, h, w]) => { const q = x === u[0] ? u : v; return [x, y + s * (q[1] + (Math.abs(h - y - s * (u[1] + u[2])) < 1e-6 ? 1 : -1) * q[2]), z + (w - z) * (x === u[0] || i < 3 ? 1 : 0.4)] }) }
    if (f) { row(4, 1.06, 1.22, (x) => { const h = 0.055 + (x > 1.17 ? -0.01 : 0.008); b.slab(x - 0.014, y + s * (h - 0.016), z - 0.01, x + 0.014, y + s * (h + 0.012), z + 0.01, EDGE, 0, ([q, k, w]) => [Math.abs(k - y) < h - 0.01 ? x : q, k, w]) }); b.ram([0.9, y + s * 0.05, z], [1.08, y + s * 0.13, z], 6, 0.012, 9); b.bolt([0.97, y, z + s * 0.052], [0, 0, s], 0.014) }
  }
}
/** A long pipe that burns through steel. */
function lance(b) {
  const f = b.fine, y = 1.375, z = 0.1
  shaft(b, 0.8, 0.02)
  // A disc that keeps the sparks off the hands.
  b.turned([0.71, y, z], X, [[0, 0.03], [0, 0.125], [0.012, 0.125], [0.022, 0.06], [0.03, 0.03]], 22, STEEL)
  b.turned([0.73, y, z], X, [[0, 0.03], [0.1, 0.03], [0.11, 0.016, GUNMETAL], [0.4, 0.016, GUNMETAL], [0.41, 0.03], [0.5, 0.034], [0.5, 0.022, DARK], [0.44, 0, DARK]], 14, PLATE)
  for (const s of SIDES) b.tube([[0.6, y + 0.03, z + s * 0.018], [0.7, y + 0.045, z + s * 0.03], [0.95, y + 0.04, z + s * 0.022], [1.13, y + 0.012, z + s * 0.012]], 0.0085, 7, s > 0 ? STEEL : GUNMETAL, 2)
  b.tube([[0.09, 1.34, z], [0.05, 1.28, z + 0.01], [0.13, 1.24, z + 0.01], [0.24, 1.3, z], [0.22, 1.355, z]], 0.013, 7, HOSE, 3)
  if (!f) return
  for (const x of [0.9, 1.06]) b.turned([x, y, z], X, [[0, 0.016], [0, 0.045], [0.012, 0.045], [0.012, 0.016]], 13, STEEL)
  turns(4, (a) => b.bolt([0.722, y + Math.cos(a) * 0.1, z + Math.sin(a) * 0.1], X, 0.008))
  for (const s of SIDES) b.turned([0.42, 1.4, z + s * 0.012], [0, 1, s * 0.6], [[0, 0.007], [0.03, 0.007], [0.03, 0.017], [0.042, 0.017], [0.042, 0]], 9, STEEL)
}

/** The styles of the small robots. `size`: between which numbers each one's size is drawn. */
export const STYLES = [
  { size: [0.95, 1.05], leg, trunk, head, sleeve: slim, arms, far: farRobot },
  { size: [1.07, 1.2], leg: heavyLeg, trunk: heavyTrunk, head: heavyHead, sleeve: plated(1.32, 0.78), arms: (b, role) => [heavyRifle, () => rotary(b, 6, 1.12), quadLauncher, dozer][role](b), far: farHeavy },
  { size: [0.9, 1.02], leg: scoutLeg, trunk: scoutTrunk, head: scoutHead, sleeve: rods, arms: (b, role) => [longRifle, () => rotary(b, 3, 0.8), slimLauncher, saw][role](b), far: farScoutMan },
  { size: [1, 1.12], round: 0.5, leg: guardLeg, trunk: guardTrunk, head: guardHead, sleeve: tubes, extra: guardShield, arms: (b, role) => (role === ROLE.MACHINE_GUN ? rotary(b, 5, 1) : role === ROLE.SAPPER ? jaws(b) : arms(b, role)), far: farGuard },
  { size: [0.94, 1.1], round: 0.48, leg: oldLeg, trunk: oldTrunk, head: oldHead, sleeve: pipes, arms: (b, role) => (role === ROLE.SAPPER ? lance(b) : arms(b, role)), far: farOld },
]

/** Small robots are told apart by a fifth on top of the number of each metal: src/solids.js gives each a finish of its own. */
const METALS = new Set([STEEL, PLATE, EDGE, GUNMETAL])
const own = (g) => { const s = g.getAttribute('stuff').array; for (let i = 0; i < s.length; i++) if (METALS.has(s[i])) s[i] += 0.2; return g }

/** Finished parts put together as one shape. */
function joined(parts) {
  const g = new BufferGeometry(), n = parts.reduce((k, p) => k + p.stuff.length, 0)
  for (const [name, list, size] of [['position', 'position', 3], ['normal', 'normal', 3], ['stuff', 'stuff', 1], ['shade', 'shade', 1], ['bone', 'bones', 1]]) {
    const all = new Float32Array(n * size)
    let at = 0
    for (const p of parts) { all.set(p[list], at); at += p[list].length }
    g.setAttribute(name, new BufferAttribute(all, size))
  }
  return g
}
/** The legs are the same whatever a robot carries, and nothing else darkens them. */
const LEGS = new Map()
function legs(style, detail) {
  const key = style * 4 + detail
  if (!LEGS.has(key)) { const b = new Machine(detail, STYLES[style].round ?? 0.56); for (const side of SIDES) STYLES[style].leg(b, side); LEGS.set(key, b.finish()) }
  return LEGS.get(key)
}

/** A robot soldier: bare steel plates on a dark frame. Hip 1.02, knee 0.54, shoulder 1.5 in every one of the `STYLES`. */
export function robot(role, detail, style = 0) {
  const s = STYLES[style]
  if (!detail) return own(s.far(role))
  const b = new Machine(detail, s.round ?? 0.56)
  // Only the first style still has painted boxes and bottles.
  b.bin = style ? PLATE : OLIVE; b.tall = style !== 3
  s.trunk(b, role); s.head(b, role)
  const [right, left] = GRIPS[role]
  arm(b, [0, 1.5, 0.27], ELBOW_R, HAND_R, 9, 1, right, s.sleeve)
  arm(b, [0, 1.5, -0.27], ELBOW_L, HAND_L, 7, -1, left, s.sleeve)
  s.extra?.(b)
  b.part(6, () => s.arms(b, role))
  return own(joined([legs(style, detail), b.finish()]))
}


// --- Machines -----------------------------------------------------------------------------------------------------

/** Things that several machines carry. */
const hook = (b, at, out, r = 0.05) => {
  // A towing eye on its plate.
  const d = unit(out), [s] = across(d), t = Y
  if (!b.fine) return
  b.set(at, t, s, () => { const x = Math.sign(dot(cross(t, s), d)) || 1; b.slab(-0.012 * x, -r * 1.5, -r * 1.3, 0.012 * x, r * 1.5, r * 1.3, PLATE, 0.004); b.tube([[0, -r * 0.9, 0], [x * r * 1.5, -r * 0.9, 0], [x * r * 1.9, 0, 0], [x * r * 1.5, r * 0.9, 0], [0, r * 0.9, 0]], r * 0.34, 7, STEEL, 2); for (const i of SIDES) for (const j of SIDES) b.bolt([0.012 * x, i * r * 1.15, j * r * 0.95], [x, 0, 0], r * 0.2) })
}
const lamp = (b, at, r) => {
  b.eye(at, X, r, EYE, 14)
  if (b.fine) { for (const k of [-0.45, 0.45]) b.bar(add(at, [r * 1.35, -r * 1.2, k * r]), add(at, [r * 1.35, r * 1.2, k * r]), r * 0.09, r * 0.09, STEEL); b.bar(add(at, [r * 1.35, 0, -r * 1.2]), add(at, [r * 1.35, 0, r * 1.2]), r * 0.09, r * 0.09, STEEL) }
}
const aerial = (b, at, tall, lean = -0.06) => {
  b.turned(at, [lean, 1, 0.02], [[0, 0.035], [0.03, 0.032], [0.035, 0.018], [0.05, 0.024], [0.065, 0.018], [0.08, 0.024], [0.095, 0.018], [0.11, 0.022], [0.12, 0.011], [tall, 0.004], [tall, 0]], 7, GUNMETAL)
}
/** Launchers for smoke: a row of short tubes. */
const smoke = (b, at, way, side, n = 3) => row(n, -0.075 * (n - 1), 0.075 * (n - 1), (k) => b.turned(add(at, side, k), add(way, side, k * 1.6), [[0, 0], [0, 0.05], [0.05, 0.05], [0.05, 0.058], [0.2, 0.058], [0.2, 0.046], [0.12, 0, DARK]], 12, GUNMETAL))
/** Blocks of extra armour laid in rows over the slab o, o + u, o + v. */
const blocks = (b, o, u, v, nu, nv, thick, skip = () => false) => {
  let n = unit(cross(u, v))
  if (dot(n, sub(add(add(o, u, 0.5), v, 0.5), b.heart)) < 0) n = n.map((k) => -k)
  const lu = Math.hypot(...u), lv = Math.hypot(...v)
  b.set(o, n, v, () => { const x = Math.sign(dot(cross(n, unit(v)), u)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) if (!skip(i, j)) { const w = lu / nu, d = lv / nv, t = thick * (0.9 + 0.2 * ((i * 3 + j) % 2)); b.slab(x * (i + 0.04) * w, 0, (j + 0.04) * d, x * (i + 0.96) * w, t, (j + 0.96) * d, (i + j * 2) % 5 ? PLATE : STEEL, 0.012); for (const e of [0.2, 0.8]) b.bolt([x * (i + 0.5) * w, t, (j + e) * d], Y, 0.014) } })
}
/** A round gun barrel's jacket gets rows of holes. */
const holes = (b, at, from, to, r, n, m, size) => { if (b.fine) turns(m, (a, k) => row(n, from + (k % 2) * size, to - ((k + 1) % 2) * size, (x) => { const d = [0, Math.cos(a), Math.sin(a)], t = [0, -Math.sin(a), Math.cos(a)], c = add([at[0] + x, at[1], at[2]], d, r); b.flat([add(c, X, -size), add(c, t, size * 0.55), add(c, X, size), add(c, t, -size * 0.55)], DARK, 1, at) })) }

/** Wheels in pairs at each of `xs` from front to back, as bones 12, 13 and 14: tyres with lugs on dished steel rims. */
function wheelSet(b, xs, r, z, wide) {
  xs.forEach((x, i) => b.part(12 + i, () => {
    for (const s of SIDES) {
      const c = s * z, from = [x, r, c - s * wide / 2], w = wide
      b.turned(from, [0, 0, s], [[w * 0.1, r * 0.5], [0, r * 0.62], [0, r * 0.84], [w * 0.13, r * 0.955], [w * 0.87, r * 0.955], [w, r * 0.84], [w, r * 0.64], [w * 0.93, r * 0.6, STEEL], [w * 0.88, r * 0.56, STEEL], [w * 0.68, r * 0.5, STEEL], [w * 0.66, r * 0.27, STEEL], [w * 0.96, r * 0.23, GUNMETAL], [w * 1.0, r * 0.17, GUNMETAL], [w * 1.0, 0, GUNMETAL]], 26, HOSE)
      if (!b.fine) continue
      turns(34, (a, k) => {
        const e = [Math.cos(a), Math.sin(a)], f = [Math.cos(a + 0.14), Math.sin(a + 0.14)], h = k % 2 ? 1 : -1, p = (q, v, o) => [x + q[0] * v, r + q[1] * v, c + o]
        b.bar(p(f, r * 0.965, h * w * -0.06), p(e, r * 0.94, h * w * 0.49), r * 0.04, r * 0.035, HOSE, [-e[1], e[0], 0])
      })
      b.bolts([x, r, c + s * w * 0.17], [0, 0, s], r * 0.385, 8, r * 0.042)
      b.bolts([x, r, c + s * w * 0.5], [0, 0, s], r * 0.12, 5, r * 0.025, STEEL)
      turns(5, (a) => b.flat([[-0.05, -0.09], [0.05, -0.09], [0.05, 0.09], [-0.05, 0.09]].map(([p, q]) => [x + (Math.cos(a) * (0.385 + p) - Math.sin(a) * q * 0.5) * r, r + (Math.sin(a) * (0.385 + p) + Math.cos(a) * q * 0.5) * r, c + s * w * 0.182]), DARK, 1, [x, r, 0]))
    }
  }))
}

/** A walker: 3.6 metres of steel on two legs that bend backwards. Hip 1.95, knee 1.0, gun 2.7. */
export function walker(detail) {
  if (!detail) return farWalker()
  const b = new Machine(detail, 1, 0.42), f = b.fine
  for (const side of SIDES) {
    const z = side * 0.62, thigh = side < 0 ? 2 : 4, out = (k) => z + side * k, outer = side < 0 ? LEFT : RIGHT, inner = side < 0 ? RIGHT : LEFT, open = [FL, FRONT, FR, RIGHT, LEFT]
    const at = (r) => r.map(([x, y, w]) => [x, y, w + z])
    b.part(thigh, () => {
      b.heart = [0, 1.5, z]
      b.turned([0, 1.95, out(-0.23)], [0, 0, side], [[0, 0], [0, 0.19], [0.05, 0.19], [0.06, 0.25], [0.13, 0.25], [0.14, 0.225], [0.17, 0.225], [0.18, 0.25], [0.25, 0.25], [0.26, 0.225], [0.29, 0.225], [0.3, 0.25], [0.37, 0.25], [0.42, 0.21, STEEL], [0.45, 0.2, STEEL], [0.45, 0.115, STEEL], [0.42, 0.1, DARK], [0.42, 0.05, DARK], [0.49, 0.045, ROD], [0.49, 0, ROD]], 22, GUNMETAL)
      b.bolts([0, 1.95, out(0.22)], [0, 0, side], 0.158, 10, 0.017)
      // Two cheeks with holes to save weight, the bone between them, plates in front and outside.
      for (const s of SIDES) {
        b.slab(-0.12, 1.02, z + s * 0.115, 0.12, 1.84, z + s * 0.15, GUNMETAL, 0.01, ([x, y, w]) => [y < 1.4 ? x * 0.85 : x * 1.25, y, w])
        b.turned([0, 1.0, z + s * 0.115], [0, 0, s], [[0, 0.17], [0.05, 0.17], [0.055, 0.12], [0.07, 0.11], [0.07, 0.05, DARK], [0.095, 0.05, ROD], [0.095, 0, ROD]], 20, STEEL)
        b.bolts([0, 1.0, z + s * 0.165], [0, 0, s], 0.142, 8, 0.011)
      }
      b.turned([0, 1.8, z], DOWN, [[0, 0.1], [0.12, 0.075], [0.7, 0.065], [0.75, 0.08]], 12, GUNMETAL, 0.8)
      const rings = [at(ring(1.8, 0.19, -0.1, 0.17, 0.5)), at(ring(1.52, 0.27, -0.12, 0.2, 0.5)), at(ring(1.13, 0.19, -0.1, 0.17, 0.5))]
      b.shell(rings, GUNMETAL, open, 0.7)
      b.plates(rings, PLATE, [FL, FR], { thick: 0.03, gap: 0.01, studs: 0.014 }); b.plates(rings, STEEL, [FRONT], { thick: 0.04, gap: 0.006, bolts: 0.013 })
      b.plates([rings[0].map((p, i) => between(p, rings[1][i], 0.25)), rings[2]], PLATE, [outer], { thick: 0.045, gap: 0.01, bolts: 0.018 })
      b.plates([rings[0], rings[2]], PLATE, [inner], { thick: 0.02, gap: 0.01, studs: 0.014 })
      for (const s of f ? SIDES : [0]) b.ram([-0.2, 1.66, z + s * 0.058], [-0.235, 0.72, z + s * 0.058], thigh + 1, f ? 0.044 : 0.06, 14)
      if (!f) return
      b.slab(-0.24, 1.62, z - 0.11, -0.1, 1.7, z + 0.11, GUNMETAL, 0.012)
      b.slab(0.02, 1.36, out(0.235), 0.16, 1.44, out(0.275), STEEL, 0.008); b.grille([-0.06, 1.24, out(0.232)], [0.17, 0, 0], [0, 0.09, 0], 4, STEEL, 0.018)
      for (const [k, r, w] of [[0.1, 0.024, 0.16], [-0.09, 0.018, 0.17], [0.04, 0.014, 0.18]]) b.tube([[-0.06, 1.62, out(w)], [-0.2, 1.4, out(w + 0.02)], [-0.3, 1.02, out(w)], [-0.24, 0.78, out(k)], [-0.1, 0.6, out(k)]], r, 7, HOSE, 2, [thigh, thigh, thigh + 1, thigh + 1, thigh + 1])
      b.tube([[0.02, 1.72, out(0.2)], [0.1, 1.76, out(0.3)], [0.05, 1.95, out(0.27)], [0, 2.06, out(0.12)]], 0.02, 7, HOSE, 3)
    })
    b.part(thigh + 1, () => {
      b.heart = [0, 0.6, z]
      b.turned([0, 1.0, z - 0.114], Z, [[0, 0.15], [0.05, 0.15], [0.05, 0.13], [0.178, 0.13], [0.178, 0.15], [0.228, 0.15]], 18, GUNMETAL)
      b.hood(0, 1.0, 0.24, z - 0.145, z + 0.145, -1.2, 0.9, 7, 0.035, PLATE)
      if (f) { b.turned([0.236, 1.0, z], X, [[0, 0.075], [0.03, 0.065], [0.03, 0.04], [0.045, 0.036], [0.045, 0]], 14, STEEL); for (const s of SIDES) for (const a of [-0.7, 0.55]) b.bolt([Math.cos(a) * 0.24, 1 + Math.sin(a) * 0.24, z + s * 0.105], [Math.cos(a), Math.sin(a), 0], 0.015) }
      b.slab(-0.075, 0.14, z - 0.085, 0.07, 0.95, z + 0.085, GUNMETAL, 0.012, ([x, y, w]) => [x * (y < 0.5 ? 0.8 : 1.2) - (y < 0.5 ? 0.03 : 0), y, w])
      const rings = [at(ring(0.86, 0.14, -0.08, 0.13, 0.5)), at(ring(0.64, 0.19, -0.09, 0.155, 0.5)), at(ring(0.27, 0.085, -0.08, 0.1, 0.55))]
      b.shell(rings, GUNMETAL, open, 0.7)
      b.plates(rings, PLATE, [FL, FR], { thick: 0.03, gap: 0.009, studs: 0.013 }); b.plates([rings[0], rings[2]], STEEL, [FRONT], { thick: 0.035, gap: 0.004, lift: 0.02, bolts: 0.013 })
      b.plates(rings, PLATE, [outer], { thick: 0.035, gap: 0.009, bolts: 0.014 }); b.plates([rings[0], rings[2]], PLATE, [inner], { thick: 0.018, gap: 0.009 })
      // A shock absorber with its spring stands behind the shin.
      b.turned([-0.15, 0.84, z], [-0.05, -1, 0], [[0, 0.05], [0.05, 0.05], [0.05, 0.034], [0.3, 0.034], [0.3, 0.02, ROD], [0.62, 0.02, ROD], [0.62, 0.05], [0.67, 0.05], [0.67, 0]], 12, GUNMETAL)
      if (f) {
        b.tube(Array.from({ length: 49 }, (_, i) => [-0.155 - i * 0.0005 + Math.cos(i * 0.785) * 0.056, 0.77 - i * 0.0108, z + Math.sin(i * 0.785) * 0.056]), 0.0115, 5, STEEL, 1)
        b.slab(-0.19, 0.83, z - 0.075, -0.05, 0.89, z + 0.075, STEEL, 0.008)
        for (const s of SIDES) b.tube([[-0.04, 0.6, z + s * 0.13], [-0.09, 0.42, z + s * 0.12], [-0.08, 0.28, z + s * 0.12], [0.03, 0.2, z + s * 0.13]], 0.013, 6, HOSE, 3)
      }
      // Ankle and foot: a block on a heel and two broad toes, all with cleats.
      b.turned([-0.03, 0.17, z - 0.17], Z, [[0, 0], [0, 0.055], [0.035, 0.055], [0.035, 0.095], [0.305, 0.095], [0.305, 0.055], [0.34, 0.055], [0.34, 0]], 16, GUNMETAL)
      for (const s of SIDES) b.slab(-0.13, 0.06, z + s * 0.125, 0.09, 0.25, z + s * 0.165, STEEL, 0.01, ([x, y, w]) => [y > 0.2 ? x * 0.6 - 0.01 : x, y, w])
      b.slab(-0.2, 0.035, z - 0.19, 0.38, 0.19, z + 0.19, PLATE, 0.018, ([x, y, w]) => [x > 0 && y > 0.1 ? 0.16 : x, x > 0 && y > 0.1 ? 0.18 : y, z + (w - z) * (y > 0.1 ? 0.62 : 1)])
      b.slab(-0.42, 0.01, z - 0.12, -0.18, 0.15, z + 0.12, STEEL, 0.016, ([x, y, w]) => [x < -0.3 && y > 0.1 ? -0.34 : x, y, w])
      for (const t of SIDES) {
        const w = z + t * 0.115
        b.slab(0.36, 0.012, w - 0.078, 0.6, 0.12, w + 0.078, STEEL, 0.012, ([x, y, v]) => [x, x > 0.5 && y > 0.1 ? 0.085 : y, v + (x > 0.5 ? t * 0.015 : 0)])
        b.slab(0.6, -0.01, w - 0.055 + t * 0.018, 0.71, 0.08, w + 0.055 + t * 0.018, GUNMETAL, 0.01, ([x, y, v]) => [x > 0.65 && y > 0.02 ? 0.64 : x, y, v])
        if (f) { b.ram([0.13, 0.215, z + t * 0.08], [0.48, 0.115, w], thigh + 1, 0.02, 9); b.slab(0.45, 0.09, w - 0.035, 0.52, 0.13, w + 0.035, GUNMETAL, 0.006); for (const x of [0.4, 0.5]) b.slab(x, -0.025, w - 0.07, x + 0.035, 0.03, w + 0.07, GUNMETAL, 0) }
      }
      if (f) { b.round([0.37, 0.06, z - 0.2], [0.37, 0.06, z + 0.2], 0.032, 10, GUNMETAL); for (const x of [-0.39, -0.29, -0.12, 0.0, 0.12, 0.24]) b.slab(x, -0.025, z - (x < -0.2 ? 0.11 : 0.17), x + 0.04, 0.04, z + (x < -0.2 ? 0.11 : 0.17), GUNMETAL, 0) }
      if (f) b.panel([[0.18, 0.18, z - 0.1], [0.18, 0.18, z + 0.1], [0.36, 0.05, z + 0.17], [0.36, 0.05, z - 0.17]], STEEL, { thick: 0.02, gap: 0.01, bolts: 0.012 })
    })
  }
  b.part(1, () => {
    b.heart = [0, 1.96, 0]
    b.slab(-0.3, 1.8, -0.4, 0.3, 2.1, 0.4, GUNMETAL, 0.03)
    for (const x of SIDES) b.panel([[x * 0.3, 1.83, -0.34], [x * 0.3, 1.83, 0.34], [x * 0.3, 2.07, 0.3], [x * 0.3, 2.07, -0.3]], PLATE, { thick: 0.03, bolts: 0.018 })
    if (f) { hook(b, [0.33, 1.93, 0], X, 0.05); for (const s of SIDES) for (const x of [-0.2, 0.2]) b.tube([[x, 2.02, s * 0.36], [x * 1.4, 2.14, s * 0.4], [x * 1.5, 2.26, s * 0.36], [x * 1.4, 2.34, s * 0.3]], 0.022, 7, HOSE, 3) }
    b.turned([0, 2.06, 0], Y, [[0, 0.3], [0.03, 0.34], [0.08, 0.34], [0.08, 0.4], [0.14, 0.4], [0.14, 0.37], [0.17, 0.37], [0.17, 0.44], [0.26, 0.46]], 30, GUNMETAL)
    if (f) turns(18, (a) => b.bolt([Math.cos(a) * 0.4, 2.17, Math.sin(a) * 0.4], [Math.cos(a), 0, Math.sin(a)], 0.014))
    // The hull: a keel, a belt of thick plates, a roof that slopes on all sides.
    b.heart = [0, 2.7, 0]
    const r = [ring(2.27, 0.76, -0.74, 0.46, 0.5), ring(2.44, 0.98, -0.9, 0.62, 0.5), ring(2.76, 0.84, -0.9, 0.6, 0.5), ring(3.1, 0.42, -0.74, 0.42, 0.55), ring(3.16, 0.34, -0.66, 0.35, 0.55)]
    b.shell(r, GUNMETAL, undefined, 0.75); b.flat(r[0], GUNMETAL, 0.6); b.flat(r[4], PLATE)
    const mid = between1(r[2], r[3], 0.5)
    b.plates([r[0], r[1]], PLATE, [0, 1, 2, 3, 4, 5, 6, 7], { thick: 0.028, gap: 0.012, studs: 0.016 })
    b.plates([r[1], r[2]], PLATE, [FL, FR, BL, BR], { thick: 0.045, gap: 0.01, bolts: 0.019 })
    b.plates([r[1], r[2]], STEEL, [FRONT], { thick: 0.06, gap: 0.02, bolts: 0.02, lift: 0.01 })
    b.plates([r[2], r[3]], PLATE, [FL, FR, BL, BR, REAR], { thick: 0.035, gap: 0.01, bolts: 0.016 })
    const facet = (p, q, i) => [p[i], p[(i + 1) % 8], q[(i + 1) % 8], q[i]]
    for (const i of [FL, FR, BL, BR]) b.weld(facet(r[1], r[2], i), [0.08, 0.5], [0.92, 0.5], 0.045)
    for (const i of [BL, BR, FL, FR]) b.weld(facet(r[2], r[3], i), [0.5, 0.05], [0.5, 0.95], 0.035)
    // Each flank: a door, a vent and a plate, no two sheets alike.
    for (const [i, s] of [[RIGHT, 1], [LEFT, -1]]) {
      const [p, q, u, v] = s > 0 ? [r[1][3], r[1][2], r[2][2], r[2][3]] : [r[1][6], r[1][7], r[2][7], r[2][6]], P = (x, y) => between(between(p, q, x), between(v, u, x), y)
      b.panel([P(0, 0), P(0.42, 0), P(0.42, 1), P(0, 1)], PLATE, { thick: 0.04, gap: 0.01, bolts: 0.018 }); b.panel([P(0.42, 0), P(1, 0), P(1, 0.55), P(0.42, 0.55)], STEEL, { thick: 0.05, gap: 0.01, bolts: 0.016 }); b.panel([P(0.42, 0.55), P(1, 0.55), P(1, 1), P(0.42, 1)], PLATE, { thick: 0.03, gap: 0.01, studs: 0.016 })
      if (f) { b.panel([P(0.06, 0.2), P(0.34, 0.2), P(0.34, 0.8), P(0.06, 0.8)], PLATE, { thick: 0.018, gap: 0, lift: 0.04, bolts: 0.012 }); b.tube([P(0.12, 0.5), P(0.13, 0.5), P(0.26, 0.5), P(0.27, 0.5)].map((c, k) => add(c, Z, s * (k % 3 ? 0.1 : 0.055))), 0.009, 6, STEEL, 2); for (const y of [0.3, 0.7]) b.slab(P(0.34, 0)[0] - 0.02, P(0.34, y)[1] - 0.025, P(0.34, y)[2] + s * 0.045, P(0.34, 0)[0] + 0.04, P(0.34, y)[1] + 0.025, P(0.34, y)[2] + s * 0.07, GUNMETAL, 0.006) }
      b.plates([r[2], r[3]], PLATE, [i], { thick: 0.03, gap: 0.01, bolts: 0.016 })
      if (f) {
        // A rail to hang things on, and cables that run along under it.
        b.tube([[-0.42, 3.06, s * 0.5], [-0.4, 3.1, s * 0.52], [0.08, 3.1, s * 0.52], [0.1, 3.06, s * 0.5]], 0.013, 6, STEEL, 2)
        b.tube([[0.3, 2.42, s * 0.66], [0.1, 2.38, s * 0.68], [-0.3, 2.4, s * 0.67], [-0.6, 2.36, s * 0.6], [-0.78, 2.46, s * 0.46]], 0.02, 7, HOSE, 2); b.tube([[0.34, 2.38, s * 0.64], [0, 2.345, s * 0.655], [-0.3, 2.36, s * 0.64], [-0.62, 2.3, s * 0.56]], 0.013, 6, HOSE, 2)
        for (const x of [0.16, -0.14, -0.4]) b.slab(x - 0.02, 2.33, s * 0.6, x + 0.02, 2.43, s * 0.695, GUNMETAL, 0.005)
        smoke(b, [-0.18, 2.99, s * 0.52], [0.5, 0.75, s * 0.8], X)
      }
    }
    // Where the walker looks from: a slit in the brow and a block of lenses under it.
    b.heart = [0, 2.8, 0]
    b.panel([r[2][0], r[2][1], mid[1], mid[0]], STEEL, { thick: 0.05, gap: 0.01, bolts: 0.018 }); b.panel([mid[0], mid[1], r[3][1], r[3][0]], PLATE, { thick: 0.035, gap: 0.01, bolts: 0.016 })
    b.slab(0.6, 2.93, -0.3, 0.92, 2.99, 0.3, PLATE, 0.014, ([x, y, z]) => [x > 0.7 && y > 2.96 ? 0.87 : x, y, z * (x > 0.7 ? 0.9 : 1)])
    b.slab(0.6, 2.82, -0.25, 0.845, 2.93, 0.25, DARK, 0)
    b.slab(0.84, 2.862, -0.21, 0.853, 2.888, 0.02, EYE, 0); b.eye([0.83, 2.875, 0.105], X, 0.042, LENS, 18, STEEL); b.eye([0.83, 2.875, 0.2], X, 0.024, LENS, 12)
    b.slab(0.62, 2.79, -0.29, 0.9, 2.82, 0.29, GUNMETAL, 0.008)
    if (f) { for (const s of SIDES) { hook(b, [0.93, 2.4, s * 0.22], [1, -0.2, 0], 0.05); b.slab(0.62, 2.79, s * 0.25, 0.89, 2.94, s * 0.285, PLATE, 0.008) } }
    // Roof: a low cupola with periscopes, a lamp, launchers and aerials.
    b.heart = [-0.2, 3.1, 0]
    b.turned([-0.22, 3.14, 0], Y, [[0, 0.27], [0.03, 0.27], [0.03, 0.245], [0.11, 0.235], [0.12, 0.25], [0.15, 0.25], [0.16, 0.23], [0.185, 0.12], [0.185, 0.06, STEEL], [0.21, 0.05, STEEL], [0.21, 0, STEEL]], 24, PLATE)
    if (f) { turns(8, (a) => b.set([-0.22 + Math.cos(a) * 0.235, 3.21, Math.sin(a) * 0.235], Y, [-Math.sin(a), 0, Math.cos(a)], () => { b.slab(-0.01, -0.03, -0.045, 0.045, 0.035, 0.045, GUNMETAL, 0.006); b.slab(0.045, -0.015, -0.034, 0.049, 0.022, 0.034, LENS, 0) })); turns(12, (a) => b.bolt([-0.22 + Math.cos(a) * 0.258, 3.17, Math.sin(a) * 0.258], Y, 0.011)) }
    b.slab(0.1, 3.16, -0.09, 0.24, 3.3, 0.09, GUNMETAL, 0.012); b.eye([0.235, 3.235, 0.0], X, 0.05, LENS, 16); b.eye([0.235, 3.28, 0.062], X, 0.014, EYE, 8)
    lamp(b, [0.22, 3.17, -0.24], 0.05); if (f) b.round([0.2, 3.1, -0.24], [0.23, 3.17, -0.24], 0.014, 6, GUNMETAL)
    aerial(b, [-0.62, 3.14, 0.22], 1.0); aerial(b, [-0.62, 3.14, -0.2], 0.62)
    // Behind: a radiator, two burnt exhausts, a box of tools.
    b.heart = [0, 2.7, 0]
    b.slab(-1.04, 2.46, -0.3, -0.88, 2.8, 0.3, GUNMETAL, 0.02); b.grille([-1.041, 2.49, -0.26], [0, 0, 0.52], [0, 0.28, 0], 8, STEEL, 0.03)
    for (const s of SIDES) {
      b.turned([-0.86, 2.78, s * 0.36], [-0.22, 1, 0], [[0, 0.075], [0.08, 0.075], [0.08, 0.055], [0.44, 0.055], [0.45, 0.068], [0.5, 0.068], [0.5, 0.052], [0.42, 0.03, DARK], [0.42, 0, DARK]], 14, PLATE, 0.85)
      if (f) for (const k of [0.14, 0.2, 0.26, 0.32]) b.turned([-0.86 - 0.215 * k, 2.78 + 0.977 * k, s * 0.36], [-0.22, 1, 0], [[0, 0.055], [0, 0.074], [0.03, 0.074], [0.03, 0.055]], 14, STEEL)
    }
    b.slab(-0.98, 2.84, -0.24, -0.74, 3.04, 0.24, OLIVE, 0.014); if (f) for (const z of [-0.14, 0.14]) b.slab(-0.992, 2.83, z - 0.02, -0.73, 3.052, z + 0.02, GUNMETAL, 0.004)
  })
  b.part(6, () => {
    for (const s of SIDES) {
      const z = s * 0.88
      b.heart = [0.1, 2.7, z]
      b.turned([0, 2.7, s * 0.52], [0, 0, s], [[0, 0.17], [0.1, 0.17], [0.11, 0.13], [0.16, 0.13], [0.16, 0.16], [0.22, 0.16]], 18, GUNMETAL)
      b.slab(-0.4, 2.5, z - 0.155, 0.56, 2.9, z + 0.155, GUNMETAL, 0.025, ([x, y, w]) => [x, y > 2.7 && x > 0 ? 2.83 : y, w])
      // Plates on the pod: outside in three pieces, one on the back, one on top.
      const w = z + s * 0.155, q = (x0, y0, x1, y1, stuff, how) => b.panel([[x0, y0, w], [x1, y0, w], [x1, y1, w], [x0, y1, w]], stuff, how)
      q(-0.39, 2.52, -0.02, 2.88, PLATE, { thick: 0.03, bolts: 0.016 }); q(-0.02, 2.52, 0.55, 2.68, STEEL, { thick: 0.03, bolts: 0.014 }); q(-0.02, 2.68, 0.55, 2.82, PLATE, { thick: 0.022, studs: 0.014 })
      b.panel([[-0.38, 2.9, z - 0.14], [-0.02, 2.885, z - 0.14], [-0.02, 2.885, z + 0.14], [-0.38, 2.9, z + 0.14]], PLATE, { thick: 0.022, bolts: 0.014 }); b.panel([[0.0, 2.88, z - 0.14], [0.54, 2.835, z - 0.14], [0.54, 2.835, z + 0.14], [0.0, 2.88, z + 0.14]], STEEL, { thick: 0.022, bolts: 0.014 })
      b.panel([[-0.4, 2.53, z - 0.13], [-0.4, 2.53, z + 0.13], [-0.4, 2.87, z + 0.13], [-0.4, 2.87, z - 0.13]], PLATE, { thick: 0.03, bolts: 0.016 })
      b.slab(0.55, 2.53, z - 0.125, 0.64, 2.815, z + 0.125, STEEL, 0.016)
      for (const y of [2.61, 2.75]) {
        b.turned([0.62, y, z], X, [[0, 0.075], [0.06, 0.075], [0.07, 0.06], [0.56, 0.056], [0.58, 0.066], [0.62, 0.066], [0.62, 0.036], [0.88, 0.032], [0.88, 0.05, STEEL], [0.92, 0.056, STEEL], [1.05, 0.056, STEEL], [1.07, 0.046, STEEL], [1.07, 0.026, STEEL], [0.98, 0, DARK]], 14, GUNMETAL)
        holes(b, [0.62, y, z], 0.11, 0.53, 0.0592, 5, 8, 0.02)
        if (f) for (const d of SIDES) for (const x of [1.56, 1.61, 1.655]) b.flat([[x - 0.013, y - 0.025, z + d * 0.0575], [x + 0.013, y - 0.025, z + d * 0.0575], [x + 0.013, y + 0.025, z + d * 0.0575], [x - 0.013, y + 0.025, z + d * 0.0575]], DARK, 1, [x, y, z])
      }
      b.slab(1.2, 2.56, z - 0.045, 1.25, 2.8, z + 0.045, STEEL, 0.01)
      // The drum below, with its neck.
      b.turned([-0.24, 2.36, z], X, [[0, 0], [0, 0.12], [0.02, 0.165], [0.07, 0.165], [0.07, 0.155], [0.23, 0.155], [0.23, 0.165], [0.28, 0.165], [0.28, 0.155], [0.44, 0.155], [0.44, 0.165], [0.49, 0.165], [0.51, 0.12], [0.51, 0.05, STEEL], [0.54, 0.05, STEEL], [0.54, 0, STEEL]], 18, OLIVE)
      b.slab(-0.1, 2.44, z - 0.1, 0.16, 2.54, z + 0.1, GUNMETAL, 0.014)
      if (!f) continue
      b.bolts([0.275, 2.36, z], X, 0.095, 6, 0.012); b.bolts([-0.24, 2.36, z], BACK, 0.09, 6, 0.012)
      b.round([0.6, 2.68, z + 0.075], [1.2, 2.68, z + 0.075], 0.018, 8, ROD); b.round([0.6, 2.68, z - 0.075], [1.2, 2.68, z - 0.075], 0.018, 8, ROD)
      b.turned([0.62, 2.68, z + 0.075], X, [[0, 0.03], [0.22, 0.03], [0.22, 0]], 10, STEEL); b.turned([0.62, 2.68, z - 0.075], X, [[0, 0.03], [0.22, 0.03], [0.22, 0]], 10, STEEL)
      // The slot where spent cases leave.
      b.flat([[0.1, 2.55, w + s * 0.033], [0.3, 2.55, w + s * 0.033], [0.3, 2.61, w + s * 0.033], [0.1, 2.61, w + s * 0.033]], DARK); b.slab(0.08, 2.61, w + s * 0.02, 0.32, 2.625, w + s * 0.075, STEEL, 0.004)
      b.slab(-0.32, 2.66, w + s * 0.03, -0.1, 2.68, w + s * 0.045, GUNMETAL, 0.004)
      b.belt([[0.02, 2.88, z - s * 0.06], [0.02, 2.96, z - s * 0.12], [-0.02, 2.99, z - s * 0.2], [-0.06, 2.96, z - s * 0.28], [-0.08, 2.9, z - s * 0.33]], X, 0.17, 0.018, 13)
      if (s > 0) { b.slab(0.18, 2.86, z - 0.06, 0.4, 2.98, z + 0.06, GUNMETAL, 0.012); b.eye([0.39, 2.925, z], X, 0.034, LENS, 14); b.slab(0.14, 2.975, z - 0.07, 0.46, 2.99, z + 0.07, STEEL, 0.004) } else smoke(b, [0.3, 2.86, z], [0.7, 0.7, 0], Z, 2)
      b.tube([[-0.38, 2.6, z - s * 0.08], [-0.5, 2.62, z - s * 0.1], [-0.52, 2.74, z - s * 0.16], [-0.36, 2.78, z - s * 0.22]], 0.022, 7, HOSE, 3)
    }
  })
  return b.geometry()
}

/** Tracks on both sides of the crawler: links as a belt, a toothed wheel in front, road wheels in rubber, arms, rollers. */
function crawlerTracks(b) {
  const f = b.fine, long = 2.95, r = 0.45, steps = f ? 14 : 6
  for (const s of SIDES) {
    const z = s * 1.3, z0 = z - 0.31, z1 = z + 0.31, ringOf = (q) => { const list = []; for (const [cx, from] of [[long - r, -Math.PI / 2], [-long + r, Math.PI / 2]]) for (let i = 0; i <= steps; i++) { const a = from + (i / steps) * Math.PI; list.push([cx + Math.cos(a) * q, r + Math.sin(a) * q, Math.cos(a), Math.sin(a)]) } return list }
    const o = ringOf(r), n = ringOf(r - 0.065)
    o.forEach((p, i) => {
      const q = o[(i + 1) % o.length], u = n[i], v = n[(i + 1) % o.length], d = [p[2], p[3], 0], e = [q[2], q[3], 0]
      b.soft([[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]], [d, e, e, d], BELT)
      b.soft([[u[0], u[1], z0], [v[0], v[1], z0], [v[0], v[1], z1], [u[0], u[1], z1]], [d, e, e, d].map((k) => k.map((c) => -c)), BELT, 0.7)
      for (const [w, g] of [[z0, -1], [z1, 1]]) b.flat([[p[0], p[1], w], [q[0], q[1], w], [v[0], v[1], w], [u[0], u[1], w]], BELT, 1, [0, 0.4, w - g])
    })
    b.box(-2.45, 0.2, z - 0.05, 2.45, 0.72, z + 0.05, DARK)
    row(6, -1.92, 1.92, (x) => {
      b.turned([x, 0.4, z - s * 0.24], [0, 0, s], [[0, 0.2, GUNMETAL], [0, 0.325], [0.17, 0.325], [0.17, 0.22, GUNMETAL], [0.25, 0.22, GUNMETAL], [0.25, 0.325, GUNMETAL], [0.42, 0.325], [0.42, 0.265], [0.4, 0.25, PLATE], [0.36, 0.15, PLATE], [0.42, 0.115, STEEL], [0.46, 0.1, STEEL], [0.46, 0, STEEL]], 18, HOSE)
      b.bolts([x, 0.4, z + s * 0.145], [0, 0, s], 0.195, 6, 0.018); b.bolts([x, 0.4, z + s * 0.22], [0, 0, s], 0.065, 5, 0.01)
      if (f) b.bar([x, 0.4, z - s * 0.28], [x + 0.34, 0.58, z - s * 0.28], 0.05, 0.04, GUNMETAL)
    })
    for (const [x, teeth] of [[2.5, 11], [-2.5, 0]]) {
      b.turned([x, 0.45, z - s * 0.2], [0, 0, s], [[0, 0.33], [0.12, 0.34], [0.12, 0.2], [0.27, 0.2], [0.27, 0.34], [0.39, 0.33], [0.39, 0.27], [0.34, 0.2], [0.38, 0.13, STEEL], [0.44, 0.11, STEEL], [0.44, 0, STEEL]], 20, GUNMETAL)
      b.bolts([x, 0.45, z + s * 0.17], [0, 0, s], 0.235, 9, 0.018)
      if (f && teeth) for (const w of [-0.12, 0.12]) turns(teeth, (a) => b.bar([x + Math.cos(a) * 0.31, 0.45 + Math.sin(a) * 0.31, z + w], [x + Math.cos(a) * 0.4, 0.45 + Math.sin(a) * 0.4, z + w], 0.028, 0.04, STEEL, [-Math.sin(a), Math.cos(a), 0]))
    }
    if (f) for (const x of [-1.5, 0, 1.5]) b.round([x, 0.77, z - 0.24], [x, 0.77, z + 0.24], 0.055, 8, GUNMETAL)
  }
}

/** The robots' tank: low, faceted, no hatches for anybody, two barrels. Turret axis x -0.25, gun 1.86. */
export function crawler(detail) {
  if (!detail) return farCrawler()
  const b = new Machine(detail, 1, 0.6), f = b.fine
  b.part(0, () => {
    crawlerTracks(b)
    b.heart = [0, 1.1, 0]
    b.slab(-2.62, 0.38, -0.97, 2.62, 1.0, 0.97, GUNMETAL, 0.03, ([x, y, z]) => [x > 0 && y < 0.6 ? 1.95 : x, y, z])
    // Hull: nose, sponsons, a sloping glacis, a flat deck.
    const low = (y, x0, x1, w) => [[x1, y, -w], [x1, y, w], [x0, y, w], [x0, y, -w]], r = [low(0.93, -2.86, 2.92, 1.64), low(1.08, -2.9, 2.98, 1.66), low(1.42, -2.6, 0.95, 1.14)]
    b.shell(r, GUNMETAL, [0, 1, 2, 3], 0.9); b.flat(r[2], PLATE); b.flat(r[0], GUNMETAL, 0.6)
    const [nl, nr, br, bl] = r[1], [tl, tr, ur, ul] = r[2]
    b.panel([r[0][0], r[0][1], r[1][1], r[1][0]], PLATE, { thick: 0.04, gap: 0.01, bolts: 0.02 }); b.panel([r[0][2], r[0][3], r[1][3], r[1][2]], PLATE, { thick: 0.03, gap: 0.01 })
    b.panel([br, bl, ul, ur], PLATE, { thick: 0.028, gap: 0.012, bolts: 0.02 }); b.weld([br, bl, ul, ur], [0.12, 0.05], [0.12, 0.95], 0.028); b.weld([br, bl, ul, ur], [0.88, 0.05], [0.88, 0.95], 0.028)
    // The glacis: a base plate, blocks of extra armour on it, a strip of glass let in between.
    const G = (u, v) => between(between(nl, nr, u), between(tl, tr, u), v)
    b.panel([G(0, 0), G(1, 0), G(1, 1), G(0, 1)], PLATE, { thick: 0.03, gap: 0.015 })
    for (const u of [0.13, 0.87]) b.weld([nl, nr, tr, tl], [u, 0.03], [u, 0.97], 0.03)
    b.weld([tl, tr, ur, ul], [0.03, 0.64], [0.97, 0.64])
    const go = (u0, v0, u1, v1, nu, nv, t) => { const o = add(G(u0, v0), unit([0.33, 1, 0]), 0.028), u = sub(add(G(u1, v0), unit([0.33, 1, 0]), 0.028), o), v = sub(add(G((u0 + u1) / 2, v1), unit([0.33, 1, 0]), 0.028), add(G((u0 + u1) / 2, v0), unit([0.33, 1, 0]), 0.028)); blocks(b, o, [0, 0, u[2]], [v[0], v[1], 0], nu, nv, t) }
    go(0.17, 0.3, 0.83, 0.97, 5, f ? 4 : 2, 0.095)
    b.slab(2.2, 1.15, -0.5, 2.5, 1.27, 0.5, DARK, 0); b.slab(2.12, 1.265, -0.56, 2.6, 1.3, 0.56, PLATE, 0.01, ([x, y, z]) => [x, y + (x > 2.5 ? -0.02 : 0.03), z])
    for (const z of [-0.53, 0.53]) b.slab(2.12, 1.14, z - 0.025, 2.56, 1.28, z + 0.025, PLATE, 0.008)
    b.slab(2.495, 1.215, -0.42, 2.507, 1.24, -0.04, EYE, 0); b.eye([2.49, 1.235, 0.12], X, 0.034, LENS, 16, STEEL); b.eye([2.49, 1.23, 0.26], X, 0.024, LENS, 14); b.eye([2.49, 1.23, 0.37], X, 0.024, LENS, 14)
    for (const s of SIDES) {
      // The slope over the tracks, in three sheets, and hanging skirts, each bolted by its upper edge, battered below.
      const a = s > 0 ? [nr, br, ur, tr] : [nl, bl, ul, tl], P = (u, v) => between(between(a[0], a[1], u), between(a[3], a[2], u), v)
      for (const [u0, u1, stuff] of [[0, 0.3, STEEL], [0.3, 0.64, PLATE], [0.64, 1, PLATE]]) b.panel([P(u0, 0), P(u1, 0), P(u1, 1), P(u0, 1)], stuff, { thick: 0.028, gap: 0.01, bolts: 0.018 })
      for (const u of [0.15, 0.82]) b.weld([P(0, 0), P(1, 0), P(1, 1), P(0, 1)], [u, 0.04], [u, 0.96], 0.028)
      row(f ? 6 : 5, f ? -2.36 : -2.26, f ? 2.4 : 2.3, (x, i) => {
        const w = f ? 0.465 : 0.53, k = [0.03, 0, 0.05, 0.015, 0, 0.06][i]
        b.slab(x - w, 0.44 + k * 0.7, s * 1.645, x + w, 0.99, s * 1.7, i % 3 === 1 ? STEEL : PLATE, 0.014, ([p, y, z]) => [p, y, z + (y < 0.7 ? s * (0.03 + k) : 0)])
        for (const e of [-0.32, 0, 0.32]) b.bolt([x + e, 0.9, s * 1.703], [0, 0, s], 0.022)
        if (f) { b.slab(x - 0.09, 0.97, s * 1.63, x + 0.09, 1.03, s * 1.725, GUNMETAL, 0.008); b.panel([[x - w * 0.8, 0.56, s * (1.722 + k * 0.6)], [x + w * 0.8, 0.56, s * (1.722 + k * 0.6)], [x + w * 0.8, 0.8, s * 1.703], [x - w * 0.8, 0.8, s * 1.703]], PLATE, { thick: 0.02, gap: 0.01, bolts: 0.013 }) }
      })
      b.slab(2.46, 1.12, s * 1.1, 2.62, 1.36, s * 1.3, GUNMETAL, 0.012); lamp(b, [2.6, 1.265, s * 1.2], 0.062)
      if (!f) continue
      hook(b, [2.97, 1.0, s * 0.62], X, 0.075); hook(b, [-2.9, 0.98, s * 0.62], BACK, 0.075)
      // A towing cable along one side, tools along the other, stowage behind.
      if (s < 0) { b.tube([[1.5, 1.33, -1.42], [1.1, 1.375, -1.38], [0.2, 1.36, -1.4], [-0.9, 1.375, -1.38], [-1.9, 1.35, -1.4], [-2.2, 1.27, -1.5]], 0.024, 7, HOSE, 4); for (const x of [1.0, 0.0, -1.0, -1.9]) b.slab(x - 0.03, 1.28, -1.46, x + 0.03, 1.41, -1.33, GUNMETAL, 0.006); b.turned([1.6, 1.325, -1.43], [-0.6, 0.1, 0], [[0, 0], [0, 0.05], [0.04, 0.05], [0.12, 0.03], [0.12, 0]], 8, STEEL) }
      else { b.round([0.7, 1.37, 1.4], [-0.6, 1.37, 1.4], 0.02, 7, STEEL); b.slab(-0.85, 1.34, 1.28, -0.58, 1.365, 1.5, STEEL, 0.006); for (const x of [0.5, -0.4]) b.slab(x - 0.03, 1.3, 1.34, x + 0.03, 1.41, 1.46, GUNMETAL, 0.006); b.slab(-2.2, 1.24, 1.3, -1.2, 1.44, 1.56, OLIVE, 0.016); for (const x of [-1.95, -1.45]) b.slab(x - 0.025, 1.22, 1.29, x + 0.025, 1.455, 1.575, GUNMETAL, 0.005) }
      b.tube([[2.55, 1.2, s * 1.12], [2.35, 1.24, s * 1.05], [1.9, 1.36, s * 1.03], [1.2, 1.46, s * 1.0]], 0.015, 6, HOSE, 3)
    }
    // Engine deck: sheets with vents, a filler cap, and the exhausts behind.
    b.heart = [-1.5, 1.2, 0]
    b.panel([[-2.58, 1.42, -1.1], [-1.4, 1.42, -1.1], [-1.4, 1.42, 1.1], [-2.58, 1.42, 1.1]], PLATE, { thick: 0.02, gap: 0.01, bolts: 0.02 })
    for (const z of [-0.98, -0.32, 0.34]) b.grille([-2.46, 1.441, z], [0, 0, 0.62], [0.72, 0, 0], 9, STEEL, 0.035)
    if (f) { for (const z of [-0.6, 0.6]) b.turned([-1.52, 1.43, z], Y, [[0, 0.09], [0.04, 0.09], [0.05, 0.07], [0.05, 0.03, STEEL], [0.07, 0.03, STEEL], [0.07, 0, STEEL]], 12, GUNMETAL); b.grille([-2.905, 0.99, -0.34], [0, 0, 0.68], [0, 0.07, 0], 2, STEEL, 0.03) }
    b.heart = [0, 0.9, 0]
    for (const s of SIDES) {
      b.turned([-2.7, 1.22, s * 0.86], BACK, [[0, 0.15], [0.12, 0.15], [0.12, 0.12], [0.36, 0.12], [0.37, 0.14], [0.42, 0.14], [0.42, 0.115], [0.3, 0.09, DARK], [0.3, 0, DARK]], 16, PLATE, 0.85)
      if (f) row(4, 0.16, 0.3, (k) => b.turned([-2.7 - k, 1.22, s * 0.86], BACK, [[0, 0.12], [0, 0.148], [0.025, 0.148], [0.025, 0.12]], 16, STEEL))
      b.slab(-3.0, 0.55, s * 1.02, -2.9, 1.0, s * 1.6, HOSE, 0.01)
    }
    b.slab(-3.06, 1.02, -0.58, -2.8, 1.36, 0.58, OLIVE, 0.02); if (f) for (const z of [-0.35, 0.35]) b.slab(-3.075, 1.0, z - 0.03, -2.78, 1.375, z + 0.03, GUNMETAL, 0.006)
  })
  b.part(1, () => {
    b.heart = [-0.25, 1.8, 0]
    b.turned([-0.25, 1.4, 0], Y, [[0, 1.0], [0.05, 1.0], [0.05, 0.94], [0.12, 0.94]], 40, GUNMETAL)
    if (f) turns(24, (a) => b.bolt([-0.25 + Math.cos(a) * 0.97, 1.45, Math.sin(a) * 0.97], Y, 0.018))
    const R = (y, x0, x1, xm, w, k) => [[x1, y, -w * k], [x1, y, w * k], [xm, y, w], [x0 * 0.72, y, w], [x0, y, w * 0.62], [x0, y, -w * 0.62], [x0 * 0.72, y, -w], [xm, y, -w]]
    const r = [R(1.5, -1.5, 1.06, 0.2, 0.86, 0.5), R(1.66, -1.66, 1.18, 0.15, 1.0, 0.5), R(1.8, -1.62, 1.02, 0.1, 0.96, 0.5), R(2.16, -1.2, 0.16, -0.2, 0.56, 0.62)]
    b.shell(r, GUNMETAL, undefined, 0.8); b.flat(r[3], PLATE); b.flat(r[0], GUNMETAL, 0.6)
    b.plates([r[0], r[1]], PLATE, [1, 2, 3, 4, 5, 6, 7], { thick: 0.03, gap: 0.012 }); b.plates([r[1], r[2]], PLATE, [2, 3, 4, 5, 6], { thick: 0.045, gap: 0.01, studs: 0.018 })
    b.plates([r[2], r[3]], PLATE, [2, 3, 4, 5, 6], { thick: 0.035, gap: 0.01, bolts: 0.018 })
    // Thick wedges stand off from both cheeks.
    b.plates([r[1], r[3]], STEEL, [1, 7], { thick: 0.075, gap: 0.03, bolts: 0.022, lift: 0.02 }); b.plates([r[2], r[3]], PLATE, [0], { thick: 0.04, gap: 0.015, bolts: 0.018 })
    for (const i of [1, 7]) b.weld([r[1][i], r[1][(i + 1) % 8], r[3][(i + 1) % 8], r[3][i]], [0.06, 0.4], [0.94, 0.4], 0.095)
    for (const i of [2, 4, 6]) b.weld([r[2][i], r[2][i + 1], r[3][i + 1], r[3][i]], [0.42, 0.05], [0.42, 0.95], 0.035)
    b.panel([[-1.12, 2.16, -0.5], [-0.2, 2.16, -0.5], [-0.2, 2.16, 0.5], [-1.12, 2.16, 0.5]], PLATE, { thick: 0.02, gap: 0.01, bolts: 0.016 })
    // Roof: a turning sight, periscopes, a hatch for the fitters, aerials.
    b.turned([-0.55, 2.17, 0.12], Y, [[0, 0.24], [0.05, 0.24], [0.05, 0.19], [0.1, 0.19], [0.1, 0]], 22, GUNMETAL)
    b.slab(-0.72, 2.27, -0.04, -0.36, 2.48, 0.28, PLATE, 0.025, ([x, y, z]) => [x > -0.5 && y > 2.4 ? -0.4 : x, y, z]); b.eye([-0.37, 2.37, 0.18], X, 0.06, LENS, 18); b.eye([-0.37, 2.36, 0.04], X, 0.038, LENS, 14); b.slab(-0.365, 2.43, 0.0, -0.352, 2.445, 0.24, EYE, 0)
    b.turned([-0.82, 2.17, -0.27], Y, [[0, 0.19], [0.03, 0.19], [0.04, 0.17], [0.055, 0.16], [0.055, 0]], 20, STEEL)
    aerial(b, [-1.22, 2.1, 0.4], 1.25); aerial(b, [-1.22, 2.1, -0.42], 0.85)
    for (const s of SIDES) {
      // Rockets in armoured boxes at both sides.
      b.slab(-1.3, 1.66, s * 0.98, -0.42, 1.96, s * 1.36, PLATE, 0.022, ([x, y, z]) => [x, y, Math.abs(z) > 1.2 && y > 1.8 ? s * 1.3 : z])
      row(3, 1.07, 1.27, (z) => { for (const y of [1.745, 1.86]) b.turned([-0.425, y, s * z], X, [[0, 0.05], [0.03, 0.05], [0.03, 0.038], [-0.05, 0.036, DARK], [-0.03, 0.02, OLIVE], [0.0, 0, OLIVE]], f ? 11 : 8, STEEL) })
      b.heart = [-0.85, 1.8, s * 1.17]; b.panel([[-1.26, 1.69, s * 1.36], [-0.46, 1.69, s * 1.36], [-0.46, 1.8, s * 1.345], [-1.26, 1.8, s * 1.345]], STEEL, { thick: 0.02, bolts: 0.013 }); b.panel([[-1.3, 1.7, s * 1.02], [-1.3, 1.7, s * 1.32], [-1.3, 1.92, s * 1.28], [-1.3, 1.92, s * 1.02]], PLATE, { thick: 0.02, bolts: 0.014 }); b.heart = [-0.25, 1.8, 0]
      if (!f) continue
      b.slab(-1.0, 1.7, s * 0.86, -0.7, 1.86, s * 1.0, GUNMETAL, 0.01)
      smoke(b, [0.05, 1.98, s * 0.78], [0.62, 0.62, s * 0.55], [0.6, 0, -s * 0.5], 3)
      for (const x of [-0.05, -1.05]) b.tube([[x, 2.15, s * 0.5], [x, 2.24, s * 0.52], [x - 0.1, 2.24, s * 0.52], [x - 0.1, 2.15, s * 0.5]], 0.014, 6, STEEL, 2)
      b.set([-0.18, 2.2, s * 0.3], Y, Z, () => { b.slab(-0.05, 0, -0.07, 0.07, 0.07, 0.07, GUNMETAL, 0.008); b.slab(0.07, 0.015, -0.055, 0.074, 0.055, 0.055, LENS, 0) })
      b.tube([[-0.42, 2.0, s * 0.8], [-0.7, 2.06, s * 0.74], [-1.1, 2.04, s * 0.7], [-1.35, 1.92, s * 0.78]], 0.017, 6, HOSE, 3)
    }
    if (f) {
      b.set([-0.82, 2.225, -0.27], Y, Z, () => { b.tube([[-0.06, 0, -0.05], [-0.06, 0.05, -0.04], [-0.06, 0.05, 0.04], [-0.06, 0, 0.05]], 0.011, 6, STEEL, 2); b.slab(0.12, -0.03, -0.06, 0.21, 0.02, 0.06, GUNMETAL, 0.006) }); b.bolts([-0.82, 2.205, -0.27], Y, 0.175, 10, 0.012)
      // A basket of rails behind with boxes in it.
      for (const y of [1.66, 1.8, 1.94]) b.tube([[-1.5, y, -0.72], [-1.88, y, -0.7], [-1.9, y, -0.6], [-1.9, y, 0.6], [-1.88, y, 0.7], [-1.5, y, 0.72]], 0.014, 6, STEEL, 2)
      for (const [x, z] of [[-1.9, -0.6], [-1.9, 0], [-1.9, 0.6], [-1.7, 0.71], [-1.7, -0.71]]) b.round([x, 1.64, z], [x, 1.96, z], 0.013, 6, STEEL)
      b.slab(-1.86, 1.67, -0.56, -1.62, 1.92, -0.1, OLIVE, 0.014); b.slab(-1.84, 1.67, 0.0, -1.62, 1.86, 0.5, GUNMETAL, 0.014); b.round([-1.74, 1.93, -0.5], [-1.74, 1.93, 0.45], 0.06, 9, HOSE)
    }
  })
  b.part(6, () => {
    b.heart = [0.8, 1.86, 0]
    b.slab(0.5, 1.64, -0.45, 1.16, 2.06, 0.45, GUNMETAL, 0.03, ([x, y, z]) => [x > 1 && y > 1.8 ? 0.96 : x, x > 1 && y > 1.8 ? 2.0 : y, z])
    b.panel([[1.16, 1.67, -0.42], [1.16, 1.67, 0.42], [0.97, 1.98, 0.42], [0.97, 1.98, -0.42]], PLATE, { thick: 0.05, gap: 0.01, bolts: 0.022 }); b.panel([[0.95, 2.02, -0.42], [0.95, 2.02, 0.42], [0.55, 2.06, 0.42], [0.55, 2.06, -0.42]], PLATE, { thick: 0.03, gap: 0.01, bolts: 0.018 })
    for (const s of SIDES) {
      const z = s * 0.22
      b.turned([1.06, 1.86, z], X, [[0, 0.15], [0.12, 0.15], [0.14, 0.125], [0.2, 0.125], [0.2, 0.095], [0.86, 0.09], [0.86, 0.1, STEEL], [0.9, 0.1, STEEL], [0.9, 0.088], [1.3, 0.082], [1.3, 0.11, STEEL], [1.34, 0.118, STEEL], [1.66, 0.118, STEEL], [1.7, 0.11, STEEL], [1.7, 0.07], [2.6, 0.06], [2.6, 0.085, STEEL], [2.64, 0.095, STEEL], [3.0, 0.095, STEEL], [3.04, 0.085, STEEL], [3.04, 0.05, STEEL], [2.86, 0, DARK]], 20, GUNMETAL)
      if (!f) continue
      holes(b, [1.06, 1.86, z], 0.28, 0.8, 0.0945, 6, 10, 0.026)
      for (const d of SIDES) for (const x of [3.74, 3.84, 3.94, 4.03]) b.flat([[x - 0.026, 1.81, z + d * 0.0965], [x + 0.026, 1.81, z + d * 0.0965], [x + 0.026, 1.91, z + d * 0.0965], [x - 0.026, 1.91, z + d * 0.0965]], DARK, 1, [x, 1.86, z])
      b.turned([1.1, 1.71, s * 0.36], X, [[0, 0.05], [0.42, 0.05], [0.42, 0.028, ROD], [0.62, 0.028, ROD], [0.62, 0]], 12, STEEL)
      b.bar([1.7, 1.71, s * 0.36], [1.7, 1.84, s * 0.26], 0.03, 0.025, GUNMETAL)
    }
    b.slab(2.42, 1.81, -0.31, 2.5, 1.91, 0.31, STEEL, 0.012)
    if (f) { b.turned([1.1, 1.9, 0], X, [[0, 0.045], [0.1, 0.045], [0.1, 0.034], [0.5, 0.032], [0.5, 0.018], [0.66, 0.018], [0.66, 0]], 10, GUNMETAL); b.slab(0.62, 2.07, -0.12, 0.9, 2.2, 0.12, GUNMETAL, 0.014); b.eye([0.89, 2.14, 0.04], X, 0.04, LENS, 14); b.tube([[0.6, 2.0, 0.4], [0.9, 2.06, 0.36], [1.05, 1.98, 0.34], [1.2, 1.94, 0.3]], 0.016, 6, HOSE, 3) }
  })
  return b.geometry()
}

/** The robots' scout: six wheels under a wedge of plate, two barrels, nobody inside. Gun axis x -0.2, height 1.36. */
export function scout(detail) {
  if (!detail) return farScout()
  const b = new Machine(detail, 1, 0.4), f = b.fine, xs = [1.2, 0.0, -1.2]
  wheelSet(b, xs, 0.42, 0.78, 0.26)
  b.part(0, () => {
    b.heart = [0, 0.8, 0]
    b.slab(-1.66, 0.44, -0.52, 1.7, 0.78, 0.52, GUNMETAL, 0.02, ([x, y, z]) => [x > 0 && y < 0.6 ? 1.45 : x, y, z])
    // Arms and springs that carry the wheels.
    for (const x of xs) for (const s of SIDES) {
      b.round([x, 0.42, s * 0.5], [x, 0.42, s * 0.7], 0.06, 10, GUNMETAL)
      if (!f) continue
      for (const d of [-0.13, 0.13]) b.bar([x + d * 1.4, 0.52, s * 0.48], [x + d * 0.4, 0.38, s * 0.68], 0.025, 0.02, STEEL)
      b.turned([x, 0.44, s * 0.6], [0, 1, -s * 0.35], [[0, 0.03], [0.05, 0.03], [0.05, 0.022, ROD], [0.17, 0.022, ROD], [0.17, 0.045], [0.34, 0.045], [0.34, 0]], 10, GUNMETAL)
    }
    const low = (y, x0, x1, w) => [[x1, y, -w], [x1, y, w], [x0, y, w], [x0, y, -w]], r = [low(0.76, -1.8, 1.92, 0.94), low(0.86, -1.86, 2.02, 0.98), low(1.12, -1.6, 0.75, 0.6)]
    b.shell(r, GUNMETAL, [0, 1, 2, 3], 0.9); b.flat(r[2], PLATE); b.flat(r[0], GUNMETAL, 0.6)
    const [nl, nr, br, bl] = r[1], [tl, tr, ur, ul] = r[2], G = (u, v) => between(between(nl, nr, u), between(tl, tr, u), v)
    b.panel([r[0][0], r[0][1], nr, nl], STEEL, { thick: 0.025, gap: 0.008, bolts: 0.014 }); b.panel([r[0][2], r[0][3], bl, br], PLATE, { thick: 0.02, gap: 0.008 }); b.panel([br, bl, ul, ur], PLATE, { thick: 0.02, gap: 0.008, bolts: 0.014 })
    for (const [u0, u1, v0, v1, stuff] of [[0, 0.24, 0, 1, PLATE], [0.76, 1, 0, 1, PLATE], [0.24, 0.76, 0.26, 0.62, STEEL], [0.24, 0.76, 0.62, 1, PLATE], [0.24, 0.76, 0, 0.26, PLATE]]) b.panel([G(u0, v0), G(u1, v0), G(u1, v1), G(u0, v1)], stuff, { thick: 0.026, gap: 0.007, bolts: 0.013 })
    b.weld([nl, nr, tr, tl], [0.02, 0.5], [0.23, 0.5], 0.026, 0.009); b.weld([nl, nr, tr, tl], [0.77, 0.5], [0.98, 0.5], 0.026, 0.009)
    // Eyes low in the nose, under a hood.
    b.slab(1.72, 0.94, -0.42, 1.93, 0.985, 0.42, PLATE, 0.01, ([x, y, z]) => [x, y + (x > 1.8 ? -0.03 : 0.02), z * (x > 1.8 ? 0.94 : 1)]); b.slab(1.6, 0.86, -0.38, 1.87, 0.94, 0.38, DARK, 0)
    b.slab(1.868, 0.885, -0.32, 1.88, 0.905, 0.02, EYE, 0); b.eye([1.86, 0.9, 0.14], X, 0.034, LENS, 16, STEEL); b.eye([1.86, 0.9, 0.27], X, 0.022, LENS, 12)
    for (const s of SIDES) {
      const a = s > 0 ? [nr, br, ur, tr] : [nl, bl, ul, tl], P = (u, v) => between(between(a[0], a[1], u), between(a[3], a[2], u), v)
      for (const [u0, u1, stuff] of [[0, 0.32, PLATE], [0.32, 0.66, STEEL], [0.66, 1, PLATE]]) b.panel([P(u0, 0), P(u1, 0), P(u1, 1), P(u0, 1)], stuff, { thick: 0.024, gap: 0.007, bolts: 0.014 })
      for (const u of [0.16, 0.84]) b.weld([P(0, 0), P(1, 0), P(1, 1), P(0, 1)], [u, 0.05], [u, 0.95], 0.024, 0.009)
      // Guards over the wheels.
      for (const x of xs) for (const [a0, a1] of [[0.12, 0.86], [2.28, 3.02]]) b.hood(x, 0.42, 0.5, s * 0.66, s * 0.95, a0, a1, 3, 0.018, x ? PLATE : STEEL)
      lamp(b, [1.86, 0.98, s * 0.76], 0.05); b.slab(1.74, 0.88, s * 0.68, 1.88, 1.0, s * 0.84, GUNMETAL, 0.008)
      b.turned([-1.72, 0.95, s * 0.34], [-1, 0.18, 0], [[0, 0.075], [0.06, 0.075], [0.06, 0.055], [0.22, 0.055], [0.23, 0.066], [0.27, 0.066], [0.27, 0.05], [0.2, 0, DARK]], 14, PLATE, 0.85)
      if (!f) continue
      for (const k of [0.09, 0.13, 0.17]) b.turned([-1.72 - k * 0.98, 0.95 + k * 0.177, s * 0.34], [-1, 0.18, 0], [[0, 0.055], [0, 0.072], [0.018, 0.072], [0.018, 0.055]], 14, STEEL)
      hook(b, [1.98, 0.8, s * 0.5], X, 0.045); hook(b, [-1.86, 0.8, s * 0.6], BACK, 0.045)
      b.tube([[1.8, 0.92, s * 0.68], [1.5, 0.98, s * 0.64], [1.0, 1.08, s * 0.62], [0.6, 1.15, s * 0.5]], 0.012, 6, HOSE, 3)
      if (s > 0) { b.slab(-1.3, 1.0, 0.66, -0.7, 1.14, 0.88, OLIVE, 0.012); for (const x of [-1.15, -0.85]) b.slab(x - 0.02, 0.98, 0.65, x + 0.02, 1.15, 0.892, GUNMETAL, 0.004) }
      else { b.round([0.5, 1.09, -0.76], [-0.7, 1.09, -0.76], 0.015, 7, STEEL); b.slab(-0.92, 1.07, -0.86, -0.68, 1.09, -0.67, STEEL, 0.005); for (const x of [0.3, -0.5]) b.slab(x - 0.02, 1.0, -0.8, x + 0.02, 1.12, -0.72, GUNMETAL, 0.005); b.tube([[0.75, 1.02, -0.8], [0.3, 1.03, -0.86], [-0.5, 1.03, -0.85], [-1.2, 1.02, -0.8], [-1.4, 0.97, -0.84]], 0.016, 6, HOSE, 3) }
      // Bars that keep wire off the nose.
      b.tube([[1.98, 0.84, s * 0.3], [2.1, 0.9, s * 0.3], [2.06, 1.04, s * 0.3], [1.7, 1.06, s * 0.3]], 0.016, 7, STEEL, 3)
    }
    if (f) { b.round([2.08, 0.98, -0.42], [2.08, 0.98, 0.42], 0.015, 7, STEEL); b.turned([1.98, 0.62, -0.14], Z, [[0, 0.07], [0.02, 0.07], [0.02, 0.045, HOSE], [0.26, 0.045, HOSE], [0.26, 0.07], [0.28, 0.07], [0.28, 0]], 14, STEEL); b.slab(1.68, 0.53, -0.2, 1.98, 0.6, 0.2, GUNMETAL, 0.01) }
    // Engine deck.
    b.heart = [-1.1, 0.8, 0]
    b.panel([[-1.58, 1.12, -0.56], [-0.7, 1.12, -0.56], [-0.7, 1.12, 0.56], [-1.58, 1.12, 0.56]], PLATE, { thick: 0.018, gap: 0.006, bolts: 0.013 })
    for (const z of [-0.5, 0.04]) b.grille([-1.5, 1.139, z], [0, 0, 0.46], [0.5, 0, 0], 8, STEEL, 0.024)
    b.heart = [0, 0.8, 0]; if (f) b.grille([-1.862, 0.79, -0.24], [0, 0, 0.48], [0.004, 0.06, 0], 2, STEEL, 0.02)
    aerial(b, [-1.45, 1.13, -0.44], 1.35)
  })
  b.part(1, () => {
    b.heart = [-0.2, 1.36, 0]
    b.turned([-0.2, 1.1, 0], Y, [[0, 0.42], [0.04, 0.42], [0.04, 0.38], [0.11, 0.38]], 28, GUNMETAL)
    if (f) turns(14, (a) => b.bolt([-0.2 + Math.cos(a) * 0.4, 1.14, Math.sin(a) * 0.4], Y, 0.011))
    const r = [ring(1.19, 0.5, -0.46, 0.34, 0.55, 0.7, -0.2), ring(1.3, 0.56, -0.5, 0.39, 0.55, 0.7, -0.2), ring(1.54, 0.24, -0.42, 0.26, 0.6, 0.7, -0.2)]
    b.shell(r, GUNMETAL, undefined, 0.8); b.flat(r[2], PLATE); b.flat(r[0], GUNMETAL, 0.6)
    b.plates([r[0], r[1]], PLATE, [1, 2, 3, 4, 5, 6, 7], { thick: 0.02, gap: 0.006 }); b.plates([r[1], r[2]], PLATE, [2, 3, 4, 5, 6], { thick: 0.024, gap: 0.006, bolts: 0.012 }); b.plates([r[1], r[2]], STEEL, [1, 7], { thick: 0.036, gap: 0.008, bolts: 0.013 })
    b.turned([-0.45, 1.54, 0], Y, [[0, 0.12], [0.03, 0.12], [0.03, 0.09], [0.06, 0.09], [0.06, 0]], 16, GUNMETAL)
    b.slab(-0.56, 1.6, -0.1, -0.35, 1.73, 0.1, PLATE, 0.012); b.eye([-0.355, 1.67, 0.035], X, 0.034, LENS, 16); b.eye([-0.355, 1.66, -0.05], X, 0.018, LENS, 10); b.slab(-0.352, 1.705, -0.07, -0.345, 1.714, 0.07, EYE, 0)
    if (!f) return
    for (const s of SIDES) { smoke(b, [-0.32, 1.5, s * 0.33], [0.6, 0.55, s * 0.6], X, 2); b.tube([[-0.1, 1.54, s * 0.2], [-0.1, 1.585, s * 0.2], [-0.24, 1.585, s * 0.2], [-0.24, 1.54, s * 0.2]], 0.009, 6, STEEL, 2) }
    b.slab(-0.94, 1.24, -0.24, -0.7, 1.46, 0.24, OLIVE, 0.014); for (const z of [-0.12, 0.12]) b.slab(-0.952, 1.23, z - 0.018, -0.69, 1.47, z + 0.018, GUNMETAL, 0.004)
    b.tube([[-0.42, 1.6, 0.1], [-0.5, 1.6, 0.2], [-0.62, 1.52, 0.2], [-0.7, 1.4, 0.16]], 0.012, 6, HOSE, 3)
  })
  b.part(6, () => {
    b.heart = [0.2, 1.36, 0]
    b.slab(0.02, 1.26, -0.22, 0.36, 1.46, 0.22, GUNMETAL, 0.018, ([x, y, z]) => [x > 0.2 && y > 1.4 ? 0.28 : x, y, z]); b.panel([[0.36, 1.27, -0.2], [0.36, 1.27, 0.2], [0.29, 1.45, 0.2], [0.29, 1.45, -0.2]], PLATE, { thick: 0.025, gap: 0.006, bolts: 0.013 })
    for (const s of SIDES) {
      const z = s * 0.14
      b.turned([0.32, 1.36, z], X, [[0, 0.065], [0.06, 0.065], [0.07, 0.05], [0.44, 0.047], [0.44, 0.055], [0.47, 0.055], [0.47, 0.026], [0.68, 0.023], [0.68, 0.036, STEEL], [0.78, 0.04, STEEL], [0.78, 0.022, STEEL], [0.7, 0, DARK]], 15, GUNMETAL)
      holes(b, [0.32, 1.36, z], 0.1, 0.42, 0.0495, 5, 7, 0.016)
      if (!f) continue
      b.belt([[0.22, 1.33, s * 0.42], [0.22, 1.42, s * 0.42], [0.21, 1.455, s * 0.36], [0.2, 1.46, s * 0.28], [0.18, 1.43, s * 0.2]], X, 0.12, 0.014, 11)
      b.slab(0.12, 1.17, s * 0.35, 0.34, 1.34, s * 0.48, OLIVE, 0.01); b.slab(0.11, 1.33, s * 0.345, 0.35, 1.35, s * 0.4, STEEL, 0.004)
    }
    if (f) { b.slab(0.74, 1.34, -0.19, 0.77, 1.38, 0.19, STEEL, 0.006); b.slab(0.12, 1.46, -0.05, 0.3, 1.53, 0.05, GUNMETAL, 0.008); b.eye([0.295, 1.495, 0], X, 0.022, LENS, 12) }
  })
  return b.geometry()
}

/** The robots' truck: a flat bed with steel containers behind a blind, armoured nose. */
export function hauler(detail) {
  if (!detail) return farHauler()
  const b = new Machine(detail, 1, 0.5), f = b.fine, xs = [2.05, -1.0, -2.3]
  wheelSet(b, xs, 0.58, 0.95, 0.34)
  b.part(0, () => {
    b.heart = [0, 0.8, 0]
    // The frame: two rails with cross pieces, axles, springs, a drive shaft, tanks between the wheels.
    for (const s of SIDES) b.slab(-3.12, 0.7, s * 0.34, 2.7, 0.94, s * 0.5, GUNMETAL, 0.015)
    for (const x of f ? [-3.0, -1.65, -0.2, 1.1, 2.6] : [-3.0, 2.6]) b.slab(x - 0.06, 0.72, -0.4, x + 0.06, 0.9, 0.4, GUNMETAL, 0)
    for (const x of xs) {
      b.turned([x, 0.58, -0.8], Z, [[0, 0.07], [0.5, 0.07], [0.62, 0.17], [0.7, 0.2], [0.9, 0.2], [0.98, 0.17], [1.1, 0.07], [1.6, 0.07]], 14, GUNMETAL)
      if (f) for (const s of SIDES) for (let k = 0; k < 4; k++) b.bar([x - 0.42 + k * 0.08, 0.66 + k * 0.03, s * 0.6], [x + 0.42 - k * 0.08, 0.66 + k * 0.03, s * 0.6], 0.045, 0.012, STEEL, Z)
    }
    if (f) b.round([1.6, 0.62, 0], [-2.0, 0.6, 0], 0.05, 10, STEEL)
    for (const s of SIDES) {
      b.turned([0.92, 0.66, s * 0.8], BACK, [[0, 0], [0, 0.2], [0.03, 0.225], [0.9, 0.225], [0.93, 0.2], [0.93, 0]], 18, s > 0 ? PLATE : OLIVE)
      if (f) { for (const k of [0.18, 0.7]) b.turned([0.92 - k, 0.66, s * 0.8], BACK, [[0, 0.225], [0, 0.24], [0.05, 0.24], [0.05, 0.225]], 18, STEEL); b.turned([0.5, 0.86, s * 0.86], [0, 1, s * 0.3], [[0, 0.05], [0.05, 0.05], [0.05, 0]], 10, STEEL) }
    }
    // The nose: thick sloping sheets, a slit to see by, a grille low in front, a bumper with a winch.
    b.heart = [2.0, 1.3, 0]
    const low = (y, x0, x1, w, k = 0.8) => [[x1, y, -w * k], [x1, y, w * k], [x1 - 0.5 * (1 - k) * 2, y, w], [x0, y, w], [x0, y, -w], [x1 - 0.5 * (1 - k) * 2, y, -w]], r = [low(0.9, 0.95, 3.0, 1.1), low(1.34, 0.95, 2.96, 1.12), low(1.66, 0.98, 2.3, 0.98), low(1.88, 1.02, 1.9, 0.78)]
    b.shell(r, PLATE, [0, 1, 2, 3, 4, 5], 0.85); b.flat(r[3], PLATE); b.flat(r[0], GUNMETAL, 0.6)
    b.plates([r[0], r[1]], PLATE, [1, 5], { thick: 0.035, gap: 0.01, bolts: 0.018 }); b.plates([r[1], r[2]], STEEL, [1, 5], { thick: 0.03, gap: 0.01, bolts: 0.016 }); b.plates([r[2], r[3]], PLATE, [0, 1, 2, 3, 4, 5], { thick: 0.028, gap: 0.01, bolts: 0.016 }); b.plates([r[1], r[2]], PLATE, [2, 4], { thick: 0.03, gap: 0.01, bolts: 0.018 }); b.plates([r[0], r[1], r[2]], PLATE, [3], { thick: 0.025, gap: 0.01, studs: 0.018 })
    b.weld([r[2][0], r[2][1], r[3][1], r[3][0]], [0.5, 0.06], [0.5, 0.94], 0.028, 0.011); for (const i of [2, 4]) b.weld([r[1][i], r[1][(i + 1) % 6], r[2][(i + 1) % 6], r[2][i]], [0.5, 0.05], [0.5, 0.95], 0.03, 0.011)
    const Q = (u, v) => between(between(r[1][0], r[1][1], u), between(r[2][0], r[2][1], u), v)
    b.panel([Q(0, 0), Q(1, 0), Q(1, 0.4), Q(0, 0.4)], PLATE, { thick: 0.035, gap: 0.01, bolts: 0.018 }); b.panel([Q(0, 0.72), Q(1, 0.72), Q(1, 1), Q(0, 1)], STEEL, { thick: 0.04, gap: 0.008, bolts: 0.016 })
    b.slab(2.42, 1.47, -0.66, 2.68, 1.565, 0.66, DARK, 0); b.slab(2.42, 1.565, -0.72, 2.8, 1.6, 0.72, PLATE, 0.01, ([x, y, z]) => [x, y + (x > 2.6 ? -0.03 : 0.02), z]); b.slab(2.678, 1.495, -0.56, 2.692, 1.518, 0.1, EYE, 0); b.eye([2.67, 1.51, 0.26], X, 0.042, LENS, 16, STEEL); b.eye([2.67, 1.51, 0.44], X, 0.028, LENS, 12)
    b.grille([3.0, 0.98, -0.62], [0, 0, 1.24], [-0.03, 0.3, 0], 7, STEEL, 0.04)
    b.slab(2.98, 0.66, -1.12, 3.16, 0.9, 1.12, PLATE, 0.022, ([x, y, z]) => [x > 3.1 ? x - Math.abs(z) * 0.12 : x, y, z])
    for (const s of SIDES) {
      b.panel([[1.0, 0.95, s * 1.105], [1.42, 0.95, s * 1.105], [1.42, 1.33, s * 1.12], [1.0, 1.33, s * 1.12]], PLATE, { thick: 0.03, bolts: 0.016 })
      b.hood(2.05, 0.58, 0.7, s * 0.8, s * 1.2, 0.12, 2.9, 10, 0.025, PLATE)
      lamp(b, [2.99, 1.12, s * 0.77], 0.075)
      b.turned([1.06, 1.5, s * 0.92], Y, [[0, 0.085], [0.12, 0.085], [0.12, 0.065], [1.02, 0.065], [1.03, 0.08], [1.09, 0.08], [1.09, 0.06], [0.98, 0, DARK]], 14, PLATE, 0.85)
      for (const [x, a0, a1] of [[-1.0, 0.1, 1.0], [-2.3, 2.14, 3.04]]) b.hood(x, 0.58, 0.68, s * 0.78, s * 1.14, a0, a1, 4, 0.02, PLATE)
      row(f ? 5 : 2, -2.95, 0.6, (x) => b.slab(x - 0.07, 0.92, s * 0.32, x + 0.07, 1.19, s * 0.52, GUNMETAL, 0.01))
      if (!f) continue
      row(8, 0.2, 0.86, (k) => b.turned([1.06, 1.5 + k, s * 0.92], Y, [[0, 0.065], [0, 0.088], [0.035, 0.088], [0.035, 0.065]], 14, STEEL))
      hook(b, [3.12, 0.78, s * 0.7], X, 0.07); hook(b, [-3.12, 0.82, s * 0.42], BACK, 0.07)
      b.tube([[2.9, 1.12, s * 0.9], [2.7, 1.2, s * 1.1], [2.2, 1.38, s * 1.14], [1.5, 1.4, s * 1.14], [1.1, 1.36, s * 1.13]], 0.016, 6, HOSE, 3)
      b.tube([[1.5, 1.88, s * 0.6], [1.5, 1.96, s * 0.6], [1.1, 1.96, s * 0.6], [1.1, 1.88, s * 0.6]], 0.014, 6, STEEL, 2)
    }
    if (f) { b.turned([3.14, 0.78, -0.2], Z, [[0, 0.09], [0.03, 0.09], [0.03, 0.055, HOSE], [0.37, 0.055, HOSE], [0.37, 0.09], [0.4, 0.09], [0.4, 0]], 16, STEEL); b.slab(3.1, 0.67, -0.26, 3.22, 0.7, 0.26, GUNMETAL, 0.006) }
    b.heart = [1.4, 1.5, 0]; b.grille([1.12, 1.885, -0.5], [0, 0, 1.0], [0.55, 0, 0], 8, STEEL, 0.03)
    b.slab(1.72, 1.88, -0.13, 1.92, 2.04, 0.13, GUNMETAL, 0.014); b.eye([1.915, 1.965, 0.04], X, 0.045, LENS, 16); b.eye([1.915, 1.96, -0.075], X, 0.02, EYE, 10)
    aerial(b, [1.12, 1.88, 0.66], 1.25)
    // The bed, with stakes, lashing rings and a tailboard. It stands clear of the wheels.
    b.set([0, 0.22, 0], Y, Z, () => {
      b.heart = [-1.2, 0.95, 0]
      b.slab(-3.2, 0.95, -1.15, 0.85, 1.07, 1.15, PLATE, 0.018)
      for (const s of SIDES) row(f ? 7 : 4, -2.95, 0.6, (x, k) => { b.slab(x - 0.22, 0.965, s * 1.15, x + 0.22, 1.12, s * 1.185, k % 3 ? PLATE : STEEL, 0.008); if (f) { b.slab(x + 0.235, 0.94, s * 1.15, x + 0.285, 1.34, s * 1.2, STEEL, 0.008); b.bolt([x - 0.12, 1.04, s * 1.185], [0, 0, s], 0.014); b.bolt([x + 0.12, 1.04, s * 1.185], [0, 0, s], 0.014) } })
      if (f) for (const s of SIDES) { b.tube([[-3.0, 1.3, s * 1.175], [-2.5, 1.27, s * 1.18], [-1.6, 1.31, s * 1.175], [-0.6, 1.27, s * 1.18], [0.4, 1.3, s * 1.175]], 0.012, 5, STEEL, 3) }
      b.slab(-3.24, 1.0, -1.1, -3.18, 1.42, 1.1, PLATE, 0.012); if (f) { row(5, -0.9, 0.9, (z) => b.slab(-3.275, 1.02, z - 0.03, -3.235, 1.4, z + 0.03, STEEL, 0.006)); b.slab(-3.26, 0.82, -0.9, -3.14, 0.96, -0.6, GUNMETAL, 0.008); b.eye([-3.255, 0.89, -0.75], BACK, 0.03, EYE, 10); b.slab(-3.26, 0.82, 0.6, -3.14, 0.96, 0.9, GUNMETAL, 0.008); b.eye([-3.255, 0.89, 0.75], BACK, 0.03, EYE, 10) }
      // The load. A container of pressed sheet with a frame, doors and locking bars.
      b.heart = [-0.28, 1.6, 0]
      b.box(-1.12, 1.1, -0.9, 0.57, 2.06, 0.9, GUNMETAL, 0.8)
      for (const s of SIDES) {
        row(f ? 9 : 5, -1.0, 0.45, (x) => b.slab(x - (f ? 0.055 : 0.1), 1.16, s * 0.89, x + (f ? 0.055 : 0.1), 2.0, s * 0.935, STEEL, 0.012))
        for (const y of [1.08, 2.02]) b.slab(-1.17, y, s * 0.87, 0.62, y + 0.09, s * 0.97, PLATE, 0.012)
        for (const x of [-1.17, 0.52]) b.slab(x, 1.08, s * 0.86, x + 0.1, 2.11, s * 0.97, PLATE, 0.012)
      }
      b.panel([[-1.12, 2.06, -0.88], [0.57, 2.06, -0.88], [0.57, 2.06, 0.88], [-1.12, 2.06, 0.88]], STEEL, { thick: 0.02, gap: 0.0 })
      if (f) row(8, -0.74, 0.74, (z) => b.slab(0.56, 1.16, z - 0.06, 0.595, 2.0, z + 0.06, STEEL, 0.01))
      if (f) { row(8, -0.95, 0.4, (x) => b.slab(x - 0.03, 2.07, -0.86, x + 0.03, 2.1, 0.86, STEEL, 0.008)); for (const z of [-0.45, 0.45]) { b.slab(-1.165, 1.18, z - 0.4, -1.12, 1.99, z + 0.4, STEEL, 0.012); for (const d of [-0.15, 0.15]) { b.round([-1.19, 1.12, z + d], [-1.19, 2.05, z + d], 0.016, 7, GUNMETAL); b.slab(-1.21, 1.5, z + d - 0.03, -1.16, 1.56, z + d + 0.12, GUNMETAL, 0.005) } } }
      // Crates and drums behind it, chained down.
      b.heart = [-2.2, 1.4, -0.5]
      b.slab(-3.05, 1.08, -0.98, -2.2, 1.72, -0.06, OLIVE, 0.018); b.slab(-2.16, 1.08, -0.98, -1.34, 1.58, -0.06, OLIVE, 0.018)
      if (f) { for (const [x, y] of [[-2.86, 1.72], [-2.4, 1.72], [-1.98, 1.58], [-1.52, 1.58]]) b.slab(x - 0.03, 1.08, -0.995, x + 0.03, y + 0.014, -0.045, STEEL, 0.006); b.slab(-2.8, 1.72, -0.75, -2.45, 1.86, -0.3, STEEL, 0.012); b.tube([[-1.5, 1.6, -0.8], [-1.75, 1.63, -0.75], [-1.95, 1.63, -0.5], [-1.75, 1.63, -0.25], [-1.52, 1.62, -0.45], [-1.7, 1.66, -0.65]], 0.035, 7, HOSE, 3) }
      for (const [x, z] of [[-2.78, 0.3], [-2.78, 0.82], [-2.2, 0.3], [-2.2, 0.82], [-1.62, 0.56]]) {
        b.turned([x, 1.07, z], Y, [[0, 0.24], [0.03, 0.255], [0.05, 0.245], [0.25, 0.245], [0.265, 0.258], [0.28, 0.245], [0.5, 0.245], [0.515, 0.258], [0.53, 0.245], [0.74, 0.245], [0.76, 0.255], [0.79, 0.255], [0.79, 0.235], [0.76, 0.225], [0.76, 0]], 16, z < 0.5 ? OLIVE : PLATE)
        if (f) b.turned([x + 0.12, 1.83, z], Y, [[0, 0.035], [0.02, 0.035], [0.02, 0]], 8, STEEL)
      }
      if (f) for (const x of [-2.5, -1.9]) b.tube([[x, 1.1, 1.12], [x, 1.7, 1.1], [x, 1.87, 0.9], [x, 1.86, 0.3], [x, 1.78, -0.02], [x, x < -2.2 ? 1.76 : 1.62, -0.3], [x, x < -2.2 ? 1.75 : 1.6, -0.96], [x, 1.1, -1.12]], 0.014, 5, STEEL, 2)
    })
  })
  return b.geometry()
}

// --- From far away -------------------------------------------------------------------------------------------------
// Plain boxes and sticks: thousands of these are on the field at once.

function farRobot(role) {
  const b = new Far(), n = 5
  const joint = (x, y, z, r) => b.stick([x, y, z - r * 0.9], [x, y, z + r * 0.9], r, r, 5, GUNMETAL, 1, false)
  for (const [side, bone] of [[-1, 2], [1, 4]]) {
    const z = side * 0.15
    b.part(bone, () => { joint(0, 1.02, z, 0.085); b.stick([0, 1.0, z], [0, 0.56, z], 0.042, 0.036, n, GUNMETAL, 1, false); b.wedge(-0.055, 0.63, z - 0.062, 0.085, 0.96, z + 0.066, 0.95, 0.95, STEEL, 0.95) })
    b.part(bone + 1, () => {
      joint(0, 0.54, z, 0.066)
      b.stick([0, 0.52, z], [-0.02, 0.1, z], 0.036, 0.03, n, GUNMETAL, 1, false)
      b.wedge(-0.04, 0.15, z - 0.042, 0.055, 0.5, z + 0.042, 1.3, 1.3, STEEL, 0.95)
      b.wedge(-0.14, 0, z - 0.065, 0.26, 0.085, z + 0.065, 0.45, 0.75, STEEL, 0.9, -0.05)
    })
  }
  b.part(1, () => {
    b.box(-0.085, 0.95, -0.09, 0.08, 1.08, 0.09, GUNMETAL)
    b.stick([0, 1.06, 0], [0, 1.22, 0], 0.075, 0.09, n, GUNMETAL, 0.9, false)
    b.box(-0.12, 1.2, -0.2, 0.12, 1.57, 0.2, STEEL, 0.95, ([x, y, z]) => [x * (y < 1.3 ? 0.75 : 0.9), y, z * (y < 1.3 ? 0.62 : 0.94)])
    b.face([[0.108, 1.57, -0.188], [0.09, 1.2, -0.124], [0.175, 1.41, 0]], STEEL); b.face([[0.09, 1.2, 0.124], [0.108, 1.57, 0.188], [0.175, 1.41, 0]], STEEL)
    b.face([[0.108, 1.57, 0.188], [0.108, 1.57, -0.188], [0.175, 1.41, 0]], STEEL); b.face([[0.09, 1.2, -0.124], [0.09, 1.2, 0.124], [0.175, 1.41, 0]], PLATE)
    b.box(-0.27, 1.24, -0.14, -0.12, 1.54, 0.14, GUNMETAL)
    for (const z of [-0.265, 0.265]) b.lump([0, 1.515, z], [0.115, 0.1, 0.09], 4, 6, 0, STEEL, 21, 0.95, 0.8)
    if (role === ROLE.MACHINE_GUN) b.box(-0.25, 1.16, -0.255, -0.03, 1.37, -0.16, OLIVE)
    if (role === ROLE.SAPPER) { b.box(-0.35, 1.2, -0.13, -0.27, 1.52, 0.13, OLIVE, 0.9); b.beam([-0.255, 1.1, -0.155], [-0.2, 1.98, -0.115], 0.012, GUNMETAL) }
    if (role === ROLE.ROCKET) b.box(-0.33, 1.16, -0.125, -0.25, 1.68, 0.125, PLATE)
  })
  b.part(11, () => {
    b.stick([0, 1.55, 0], [0, 1.64, 0], 0.045, 0.04, 4, GUNMETAL, 1, false)
    b.box(-0.11, 1.65, -0.085, 0.11, 1.835, 0.085, STEEL, 0.95, ([x, y, z]) => [x * (y > 1.7 ? 0.7 : 0.95), y, z * (y > 1.7 ? 0.72 : 0.95)])
    b.box(0.08, 1.705, -0.05, 0.105, 1.745, 0.05, role === ROLE.ROCKET ? DARK : EYE, 0.7)
  })
  b.part(9, () => b.stick([0, 1.5, 0.27], [0.08, 1.25, 0.29], 0.05, 0.042, n, STEEL, 0.9, false))
  b.part(10, () => b.stick([0.08, 1.25, 0.29], [0.3, 1.36, 0.12], 0.044, 0.034, n, STEEL, 0.9, false))
  b.part(7, () => b.stick([0, 1.5, -0.27], [0.18, 1.27, -0.24], 0.05, 0.042, n, STEEL, 0.9, false))
  b.part(8, () => b.stick([0.18, 1.27, -0.24], [0.52, 1.34, 0.06], 0.044, 0.034, n, STEEL, 0.9, false))
  b.part(6, () => {
    if (role !== ROLE.SAPPER) return weapon(b, role, true, false)
    b.stick([0.02, 1.375, 0.1], [1.0, 1.375, 0.1], 0.024, 0.02, 4, GUNMETAL); b.box(1.0, 1.35, -0.01, 1.27, 1.385, 0.21, STEEL)
  })
  return b.geometry()
}

// The other styles of small robot from far away: the same outlines and tones with a twentieth of the pieces.
const block = (b, x0, y0, z0, x1, y1, z1, stuff, kx = 1, kz = 1, shift = 0, shade = 1) => b.slab(x0, y0, z0, x1, y1, z1, stuff, 0, ([x, y, z]) => (y === y1 ? [(x0 + x1) / 2 + (x - (x0 + x1) / 2) * kx + shift, y, (z0 + z1) / 2 + (z - (z0 + z1) / 2) * kz] : [x, y, z]), shade)
const rod = (b, p, q, r, stuff, sides = 4) => b.stick(p, q, r, r, sides, stuff, 1, false)
/** Both arms with bones as thick as `k`. */
const farArms = (b, k, stuff) => {
  for (const [bone, p, q, r] of [[9, [0, 1.5, 0.27], ELBOW_R, 0.05], [10, ELBOW_R, HAND_R, 0.047], [7, [0, 1.5, -0.27], ELBOW_L, 0.05], [8, ELBOW_L, HAND_L, 0.047]]) b.part(bone, () => b.bar(p, q, r * k, r * k, stuff, [0, 0.3, 1], bone === 9 || bone === 7))
}
/** What they hold, from far away. */
const FAR_ARMS = {
  rifle: (b) => { b.slab(0.16, 1.36, 0.072, 0.79, 1.44, 0.128, GUNMETAL, 0); rod(b, [0.79, 1.4, 0.1], [1.07, 1.4, 0.1], 0.018, STEEL, 5); b.slab(0.37, 1.23, 0.085, 0.46, 1.36, 0.115, STEEL, 0); b.slab(0.25, 1.45, 0.08, 0.385, 1.51, 0.12, GUNMETAL, 0) },
  heavy: (b) => { b.slab(0.2, 1.355, 0.063, 0.52, 1.465, 0.137, GUNMETAL, 0); rod(b, [0.5, 1.4, 0.1], [0.8, 1.4, 0.1], 0.038, PLATE, 5); rod(b, [0.8, 1.4, 0.1], [1.09, 1.4, 0.1], 0.027, STEEL, 5); b.slab(0.36, 1.19, 0.073, 0.47, 1.36, 0.127, STEEL, 0); b.slab(0.24, 1.476, 0.078, 0.4, 1.53, 0.122, GUNMETAL, 0) },
  long: (b) => { b.slab(0.18, 1.37, 0.078, 0.7, 1.43, 0.122, GUNMETAL, 0); rod(b, [0.7, 1.4, 0.1], [1.28, 1.4, 0.1], 0.0145, STEEL, 4); rod(b, [0.17, 1.492, 0.1], [0.53, 1.492, 0.1], 0.021, GUNMETAL, 5); b.slab(0.375, 1.27, 0.086, 0.44, 1.37, 0.114, STEEL, 0) },
  jacket: (b) => { b.slab(0.12, 1.335, 0.06, 0.63, 1.47, 0.14, GUNMETAL, 0); rod(b, [0.63, 1.4, 0.1], [1.18, 1.4, 0.1], 0.043, STEEL, 6); rod(b, [1.18, 1.4, 0.1], [1.31, 1.4, 0.1], 0.02, GUNMETAL, 4); b.slab(0.345, 1.13, 0.055, 0.47, 1.33, 0.185, PLATE, 0) },
  rotary: (b, k) => { b.slab(0.17, 1.35, 0.064, 0.46, 1.45, 0.136, GUNMETAL, 0); rod(b, [0.44, 1.4, 0.1], [0.65, 1.4, 0.1], 0.052, PLATE, 6); for (const [y, z] of [[0.03, 0], [-0.02, 0.028], [-0.02, -0.028]]) rod(b, [0.65, 1.4 + y * k, 0.1 + z * k], [1.11, 1.4 + y * k, 0.1 + z * k], 0.0145, STEEL, 3); b.turned([1.04, 1.4, 0.1], X, [[0, 0.045 * k], [0.03, 0.045 * k], [0.03, 0]], 7, GUNMETAL); b.turned([0.425, 1.36 - 0.103 * k, 0.045], Z, [[0, 0], [0, 0.092 * k], [0.127, 0.092 * k], [0.127, 0]], 8, PLATE) },
  tube: (b) => { b.turned([-0.72, 1.54, 0.2], X, [[0, 0], [0, 0.098, DARK], [0.17, 0.064], [1.47, 0.064]], 7, PLATE); b.turned([0.75, 1.54, 0.2], X, [[0, 0.055], [0.13, 0.08], [0.32, 0.034], [0.35, 0]], 7, STEEL); b.bar([0.3, 1.33, 0.15], [0.3, 1.5, 0.19], 0.02, 0.016, HOSE); b.bar([0.52, 1.33, 0.1], [0.52, 1.5, 0.19], 0.02, 0.016, HOSE) },
  quad: (b) => { b.slab(-0.3, 1.555, 0.2, 0.3, 1.755, 0.4, GUNMETAL, 0); for (const i of SIDES) for (const j of SIDES) { b.turned([0.3, 1.655 + i * 0.048, 0.3 + j * 0.048], X, [[0, 0.046], [0.25, 0.046], [0.2, 0, DARK]], 6, PLATE) } b.slab(-0.38, 1.57, 0.215, -0.3, 1.74, 0.385, PLATE, 0); b.bar([0.3, 1.33, 0.15], [0.3, 1.56, 0.21], 0.02, 0.016, HOSE); b.bar([0.52, 1.33, 0.1], [0.52, 1.56, 0.21], 0.02, 0.016, HOSE); b.slab(0.14, 1.5, 0.18, 0.6, 1.56, 0.24, GUNMETAL, 0) },
  slim: (b) => { rod(b, [-0.6, 1.54, 0.2], [0.75, 1.54, 0.2], 0.047, STEEL, 6); b.turned([0.75, 1.54, 0.2], X, [[0, 0.03], [0.17, 0.062, PLATE], [0.22, 0.06, PLATE], [0.4, 0, PLATE]], 7, STEEL); b.bar([0.3, 1.33, 0.15], [0.3, 1.5, 0.19], 0.02, 0.016, HOSE); b.bar([0.52, 1.33, 0.1], [0.52, 1.5, 0.19], 0.02, 0.016, HOSE) },
  shaft: (b, to) => { rod(b, [0.03, 1.375, 0.1], [0.2, 1.375, 0.1], 0.038, GUNMETAL, 5); rod(b, [0.2, 1.375, 0.1], [to, 1.375, 0.1], 0.021, STEEL, 4) },
  dozer: (b) => {
    FAR_ARMS.shaft(b, 0.96)
    const c = [[1.045, 1.1], [0.985, 1.24], [0.965, 1.36], [1.0, 1.53]]
    for (let i = 0; i < 3; i++) for (const [d, stuff] of [[0, STEEL], [-0.025, PLATE]]) b.flat([[c[i][0] + d, c[i][1], -0.27], [c[i][0] + d, c[i][1], 0.47], [c[i + 1][0] + d, c[i + 1][1], 0.47], [c[i + 1][0] + d, c[i + 1][1], -0.27]], stuff, 1, [d ? 2 : 0, 1.3, 0.1])
    for (const s of SIDES) b.bar([0.7, 1.375, 0.1 + s * 0.03], [0.97, 1.395, 0.1 + s * 0.27], 0.022, 0.014, STEEL, Y, false)
  },
  saw: (b) => { FAR_ARMS.shaft(b, 0.93); b.slab(0.82, 1.345, 0.062, 1.06, 1.405, 0.138, GUNMETAL, 0); b.turned([1.05, 1.375, 0.09], Z, [[0, 0], [0, 0.155], [0.02, 0.155], [0.02, 0]], 12, STEEL) },
  jaws: (b) => { FAR_ARMS.shaft(b, 0.7); rod(b, [0.66, 1.375, 0.1], [0.89, 1.375, 0.1], 0.057, PLATE, 6); b.slab(0.87, 1.335, 0.06, 1.0, 1.415, 0.14, GUNMETAL, 0); for (const s of SIDES) { b.bar([0.97, 1.375 + s * 0.02, 0.1], [1.14, 1.375 + s * 0.1, 0.1], 0.018, 0.034, STEEL, Z); b.bar([1.12, 1.375 + s * 0.1, 0.1], [1.29, 1.375 + s * 0.03, 0.1], 0.014, 0.024, STEEL, Z) } },
  lance: (b) => { FAR_ARMS.shaft(b, 0.8); b.turned([0.71, 1.375, 0.1], X, [[0, 0], [0, 0.125], [0.012, 0.125], [0.012, 0]], 9, STEEL); rod(b, [0.8, 1.375, 0.1], [1.14, 1.375, 0.1], 0.027, GUNMETAL, 5); rod(b, [1.13, 1.375, 0.1], [1.23, 1.375, 0.1], 0.034, PLATE, 5) },
}
const farOf = (style, role) => [null, ['heavy', 'rotary', 'quad', 'dozer'], ['long', 'rotary', 'slim', 'saw'], ['rifle', 'rotary', 'tube', 'jaws'], ['rifle', 'jacket', 'tube', 'lance']][style][role]
/** Everything the four have in common. */
function farMachine(style, role, k, sleeve, make) {
  const b = new Machine(0, 1)
  make(b)
  farArms(b, k, sleeve)
  b.part(6, () => { b.heart = [0.5, 1.4, 0.1]; FAR_ARMS[farOf(style, role)](b, [0, 1.12, 0.8, 1, 1][style]) })
  return b.geometry()
}

function farHeavy(role) {
  return farMachine(1, role, 1.35, STEEL, (b) => {
    for (const [s, bone] of [[-1, 2], [1, 4]]) {
      const z = s * 0.165
      b.part(bone, () => { b.turned([0, 1.02, z - s * 0.08], [0, 0, s], [[0, 0.1], [0.16, 0.1], [0.165, 0, STEEL]], 7, GUNMETAL); block(b, -0.07, 0.645, z - 0.092, 0.118, 0.965, z + 0.092, STEEL, 1.1, 1) })
      b.part(bone + 1, () => {
        b.slab(-0.05, 0.46, z - 0.088, 0.15, 0.63, z + 0.088, STEEL, 0, ([x, y, w]) => [x, x > 0 ? 0.54 + (y - 0.54) * 0.6 : y, x > 0 ? z + (w - z) * 0.7 : w])
        b.shell([legRing(z, 0.47, 0.09, -0.05, 0.088), legRing(z, 0.3, 0.13, -0.115, 0.115), legRing(z, 0.12, 0.1, -0.1, 0.1)], STEEL, [FL, FRONT, FR, RIGHT, LEFT, REAR])
        block(b, -0.175, 0, z - 0.1, 0.285, 0.13, z + 0.1, STEEL, 0.5, 0.75, -0.06)
      })
    }
    b.part(1, () => {
      b.heart = [0, 1.3, 0]
      b.slab(-0.105, 0.9, -0.085, 0.11, 1.085, 0.085, GUNMETAL, 0, ([x, y, z]) => [x, y, z * (y < 1 ? 0.6 : 1)])
      rod(b, [0, 1.08, 0], [0, 1.18, 0], 0.11, GUNMETAL, 6)
      const r = [ring(1.155, 0.115, -0.11, 0.135, 0.35, 0.8), ring(1.445, 0.24, -0.17, 0.215, 0.12, 0.8), ring(1.61, 0.13, -0.14, 0.21, 0.55, 0.8)]
      b.shell([r[0], r[1]], PLATE, [FL, FRONT, FR, RIGHT, LEFT, REAR]); b.shell([r[1], r[2]], STEEL, [FL, FRONT, FR, RIGHT, LEFT]); b.flat(r[2], GUNMETAL, 0.8)
      block(b, -0.36, 1.22, -0.175, -0.14, 1.735, 0.175, PLATE, 0.85, 0.95, -0.02)
      if (role < 2) b.slab(-0.43, 1.27, -0.13, -0.35, 1.62, 0.13, GUNMETAL, 0)
      if (role === ROLE.MACHINE_GUN) for (const s of SIDES) b.slab(-0.31, 1.14, s * 0.165, -0.08, 1.345, s * 0.288, PLATE, 0)
      if (role === ROLE.ROCKET) b.slab(-0.42, 1.2, -0.155, -0.33, 1.6, 0.155, PLATE, 0)
      if (role === ROLE.SAPPER) { rod(b, [-0.385, 1.3, -0.2], [-0.385, 1.3, 0.2], 0.058, PLATE, 5); rod(b, [-0.385, 1.44, -0.2], [-0.385, 1.44, 0.2], 0.058, PLATE, 5); rod(b, [-0.375, 1.58, -0.11], [-0.375, 1.58, 0.11], 0.058, STEEL, 5) }
      for (const s of SIDES) {
        if (role === ROLE.ROCKET && s > 0) continue
        rod(b, [-0.3, 1.68, s * 0.12], [-0.353, 1.93, s * 0.15], 0.041, PLATE, 5)
        b.slab(-0.2, 1.6, s * 0.2, 0.2, 1.685, s * 0.43, STEEL, 0, ([x, y, z]) => [x, y - (Math.abs(z) - 0.2) * 0.24, z])
        b.slab(-0.16, 1.335, s * 0.4, 0.16, 1.6, s * 0.432, PLATE, 0, ([x, y, z]) => [x * (y < 1.4 ? 0.74 : 1), y, z])
      }
    })
    b.part(11, () => {
      b.heart = [0, 1.66, 0]
      const at = (y, k) => ring(y, 0.182 * k, -0.135 * k, 0.158 * k, 0.5, 0.65)
      b.shell([at(1.6, 0.93), at(1.645, 1.05)], STEEL); b.shell([at(1.645, 0.92), at(1.677, 0.92)], DARK, [FL, FRONT, FR, RIGHT, LEFT]); b.shell([at(1.675, 1.08), at(1.745, 0.76)], STEEL); b.flat(at(1.745, 0.76), PLATE)
    })
  })
}

function farScoutMan(role) {
  return farMachine(2, role, 0.52, STEEL, (b) => {
    for (const [s, bone] of [[-1, 2], [1, 4]]) {
      const z = s * 0.14
      b.part(bone, () => { b.turned([0, 1.02, z - s * 0.045], [0, 0, s], [[0, 0.055], [0.09, 0.06], [0.1, 0, STEEL]], 7, GUNMETAL); for (const k of SIDES) b.bar([0.02, 0.985, z + k * 0.031], [0.014, 0.55, z + k * 0.029], 0.012, 0.012, STEEL, X, false); b.bar([-0.05, 0.95, z], [-0.05, 0.62, z], 0.019, 0.017, GUNMETAL, X, false); b.slab(0.03, 0.8, z - 0.036, 0.055, 0.95, z + 0.036, PLATE, 0) })
      b.part(bone + 1, () => {
        b.turned([0, 0.54, z - 0.045], Z, [[0, 0], [0, 0.044], [0.09, 0.044], [0.09, 0]], 6, STEEL)
        b.bar([0.01, 0.52, z], [-0.034, 0.29, z], 0.032, 0.022, STEEL, Z, false)
        const p = [[-0.032, 0.315], [-0.088, 0.155], [-0.022, 0.03], [0.275, 0.02]], w = [0.03, 0.032, 0.036, 0.038]
        for (let i = 0; i < 3; i++) b.bar([...p[i], z], [...p[i + 1], z], w[i], 0.011, STEEL, Z, false)
      })
    }
    b.part(1, () => {
      b.heart = [0, 1.3, 0]
      b.bar([0, 1.02, -0.1], [0, 1.02, 0.1], 0.04, 0.04, GUNMETAL, X, false)
      b.bar([-0.02, 1.05, 0], [-0.065, 1.3, 0], 0.03, 0.03, GUNMETAL, Z, false); b.bar([-0.065, 1.3, 0], [-0.02, 1.55, 0], 0.03, 0.03, GUNMETAL, Z, false)
      rod(b, [0.022, 1.165, 0], [0.022, 1.43, 0], 0.055, PLATE, 6)
      for (const [y, w] of [[1.21, 0.1], [1.32, 0.12]]) b.loft([[y - 0.011, 0.105, 0.06, w], [y + 0.011, 0.105, 0.06, w]], STEEL, { n: 7 })
      b.bar([-0.012, 1.5, -0.2], [-0.012, 1.5, 0.2], 0.03, 0.03, GUNMETAL, X, false)
      for (const s of SIDES) {
        b.flat([[0.14, 1.425, s * 0.015], [0.105, 1.54, s * 0.02], [0.05, 1.54, s * 0.165], [0.075, 1.405, s * 0.15]], STEEL)
        if (role !== ROLE.ROCKET || s < 0) b.hood(0, 1.5, 0.084, s * 0.18, s * 0.315, 0.4, 2.7, 4, 0.01, STEEL)
      }
      b.slab(-0.185, 1.22, -0.075, -0.105, 1.475, 0.075, PLATE, 0)
      for (const s of SIDES) b.stick([-0.14, 1.47, s * 0.052], [-0.14 - (s < 0 ? 0.1 : 0.07), s < 0 ? 2.12 : 1.92, s * 0.08], 0.006, 0.0035, 3, GUNMETAL, 1, false)
      if (role === ROLE.MACHINE_GUN) for (const s of SIDES) rod(b, [-0.2, 1.24, s * 0.115], [-0.2, 1.42, s * 0.115], 0.045, PLATE, 5)
      if (role === ROLE.ROCKET) for (const z of [-0.105, -0.045, 0.02]) b.stick([-0.215, 1.12, z], [-0.235, 1.57, z], 0.026, 0.008, 4, PLATE, 1, false)
      if (role === ROLE.SAPPER) b.turned([-0.225, 1.36, -0.07], Z, [[0, 0], [0, 0.098], [0.14, 0.098], [0.14, 0]], 8, STEEL)
    })
    b.part(11, () => {
      const y = 1.765
      b.bar([-0.005, 1.54, 0], [0, 1.73, 0], 0.02, 0.02, GUNMETAL, X, false)
      b.turned([-0.115, y, 0], X, [[0, 0], [0.012, 0.045], [0.13, 0.05], [0.232, 0.064, STEEL], [0.2, 0, DARK]], 7, GUNMETAL)
      b.set([0, y, 0], X, Z, () => b.loft([[-0.03, 0.07, 0.074, 0.073], [0.15, 0.07, 0.074, 0.073]], STEEL, { a0: 1.75, a1: 4.53, n: 6 }))
      if (role === ROLE.ROCKET) b.bar([0, y + 0.075, -0.135], [0, y + 0.075, 0.135], 0.02, 0.02, GUNMETAL, X)
      else b.slab(-0.05, y - 0.028, 0.05, 0.05, y + 0.022, 0.09, PLATE, 0)
    })
  })
}

function farGuard(role) {
  return farMachine(3, role, 1.1, STEEL, (b) => {
    for (const [s, bone] of [[-1, 2], [1, 4]]) {
      const z = s * 0.155
      b.part(bone, () => {
        b.loft([[0.96, 0.085, 0.07, 0.078, 0, z], [0.63, 0.077, 0.052, 0.066, 0, z]], STEEL, { n: 7 })
        b.heart = [-0.1, 0.9, z]
        for (const [p, q, stuff] of [[[0.122, -0.05], [0.122, 0.05], STEEL], [[0.122, 0.05], [0.066, 0.098], PLATE], [[0.122, -0.05], [0.066, -0.098], PLATE]]) b.flat([[p[0], 1.07, z + p[1]], [q[0], 1.07, z + q[1]], [q[0] + 0.03, 0.775, z + q[1]], [p[0] + 0.03, 0.765, z + p[1]]], stuff)
      })
      b.part(bone + 1, () => {
        b.turned([0, 0.54, z - 0.066], Z, [[0, 0], [0, 0.08], [0.132, 0.08], [0.132, 0]], 7, STEEL)
        b.loft([[0.475, 0.068, 0.055, 0.062, 0, z], [0.35, 0.085, 0.074, 0.076, 0, z], [0.08, 0.07, 0.062, 0.064, 0, z]], STEEL, { n: 7 })
        b.slab(-0.13, 0, z - 0.062, 0.25, 0.125, z + 0.062, STEEL, 0, ([x, y, w]) => [y > 0.1 && x < 0 ? -0.1 : x, x > 0.1 && y > 0.1 ? 0.04 : y, w])
      })
    }
    b.part(1, () => {
      b.heart = [0, 1.2, 0]
      b.loft([[1.06, 0.115, 0.105, 0.145], [1.19, 0.115, 0.11, 0.148], [1.39, 0.18, 0.13, 0.192], [1.56, 0.09, 0.09, 0.14]], STEEL, { n: 9, cap: true })
      b.slab(0.09, 0.82, -0.05, 0.125, 1.1, 0.05, PLATE, 0, ([x, y, z]) => [x, y, z * (y < 0.9 ? 0.6 : 1)])
      for (const s of SIDES) b.flat([[-0.088, 1.105, s * 0.245], [0.088, 1.105, s * 0.245], [0.085, 0.765, s * 0.31], [-0.085, 0.765, s * 0.31]], STEEL)
      b.flat([[-0.14, 1.085, -0.075], [-0.14, 1.085, 0.075], [-0.215, 0.87, 0.08], [-0.215, 0.87, -0.08]], STEEL)
      for (const s of SIDES) b.flat([[-0.14, 1.085, s * 0.075], [-0.085, 1.085, s * 0.15], [-0.16, 0.87, s * 0.16], [-0.215, 0.87, s * 0.08]], PLATE)
      rod(b, [0, 1.55, 0], [0, 1.65, 0], 0.088, PLATE, 7)
      b.slab(-0.28, 1.24, -0.14, -0.115, 1.545, 0.14, GUNMETAL, 0)
      for (const s of SIDES) {
        if (role === ROLE.ROCKET && s > 0) continue
        b.ball([0, 1.492, 0], s, [[0.165, 0.158], [0.165, 0.158], [0.3, 0.151], [0.3, 0.151], [0.44, 0.126]], 0.05, 3.09, 5, STEEL)
      }
      b.flat([[-0.11, 1.62, -0.19], [0.125, 1.62, -0.19], [0.1, 1.765, -0.22], [-0.09, 1.735, -0.22]], STEEL)
      if (role === ROLE.MACHINE_GUN) b.slab(-0.25, 1.16, -0.255, -0.03, 1.37, -0.16, PLATE, 0)
      if (role === ROLE.SAPPER) b.slab(-0.35, 1.2, -0.13, -0.28, 1.52, 0.13, PLATE, 0)
      if (role === ROLE.ROCKET) b.slab(-0.33, 1.16, -0.125, -0.28, 1.68, 0.125, PLATE, 0)
      b.stick([-0.215, 1.54, 0.03], [-0.215, 1.95, 0.03], 0.005, 0.003, 3, GUNMETAL, 1, false)
    })
    b.part(11, () => {
      b.heart = [0, 1.75, 0]
      b.loft([[1.655, 0.094, 0.096, 0.082], [1.8, 0.11, 0.11, 0.094], [1.872, 0.085, 0.09, 0.075]], STEEL, { n: 10, p: 0.78, cap: true })
      b.slab(0.09, 1.645, -0.064, 0.124, 1.832, 0.064, PLATE, 0, ([x, y, z]) => [x + (y < 1.7 ? -0.012 : 0), y, z * (y < 1.7 ? 0.82 : 1)])
      b.flat([[0.1255, 1.767, -0.055], [0.1255, 1.767, 0.055], [0.1255, 1.784, 0.055], [0.1255, 1.784, -0.055]], DARK)
    })
    b.part(8, () => b.set([0.36, 1.37, -0.2], Y, [0.72, 0, 0.69], () => {
      const zs = [-0.32, -0.12, 0.12, 0.28], top = [0.27, 0.35, 0.35, 0.26], low = [-0.3, -0.38, -0.33, -0.19], dish = (z) => 0.035 - z * z * 0.55
      for (let i = 0; i < 3; i++) {
        const q = (d, k) => [[dish(zs[i]) + d, low[i] * k, zs[i] * k], [dish(zs[i + 1]) + d, low[i + 1] * k, zs[i + 1] * k], [dish(zs[i + 1]) + d, top[i + 1] * k, zs[i + 1] * k], [dish(zs[i]) + d, top[i] * k, zs[i] * k]]
        b.flat(q(0.012, 1), STEEL, 1, [-1, 0, 0]); b.flat(q(0.018, 0.93), PLATE, 1.1, [-1, 0, 0]); b.flat(q(-0.006, 1), GUNMETAL, 0.75, [1, 0, 0])
      }
      b.flat([[0.056, -0.075, -0.3], [0.056, -0.025, -0.3], [0.056, -0.025, 0.26], [0.056, -0.075, 0.26]], STEEL, 1, [-1, 0, 0])
    }))
  })
}

function farOld(role) {
  return farMachine(4, role, 1.12, STEEL, (b) => {
    for (const [s, bone] of [[-1, 2], [1, 4]]) {
      const z = s * 0.155
      b.part(bone, () => { b.turned([0, 1.02, z - s * 0.08], [0, 0, s], [[0, 0.092], [0.15, 0.095], [0.16, 0, PLATE]], 7, STEEL); b.turned([0, 0.95, z], DOWN, [[0, 0.076], [0.33, 0.064]], 7, STEEL); b.bar([-0.09, 0.86, z], [-0.09, 0.56, z], 0.022, 0.022, GUNMETAL, X, false) })
      b.part(bone + 1, () => { b.slab(-0.062, 0.475, z - 0.085, 0.085, 0.605, z + 0.085, GUNMETAL, 0); b.turned([0, 0.47, z], DOWN, [[0, 0.076], [0.24, 0.074], [0.24, 0.095, PLATE], [0.33, 0.09, PLATE]], 7, STEEL); b.slab(-0.12, 0, z - 0.102, 0.24, 0.14, z + 0.102, STEEL, 0, ([x, y, w]) => [y > 0.1 ? x * 0.72 : x, x > 0.1 && y > 0.1 ? 0.105 : y, z + (w - z) * (y > 0.1 ? 0.78 : 1)]) })
    }
    b.part(1, () => {
      b.heart = [0, 1.2, 0]
      b.turned([0, 0.94, 0], Y, [[0, 0.07], [0.12, 0.122], [0.22, 0.115]], 7, GUNMETAL)
      b.turned([-0.008, 1.14, 0], Y, [[0, 0.1], [0.06, 0.168], [0.1, 0.188, PLATE], [0.135, 0.188, PLATE], [0.32, 0.19], [0.42, 0.155], [0.47, 0.108]], 9, STEEL)
      b.set([0.185, 1.355, -0.062], [1, 0, -0.33], Z, () => b.flat(Array.from({ length: 6 }, (_, k) => [Math.cos(k * 1.047) * 0.062, 0, Math.sin(k * 1.047) * 0.062]), PLATE, 1, [0, -1, 0]))
      b.slab(-0.21, 1.2, -0.12, -0.13, 1.53, 0.12, GUNMETAL, 0)
      if (role !== ROLE.ROCKET) for (const y of role === ROLE.SAPPER ? [1.46] : [1.29, 1.45]) b.turned([-0.262, y, -0.21], Z, [[0, 0], [0.03, 0.072], [0.39, 0.072], [0.42, 0]], 7, PLATE)
      rod(b, [-0.2, 1.56, -0.12], [-0.254, 1.93, -0.13], 0.045, PLATE, 6)
      if (role === ROLE.MACHINE_GUN) b.slab(-0.2, 1.1, -0.28, 0, 1.28, -0.175, PLATE, 0)
      if (role === ROLE.ROCKET) for (const z of [-0.05, 0.035, 0.12]) { b.stick([-0.245, 1.14, z], [-0.245, 1.52, z], 0.038, 0.038, 4, PLATE, 1, false); b.stick([-0.245, 1.52, z], [-0.245, 1.68, z], 0.036, 0.004, 4, STEEL, 1, false) }
      if (role === ROLE.SAPPER) for (const z of [-0.075, 0.085]) rod(b, [-0.265, 1.05, z], [-0.265, 1.36, z], 0.062, z < 0 ? PLATE : STEEL, 5)
      for (const s of SIDES) if (role !== ROLE.ROCKET || s < 0) b.ball([0, 1.5, 0], s, [[0.2, 0.133], [0.2, 0.133], [0.3, 0.115], [0.3, 0.115], [0.35, 0.03]], 0.12, 3.02, 5, STEEL)
    })
    b.part(11, () => {
      const y = 1.592
      b.turned([0.005, y, 0], Y, [[0, 0.095], [0.02, 0.113, PLATE], [0.078, 0.11], [0.078, 0.1, DARK], [0.126, 0.1, DARK], [0.126, 0.121, PLATE], [0.148, 0.12, PLATE], [0.23, 0.084], [0.264, 0]], 8, STEEL)
      b.loft([[y + 0.078, 0, 0.111, 0.111, 0.005], [y + 0.128, 0, 0.111, 0.111, 0.005]], STEEL, { a0: 1.35, a1: 4.93, n: 6 })
    })
  })
}

function farWalker() {
  const b = new Far(), n = 6
  for (const [side, bone] of [[-1, 2], [1, 4]]) {
    const z = side * 0.62
    b.part(bone, () => {
      b.stick([0, 1.95, z - 0.2], [0, 1.95, z + 0.2], 0.24, 0.24, n, GUNMETAL)
      b.stick([0, 1.95, z + side * 0.2], [0, 1.95, z + side * 0.27], 0.17, 0.15, n, STEEL)
      b.beam([0, 1.92, z], [-0.02, 1.02, z], 0.1, GUNMETAL)
      b.wedge(-0.17, 1.15, z - 0.15, 0.2, 1.86, z + 0.15, 1.2, 1.1, PLATE)
    })
    b.part(bone + 1, () => {
      b.stick([0, 1.0, z - 0.17], [0, 1.0, z + 0.17], 0.16, 0.16, n, GUNMETAL)
      b.beam([0, 1.0, z], [-0.04, 0.2, z], 0.075, GUNMETAL)
      b.wedge(-0.06, 0.32, z - 0.11, 0.19, 0.95, z + 0.11, 1.15, 1.25, PLATE)
      b.wedge(-0.3, 0.0, z - 0.2, 0.42, 0.2, z + 0.2, 0.5, 0.65, STEEL, 0.9, -0.05)
      for (const t of [-0.13, 0.13]) b.wedge(0.36, 0, z + t - 0.06, 0.66, 0.12, z + t + 0.06, 0.6, 0.8, GUNMETAL, 1, -0.06)
    })
  }
  b.part(1, () => {
    b.box(-0.3, 1.8, -0.42, 0.3, 2.12, 0.42, GUNMETAL)
    b.stick([0, 2.1, 0], [0, 2.3, 0], 0.32, 0.38, n, GUNMETAL)
    b.box(-0.85, 2.28, -0.58, 0.95, 3.15, 0.58, PLATE, 1, ([x, y, z]) => [x > 0 ? (y > 2.7 ? 0.42 : 0.95) : (y > 2.7 ? -0.72 : -0.85), y, z * (y > 2.7 ? 0.72 : 1)])
    b.box(0.72, 2.62, -0.24, 0.86, 2.7, 0.24, EYE, 0.8, ([x, y, z]) => [x - (y > 2.65 ? 0.06 : 0), y, z])
    b.wedge(-0.62, 3.12, -0.26, 0.05, 3.42, 0.26, 0.7, 0.75, PLATE)
  })
  b.part(6, () => {
    for (const z of [-0.88, 0.88]) {
      b.stick([0, 2.7, z * 0.62], [0, 2.7, z], 0.15, 0.15, n, GUNMETAL)
      b.box(-0.38, 2.5, z - 0.16, 0.6, 2.9, z + 0.16, PLATE, 1, ([x, y, pz]) => [x, y > 2.7 && x > 0 ? y - 0.08 : y, pz])
      for (const y of [2.62, 2.76]) b.stick([0.6, y, z], [1.66, y, z], 0.052, 0.045, 5, GUNMETAL)
    }
  })
  return b.geometry()
}

function farCrawler() {
  const b = new Far()
  b.part(0, () => {
    running(b, 2.95, 0.9, 1.3, 0.62, 7, false, PLATE)
    b.box(-2.6, 0.4, -1.0, 2.7, 0.98, 1.0, GUNMETAL, 0.9, ([x, y, z]) => [x > 0 && y < 0.6 ? x - 0.7 : x, y, z])
    b.box(-2.9, 0.94, -1.66, 3.0, 1.42, 1.66, PLATE, 1, ([x, y, z]) => [x > 0 ? (y > 1.2 ? 0.95 : 3.0) : (y > 1.2 ? -2.6 : -2.9), y, z * (y > 1.2 ? 0.68 : 1)])
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) b.box(-2.7 + i * 1.1, 0.5, side * 1.64, -1.66 + i * 1.1, 0.98, side * 1.7, PLATE, 0.95, ([x, y, z]) => [x, y, z + (y < 0.7 ? side * 0.05 : 0)])
    b.box(2.5, 0.99, -0.5, 2.72, 1.05, 0.5, EYE, 0.8)
  })
  b.part(1, () => {
    b.stick([-0.25, 1.4, 0], [-0.25, 1.52, 0], 0.95, 0.95, 8, GUNMETAL)
    b.box(-1.55, 1.52, -1.0, 1.15, 2.16, 1.0, PLATE, 1, ([x, y, z]) => [x > 0 ? (y > 1.8 ? 0.2 : 1.15) : (y > 1.8 ? -1.2 : -1.6), y, z * (y > 1.8 ? 0.55 : (x > 0 ? 0.62 : 1))])
    b.stick([-0.6, 2.14, 0], [-0.6, 2.34, 0], 0.2, 0.17, 6, GUNMETAL); b.box(-0.46, 2.2, -0.1, -0.4, 2.27, 0.1, EYE, 0.8)
  })
  b.part(6, () => {
    b.box(0.55, 1.66, -0.44, 1.2, 2.04, 0.44, GUNMETAL, 1, ([x, y, z]) => [x > 1 && y > 1.8 ? x - 0.2 : x, y, z])
    for (const z of [-0.22, 0.22]) { b.stick([1.1, 1.86, z], [2.0, 1.86, z], 0.1, 0.09, 5, PLATE); b.stick([2.0, 1.86, z], [4.1, 1.86, z], 0.062, 0.058, 5, GUNMETAL) }
  })
  return b.geometry()
}

function farScout() {
  const b = new Far()
  wheels(b, [1.2, 0.0, -1.2], 0.42, 0.78, 0.26, false, STEEL)
  b.part(0, () => {
    b.box(-1.7, 0.42, -0.6, 1.7, 0.75, 0.6, GUNMETAL)
    b.box(-1.85, 0.72, -0.98, 2.0, 1.12, 0.98, PLATE, 1, ([x, y, z]) => [x > 0 ? (y > 0.9 ? 0.75 : 2.0) : (y > 0.9 ? -1.6 : -1.85), y, z * (y > 0.9 ? 0.6 : 1)])
    b.box(1.72, 0.76, -0.4, 1.9, 0.82, 0.4, EYE, 0.8)
  })
  b.part(1, () => {
    b.stick([-0.2, 1.1, 0], [-0.2, 1.2, 0], 0.4, 0.4, 7, GUNMETAL)
    b.box(-0.68, 1.2, -0.36, 0.34, 1.54, 0.36, PLATE, 1, ([x, y, z]) => [x > 0 ? (y > 1.4 ? 0.02 : 0.34) : x, y, z * (y > 1.4 ? 0.7 : 1)])
    b.stick([-0.45, 1.54, 0], [-0.45, 1.72, 0], 0.09, 0.08, 5, GUNMETAL); b.box(-0.4, 1.6, -0.06, -0.35, 1.66, 0.06, EYE, 0.8)
  })
  b.part(6, () => { for (const z of [-0.14, 0.14]) b.stick([0.1, 1.36, z], [1.1, 1.36, z], 0.04, 0.034, 4, GUNMETAL) })
  return b.geometry()
}

function farHauler() {
  const b = new Far()
  wheels(b, [2.05, -1.0, -2.3], 0.58, 0.95, 0.34, false, STEEL)
  b.part(0, () => {
    b.box(-3.1, 0.7, -0.5, 2.6, 0.95, 0.5, GUNMETAL)
    b.box(0.95, 0.9, -1.12, 3.05, 1.85, 1.12, PLATE, 1, ([x, y, z]) => [x > 1.5 ? (y > 1.4 ? 1.95 : 3.05) : x, y, z * (y > 1.4 ? 0.72 : 1)])
    b.box(2.66, 1.12, -0.6, 2.84, 1.2, 0.6, EYE, 0.8)
    b.box(-3.2, 1.17, -1.15, 0.85, 1.29, 1.15, PLATE)
    b.box(-1.15, 1.29, -0.95, 0.6, 2.32, 0.95, STEEL, 0.9); b.box(-3.0, 1.29, -0.95, -1.35, 1.92, -0.05, OLIVE, 0.9)
    for (const x of [-2.7, -2.1, -1.6]) b.stick([x, 1.29, 0.5], [x, 2.08, 0.5], 0.26, 0.26, 7, PLATE)
  })
  return b.geometry()
}
