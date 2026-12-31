// Puts the field on the screen and listens to the visitor.
import { Scene, Vector3, WebGLRenderer } from 'three'
import { Blasts } from './blast.js'
import { build, debris } from './buildings.js'
import { BETWEEN, DEEP, FLIGHT, KIND, PROP, ROLE, toRim, WIDE } from './field.js'
import { Frame, MIDDLE } from './frame.js'
import { shared } from './look.js'
import { Grass, Nature } from './nature.js'
import { Planes } from './planes.js'
import { guess, Keeper, LEVELS, quality, ratioFor, RUNGS, use } from './quality.js'
import { paving } from './paving.js'
import { Scars } from './scars.js'
import { Shots } from './shots.js'
import { frustumOf } from './solids.js'
import { Terrain } from './terrain.js'
import { Troops } from './troops.js'
import { View } from './view.js'
import { makeWorks } from './works.js'
import './style.css'
import { balance, open, release, used } from './hud.js'

const $ = (id) => document.getElementById(id)
const PLACES = {
  battle: { x: 714, z: 830, far: 52, turn: -0.95, tilt: 0.2 },
  field: { x: WIDE / 2, z: DEEP / 2, far: 9999, turn: 0, tilt: 1.02 },
  trench: { x: 646, z: 643, far: 32, turn: 0.35, tilt: 0.52 },
  strip: { x: 806, z: 560, far: 62, turn: -0.5, tilt: 0.25 },
  town: { x: 750, z: 712, far: 150, turn: 0.45, tilt: 0.5 },
  street: { x: 732, z: 670, far: 42, turn: 1.57, tilt: 0.2 },
  river: { x: 782, z: 905, far: 190, turn: 0.3, tilt: 0.24 },
  farm: { x: 594, z: 834, far: 85, turn: 0.4, tilt: 0.38 },
  hills: { x: 634, z: 780, far: 190, turn: 1.25, tilt: 0.2 },
  north: { x: 740, z: 462, far: 120, turn: 0.5, tilt: 0.42 },
  south: { x: 758, z: 1074, far: 150, turn: -0.4, tilt: 0.45 },
  rear: { x: 444, z: 750, far: 120, turn: 0.4, tilt: 0.4 },
  camp: { x: 437, z: 807, far: 62, turn: 0.6, tilt: 0.33 },
}

const canvas = $('field')
/** Set by src/film.js while a film is made (`/?film`): it then moves time and the camera. */
let film = null
const FILMING = new URLSearchParams(location.search).has('film')
const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
renderer.autoClear = false
renderer.info.autoReset = false
const gl = renderer.getContext()

// --- How much to draw: see src/quality.js. `/?quality=low` holds one level, a film always has everything. ---
const card = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) ?? ''
const KEPT = 'drawing-rung'
const kept = () => { try { return localStorage.getItem(KEPT) } catch { return null } }
const asked = FILMING ? 'high' : new URLSearchParams(location.search).get('quality')
const fixedRung = asked in LEVELS ? RUNGS.findIndex(([name]) => name === asked) : -1
const guessed = guess({ card: String(card), touch: matchMedia('(hover: none) and (pointer: coarse)').matches, memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency })
/** What the last visit came to, if there was one. */
const settled = kept() === null ? NaN : +kept()
const keeper = new Keeper(fixedRung >= 0 ? fixedRung : RUNGS[settled] ? settled : guessed)
use(keeper.rung)
document.addEventListener('visibilitychange', () => keeper.forget())

const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
const { plan } = await new Promise((resolve, reject) => {
  worker.onmessage = ({ data }) => resolve(data)
  worker.onerror = reject
  worker.postMessage({ type: 'start', seed: 7, film: FILMING })
})

const frame = new Frame(renderer)
// This one keeps its size: what is drawn into it cannot be drawn again.
const scars = new Scars(renderer, Math.min([6144, 6144, 4096, 4096, 3072, 3072, 2048, 2048][Math.max(keeper.rung, guessed)], renderer.capabilities.maxTextureSize))
scars.draw(plan.tracks)
const world = new Scene()
world.matrixWorldAutoUpdate = false
shared.paving.value = paving(plan.roads)
const terrain = new Terrain(plan.cells, !!gl.getExtension('OES_texture_float_linear'))
const heightAt = (x, z) => terrain.heightAt(x, z)
const works = makeWorks(plan, terrain)
const nature = new Nature(terrain)
nature.setProps(plan.props)
nature.setClods(plan.cells)
const grass = new Grass()
const blasts = new Blasts(heightAt, (x, z) => terrain.groundAt(x, z))
const troops = new Troops(plan.army, heightAt)
troops.town(plan.buildings, plan)
const shots = new Shots()
const planes = new Planes()
let homes = plan.buildings
const houses = homes.map((home, i) => build(home, plan, i))
const spread = () => {
  const all = homes.map((home, i) => debris(home, i, heightAt))
  nature.setDebris(all.flatMap((d) => d.chunks), all.flatMap((d) => d.beams))
}
spread()
world.add(frame.sky, ...terrain.meshes, terrain.outside, ...works.fixtures, ...houses, ...grass.meshes, blasts.puffs, blasts.lumps, ...troops.meshes, ...planes.meshes, shots.mesh)
const scatters = [...works.scatters, ...nature.scatters]
for (const s of scatters) world.add(...s.all)

const view = new View(canvas, heightAt)
view.go(PLACES.battle, true)

/** Shadow maps to draw again: the whole field, and the part near the camera. */
let farStale = true, nearStale = true, farDrawn = -9
const arrange = (even) => (camera) => {
  // No finer than what the map can show.
  const texel = shared.shadowTexels.value[even === 3 ? 'x' : 'y'], coarse = even === 3 ? 9 : (texel < 0.045 ? 0 : texel < 0.12 ? 1 : 2) + (quality.lean > 2 ? 1 : 0)
  terrain.arrange(camera, Math.min(Math.max(coarse, 1), 3))
  const f = frustumOf(camera)
  for (const s of scatters) s.arrange(f, null, coarse)
  // The wide map is seldom drawn, so nobody who moves may leave a shadow in it.
  if (even === 3) for (const m of troops.meshes) m.visible = false
  planes.show(even !== 3)
  if (even !== 3) troops.arrange(f, null, Math.min((view.now.far < 45 ? 1 : view.now.far < 100 ? 2 : 3) + (quality.lean > 2 ? 1 : 0), 3))
}

function take({ boxes, events, stats, buildings, props, tracks, units, shots: fired, score, planes: flying }) {
  const now = shared.time.value
  troops.take(units, now)
  planes.take(flying, now)
  for (const s of fired) {
    if (s.kind === 6) { planes.drop(s, now); continue }
    // One round in three is a tracer; the rest show only where they leave and where they strike.
    if (s.kind > 2 || Math.random() < (s.kind === 2 ? 0.6 : 0.34)) shots.add(s.kind, s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, s.time, now)
    blasts.muzzle(s, now)
    if (s.kind < 3 && s.end) blasts.strike(s, now)
  }
  tally(score)
  if (boxes.length) terrain.update(renderer, boxes)
  if (tracks) scars.draw(tracks)
  for (const e of events) {
    if (e.kind === 0) { blasts.shell(e, now); troops.blast(e.x, e.y, e.z, e.size); shots.sparks(e.x, e.y + 0.4, e.z, e.wet < 0 ? 22 : 8, 9 + e.size * 3, now) }
    else if (e.kind === 10) { blasts.brew(e, now); shots.sparks(e.x, e.y + 0.6, e.z, 60, 15, now) }
    else if (e.kind === 11) shots.sparks(e.x, e.y, e.z, 22, 6, now)
    else blasts.collapse(e, now)
  }
  // After the shells, so that whoever is thrown starts from where he lay.
  if (boxes.length) troops.settle(boxes)
  if (buildings) {
    let changed = false
    buildings.forEach((b, i) => {
      if (b.stage === homes[i].stage) return
      changed = true
      world.remove(houses[i])
      houses[i].geometry.dispose()
      houses[i] = build(b, plan, i)
      world.add(houses[i])
    })
    homes = buildings
    troops.town(homes, plan)
    if (changed) { spread(); farStale = nearStale = true }
  }
  if (props) { nature.setProps(props); nearStale = true }
  measured.stats = stats
  $('craters').textContent = stats.craters.toLocaleString('en')
}

const measured = window.measured = { frames: [], work: [], stats: plan.stats, counts: works.counts, drawCalls: 0, triangles: 0, ready: false }
worker.onmessage = ({ data }) => {
  if (data.type === 'tick') { film?.hear(data); take(data) }
  if (data.type === 'stepped') film?.stepped()
  if (data.type === 'ground') tell(data.at)
}

// --- What the visitor can do ---
let shelling = false
/** The edge of the map lost in blur and haze. */
let softEdge = true
$('edge').onclick = () => { softEdge = !softEdge; $('edge').setAttribute('aria-pressed', softEdge) }
const shell = (x, z, r = 2 + Math.random() * 3) => worker.postMessage({ type: 'explode', x, z, r })
view.onclick = (px, py) => {
  if (!shelling) return followAt(px, py)
  const at = view.pick(px, py)
  if (at) shell(at.x, at.z)
}
/** A double click goes there, and closer. */
view.ondouble = (px, py) => {
  if (shelling) return view.onclick(px, py)
  const at = view.pick(px, py)
  if (!at) return
  free()
  const { far, turn, tilt } = view.goal
  view.go({ x: at.x, z: at.z, far: Math.max(Math.min(far, view.now.far) * 0.45, 14), turn, tilt })
  view.ease = 5
}
const aim = (on) => {
  shelling = on
  $('shell').setAttribute('aria-pressed', shelling)
  canvas.classList.toggle('aiming', shelling)
}
$('shell').onclick = () => aim(!shelling)
addEventListener('keydown', (e) => { if (e.key === 'Escape') { aim(false); free() } })
// The buttons for the camera work for as long as they are held down, like the keys they stand for.
for (const button of document.querySelectorAll('[data-hold]')) {
  const code = button.dataset.hold
  let since = 0
  const press = () => { since = performance.now(); view.keys.add(code) }
  // Even the shortest tap does something one can see.
  const lift = () => setTimeout(() => view.keys.delete(code), Math.max(170 - (performance.now() - since), 0))
  button.addEventListener('pointerdown', (e) => { if (e.button === 0) { button.setPointerCapture(e.pointerId); press() } })
  for (const name of ['pointerup', 'pointercancel']) button.addEventListener(name, lift)
  button.addEventListener('contextmenu', (e) => e.preventDefault())
  // From the keyboard there is a click without a pointer.
  button.addEventListener('click', (e) => { if (e.detail === 0) { press(); lift() } })
}
$('barrage').onclick = () => {
  const { x, z, far } = view.now
  const wide = Math.min(far * 0.3, 90)
  for (let i = 0; i < 24; i++) setTimeout(() => shell(x + (Math.random() - 0.5) * wide * 2, z + (Math.random() - 0.5) * wide * 1.2), i * 170 + Math.random() * 150)
}
for (const button of document.querySelectorAll('[data-raid]')) button.onclick = () => worker.postMessage({ type: 'raid', army: +button.dataset.raid, x: view.now.x, z: view.now.z })
/** Only the picture of a blast, without a hole: one of the ways in src/blast.js. */
window.show = (way, x, z, size = 3.6) => blasts.shell({ x, y: heightAt(x, z), z, size, wet: 0.6, way }, shared.time.value)
window.raid = (army, x, z) => worker.postMessage({ type: 'raid', army, x, z })
for (const button of document.querySelectorAll('[data-place]')) button.onclick = () => { watched = escort = -1; view.go(placeOf(button.dataset.place)) }

let pointer = null
canvas.addEventListener('pointermove', (e) => { pointer = [e.clientX, e.clientY] })
canvas.addEventListener('pointerleave', () => { pointer = null; $('ground').hidden = true })
setInterval(() => {
  const at = pointer && view.pick(...pointer)
  if (at) worker.postMessage({ type: 'ground', x: at.x, z: at.z })
  else $('ground').hidden = true
}, 120)
const percent = (v) => `${Math.round(v * 100)}%`
function tell(g) {
  if (!pointer) return
  const mud = g.kind === 0 && g.mud > 0.45
  $('ground').hidden = false
  $('what').textContent = g.water > 0.05 && g.kind !== 6 ? (g.kind === 5 ? 'river' : 'flooded ground') : mud ? 'mud' : g.kind === 0 && g.grass > 0.5 ? 'grass' : KIND[g.kind]
  $('wet').textContent = percent(g.wet)
  $('grass').textContent = percent(g.grass)
  $('damage').textContent = percent(g.damage)
  $('soldier').textContent = `${g.soldier.toFixed(1)} m/s`
  $('tank').textContent = g.tank ? `${g.tank.toFixed(1)} m/s${g.mud > 0.6 ? ', may sink' : ''}` : 'blocked'
  $('sight').textContent = `${Math.round(g.sight)} m`
}

/** Wrecks smoke for as long as they lie there. */
let burnAt = 0
function burn(now) {
  if (now < burnAt || !troops.is) return
  burnAt = now + 0.11
  troops.pose.forEach((p, i) => {
    if (!p.dead || p.role < ROLE.ARMOUR) return
    const age = troops.age(i), big = p.role === ROLE.ARMOUR
    if (Math.random() < (age < 30 ? 0.5 : 0.2)) blasts.smoulder(p.x, p.y + (big ? 1.7 : 0.6), p.z, big ? 1 : 0.6, Math.max(1 - age / 45, 0), now)
  })
  for (const p of planes.now) {
    if (p.state === FLIGHT.FALLING) for (let i = 0; i < 4; i++) blasts.smoulder(p.x - Math.cos(p.heading) * i * 1.7, p.y, p.z - Math.sin(p.heading) * i * 1.7, 1.1, 0.9, now)
    if (p.state === FLIGHT.WRECK) blasts.smoulder(p.x, p.y + 0.8, p.z, 1.8, Math.max(1 - p.since / 38, 0), now)
  }
}

/** Where the most of them are in the open, close to the human lines. */
function hottest() {
  // Not among the houses, where there is nothing to see but walls, and not out on the river.
  const dry = (p) => [-22, 0, 22].every((d) => terrain.groundAt(p.x + d, p.z).deep < 0.4)
  const out = troops.pose.filter((p) => p.army === 1 && !p.dead && p.x < BETWEEN + 48 && toRim(p.x, p.z) > 300 && dry(p) && homes.every((b) => Math.hypot(b.x - p.x, b.z - p.z) > b.hw + 16))
  let best = null, most = 0
  for (const p of out) {
    const n = out.reduce((n, q) => n + (Math.hypot(q.x - p.x, q.z - p.z) < 24), 0) * (1.6 - (p.x - 640) / 330)
    if (n > most) { most = n; best = p }
  }
  if (!best) return PLACES.battle
  const x = best.x - 8, { far, turn } = PLACES.battle
  return { ...PLACES.battle, x, z: best.z, turn: clearTurn(x, best.z, turn, far) }
}
const placeOf = (name) => (name === 'battle' ? hottest() : PLACES[name])

/** Keep the camera on one of them until the visitor takes hold of it. */
let watched = -1
function follow() {
  if (escort >= 0) {
    const p = planes.now[escort]
    if (p.state === FLIGHT.GONE) { escort = -1; return }
    Object.assign(view.goal, { x: p.x, z: p.z, lift: p.y - heightAt(p.x, p.z) })
    // The camera keeps up with it instead of trailing behind.
    Object.assign(view.now, { x: p.x, z: p.z })
    return
  }
  if (watched < 0) return
  const p = troops.pose[watched]
  if (p.dead && troops.age(watched) > 6) return watch(watchedRole)
  view.goal.x = p.x; view.goal.z = p.z
  // Look from another side when a house comes between.
  if (!view.turned && beat % 30 === 0 && hidden(p.x, p.z, view.goal.turn, view.goal.far)) view.goal.turn = clearTurn(p.x, p.z, view.goal.turn, view.goal.far)
}
let watchedRole = null
/** The bomber the camera flies with, or -1. */
let escort = -1
function fly() {
  const best = planes.now.map((p, i) => [p, i]).filter(([p]) => p.state === FLIGHT.FLYING && p.bombs > 0).sort(([a], [b]) => b.since - a.since)[0]
  if (!best) { worker.postMessage({ type: 'raid', army: 0, x: BETWEEN + 28, z: view.now.z }); return setTimeout(fly, 300) }
  const [p, i] = best
  watched = -1
  escort = i
  view.go({ x: p.x, z: p.z, far: 58, turn: p.army ? 0.9 : -0.9, tilt: 0.3, lift: p.y - heightAt(p.x, p.z) }, true)
}
$('bomber').onclick = fly
/** Is there a house between somebody at x, z and a camera at this turn? */
function hidden(x, z, turn, far) {
  for (let t = 3; t < far; t += 1.5) {
    const px = x + Math.sin(turn) * t, pz = z + Math.cos(turn) * t
    for (const b of homes) {
      if (b.stage > 3) continue
      const c = Math.cos(b.angle), s = Math.sin(b.angle), dx = px - b.x, dz = pz - b.z
      if (Math.abs(dx * c + dz * s) < b.hw + 0.8 && Math.abs(dz * c - dx * s) < b.hd + 0.8) return true
    }
  }
  return false
}
const clearTurn = (x, z, turn, far) => [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1].map((k) => turn + k).find((t) => !hidden(x, z, t, far)) ?? turn
function watch(who) {
  escort = -1
  watchedRole = who
  const fits = troops.pose.map((p, i) => [p, i]).filter(([p, i]) => !p.dead && p.army === who.army && p.role === who.role && (!who.only || who.only(p)) && !troops.housed(i) && !plan.bridges.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < b.half + 14))
  // Those who are firing have the most to show, then those closest to the enemy.
  fits.sort(([a], [b]) => (b.kick > 0.02) - (a.kick > 0.02) || (who.army ? a.x - b.x : b.x - a.x))
  const pick = fits[Math.floor(Math.random() * Math.min(fits.length, 6))]
  watched = pick ? pick[1] : -1
  if (pick) view.go({ x: pick[0].x, z: pick[0].z, far: who.far, turn: clearTurn(pick[0].x, pick[0].z, who.turn, who.far), tilt: who.tilt ?? 0.2 },
    // Across half the map there is nothing to see on the way: be there at once.
    Math.hypot(pick[0].x - view.now.x, pick[0].z - view.now.z) > 90)
}
const WATCH = {
  prone: { army: 0, role: ROLE.RIFLE, far: 9, turn: 0.9, tilt: 0.35, only: (p) => p.flat > 0.9 }, kneeling: { army: 1, role: ROLE.RIFLE, far: 9, turn: -0.9, tilt: 0.25, only: (p) => p.low > 0.8 },
  idle: { army: 0, role: ROLE.RIFLE, far: 15, turn: 0.6, tilt: 0.3, only: (p) => p.go < 0.1 && p.x < 584 },
  human: { army: 0, role: ROLE.RIFLE, far: 12, turn: 0.9, tilt: 0.72 }, robot: { army: 1, role: ROLE.RIFLE, far: 14, turn: -0.9 },
  tank: { army: 0, role: ROLE.ARMOUR, far: 30, turn: 0.8 }, crawler: { army: 1, role: ROLE.ARMOUR, far: 30, turn: -0.8 }, walker: { army: 1, role: ROLE.WALKER, far: 22, turn: -0.9 },
  mortar: { army: 0, role: ROLE.CANNON, far: 13, turn: 0.75, tilt: 0.5 }, twin: { army: 1, role: ROLE.CANNON, far: 13, turn: -0.75, tilt: 0.5 },
  jeep: { army: 0, role: ROLE.JEEP, far: 20, turn: 0.8, tilt: 0.3 }, truck: { army: 0, role: ROLE.TRUCK, far: 26, turn: 0.8, tilt: 0.3 },
  scout: { army: 1, role: ROLE.JEEP, far: 20, turn: -0.8, tilt: 0.3 }, hauler: { army: 1, role: ROLE.TRUCK, far: 26, turn: -0.8, tilt: 0.3 },
}
for (const button of document.querySelectorAll('[data-watch]')) button.onclick = () => watch(WATCH[button.dataset.watch])
/** Let go of whoever the camera follows. Turning and zooming do not: only moving away does. */
function free() {
  watched = escort = -1
  view.goal.lift = 0
  release()
}
view.onpan = free
view.onuse = used
/** Follow the fighter under the pointer, if there is one. */
const spot = new Vector3()
function followAt(px, py) {
  // From high up they are too small to choose one.
  if (view.now.far > 260) return
  const box = canvas.getBoundingClientRect(), ground = view.pick(px, py), eye = view.camera.position
  const reach = ground ? Math.hypot(ground.x - eye.x, ground.y - eye.y, ground.z - eye.z) + 12 : Infinity
  let best = -1, least = 34
  troops.pose.forEach((p, i) => {
    if (p.dead || troops.housed(i)) return
    const big = p.role === ROLE.ARMOUR || p.role === ROLE.WALKER || p.role === ROLE.TRUCK || p.role === ROLE.JEEP
    spot.set(p.x, p.y + (big ? 1.6 : 0.9), p.z)
    // Not somebody behind the hill or the bank that was clicked.
    const away = spot.distanceTo(eye)
    if (away > reach) return
    spot.project(view.camera)
    if (spot.z > 1) return
    // Something big close by fills more of the screen.
    const size = ((big ? 3 : 0.9) / away) * box.height * 2
    const off = Math.hypot(box.left + ((spot.x + 1) / 2) * box.width - px, box.top + ((1 - spot.y) / 2) * box.height - py) - size
    if (off < least) { least = off; best = i }
  })
  if (best < 0) return
  const p = troops.pose[best], { turn, tilt } = view.goal
  const known = Object.values(WATCH).find((w) => w.army === p.army && w.role === p.role && !w.only)
  const far = Math.min(view.goal.far, (known?.far ?? 14) * 1.4)
  free()
  escort = -1
  watched = best
  watchedRole = { army: p.army, role: p.role, far, turn, tilt }
  view.go({ x: p.x, z: p.z, far, turn, tilt })
  // The visitor has chosen this side.
  view.turned = true
  view.ease = 5
}
window.watch = (name) => (name === 'bomber' ? fly() : watch(WATCH[name]))

function tally(s) {
  measured.score = s
  for (const name of ['humans', 'robots', 'humansLost', 'robotsLost']) $(name).textContent = s[name].toLocaleString('en')
  balance(s.humans, s.robots)
}

/** Everything that follows src/quality.js, apart from what looks there for itself. */
function refine() {
  frame.refine()
  shared.shadowTaps.value = quality.taps
  const more = gl.getExtension('EXT_texture_filter_anisotropic')
  if (more) for (const texture of [shared.detail.value, shared.ground.value, shared.scars.value]) {
    const handle = renderer.properties.get(texture).__webglTexture
    if (!handle) { texture.anisotropy = quality.sharp; continue }
    renderer.state.bindTexture(gl.TEXTURE_2D, handle)
    gl.texParameterf(gl.TEXTURE_2D, more.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(quality.sharp, renderer.capabilities.getMaxAnisotropy()))
    renderer.state.unbindTexture()
  }
  farStale = nearStale = true
  measured.quality = `${quality.name} ${quality.scale}`
}
/** For the checks: one of the levels from now on, or numbers of one's own. */
window.setQuality = (name, own) => { keeper.held = -Infinity; keeper.wait = Infinity; use(RUNGS.findIndex(([n]) => n === name)); Object.assign(quality, own); refine() }
refine()

// --- The loop ---
let beat = 0, drawn = 0
const began = performance.now()
let last = performance.now(), told = 0
const sum = (list) => list.reduce((a, b) => a + b, 0)
function draw(now) {
  const dt = Math.min((now - last) / 1000, 0.1)
  if (measured.ready && fixedRung < 0 && !document.hidden && keeper.tell(now - last)) {
    use(keeper.rung)
    refine()
    try { localStorage.setItem(KEPT, keeper.rung) } catch { /* Then the next visit finds out again. */ }
  }
  measured.frames.push(now - last)
  if (measured.frames.length > 300) measured.frames.shift()
  last = now
  const t0 = performance.now()
  shared.time.value += dt
  // Finer than the screen itself where the graphics card allows it, so that soldiers and fences keep their shape from far away.
  const ratio = film?.ratio ?? ratioFor(canvas.clientWidth, canvas.clientHeight, devicePixelRatio)
  const width = Math.round(canvas.clientWidth * ratio), height = Math.round(canvas.clientHeight * ratio)
  if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false)
  frame.resize(width, height)
  view.step(dt, width / height)
  film?.aim(view)
  blasts.step(dt)
  follow()
  troops.step(dt, shared.time.value, view.now.far)
  planes.step(shared.time.value, view.now.far)
  burn(shared.time.value)
  // Everybody moves, so near shadows are drawn every time from close by and now and then from afar.
  beat++
  if (beat % (view.now.far < 170 ? quality.every : 6 + quality.every * 2) === 0) nearStale = true
  const { camera, now: at } = view
  shared.plain.value = quality.plain && at.far > 300 ? 2 : quality.plain
  renderer.info.reset()

  // The wide map is large, and under fire houses come down one after the other.
  if (frame.aim(frame.far, MIDDLE, 800) || (farStale && Math.abs(shared.time.value - farDrawn) > 1.5)) { frame.drawShadow(frame.far, world, arrange(3)); farStale = false; farDrawn = shared.time.value }
  // The close shadow map covers what is near, in steps, so that it is rarely drawn again.
  const radius = 26 * Math.pow(1.6, Math.max(Math.ceil(Math.log(at.far / 42) / Math.log(1.6)), 0))
  view.focus ??= MIDDLE.clone()
  view.focus.set(at.x, at.y, at.z)
  if (frame.aim(frame.near, view.focus, Math.min(radius, 280)) || nearStale) { frame.drawShadow(frame.near, world, arrange(1)); nearStale = false }

  terrain.arrange(camera)
  const f = frustumOf(camera)
  for (const s of scatters) s.arrange(f, camera.position)
  troops.arrange(f, camera.position)
  planes.show(true)
  // Grass grows a little in front of the camera when it looks along the ground.
  const back = Math.max(at.far - 26, 0) * Math.cos(at.tilt) * 0.55
  grass.follow(at.x + Math.sin(at.turn) * back, at.z + Math.cos(at.turn) * back, at.far)
  frame.draw(world, camera, softEdge)
  measured.drawCalls = renderer.info.render.calls
  measured.triangles = renderer.info.render.triangles
  measured.work.push(performance.now() - t0)
  if (measured.work.length > 300) measured.work.shift()
  if (now - told > 500) {
    told = now
    const recent = measured.frames.slice(-60)
    $('fps').textContent = Math.round(1000 / (sum(recent) / recent.length))
  }
  if (!measured.ready) {
    // The first pictures come slowly, while the graphics card gets everything ready. They are not shown.
    drawn++
    if (drawn === 3) view.go(placeOf('battle'), true)
    if (drawn > 12 && now - began > 900) { measured.ready = true; open() }
  }
  if (!film) requestAnimationFrame(draw)
}
window.look = (place, jump = true) => (watched = escort = -1, view.go(typeof place === 'string' ? placeOf(place) : place, jump))
window.shell = shell
window.view = view
/** For the checks: who the camera follows. */
window.followed = () => (escort >= 0 ? 'bomber' : watched)
/** For the checks: both armies and their dead, and everything there is to draw. */
window.troops = troops
Object.assign(window, { world, frame })
/** A robot on dry land with others round it, for the pictures. */
window.near = () => troops.pose.filter((p) => p.army === 1 && !p.dead && p.role === 0 && p.x > 662 && p.x < 992).map((p) => [troops.pose.filter((q) => q.army === 1 && !q.dead && Math.hypot(q.x - p.x, q.z - p.z) < 9).length, p]).sort((a, b) => b[0] - a[0])[0][1]
/** For the pictures: with and without the shadows under them. */
window.shades = (on) => { troops.shades.mesh.material.visible = on }
requestAnimationFrame(draw)
if (FILMING) import('./film.js').then(({ Film }) => {
  window.makeFilm = (options) => (film = window.film = new Film({ ...options, canvas, shared, view, terrain, troops, planes, heightAt, hidden, shell, worker, measured, homes: () => homes, draw: (dt) => draw(last + dt * 1000) }))
})
