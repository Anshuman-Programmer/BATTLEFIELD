// Every building from farmhouse to town hall, in every stage from whole to rubble.
// The simulation says where the walls, windows and doors are; this file builds them, half a metre at a time,
// and adds what it does not need to know: cornices, sills, shutters, balconies, dormers, chimneys, a clock.
import { BUILDING, ROOF } from './field.js'
import { Builder, STUFF, fixed, lot, lots } from './solids.js'

const BLOCK = 0.5
const THICK = 0.36
/** What is left of a building, as the simulation counts it. */
export const STAGE = { WHOLE: 0, NO_WINDOWS: 1, NO_WALLS: 2, NO_ROOF: 3, COLLAPSED: 4 }
const { STONE, PLASTER, BRICK, TILE, SLATE, WOOD, IRON, GLASS, DARK, SACK } = STUFF
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)

/** Smooth noise along a line. */
function wave(x, seed) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f)
  return lot(i + seed * 131) * (1 - u) + lot(i + 1 + seed * 131) * u
}

/** The height of a gable above the walls. */
const ridge = (w, kind) => w.hd * (kind === BUILDING.WAREHOUSE ? 0.55 : kind === BUILDING.CHURCH ? 1.25 : 0.95)
const isBig = (kind) => kind >= BUILDING.TOWN_HALL && kind < BUILDING.FARMHOUSE

/**
 * How the walls of a building are dressed. walls: what they are made of; roof: tiles or slate; quoins: dressed corner stones;
 * courses: a band of stone at every floor; surround: stone all round the windows; arch: round arches over them;
 * piers: brick piers between them; shutters, balconies: how many windows have one, 0 to 1; cornice: 0 none to 2 heavy; dormers.
 */
function styleOf(kind, seed) {
  const l = (n) => lot(seed + n * 37)
  const plain = { walls: PLASTER, roof: SLATE, quoins: false, courses: false, surround: false, arch: false, piers: 0, shutters: 0, balconies: 0, cornice: 1, dormers: 0, shop: false, foot: true }
  switch (kind) {
    case BUILDING.HOUSE: {
      const brick = l(1) < 0.24, fine = l(2) < 0.4
      return { ...plain, walls: brick ? BRICK : PLASTER, roof: l(3) < 0.35 ? SLATE : TILE, quoins: brick || (fine && l(4) < 0.6), courses: fine, surround: fine, shutters: !fine && l(5) < 0.6 ? 0.9 : 0, balconies: fine && l(6) < 0.35 ? 0.5 : 0, dormers: l(7) < 0.4 ? 1 : 0, shop: l(8) < 0.3 }
    }
    case BUILDING.FARMHOUSE: return { ...plain, walls: l(1) < 0.3 ? STONE : PLASTER, roof: l(3) < 0.3 ? SLATE : TILE, shutters: 0.85, dormers: l(7) < 0.3 ? 1 : 0 }
    case BUILDING.BARN: return { ...plain, walls: WOOD, roof: l(3) < 0.35 ? SLATE : TILE, cornice: 0, foot: false }
    case BUILDING.CHURCH: return { ...plain, walls: STONE, arch: true, cornice: 1 }
    case BUILDING.STATION: return { ...plain, quoins: true, courses: true, surround: true }
    case BUILDING.WAREHOUSE: return { ...plain, walls: BRICK, roof: l(3) < 0.35 ? SLATE : TILE, piers: 4.4 }
    case BUILDING.FACTORY: return { ...plain, walls: BRICK, piers: 4.4 }
    case BUILDING.TOWN_HALL: return { ...plain, walls: STONE, courses: true, surround: true, arch: true, cornice: 2, dormers: 1 }
    case BUILDING.APARTMENTS: {
      const brick = l(1) < 0.4
      return { ...plain, walls: brick ? BRICK : PLASTER, roof: l(3) < 0.5 ? TILE : SLATE, quoins: true, courses: true, surround: !brick || l(4) < 0.5, balconies: 0.3, cornice: 2, dormers: 2, shop: l(8) < 0.5 }
    }
    case BUILDING.SCHOOL: return { ...plain, walls: BRICK, quoins: true, courses: true, surround: true, cornice: 2, dormers: 1 }
    case BUILDING.HOSPITAL: return { ...plain, courses: true, cornice: 1, balconies: 0.35 }
    case BUILDING.HOTEL: return { ...plain, quoins: true, courses: true, surround: true, balconies: 0.55, cornice: 2, dormers: 3 }
    case BUILDING.MILL: return { ...plain, walls: BRICK, roof: SLATE, piers: 3.5, cornice: 2 }
    default: return { ...plain, walls: BRICK, piers: 3.5, arch: true, cornice: 2 }
  }
}

/** A box that leans against a wall: no back, and it can do without its ends. */
function slab(b, x0, y0, x1, y1, z0, z1, stuff, shade = 1, ends = true) {
  b.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], stuff, shade)
  b.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], stuff, shade)
  b.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], stuff, shade * 0.85)
  if (!ends) return
  b.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], stuff, shade)
  b.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], stuff, shade)
}
/** A flat piece in the plane of the wall. */
const sheet = (b, x0, y0, x1, y1, z, stuff, shade = 1) => b.face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], stuff, shade)
/** A thin iron bar without its ends. */
function bar(b, a, c, half = 0.02) {
  const flat = Math.abs(c[1] - a[1]) < 0.01, alongX = Math.abs(c[0] - a[0]) > Math.abs(c[2] - a[2])
  const p = flat ? [0, half, 0] : [half, 0, 0], q = flat && alongX ? [0, 0, half] : flat ? [half, 0, 0] : [0, 0, half]
  const at = (e, i, j) => e.map((v, k) => v + p[k] * i + q[k] * j)
  for (const [i, j, m, n] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) b.face([at(a, i, j), at(a, m, n), at(c, m, n), at(c, i, j)], IRON)
}

/** An iron railing round three sides of a balcony that sticks out `deep` metres. */
function railing(b, l, r, y, deep, tall = 0.95) {
  const z = deep - 0.05
  bar(b, [l, y + tall, z], [r, y + tall, z], 0.03); bar(b, [l, y + 0.1, z], [r, y + 0.1, z])
  for (const x of [l, r]) { bar(b, [x, y + tall, 0], [x, y + tall, z], 0.03); bar(b, [x, y, z], [x, y + tall, z], 0.035) }
  const n = Math.round((r - l) / 0.24)
  for (let i = 1; i < n; i++) bar(b, [l + ((r - l) * i) / n, y + 0.1, z], [l + ((r - l) * i) / n, y + tall, z], 0.012)
  for (const x of [l, r]) for (let k = 1; k < 4; k++) bar(b, [x, y + 0.05, (z * k) / 4], [x, y + tall, (z * k) / 4], 0.012)
}

/** A row of wedges over a round-headed window, and what fills the arch. */
function arch(b, x, y, half, stuff, fill) {
  const n = 7, r = half + 0.24, rise = 0.62
  const at = (k, s, z) => [x - Math.cos((k / n) * Math.PI) * s, y + Math.sin((k / n) * Math.PI) * s * rise, z]
  for (let k = 0; k < n; k++) {
    b.face([at(k + 1, half, 0.09), at(k, half, 0.09), at(k, r, 0.09), at(k + 1, r, 0.09)], stuff, k % 2 ? 1 : 0.93)
    b.face([at(k + 1, r, 0.09), at(k, r, 0.09), at(k, r, 0), at(k + 1, r, 0)], stuff)
    b.face([[x, y, 0.02], at(k + 1, half, 0.02), at(k, half, 0.02)].reverse(), fill, 0.8)
  }
}

/** A clock on a stone plate. Every tower stopped at a time of its own. */
function clock(b, y, r, seed) {
  const ring = (k, n, s, z) => [Math.sin((k / n) * Math.PI * 2) * s, y + Math.cos((k / n) * Math.PI * 2) * s, z]
  slab(b, -r - 0.35, y - r - 0.35, r + 0.35, y + r + 0.35, 0, 0.1, STONE, 0.8)
  for (let k = 0; k < 24; k++) {
    b.face([[0, y, 0.15], ring(k + 1, 24, r * 0.88, 0.15), ring(k, 24, r * 0.88, 0.15)], PLASTER, 1.15)
    b.face([ring(k, 24, r * 0.88, 0.2), ring(k + 1, 24, r * 0.88, 0.2), ring(k + 1, 24, r, 0.2), ring(k, 24, r, 0.2)], IRON)
    b.face([ring(k, 24, r, 0.2), ring(k + 1, 24, r, 0.2), ring(k + 1, 24, r, 0.1), ring(k, 24, r, 0.1)], IRON)
  }
  const hand = (turn, from, to, half, z) => {
    const s = Math.sin(turn), c = Math.cos(turn)
    b.face([[s * from - c * half, y + c * from + s * half, z], [s * from + c * half, y + c * from - s * half, z], [s * to + c * half, y + c * to - s * half, z], [s * to - c * half, y + c * to + s * half, z]], DARK)
  }
  for (let k = 0; k < 12; k++) hand((k / 6) * Math.PI, r * 0.66, r * 0.84, k % 3 ? 0.035 : 0.06, 0.17)
  const hour = lot(seed) * 12
  hand((hour / 6) * Math.PI, -0.15, r * 0.5, 0.06, 0.18); hand(hour * Math.PI * 2, -0.2, r * 0.76, 0.04, 0.19)
}

/**
 * One wall: a sheet of blocks with holes for windows, doors and shells, thick enough to see its edge. Blocks that are
 * whole and lie side by side are drawn as one. `hides(x, y)` tells where another part of the building covers it.
 */
function wall(b, { half, tall, gable, openings, home, seed, style, floors, front, top: roof, hides, face }) {
  const { stage, kind } = home, stuff = style.walls, shut = stage === STAGE.WHOLE
  const cols = Math.round((half * 2) / BLOCK), rows = Math.round((tall + gable) / BLOCK)
  const wide = (y) => (y <= tall ? half : gable ? Math.max(half * (1 - (y - tall) / gable), 0) : half)
  const holes = []
  if (stage === STAGE.NO_WALLS || stage === STAGE.NO_ROOF) {
    const n = Math.round((1 + Math.floor(lot(seed + 3) * 2.4)) * Math.max(1, (half * tall) / 45))
    for (let i = 0; i < n; i++) holes.push([(lot(seed + 10 + i) - 0.5) * half * 1.7, tall * (0.1 + 0.85 * lot(seed + 200 + i)), 0.8 + 1.5 * lot(seed + 300 + i)])
  }
  // High walls break in wider bites, and nothing of a fallen house stands higher than a man can throw a stone.
  const bite = Math.max(1, tall / 8), low = Math.min(tall, 7)
  /** The broken upper edge. Corners stand longest. */
  const top = (x) => {
    if (stage < STAGE.NO_WALLS) return 1e9
    const corner = Math.pow(Math.abs(x) / half, 3)
    const n = wave(x / (1.6 * bite) + 40, seed) * 0.65 + wave(x / 0.6 + 90, seed + 5) * 0.35 / bite + (0.175 - 0.175 / bite)
    if (stage === STAGE.NO_WALLS) return tall * (0.72 + 0.9 * n)
    if (stage === STAGE.NO_ROOF) return (tall + gable * 0.8) * (0.16 + 0.75 * n + 0.32 * corner)
    return low * (0.62 * n - 0.14 + 0.25 * corner)
  }
  const isOpen = (x, y) => openings.some((o) => Math.abs(x - o.along) < o.wide / 2 && y > o.sill && y < o.sill + o.tall)
  const gone = (i, j) => {
    const x = -half + (i + 0.5) * BLOCK, y = (j + 0.5) * BLOCK
    return y > top(x) || holes.some(([hx, hy, r]) => Math.hypot(x - hx, y - hy) < r * (0.75 + 0.5 * lot(seed + i * 7 + j * 13)))
  }
  const map = Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) => {
    const x = -half + (i + 0.5) * BLOCK, y = j * BLOCK
    if (Math.abs(x) > wide(y) + 0.24 || hides(x, y + 0.25)) return 2
    return gone(i, j) ? 1 : isOpen(x, y + 0.25) ? 2 : 0
  }))
  const at = (i, j) => (i < 0 || j < 0 || i >= cols || j >= rows ? 2 : map[j][i])
  // Masonry stands only on masonry: whatever has lost its way down to the ground has fallen.
  if (stage >= STAGE.NO_WALLS) {
    const firm = new Set(), queue = []
    const reach = (i, j) => { const k = j * cols + i; if (at(i, j) === 0 && !firm.has(k)) { firm.add(k); queue.push([i, j]) } }
    for (let i = 0; i < cols; i++) reach(i, 0)
    while (queue.length) { const [i, j] = queue.pop(); reach(i + 1, j); reach(i - 1, j); reach(i, j + 1); reach(i, j - 1) }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (map[j][i] === 0 && !firm.has(j * cols + i)) map[j][i] = 1
  }
  const isRagged = (i, j) => at(i, j) === 1 || at(i - 1, j) === 1 || at(i, j - 1) === 1 || at(i - 1, j - 1) === 1
  /** Corners next to a shell hole are ragged, all others straight. */
  const point = (i, j, z) => {
    let x = -half + i * BLOCK, y = j * BLOCK
    if (isRagged(i, j)) {
      x += (lot(seed + i * 71 + j * 37) - 0.5) * 0.42
      y += j ? (lot(seed + i * 17 + j * 91) - 0.5) * 0.42 : 0
    }
    const w = wide(y)
    return [clamp(x, -w, w), y, z]
  }
  const core = stuff === WOOD ? WOOD : stuff === STONE ? STONE : BRICK, inner = stuff === WOOD ? WOOD : PLASTER
  /** A rectangle of blocks: its face, its back, and its edges where nothing joins them. */
  const patch = (i, j, m, n) => {
    const o = [point(i, j, 0), point(m, j, 0), point(m, n, 0), point(i, n, 0)]
    b.face(o, stuff)
    // While the glass is in nobody can see inside.
    if (shut) return
    const k = [point(i, j, -THICK), point(m, j, -THICK), point(m, n, -THICK), point(i, n, -THICK)]
    b.face([k[1], k[0], k[3], k[2]], inner, 0.55)
  }
  // The edges, in runs as long as they are straight.
  const edge = (i, j, m, n, shade) => {
    const p = point(i, j, 0), q = point(m, n, 0)
    b.face([p, q, [q[0], q[1], -THICK], [p[0], p[1], -THICK]], core, shade)
  }
  const isPlain = (i, j) => at(i, j) === 0 && !isRagged(i, j) && !isRagged(i + 1, j) && !isRagged(i, j + 1) && !isRagged(i + 1, j + 1) && Math.max(Math.abs(-half + i * BLOCK), Math.abs(-half + (i + 1) * BLOCK)) <= wide((j + 1) * BLOCK) + 1e-6
  const plain = map.map((row, j) => row.map((_, i) => isPlain(i, j)))
  const done = map.map((row) => row.map(() => false))
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (at(i, j) || done[j][i]) continue
    let m = i + 1, n = j + 1
    if (plain[j][i]) {
      while (m < cols && plain[j][m] && !done[j][m]) m++
      const full = (row) => { for (let k = i; k < m; k++) if (!plain[row][k] || done[row][k]) return false; return true }
      while (n < rows && full(n)) n++
    }
    for (let q = j; q < n; q++) for (let p = i; p < m; p++) done[q][p] = true
    patch(i, j, m, n)
  }
  const run = (count, others, needs, draw) => {
    for (let o = 0; o < others; o++) for (let i = 0; i < count; i++) {
      if (!needs(i, o)) continue
      let m = i + 1
      if (needs(i, o) === 2) while (m < count && needs(m, o) === 2) m++
      draw(i, m, o)
      i = m - 1
    }
  }
  const bare = (i, j, a, c) => (at(i, j) === 0 && at(a, c) ? (plain[j][i] ? 2 : 1) : 0)
  run(cols, rows, (i, j) => bare(i, j, i, j + 1), (i, m, j) => edge(i, j + 1, m, j + 1))
  run(cols, rows, (i, j) => (j ? bare(i, j, i, j - 1) : 0), (i, m, j) => edge(m, j, i, j, 0.7))
  run(rows, cols, (j, i) => bare(i, j, i + 1, j), (j, m, i) => edge(i + 1, m, i + 1, j, 0.85))
  run(rows, cols, (j, i) => bare(i, j, i - 1, j), (j, m, i) => edge(i, j, i, m, 0.85))

  // --- What is fixed to the wall, wherever the wall still stands ---
  const last = Math.round(tall / BLOCK) - 1
  const colOf = (x) => clamp(Math.floor((x + half) / BLOCK), 0, cols - 1)
  /** A band of stone `deep` metres proud from `y` up, broken where the wall is. */
  const band = (y, high, deep, made = STONE, shade = 1) => {
    const row = clamp(Math.floor((y + 0.01) / BLOCK), 0, rows - 1)
    for (let i = 0; i < cols; i++) {
      if (at(i, row)) continue
      let m = i
      while (m < cols && at(m, row) === 0) m++
      slab(b, i ? -half + i * BLOCK : -half - deep, y, m < cols ? -half + m * BLOCK : half + deep, y + high, 0, deep, made, shade)
      i = m
    }
  }
  if (stage === STAGE.COLLAPSED) return (x) => at(colOf(x), last) === 0
  const masonry = stuff !== WOOD, step = tall / floors, trim = stuff === STONE ? 0.9 : 1
  if (style.foot && masonry) band(0, 0.5, 0.06, STONE, 0.88)
  if (style.courses) for (let f = 1; f < floors; f++) band(f * step + 0.05, f === 1 ? 0.24 : 0.16, 0.08, STONE, trim)
  if (style.cornice && !(gable && face % 2)) {
    // Under the eaves, or below the parapet of a flat roof.
    const y = roof === ROOF.FLAT ? tall - 0.62 : tall - 0.52
    band(y, 0.16, 0.1, masonry && core === BRICK && kind !== BUILDING.HOUSE && stuff === BRICK ? BRICK : STONE, trim)
    if (style.cornice > 1) {
      band(y + 0.16, 0.16, 0.24, STONE, trim)
      // Blocks that seem to carry it.
      for (let x = -half + 0.3; x < half; x += 0.75) if (at(colOf(x), last - 1) === 0) slab(b, x - 0.08, y - 0.12, x + 0.08, y + 0.16, 0, 0.19, STONE, trim)
    } else band(y + 0.16, 0.08, 0.15, STONE, trim)
  }
  if (roof === ROOF.FLAT) for (let i = 0; i < cols; i++) {
    if (at(i, last)) continue
    let m = i
    while (m < cols && at(m, last) === 0) m++
    if (stage < STAGE.NO_WALLS) b.box(-half + i * BLOCK, tall, -THICK - 0.06, -half + m * BLOCK, tall + 0.1, 0.09, STONE)
    i = m
  }
  if (style.quoins) for (const e of [-1, 1]) for (let j = 1; j < last; j++) {
    const i = e < 0 ? 0 : cols - 1
    if (at(i, j)) continue
    const long = j % 2 ? 0.62 : 0.36, x = e * half
    slab(b, Math.min(x + e * 0.045, x - e * long), j * BLOCK + 0.02, Math.max(x + e * 0.045, x - e * long), (j + 1) * BLOCK - 0.02, 0, 0.045, STONE, j % 2 ? 1 : 0.94)
  }
  if (style.piers) {
    // Between the windows, from the ground to the cornice.
    const n = Math.max(Math.floor((half * 2 - 1.2) / style.piers), 1)
    for (let k = 0; k <= n; k++) {
      const x = clamp((k - n / 2) * style.piers, -half + 0.3, half - 0.3), i = colOf(x)
      if (openings.some((o) => Math.abs(o.along - x) < o.wide / 2 + 0.3)) continue
      let j = 0
      while (j < last && at(i, j) === 0) j++
      if (j > 1) slab(b, x - 0.28, 0, x + 0.28, Math.min(j * BLOCK, tall - 0.55), 0, 0.13, BRICK)
    }
  }
  for (const o of openings) fill(o)

  /** Sills, lintels, frames and glass, doors and what belongs to them. */
  function fill(o) {
    const i = colOf(o.along), below = Math.round(o.sill / BLOCK) - 1, above = Math.round((o.sill + o.tall) / BLOCK)
    const l = o.along - o.wide / 2, r = o.along + o.wide / 2, t = o.sill + o.tall, luck = lot(seed + i * 3 + above * 101)
    const stands = at(i, above) === 0, floor = Math.round((o.sill - 1) / step), whole = shut
    const broad = style.surround ? 0.16 : 0
    if (stands && masonry) {
      // No room for an arch right below the cornice.
      if (style.arch && !o.door && t + 0.6 < tall - 0.6) arch(b, o.along, t, o.wide / 2, stuff === BRICK ? BRICK : STONE, stuff)
      else slab(b, l - 0.18 - broad * 0.4, t, r + 0.18 + broad * 0.4, t + 0.24, -0.05, 0.07, STONE)
      // The best rooms are on the first floor, and have a little roof over each window.
      if (style.surround && isBig(kind) && floor === 1 && !style.arch) slab(b, l - 0.32, t + 0.3, r + 0.32, t + 0.42, 0, 0.24, STONE)
    }
    if (!o.door && at(i, below) === 0 && masonry) slab(b, l - 0.12 - broad * 0.6, o.sill - 0.12, r + 0.12 + broad * 0.6, o.sill, -0.05, 0.13, STONE)
    if (broad && stands) for (const [x, e] of [[l, -1], [r, 1]]) if (at(colOf(x + e * 0.25), below + 1) === 0) {
      // Its ends are hidden by the sill and the lintel.
      const x0 = Math.min(x, x + e * broad), x1 = Math.max(x, x + e * broad), u = e < 0 ? x0 : x1
      sheet(b, x0, o.sill, x1, t, 0.05, STONE, trim)
      b.face(e < 0 ? [[u, o.sill, 0], [u, o.sill, 0.05], [u, t, 0.05], [u, t, 0]] : [[u, o.sill, 0.05], [u, o.sill, 0], [u, t, 0], [u, t, 0.05]], STONE, trim)
    }
    if (!stands || stage > STAGE.NO_WALLS) return
    if (o.door) return door(o, l, r, t, i)
    const isFront = face === 0
    const balcony = style.balconies && floor > 0 && (isFront || kind === BUILDING.APARTMENTS) && face !== 2 && at(i, below) === 0 && stage < STAGE.NO_WALLS && lot(home.lot + Math.round(o.along * 2) * 13 + face * 7) < style.balconies
    if (balcony) {
      const y = o.sill - 0.55, x0 = l - 0.55, x1 = r + 0.55
      b.box(x0, y - 0.14, 0, x1, y, 0.95, STONE)
      for (const x of [x0 + 0.25, x1 - 0.25]) b.face([[x, y - 0.14, 0], [x, y - 0.14, 0.75], [x, y - 0.6, 0]], STONE, 0.9), slab(b, x - 0.07, y - 0.34, x + 0.07, y - 0.14, 0, 0.6, STONE, 0.9)
      railing(b, x0 + 0.05, x1 - 0.05, y, 0.95)
    }
    if (style.shutters && !balcony && lot(home.lot + 3) < style.shutters) {
      const half = o.wide / 2
      for (const e of [-1, 1]) {
        if (stage && lot(seed + i * 5 + above + e) < 0.2 + 0.2 * stage) continue
        const x = e < 0 ? l - half - 0.02 : r + 0.02
        slab(b, x, o.sill, x + half, t, 0.01, 0.06, WOOD, 0.8)
        for (const y of [0.18, 0.5, 0.82]) sheet(b, x + 0.03, o.sill + o.tall * y - 0.04, x + half - 0.03, o.sill + o.tall * y + 0.04, 0.075, WOOD, 1.1)
      }
    }
    if (!whole && luck < 0.35) return
    if (whole) sheet(b, l, o.sill, r, t, -0.2, GLASS)
    // Some have been boarded up.
    if (luck > 0.93 && masonry) {
      for (let k = 0; k < 4; k++) { const y = o.sill + (o.tall * (k + 0.1)) / 4, d = (lot(seed + k + i) - 0.5) * 0.12; b.face([[l - 0.05, y + d, 0.02], [r + 0.05, y - d, 0.02], [r + 0.05, y - d + o.tall * 0.2, 0.02], [l - 0.05, y + d + o.tall * 0.2, 0.02]], WOOD, 0.9 + 0.1 * (k % 2)) }
      return
    }
    const f = 0.045, bars = Math.max(Math.round(o.wide / 0.6), 1), z = -0.15
    sheet(b, l, o.sill, l + 0.07, t, z, WOOD, 1.2); sheet(b, r - 0.07, o.sill, r, t, z, WOOD, 1.2)
    sheet(b, l + 0.07, t - 0.07, r - 0.07, t, z, WOOD, 1.2); sheet(b, l + 0.07, o.sill, r - 0.07, o.sill + 0.07, z, WOOD, 1.2)
    for (let k = 1; k < bars; k++) sheet(b, l + (o.wide * k) / bars - f / 2, o.sill, l + (o.wide * k) / bars + f / 2, t, z - 0.005, WOOD, 1.2)
    for (const y of o.tall > 1.7 ? [0.35, 0.7] : [0.55]) sheet(b, l, o.sill + o.tall * y, r, o.sill + o.tall * y + f, z - 0.01, WOOD, 1.2)
  }

  function door(o, l, r, t, i) {
    const grand = isBig(kind), gate = o.wide > 2.5
    if (shut || lot(seed + i) < 0.4) {
      const high = !gate && t > 2.3 ? t - 0.5 : t
      b.box(l, 0, -0.28, r, high, -0.2, WOOD, 0.8)
      // Two leaves with panels, or planks with a brace.
      const leaves = o.wide > 1.4 ? 2 : 1, w = (r - l) / leaves
      for (let k = 0; k < leaves; k++) {
        if (gate) { sheet(b, l + k * w + 0.1, 0.25, l + (k + 1) * w - 0.06, 0.45, -0.18, WOOD, 1.1); sheet(b, l + k * w + 0.1, high - 0.6, l + (k + 1) * w - 0.06, high - 0.4, -0.18, WOOD, 1.1) }
        else for (const [y0, y1] of [[0.15, 0.85], [1.0, high - 0.15]]) sheet(b, l + k * w + 0.12, y0, l + (k + 1) * w - 0.12, y1, -0.185, WOOD, 1.05)
        if (k) sheet(b, l + k * w - 0.02, 0, l + k * w + 0.02, high, -0.175, DARK)
      }
      if (high < t) { sheet(b, l, high, r, t, -0.21, GLASS); for (let k = 1; k < 4; k++) sheet(b, l + ((r - l) * k) / 4 - 0.02, high, l + ((r - l) * k) / 4 + 0.02, t, -0.19, WOOD, 1.1) }
    }
    if (gate || stuff === WOOD) return
    if (!style.surround) for (const [x, e] of [[l, -1], [r, 1]]) slab(b, Math.min(x, x + e * 0.15), 0, Math.max(x, x + e * 0.15), t, 0, 0.06, STONE)
    // Steps down to the ground. The public buildings stand higher.
    const steps = grand && kind !== BUILDING.APARTMENTS && kind !== BUILDING.MILL && kind !== BUILDING.BREWERY ? 3 : 1
    for (let k = 0; k < steps; k++) slab(b, l - 0.35 - k * 0.3, -1.1, r + 0.35 + k * 0.3, -0.02 - k * 0.15, 0, 0.55 + k * 0.32, STONE, 1 - k * 0.04)
    if (stage > STAGE.NO_WINDOWS) return
    if (kind === BUILDING.HOTEL || kind === BUILDING.HOSPITAL) {
      // A canopy on iron arms.
      b.box(l - 0.9, t + 0.5, 0, r + 0.9, t + 0.62, 2.1, SLATE, 0.8)
      for (const x of [l - 0.8, r + 0.8]) { b.beam([x, t + 1.7, 0], [x, t + 0.6, 1.9], 0.025, IRON); b.stick([x, -0.6, 1.95], [x, t + 0.5, 1.95], 0.07, 0.07, 7, IRON, 1, false) }
    } else if (grand || style.surround) {
      // Two flat columns and a gable of stone.
      const w = grand ? 0.34 : 0.2, y = t + 0.26, out = grand ? 0.3 : 0.2
      for (const x of [l - 0.16 - w, r + 0.16]) slab(b, x, 0, x + w, y, 0, out * 0.6, STONE)
      slab(b, l - 0.3 - w, y, r + 0.3 + w, y + 0.22, 0, out, STONE)
      const x0 = l - 0.3 - w, x1 = r + 0.3 + w, m = o.along, up = y + 0.22 + (x1 - x0) * 0.2
      b.face([[x0, y + 0.22, out * 0.6], [x1, y + 0.22, out * 0.6], [m, up, out * 0.6]], STONE, 0.92)
      b.face([[x0, y + 0.22, out], [m, up + 0.05, out], [m, up + 0.05, 0], [x0, y + 0.22, 0]], STONE)
      b.face([[m, up + 0.05, out], [x1, y + 0.22, out], [x1, y + 0.22, 0], [m, up + 0.05, 0]], STONE)
    } else if (kind === BUILDING.HOUSE || kind === BUILDING.FARMHOUSE) {
      // A little roof of tiles over the door.
      b.face([[l - 0.35, t + 0.3, 0.75], [r + 0.35, t + 0.3, 0.75], [r + 0.35, t + 0.72, 0], [l - 0.35, t + 0.72, 0]], style.roof)
      for (const x of [l - 0.25, r + 0.25]) b.beam([x, t - 0.35, 0.03], [x, t + 0.3, 0.65], 0.04, WOOD)
    }
  }
  if (front && style.shop && stage < STAGE.NO_WALLS) {
    // A shop: a board along the front, and a sign that hangs out over the street.
    const y = step - 0.42, x = half - 0.9
    if (masonry && at(colOf(-half + 0.6), Math.floor(y / BLOCK)) === 0) slab(b, -half + 0.5, y, half - 0.5, y + 0.4, 0, 0.09, WOOD, 0.75), slab(b, -half + 0.42, y + 0.4, half - 0.42, y + 0.48, 0, 0.18, WOOD)
    bar(b, [x, y + 0.95, 0], [x, y + 0.95, 1.15], 0.025)
    b.box(x - 0.03, y + 0.2, 0.3, x + 0.03, y + 0.88, 1.1, WOOD, 0.9)
  }
  if (roof === ROOF.SPIRE && kind === BUILDING.TOWN_HALL && [-1.5, 1.5].every((x) => [21, 23.4].every((y) => at(colOf(x), Math.floor(y / BLOCK)) === 0))) clock(b, tall - 1.9, 1.35, home.lot)
  // Whether the wall still carries a roof at `x`.
  return (x) => at(colOf(x), last) === 0 || hides(x, tall - 0.3)
}

/**
 * A sloping sheet of roof with whatever holes the stage calls for, on rafters that show through them.
 * `inset`: how much each end draws in on the way up, for roofs that slope on all sides.
 */
function slope(b, { long, from, to, stage, seed, stuff, eaves = 0.35, inset = 0, carried = () => true }) {
  const rise = [to[0] - from[0], to[1] - from[1]], run = Math.hypot(...rise)
  // Long roofs are laid in larger pieces: from as far away as one sees all of them, nobody can tell.
  const coarse = long > 9 ? 1.6 : 1, cols = Math.round((long * 2) / BLOCK / coarse), rows = Math.max(Math.round(run / BLOCK / coarse), 1), size = (long * 2) / cols
  const wreck = [0.0, 0.16, 0.42, 0.86, 1][stage]
  const lift = [-rise[1] / run, rise[0] / run]
  const out = lift[1] < 0 ? -1 : 1
  const flip = rise[0] < 0
  const sheet = (p, s, k) => b.face(flip ? p : [...p].reverse(), s, k)
  const wide = (t) => Math.max(long - (inset * t) / run, 0) + (inset ? 0 : 0.22)
  const place = (x, t, h) => [x, from[1] + (rise[1] / run) * t + lift[1] * out * h, from[0] + (rise[0] / run) * t + lift[0] * out * h]
  if (!wreck) {
    // Whole: one sheet, its lower edge, and the boards under the eaves.
    const p = (e, t, h) => place(e * wide(t), t, h)
    sheet([p(-1, -eaves, 0.14), p(1, -eaves, 0.14), p(1, run, 0.14), p(-1, run, 0.14)], stuff)
    sheet([p(-1, -eaves, 0), p(1, -eaves, 0), p(1, -eaves, 0.14), p(-1, -eaves, 0.14)], stuff, 0.8)
    if (eaves) sheet([p(1, -eaves, 0), p(-1, -eaves, 0), p(-1, 0.1, 0), p(1, 0.1, 0)], WOOD, 0.6)
    if (!inset) for (const e of [-1, 1]) {
      const q = [p(e, -eaves, 0), p(e, run, 0), p(e, run, 0.14), p(e, -eaves, 0.14)]
      sheet(e < 0 ? q : q.reverse(), WOOD, 0.9)
      if (eaves) sheet(e > 0 ? [place(long, -eaves, 0), place(long, run, 0), p(e, run, 0), p(e, -eaves, 0)] : [p(e, -eaves, 0), p(e, run, 0), place(-long, run, 0), place(-long, -eaves, 0)], WOOD, 0.55)
    }
    return
  }
  const isGone = (i, j) => {
    const n = wave(i / 4.1 + 13, seed + Math.floor(j / 3)) * 0.4 + wave(i / 2.2 + j / 2.7, seed + 9) * 0.35 + lot(seed + i * 31 + j * 57) * 0.25
    return n < wreck * 0.72 + 0.1 * (stage > 1 ? 1 : 0) - (stage === STAGE.NO_ROOF && Math.abs(i / cols - 0.5) > 0.42 ? 0.25 : 0)
  }
  // Beyond the hips there is nothing, and nothing is missing either.
  const beyond = (i, j) => inset > 0 && Math.abs(-long + (i + 0.5) * size) > wide((j / rows) * run) + 0.24
  const map = Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) => beyond(i, j) || isGone(i, j)))
  const at = (i, j) => i < 0 || j < 0 || i >= cols || j >= rows || map[j][i]
  // Nothing hangs in the air: a tile needs neighbours, and something below it.
  for (let pass = 0; pass < 4; pass++) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const held = (!at(i - 1, j) || beyond(i - 1, j)) + (!at(i + 1, j) || beyond(i + 1, j)) + !at(i, j - 1) + !at(i, j + 1)
    if (held < 2 || (j && at(i, j - 1) && at(i - 1, j - 1) && at(i + 1, j - 1))) map[j][i] = true
  }
  // Once the roof is down, only what still rests on a wall is left of it.
  if (stage === STAGE.NO_ROOF) for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (j ? at(i, j - 1) : !carried(-long + (i + 0.5) * size)) map[j][i] = true
  const isRagged = (i, j) => i > 0 && i < cols && j > 0 && (at(i, j) || at(i - 1, j) || at(i, j - 1) || at(i - 1, j - 1))
  /** Broken roofs hang through in the middle, rafters and all. */
  const sag = (x) => (inset ? 0 : 0.16 * Math.sin(((x + long) / (long * 2)) * Math.PI) * lot(seed + 2) * stage)
  const point = (i, j, h) => {
    const ragged = isRagged(i, j)
    const x = -long + i * size + (ragged ? (lot(seed + i * 5 + j * 111) - 0.5) * 0.3 : 0)
    const t = (j / rows) * run + (ragged ? (lot(seed + i * 77 + j * 3) - 0.5) * 0.3 : 0) - (j === 0 ? eaves : 0)
    const p = place(inset ? clamp(j ? x : x * (wide(-eaves) / long), -wide(t), wide(t)) : x + (i === 0 ? -0.22 : i === cols ? 0.22 : 0), t, h)
    p[1] -= sag(-long + i * size)
    return p
  }
  const isPlain = (i, j) => !at(i, j) && !isRagged(i, j) && !isRagged(i + 1, j) && !isRagged(i, j + 1) && !isRagged(i + 1, j + 1) && j > 0 && Math.max(Math.abs(-long + i * size), Math.abs(-long + (i + 1) * size)) <= wide(((j + 1) / rows) * run)
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if (at(i, j)) continue
    // Whole tiles above each other are drawn as one strip.
    let n = j + 1
    if (isPlain(i, j)) while (n < rows && isPlain(i, n)) n++
    const o = [point(i, j, 0.14), point(i + 1, j, 0.14), point(i + 1, n, 0.14), point(i, n, 0.14)]
    const k = [point(i, j, 0), point(i + 1, j, 0), point(i + 1, n, 0), point(i, n, 0)]
    sheet(o, stuff)
    sheet([k[1], k[0], k[3], k[2]], WOOD, 0.4)
    if (at(i, j - 1)) sheet([k[0], k[1], o[1], o[0]], stuff, 0.8)
    if (at(i, n) && n < rows) sheet([o[3], o[2], k[2], k[3]], stuff, 0.8)
    if (at(i + 1, j) && !beyond(i + 1, j)) sheet([o[1], k[1], k[2], o[2]], stuff, 0.8)
    if (at(i - 1, j) && !beyond(i - 1, j)) sheet([k[0], o[0], o[3], k[3]], stuff, 0.8)
    j = n - 1
  }
  for (let x = -long + 0.4; x < long; x += 0.85 * coarse) {
    if (stage === STAGE.NO_ROOF && (!carried(x) || lot(seed + Math.round(x * 9)) < 0.45)) continue
    // Towards the hips the rafters get shorter.
    const most = inset ? Math.min((long - Math.abs(x)) / inset, 1) : 1
    const stop = Math.min(stage === STAGE.NO_ROOF ? 0.45 + 0.55 * lot(seed + Math.round(x * 5)) : 1, most)
    const y = from[1] - 0.12 - sag(x)
    if (stop * run > 0.5) b.beam([x, y, from[0]], [x, y + rise[1] * stop, from[0] + rise[0] * stop], 0.07, WOOD, 0.9)
  }
}

/** A window that looks out of a roof which rises `steep` metres for each metre inwards; the wall of the house is at z 0. */
function dormer(b, x, tall, steep, stuff, front, seed) {
  const y0 = tall + steep * front, w = 0.72, h = 1.35, g = 0.55, z = -front
  const back = (y) => z - (y - y0) / steep
  sheet(b, x - w, y0 - 0.05, x + w, y0 + h, z, PLASTER)
  b.face([[x - w, y0 + h, z], [x + w, y0 + h, z], [x, y0 + h + g, z]], PLASTER)
  for (const e of [-1, 1]) {
    const p = [[x + e * w, y0, z], [x + e * w, y0 + h, back(y0 + h)], [x + e * w, y0 + h, z]]
    b.face(e > 0 ? p : p.reverse(), stuff, 0.9)
    const lip = 0.2, drop = (lip * g) / w
    const q = [[x + e * (w + lip), y0 + h - drop, z + 0.2], [x + e * (w + lip), y0 + h - drop, back(y0 + h - drop)], [x, y0 + h + g, back(y0 + h + g)], [x, y0 + h + g, z + 0.2]].map(([a, y, c]) => [a, y + 0.08, c])
    b.face(e > 0 ? q : q.reverse(), stuff)
    const low = [q[0], q[3], [q[3][0], q[3][1] - 0.12, q[3][2]], [q[0][0], q[0][1] - 0.12, q[0][2]]]
    b.face(e > 0 ? low.reverse() : low, WOOD, 1.1)
  }
  const l = x - 0.42, r = x + 0.42, s = y0 + 0.2, t = y0 + h - 0.1
  sheet(b, l, s, r, t, z + 0.01, lot(seed) < 0.75 ? GLASS : DARK)
  slab(b, l - 0.12, s - 0.1, r + 0.12, s, z, z + 0.1, STONE)
  for (const [x0, y0, x1, y1] of [[l - 0.07, s, l, t], [r, s, r + 0.07, t], [l - 0.07, t, r + 0.07, t + 0.08], [x - 0.025, s, x + 0.025, t], [l, (s + t) / 2, r, (s + t) / 2 + 0.05]]) sheet(b, x0, y0, x1, y1, z + 0.03, WOOD, 1.2)
}

/** A stack of chimney pots on brick, from inside the roof up to `tall`. */
function chimney(b, x, z, from, tall, long = 0.42) {
  b.box(x - long, from, z - 0.36, x + long, tall, z + 0.36, BRICK)
  b.box(x - long - 0.08, tall - 0.3, z - 0.43, x + long + 0.08, tall - 0.2, z + 0.43, BRICK)
  b.box(x - long - 0.08, tall, z - 0.44, x + long + 0.08, tall + 0.14, z + 0.44, STONE)
  const n = Math.max(Math.round(long / 0.21), 2)
  for (let k = 0; k < n; k++) { const p = x + ((k + 0.5) / n - 0.5) * long * 1.9; b.stick([p, tall + 0.1, z], [p, tall + 0.5, z], 0.12, 0.1, 6, TILE) }
}

/** A round tower of quads: silos and tanks. `top(k)` says how high it still stands on each side. */
function drum(b, x, z, r, from, tall, sides, stuff, broken, seed) {
  const at = (k, s, y) => [x + Math.cos((k / sides) * Math.PI * 2) * s, y, z + Math.sin((k / sides) * Math.PI * 2) * s]
  if (!broken) return b.stick([x, from, z], [x, tall, z], r, r, sides, stuff, 1, false)
  const step = 1, rows = Math.round((tall - from) / step), inner = r - 0.25
  const edge = (k) => from + (tall - from) * (broken === 1 ? 0.6 + 0.55 * wave(k / 3 + 3, seed) : 0.12 + 0.75 * wave(k / 3 + 3, seed))
  const gone = (k, j) => { const c = (k + sides) % sides; return j >= rows || from + (j + 0.5) * step > edge(c) || lot(seed + Math.floor(c / 3) * 7 + Math.floor(j / 3) * 13) < 0.1 && j > 2 }
  for (let k = 0; k < sides; k++) for (let j = 0; j < rows && from + (j + 0.5) * step <= edge(k); j++) {
    if (gone(k, j)) continue
    const y0 = from + j * step, y1 = y0 + step + (gone(k, j + 1) ? (lot(seed + k * 3 + j) - 0.5) * 0.7 : 0)
    b.face([at(k + 1, r, y0), at(k, r, y0), at(k, r, y1), at(k + 1, r, y1)], stuff)
    b.face([at(k, inner, y0), at(k + 1, inner, y0), at(k + 1, inner, y1), at(k, inner, y1)], stuff, 0.55)
    if (gone(k, j + 1)) b.face([at(k + 1, r, y1), at(k, r, y1), at(k, inner, y1), at(k + 1, inner, y1)], stuff, 0.9)
    for (const [side, m] of [[k + 1, k + 1], [k - 1, k]]) if (gone(side, j)) b.face([at(m, r, y0), at(m, inner, y0), at(m, inner, y1), at(m, r, y1)], stuff, 0.8)
  }
}

/** A tall chimney of brick with a collar of stone; shells take it down from the top. */
function stack(b, x, z, r, full, stage, seed) {
  const tall = full * [1, 1, 0.72, 0.4, 0.12][stage], n = 7
  const at = (t) => r * (1 - 0.4 * t)
  b.box(x - r * 1.15, 0, z - r * 1.15, x + r * 1.15, Math.min(3, tall * 0.8), z + r * 1.15, BRICK)
  for (let i = 0; i < n; i++) b.stick([x, (tall * i) / n, z], [x, (tall * (i + 1)) / n, z], at((tall * i) / n / full), at((tall * (i + 1)) / n / full), 16, BRICK, 1, false)
  for (const y of [full - 0.9, full - 4.5]) if (y < tall) b.stick([x, y, z], [x, y + 0.5, z], at(y / full) + 0.12, at(y / full) + 0.12, 16, STONE, 1, false)
  for (const y of [6, 10, 14, 18]) if (y < tall - 1) b.stick([x, y, z], [x, y + 0.12, z], at(y / full) + 0.03, at(y / full) + 0.03, 16, IRON, 1, false)
  const e = at(tall / full), rim = 12
  // The inside is black, and the broken edge uneven.
  for (let k = 0; k < rim; k++) {
    const c = Math.cos((k / rim) * Math.PI * 2) * (e - 0.14), s = Math.sin((k / rim) * Math.PI * 2) * (e - 0.14)
    b.box(x + c - 0.2, tall - 0.3, z + s - 0.2, x + c + 0.2, tall + (stage ? lot(seed + k) * 1.4 : 0.12), z + s + 0.2, BRICK)
  }
  b.face(Array.from({ length: 4 }, (_, k) => [x + Math.cos(-k * Math.PI / 2) * e * 0.9, tall - 0.2, z + Math.sin(-k * Math.PI / 2) * e * 0.9]), DARK)
}

const SPIN = (w) => [[1, 0, 0, w.hd], [0, 1, w.hw, 0], [-1, 0, 0, -w.hd], [0, -1, -w.hw, 0]]

function wing(b, home, w, index, wings, openings, seed, style) {
  const { kind, stage } = home
  const base = b.frame
  if (w.roof === ROOF.STACK) return stack(b, w.u, w.v, w.hw, w.tall, stage, seed)
  if (w.roof === ROOF.SILO) return silo(b, w, stage, seed)
  const gable = w.roof === ROOF.GABLE ? ridge(w, kind) : 0
  const spin = SPIN(w)
  const carries = []
  // Where blocks run into each other, the walls between them are left out until shells lay the inside open.
  const covered = (u, v, y) => stage < STAGE.NO_WALLS && wings.some((o, k) => k !== index && o.roof < ROOF.SILO && y < o.tall && Math.abs(u - o.u) < o.hw - 0.05 && Math.abs(v - o.v) < o.hd - 0.05)
  const face = (side) => {
    // x runs along the wall, z points out of it.
    const [c, s, ou, ov] = spin[side]
    // The end walls stand a finger's breadth proud, so that no two faces share a plane at the corners.
    const k = side % 2 ? 1 - 0.015 / w.hd : 1, proud = side % 2 ? 0.015 : 0
    const place = (x, z) => [w.u + ou + c * x * k + s * (z + proud), w.v + ov - s * x * k + c * (z + proud)]
    b.frame = (x, y, z) => { const [u, v] = place(x, z); return base(u, y, v) }
    return place
  }
  for (let side = 0; side < 4; side++) {
    const place = face(side)
    carries[side] = wall(b, {
      half: side % 2 ? w.hd : w.hw, tall: w.tall, gable: side % 2 ? gable : 0, openings: openings.filter((o) => o.side === side), home, seed: seed + side * 1009,
      style, floors: w.floors, front: side === 0 && index === 0 && w.hw > 3, top: w.roof, face: side, hides: (x, y) => covered(...place(x, 0.1), y),
    })
  }
  b.frame = (x, y, z) => base(w.u + x, y, w.v + z)
  if (stage > STAGE.WHOLE) inside(b, w, stage, seed)
  if (stage === STAGE.COLLAPSED) { b.frame = base; return }
  const tiles = style.roof
  /** Where a dormer or a chimney would stand in another block's roof. */
  const free = (x, z, y) => !wings.some((o, k) => k !== index && Math.abs(w.u + x - o.u) < o.hw + 0.8 && Math.abs(w.v + z - o.v) < o.hd + 0.8 && o.tall + 1 > y)
  const drains = (side) => {
    // Gutters along the eaves, with a pipe down at one end.
    if (stage > STAGE.NO_WINDOWS || kind === BUILDING.BARN) return
    const place = face(side), half = side % 2 ? w.hd : w.hw, steep = w.roof === ROOF.GABLE ? gable / w.hd : w.roof === ROOF.HIP ? 0.7 : 0.8
    const y = w.tall - 0.36 * steep * 0.9 - 0.04
    let from = null
    const rows = Math.round(half * 2)
    for (let i = 0; i <= rows; i++) {
      const x = -half + i, clear = i < rows && !covered(...place(x + 0.5, 0.4), w.tall - 0.1)
      if (clear && from === null) from = x
      if (!clear && from !== null) { slab(b, from - 0.2, y - 0.08, x + 0.2, y + 0.05, 0.28, 0.46, SLATE, 0.8); from = null }
    }
    const x = half - 0.32
    if (!covered(...place(x, 0.2), 1) && !openings.some((o) => o.side === side && Math.abs(o.along - x) < o.wide / 2 + 0.2)) { b.stick([x, 0, 0.17], [x, y - 0.35, 0.17], 0.055, 0.055, 6, IRON, 1, false); b.stick([x, y - 0.35, 0.17], [x, y, 0.38], 0.055, 0.055, 6, IRON, 1, false) }
  }
  /** Windows in the roof over the front and, for the big ones, all round. */
  const dormers = (side, steep, front) => {
    if (!style.dormers || stage > STAGE.NO_WINDOWS || (style.dormers < 2 && side)) return
    const half = side % 2 ? w.hd : w.hw, gap = style.dormers > 2 ? 2.5 : isBig(kind) ? 5 : 3.6, place = face(side)
    const n = Math.floor((half * 2 - 2 * front - 2) / gap)
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5 - n / 2) * gap, [u, v] = place(x, -front)
      if (free(u - w.u, v - w.v, w.tall + 1) && !(stage && lot(seed + i * 7 + side) < 0.4)) dormer(b, x, w.tall, steep, tiles, front, seed + i + side * 19)
    }
  }
  if (w.roof === ROOF.GABLE) {
    for (const side of [1, -1]) slope(b, { long: w.hw, from: [side * w.hd, w.tall], to: [0, w.tall + gable], stage, seed: seed + 400 + side, stuff: tiles, carried: side > 0 ? carries[0] : (x) => carries[2](-x) })
    if (stage < STAGE.NO_WALLS) b.box(-w.hw - 0.2, w.tall + gable + 0.02, -0.13, w.hw + 0.2, w.tall + gable + 0.22, 0.13, tiles, 0.9)
    for (const side of [0, 2]) { drains(side); if (kind !== BUILDING.CHURCH) dormers(side, gable / w.hd, 0.9) }
    b.frame = (x, y, z) => base(w.u + x, y, w.v + z)
    if (stage < STAGE.NO_ROOF && (kind === BUILDING.HOUSE || kind === BUILDING.STATION || kind === BUILDING.FARMHOUSE)) {
      for (const end of w.hw > 5.2 ? [-0.62, 0.62] : [lot(seed + 8) < 0.5 ? -0.6 : 0.6]) {
        const tall = w.tall + gable + (stage === STAGE.NO_WALLS && lot(seed + end * 10) < 0.5 ? 0.1 : 0.9)
        chimney(b, w.hw * end, -0.38, stage ? 0 : w.tall, tall)
      }
    }
  } else if (w.roof === ROOF.HIP || w.roof === ROOF.MANSARD) {
    const m = Math.min(w.hd, w.hw), steep = w.roof === ROOF.HIP ? 0.7 : 2.2, lip = w.roof === ROOF.HIP ? m : 1.2
    for (let side = 0; side < 4; side++) {
      const half = side % 2 ? w.hd : w.hw
      face(side)
      slope(b, { long: half, from: [0, w.tall], to: [-lip, w.tall + steep * lip], inset: lip, stage, seed: seed + 400 + side, stuff: tiles, carried: carries[side] })
      if (lip < m) {
        // The flat upper part, with a ledge where the two meet.
        slope(b, { long: half - lip, from: [-lip, w.tall + steep * lip + 0.02], to: [-m, w.tall + 3.4], inset: m - lip, stage, seed: seed + 450 + side, stuff: SLATE, eaves: 0.12, carried: carries[side] })
        if (stage < STAGE.NO_WALLS) slab(b, -half + lip - 0.15, w.tall + steep * lip - 0.05, half - lip + 0.15, w.tall + steep * lip + 0.1, -lip, -lip + 0.17, STONE)
      }
      drains(side)
      dormers(side, steep, w.roof === ROOF.HIP ? 1.3 : 0.25)
    }
    b.frame = (x, y, z) => base(w.u + x, y, w.v + z)
    if (stage < STAGE.NO_WALLS && w.roof === ROOF.MANSARD) {
      const e = [Math.max(w.hw - m, 0), Math.max(w.hd - m, 0)], y0 = w.tall + steep * lip + 0.12, y1 = w.tall + 3.5
      b.beam([-e[0], y1, -e[1]], [e[0], y1, e[1]], 0.09, SLATE, 0.9)
      for (const p of [-1, 1]) for (const q of [-1, 1]) { b.beam([p * (w.hw - lip), y0, q * (w.hd - lip)], [p * e[0], y1, q * e[1]], 0.08, SLATE, 0.9); b.beam([p * w.hw, w.tall + 0.05, q * w.hd], [p * (w.hw - lip), y0, q * (w.hd - lip)], 0.1, SLATE, 0.9) }
    }
    if (stage < STAGE.NO_WALLS && w.roof === ROOF.HIP) {
      // Ridge and hips are covered with rounded tiles.
      const e = [Math.max(w.hw - m, 0), Math.max(w.hd - m, 0)], y = w.tall + 0.7 * m + 0.12
      if (e[0] + e[1] > 0) b.beam([-e[0], y, -e[1]], [e[0], y, e[1]], 0.13, tiles, 0.9)
      for (const p of [-1, 1]) for (const q of [-1, 1]) b.beam([p * w.hw, w.tall + 0.12, q * w.hd], [p * e[0], y, q * e[1]], 0.1, tiles, 0.9)
    }
    if (stage < STAGE.NO_ROOF && kind !== BUILDING.MILL) {
      const along = w.hw >= w.hd, half = along ? w.hw : w.hd, n = Math.max(Math.floor((half - m * 0.4) / 5), 1), up = w.roof === ROOF.HIP ? w.tall + 0.7 * m : w.tall + 3.4
      for (let i = 0; i < n; i++) {
        const p = n > 1 ? (i / (n - 1) - 0.5) * 2 * (half - m * 0.55) : 0, x = along ? p : 0.7, z = along ? -0.7 : p
        if (free(x, z, up)) chimney(b, x, z, stage ? 0 : w.tall, up + (stage === STAGE.NO_WALLS && lot(seed + i * 10) < 0.5 ? 0.1 : 1.1), 0.62)
      }
    }
  } else if (w.roof === ROOF.FLAT) {
    // Each block a finger lower than the last, so that no two roofs share a plane.
    const low = 0.3 + index * 0.03
    for (const [from, to] of [[w.hd, 0], [-w.hd, 0]]) slope(b, { long: w.hw - 0.2, from: [from * 0.97, w.tall - low - 0.1], to: [to, w.tall - low], stage, seed: seed + 500 + from, stuff: SLATE, eaves: 0, carried: from > 0 ? carries[0] : (x) => carries[2](-x) })
    if (stage < STAGE.NO_WALLS && kind === BUILDING.HOUSE) chimney(b, w.hw * 0.6, 0, w.tall - 0.3, w.tall + 1)
  } else if (w.roof === ROOF.SAW) {
    // Factory sheds: a row of teeth, each a slope and an upright band of glass.
    const teeth = Math.round((w.hw * 2) / 5.2), long = (w.hw * 2) / teeth
    const inner = b.frame
    for (let t = 0; t < teeth; t++) {
      const x0 = -w.hw + t * long
      b.frame = (x, y, z) => inner(x0 + z, y, x)
      slope(b, { long: w.hd, from: [long, w.tall], to: [0.05, w.tall + 2.4], stage, seed: seed + 600 + t, stuff: SLATE, eaves: 0 })
      b.frame = inner
      for (let z = -w.hd; z < w.hd - 0.1; z += 1) {
        if (stage >= STAGE.NO_WALLS && lot(seed + t * 41 + Math.round(z)) < 0.2 + 0.18 * stage) continue
        b.beam([x0, w.tall, z], [x0, w.tall + 2.4, z], 0.06, IRON)
        if (lot(seed + t * 13 + Math.round(z * 3)) < [1, 0.35, 0.15, 0][stage]) b.face([[x0, w.tall, z], [x0, w.tall, z + 1], [x0, w.tall + 2.4, z + 1], [x0, w.tall + 2.4, z]], GLASS)
      }
      // The iron columns that carry the roof stand on when the walls are gone.
      if (stage) for (let z = -w.hd + 0.5; z <= w.hd; z += (w.hd * 2 - 1) / 4) b.beam([x0 + (t ? 0 : 0.5), 0, z], [x0 + (t ? 0 : 0.5), w.tall + 0.1, z], 0.11, IRON)
      b.beam([x0, w.tall, -w.hd], [x0, w.tall, w.hd], 0.09, SLATE, 0.8)
      b.beam([x0, w.tall + 2.35, -w.hd], [x0, w.tall + 2.35, w.hd], 0.09, SLATE, 0.8)
      if (stage < STAGE.NO_ROOF) for (const z of [-w.hd, w.hd]) b.face(z > 0 ? [[x0, w.tall, z], [x0 + long, w.tall, z], [x0, w.tall + 2.4, z]] : [[x0 + long, w.tall, z], [x0, w.tall, z], [x0, w.tall + 2.4, z]], BRICK)
    }
  } else if (w.roof === ROOF.SPIRE && stage < STAGE.NO_ROOF) {
    b.box(-w.hw - 0.25, w.tall - 0.3, -w.hd - 0.25, w.hw + 0.25, w.tall + 0.1, w.hd + 0.25, STONE)
    const tall = w.hw * 3.17, rows = 14, cut = stage >= STAGE.NO_WALLS ? 0.62 : 1
    for (let side = 0; side < 4; side++) {
      const [c, s] = spin[side]
      const inner = (x, y, z) => base(w.u + c * x + s * z, y, w.v - s * x + c * z)
      b.frame = inner
      for (let j = 0; j < rows; j++) {
        const t0 = j / rows, t1 = (j + 1) / rows, h0 = w.hw * (1 - t0), h1 = w.hw * (1 - t1)
        if (t1 > cut + 0.2 * lot(seed + side + j)) break
        const n = stage ? Math.max(Math.round((h0 * 2) / 0.9), 1) : 1
        for (let k = 0; k < n; k++) {
          if (stage && lot(seed + side * 51 + j * 11 + k) < 0.1 + 0.08 * stage) continue
          const p = (h, q) => -h + (h * 2 * q) / n
          b.face([[p(h0, k), w.tall + t0 * tall, h0], [p(h0, k + 1), w.tall + t0 * tall, h0], [p(h1, k + 1), w.tall + t1 * tall, h1], [p(h1, k), w.tall + t1 * tall, h1]], SLATE)
        }
      }
      b.beam([-w.hw, w.tall, w.hd], [-w.hw * (1 - cut), w.tall + tall * cut, w.hd * (1 - cut)], 0.09, stage ? WOOD : SLATE)
    }
    b.frame = (x, y, z) => base(w.u + x, y, w.v + z)
    if (stage < STAGE.NO_WALLS) {
      b.stick([0, w.tall + tall - 0.3, 0], [0, w.tall + tall + 1.5, 0], 0.06, 0.03, 6, IRON)
      if (kind === BUILDING.CHURCH) b.box(-0.4, w.tall + tall + 0.8, -0.04, 0.4, w.tall + tall + 0.9, 0.04, IRON)
      else b.lump([0, w.tall + tall + 0.35, 0], [0.16, 0.16, 0.16], 4, 7, 0, IRON, 1)
    }
  }
  b.frame = base
}

/** Floors and the walls between the rooms, seen through whatever has been broken open. */
function inside(b, w, stage, seed) {
  const step = w.tall / w.floors, open = stage >= STAGE.NO_WALLS
  // The higher, the more of it has come down.
  const holed = (x, z, f) => f && open && 0.55 * wave(x / 2.4 + z / 7 + f * 9, seed + 77) + 0.45 * wave(z / 2.2 - x / 6 + 40 + f * 5, seed + 78) < 0.14 + 0.13 * stage + (0.14 * f) / w.floors
  for (let f = 0; f < w.floors + (stage < STAGE.NO_ROOF && w.roof !== ROOF.SAW ? 1 : 0); f++) {
    if (stage === STAGE.COLLAPSED && f) break
    // The ceiling under a flat roof hangs below it.
    const y = f * step + (f === w.floors && w.roof === ROOF.FLAT ? -0.7 : 0.04), shade = stage >= STAGE.NO_ROOF ? 0.75 : 0.42
    for (let z = -w.hd + 0.3; z < w.hd - 0.4; z += open ? 1 : w.hd * 2) {
      const z1 = Math.min(z + (open ? 1 : w.hd * 2), w.hd - 0.3)
      for (let x = -w.hw + 0.3; x < w.hw - 0.4; x += 1) {
        if (holed(x, z, f)) continue
        let x1 = x + 1
        while (x1 < w.hw - 0.4 && !holed(x1, z, f)) x1 += 1
        const r = Math.min(x1, w.hw - 0.3)
        b.face([[x, y, z1], [r, y, z1], [r, y, z], [x, y, z]], WOOD, shade)
        if (f) {
          b.face([[x, y - 0.18, z], [r, y - 0.18, z], [r, y - 0.18, z1], [x, y - 0.18, z1]], WOOD, 0.4)
          if (open) for (const [e, q] of [[x, x > -w.hw + 0.5], [r, r < w.hw - 0.5]]) if (q) b.face([[e, y - 0.18, z], [e, y - 0.18, z1], [e, y, z1], [e, y, z]], WOOD, 0.7)
        }
        x = x1 - 1
      }
    }
  }
  if (stage !== STAGE.NO_WALLS && stage !== STAGE.NO_ROOF || w.roof === ROOF.SAW || w.hw < 4 || step > 5) return
  const n = Math.floor((w.hw * 2) / 5.5)
  for (let i = 1; i < n; i++) for (let f = 0; f < w.floors; f++) {
    const x = -w.hw + (w.hw * 2 * i) / n, left = lot(seed + i * 31) * (stage === STAGE.NO_ROOF ? w.floors * 0.7 : w.floors * 1.6)
    if (f > left) break
    // The topmost piece is broken.
    const y = f * step + 0.04, cut = f + 1 > left ? 0.3 + 0.5 * lot(seed + i * 7 + f) : 1
    for (const [z0, z1] of [[-w.hd + 0.3, -0.6], [0.6, w.hd - 0.3]]) b.box(x - 0.09, y, z0, x + 0.09, y + (step - 0.2) * cut * (z0 < 0 ? 1 : 0.4 + 0.6 * cut), z1, PLASTER, 0.75)
  }
}

/** A silo: rendered rings held by iron hoops, under a pointed lid. */
function silo(b, w, stage, seed) {
  const sides = 20
  drum(b, w.u, w.v, w.hw - 0.05, -1, stage === STAGE.COLLAPSED ? 5 : w.tall, sides, STONE, Math.max(stage - 1, 0) > 1 ? 2 : Math.max(stage - 1, 0), seed)
  if (stage > STAGE.NO_WINDOWS) return
  for (let y = 1.2; y < w.tall; y += 2.2) b.stick([w.u, y, w.v], [w.u, y + 0.12, w.v], w.hw, w.hw, sides, IRON, 1, false)
  const at = (k, r, y) => [w.u + Math.cos((k / sides) * Math.PI * 2) * r, y, w.v + Math.sin((k / sides) * Math.PI * 2) * r]
  for (let k = 0; k < sides; k++) {
    if (stage && lot(seed + k) < 0.2) continue
    b.face([at(k + 1, w.hw + 0.18, w.tall - 0.05), at(k, w.hw + 0.18, w.tall - 0.05), at(k, 0.25, w.tall + 1.8), at(k + 1, 0.25, w.tall + 1.8)], SLATE)
    b.face([at(k + 1, w.hw + 0.18, w.tall - 0.2), at(k, w.hw + 0.18, w.tall - 0.2), at(k, w.hw + 0.18, w.tall - 0.05), at(k + 1, w.hw + 0.18, w.tall - 0.05)], IRON)
  }
  // A ladder.
  const s = w.v > 0 ? 1 : -1, z = w.v + s * (w.hw + 0.12)
  for (const x of [-0.22, 0.22]) bar(b, [w.u + x, 0.4, z], [w.u + x, w.tall, z], 0.025)
  for (let y = 0.7; y < w.tall; y += 0.5) bar(b, [w.u - 0.22, y, z], [w.u + 0.22, y, z], 0.015)
}

/** Buttresses, chimneys, platforms, portals, tanks: what makes the landmarks what they are. */
function landmarks(b, home, wings, seed) {
  const { kind, stage } = home
  if (stage === STAGE.COLLAPSED) return
  const [w] = wings, sound = stage < STAGE.NO_WALLS
  if (kind === BUILDING.CHURCH) {
    for (const side of [1, -1]) for (let i = 0; i <= 3; i++) {
      const x = w.u - w.hw + (i * w.hw * 2) / 3
      b.box(x - 0.35, 0, side * w.hd - 0.1, x + 0.35, w.tall * 0.8, side * (w.hd + 0.75), STONE, 1, ([px, y, z]) => [px, y - (y > 1 && Math.abs(z) > w.hd + 0.3 ? 1.1 : 0), z])
    }
  }
  // It rises through the roof: behind the building it would stand in the lane.
  if (kind === BUILDING.FACTORY) stack(b, w.hw * 0.4, -w.hd + 2, 1.5, 21, stage, seed)
  if (kind === BUILDING.STATION) {
    // The platform and what is left of its canopy, on the side of the tracks.
    b.box(-home.hw - 4, -0.4, home.hd, home.hw + 4, 0.55, home.hd + 3.2, STONE)
    for (let x = -home.hw; x <= home.hw; x += 4.25) {
      b.beam([x, 0.5, home.hd + 2.6], [x, 3.6, home.hd + 2.6], 0.09, IRON)
      b.beam([x, 3.6, home.hd + 3.1], [x, 4.0, home.hd - 0.8], 0.08, IRON)
    }
    slope(b, { long: home.hw, from: [home.hd + 3.2, 3.65], to: [home.hd - 0.6, 4.05], stage: Math.min(stage + 1, 3), seed: seed + 900, stuff: SLATE, eaves: 0 })
  }
  if (kind === BUILDING.TOWN_HALL && sound) {
    // A balcony for speeches over the door, on the front of the tower.
    const z = w.v + w.hd, y = 4.2, old = b.frame
    b.box(-2.1, y - 0.22, z, 2.1, y, z + 1.3, STONE)
    for (const x of [-1.6, 1.6]) b.box(x - 0.15, y - 0.8, z, x + 0.15, y - 0.2, z + 0.8, STONE, 0.95, ([px, py, pz]) => [px, py + (py < y - 0.5 && pz > z + 0.3 ? 0.45 : 0), pz])
    b.frame = (x, yy, zz) => old(x, yy, z + zz)
    // Stone balusters under a stone rail.
    slab(b, -2.1, y + 0.85, 2.1, y + 1, 1.05, 1.3, STONE)
    b.face([[2.1, y + 0.85, 1.05], [-2.1, y + 0.85, 1.05], [-2.1, y + 1, 1.05], [2.1, y + 1, 1.05]], STONE)
    for (let x = -1.95; x < 2; x += 0.3) b.stick([x, y, 1.17], [x, y + 0.86, 1.17], 0.09, 0.05, 6, STONE, 0.95, false)
    for (const x of [-2.1, 1.88]) b.box(x, y, 0, x + 0.22, y + 1, 1.25, STONE)
    b.stick([0, y + 0.9, 1.2], [0, y + 4.2, 2.9], 0.05, 0.035, 6, WOOD)
    b.frame = old
  }
  if (kind === BUILDING.SCHOOL && sound) {
    // A bell under its own little roof, on the middle of the ridge.
    const y = w.tall + 0.7 * Math.min(w.hw, w.hd) - 0.5, z = w.v
    b.box(-0.9, y - 0.4, z - 0.9, 0.9, y + 0.7, z + 0.9, WOOD)
    for (const x of [-0.75, 0.75]) for (const q of [-0.75, 0.75]) b.beam([x, y + 0.6, z + q], [x, y + 2.1, z + q], 0.09, WOOD, 1.1)
    b.stick([0, y + 1.0, z], [0, y + 1.7, z], 0.42, 0.2, 10, IRON)
    const e = 1.15, t = y + 2.1
    b.box(-e, t - 0.1, z - e, e, t, z + e, WOOD)
    for (let k = 0; k < 4; k++) { const c = [[-e, e], [e, e], [e, -e], [-e, -e]], p = c[k], q = c[(k + 1) % 4]; b.face([[p[0], t, z + p[1]], [q[0], t, z + q[1]], [0, t + 2.2, z]], SLATE) }
    b.stick([0, t + 2, z], [0, t + 3, z], 0.04, 0.02, 6, IRON)
  }
  if (kind === BUILDING.HOSPITAL && sound) {
    // A cross of stone over the entrance, the head of the lift, and tanks on the roof.
    const z = w.v + w.hd, y = w.tall + 0.1
    b.box(-1.6, y, z - 0.5, 1.6, y + 0.35, z - 0.1, STONE)
    b.box(-0.22, y + 0.35, z - 0.42, 0.22, y + 2.35, z - 0.16, STONE); b.box(-0.8, y + 1.2, z - 0.41, 0.8, y + 1.64, z - 0.17, STONE)
    b.box(-1.8, w.tall - 0.5, w.v - 5, 1.8, w.tall + 2.2, w.v - 1.5, PLASTER); b.box(-2, w.tall + 2.2, w.v - 5.2, 2, w.tall + 2.4, w.v - 1.3, STONE)
    for (const x of [-9, 9]) { b.stick([x, 11.5, -5], [x, 14, -5], 1, 1, 14, SLATE, 0.9); b.box(x - 1.2, 11.5, -6.2, x + 1.2, 11.9, -3.8, STONE, 0.8) }
  }
  if (kind === BUILDING.MILL && sound) {
    // The gallery that feeds the silos from above, and the hoist under its own gable on the front.
    b.box(0.3, 17.2, -0.9, 11.4, 19, 0.9, WOOD, 0.95)
    for (const s of [1, -1]) b.face((s > 0 ? [[0.3, 19, 1.15], [11.6, 19, 1.15], [11.6, 19.7, 0], [0.3, 19.7, 0]] : [[11.6, 19, -1.15], [0.3, 19, -1.15], [0.3, 19.7, 0], [11.6, 19.7, 0]]), SLATE)
    for (const z of [0.91, -0.91]) for (let x = 1.4; x < 11; x += 1.9) b.face([[x, 17.9, z], [x + 0.7, 17.9, z], [x + 0.7, 18.6, z], [x, 18.6, z]], GLASS)
    for (const x of [3.75, 10.25]) for (const z of [-0.8, 0.8]) b.beam([x, 16, z * 2.5], [x, 17.2, z], 0.1, IRON)
    const x = w.u, z = w.v + w.hd, y = 13.8
    b.box(x - 1.2, y, z - 0.1, x + 1.2, y + 3, z + 1.7, WOOD)
    b.face([[x - 1.2, y + 3, z + 1.7], [x + 1.2, y + 3, z + 1.7], [x, y + 4.1, z + 1.7]], WOOD)
    for (const s of [1, -1]) { const q = [[x + s * 1.45, y + 2.85, z + 1.95], [x + s * 1.45, y + 2.85, z - 0.5], [x, y + 4.2, z - 0.5], [x, y + 4.2, z + 1.95]]; b.face(s > 0 ? q : q.reverse(), SLATE) }
    for (const s of [-1, 1]) b.beam([x + s * 1.1, y - 1.6, z], [x + s * 1.1, y, z + 1.5], 0.09, WOOD)
    b.beam([x, y + 2.7, z + 1.6], [x, y + 2.7, z + 2.6], 0.08, IRON)
    b.stick([x, 3.4, z + 2.5], [x, y + 2.7, z + 2.5], 0.018, 0.018, 4, SACK, 1, false)
    b.lump([x, 3, z + 2.5], [0.35, 0.5, 0.35], 5, 8, 0.1, SACK, 5)
  }
  if (kind === BUILDING.BREWERY) {
    if (sound) {
      // A wooden tank on iron legs, and the cowl over the drying floor.
      const x = w.u - 4.5, z = -4, y = w.tall
      for (const p of [-1.1, 1.1]) for (const q of [-1.1, 1.1]) b.beam([x + p, y - 0.5, z + q], [x + p, y + 2, z + q], 0.1, IRON)
      b.box(x - 1.7, y + 2, z - 1.7, x + 1.7, y + 2.15, z + 1.7, WOOD)
      b.stick([x, y + 2.15, z], [x, y + 5, z], 1.6, 1.5, 16, WOOD, 1, false)
      for (const h of [2.5, 3.5, 4.5]) b.stick([x, y + h, z], [x, y + h + 0.1, z], 1.62, 1.6, 16, IRON, 1, false)
      b.stick([x, y + 5, z], [x, y + 6, z], 1.75, 0.05, 16, SLATE, 1, false)
      const u = w.u + 4.5, e = 2.4, t = y + 0.4
      b.box(u - e, y - 0.4, z - e, u + e, t, z + e, BRICK)
      const ring = (h, r) => [[-r, r], [r, r], [r, -r], [-r, -r]].map(([p, q]) => [u + p, h, z + q])
      for (const [h0, r0, h1, r1, s] of [[t, e + 0.2, t + 3.2, 0.8, SLATE], [t + 3.2, 0.8, t + 4, 0.8, WOOD], [t + 4, 1, t + 4.7, 0.05, SLATE]]) for (let k = 0; k < 4; k++) { const p = ring(h0, r0), q = ring(h1, r1); b.face([p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k]], s) }
    }
    // The loading platform along the hall.
    const h = wings[1], z = h.v + h.hd
    b.box(h.u - h.hw + 1, -1, z, h.u + h.hw - 1, 0.9, z + 1.4, STONE)
    if (sound) {
      b.box(h.u - h.hw + 0.8, 3.7, z, h.u + h.hw - 0.8, 3.82, z + 1.9, SLATE, 0.8)
      for (let x = h.u - h.hw + 1; x < h.u + h.hw; x += 3.5) b.beam([x, 5, z], [x, 3.8, z + 1.8], 0.04, IRON)
      for (let k = 0; k < 5; k++) { const x = h.u - 5 + k * 1.1 + lot(seed + k), y = 0.9; b.stick([x, y, z + 0.6], [x, y + 0.45, z + 0.6], 0.27, 0.34, 9, WOOD, 1, false); b.stick([x, y + 0.45, z + 0.6], [x, y + 0.9, z + 0.6], 0.34, 0.27, 9, WOOD) }
    }
  }
}

/** The mesh of one building in its present stage. */
export function build(home, plan, index) {
  const b = new Builder()
  const s = Math.sin(home.angle), c = Math.cos(home.angle)
  b.frame = (x, y, z) => [x * c - z * s, y, x * s + z * c]
  const seed = index * 7001 + 17, style = styleOf(home.kind, seed)
  const wings = plan.wings.slice(home.firstWing, home.firstWing + home.wings)
  const openings = plan.openings.slice(home.firstOpening, home.firstOpening + home.openings)
  // A low stone footing, so that no wall floats over uneven ground.
  for (const w of wings) {
    if (home.stage < STAGE.COLLAPSED && w.roof < ROOF.SILO) b.box(w.u - w.hw - 0.08, -1.2, w.v - w.hd - 0.08, w.u + w.hw + 0.08, 0.03, w.v + w.hd + 0.08, STONE, 0.9)
  }
  wings.forEach((w, i) => wing(b, { ...home, lot: seed }, w, i, wings, openings.filter((o) => o.wing === i), seed + i * 211, style))
  landmarks(b, home, wings, seed)
  return fixed(b.geometry(), home.x, home.base, home.z)
}

/** Loose bricks, blocks and beams round and in a broken building, for the scatters. */
export function debris(home, index, heightAt) {
  const r = lots(index * 97 + home.stage * 5)
  const chunks = [], beams = []
  if (home.stage < STAGE.NO_WALLS) return { chunks, beams }
  const fell = home.stage === STAGE.COLLAPSED
  const s = Math.sin(home.angle), c = Math.cos(home.angle)
  const n = Math.round((home.hw + home.hd) * (isBig(home.kind) ? 1.6 : 1) * (fell ? 58 : home.stage === STAGE.NO_ROOF ? 27 : 13))
  for (let i = 0; i < n; i++) {
    let u, v
    if (fell || r() < 0.35) { u = r(-1, 1) * (home.hw + (fell ? 1.8 : -0.6)); v = r(-1, 1) * (home.hd + (fell ? 1.8 : -0.6)) }
    else {
      // Most of it falls close to the foot of a wall.
      const side = r() < home.hw / (home.hw + home.hd), out = Math.pow(r(), 2.2) * 3 - 0.2, sign = r() < 0.5 ? -1 : 1
      u = side ? r(-1, 1) * home.hw : sign * (home.hw + out)
      v = side ? sign * (home.hd + out) : r(-1, 1) * home.hd
    }
    const x = home.x + u * c - v * s, z = home.z + u * s + v * c
    const inside = Math.abs(u) < home.hw && Math.abs(v) < home.hd && !fell
    const y = Math.max(heightAt(x, z), inside ? home.base : -9)
    if (i % 9 === 0) beams.push({ x, y: y + 0.12, z, turn: r(0, 6.3), size: r(0.8, 1.2), lean: r(-0.45, 0.45), lot: r(), stretch: r(0.6, 1.5) })
    else chunks.push({ x, y: y - 0.05, z, turn: r(0, 6.3), size: 0.13 + Math.pow(r(), 4) * 0.5, lean: r(-0.5, 0.5), lot: r(), stretch: r(0.8, 1.5), variant: Math.floor(r(0, 4)) })
  }
  return { chunks, beams }
}
