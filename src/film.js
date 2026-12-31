// Makes a film of the battle, picture by picture: only for `/?film`, driven by scripts/film.mjs.
// Time stands still between two pictures, so the film runs evenly however long each one takes.
import { ROLE } from './field.js'

const TICK = 0.05, FPS = 30
/** Each picture is the mean of so many moments while the shutter is open, which is half of the time. */
const MOMENTS = 5
const mix = (a, b, k) => a + (b - a) * k
const soft = (k) => { k = Math.min(Math.max(k, 0), 1); return k * k * (3 - 2 * k) }
const FONT = 'Bahnschrift, "DIN Alternate", "Arial Narrow", sans-serif'

/** The same dice for every take. */
function dice(seed) { let s = seed; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

export class Film {
  constructor(o) {
    Object.assign(this, o)
    Math.random = dice(11)
    document.body.classList.add('bare')
    this.out = new OffscreenCanvas(this.width, this.height)
    this.ink = this.out.getContext('2d', { alpha: false })
    this.ink.imageSmoothingQuality = 'high'
    this.time = this.due = 10
    this.shared.time.value = 10
    this.frame = 0
    this.sounds = []
    this.shakes = []
    this.shot = null
    this.shots = SHOTS
  }

  // --- Time ---
  tick() { return new Promise((done) => { this.stepped = done; this.worker.postMessage({ type: 'step' }) }) }
  stepped() {}
  async advance(dt) {
    const until = this.time + dt
    while (this.due <= until) {
      // The word from the simulation belongs to this very moment.
      this.shared.time.value = this.due
      await this.tick()
      this.shared.time.value = this.time
      this.due += TICK
    }
    this.time = until
    this.draw(dt)
    this.shared.time.value = this.time
  }

  // --- What there is to hear ---
  hear({ shots, events }) {
    if (!this.shot) return
    const at = this.frame / FPS, [ex, , ez] = this.eye ?? [0, 0, 0], put = (kind, x, y, z, size) => {
      const dx = x - ex, dz = z - ez, far = Math.hypot(dx, dz)
      if (far < (kind === 'shot' ? 170 : 900)) this.sounds.push([+at.toFixed(3), kind, +far.toFixed(1), +((dx * this.right[0] + dz * this.right[1]) / Math.max(far, 1)).toFixed(2), +size.toFixed(2), this.shot.speed ?? 1])
    }
    for (const s of shots) if (s.kind < 6) put(s.kind < 3 ? 'shot' : 'gun', s.x0, s.y0, s.z0, s.kind)
    for (const e of events) {
      put(e.kind === 0 || e.kind === 10 ? 'blast' : e.kind === 11 ? 'spark' : 'fall', e.x, e.y ?? 0, e.z, e.size ?? 3)
      if (e.kind === 0 && this.eye) this.shakes.push({ at: this.time, much: Math.min((e.size * 5) / Math.max(Math.hypot(e.x - ex, e.z - ez), 6), 1.5) })
    }
  }
  right = [1, 0]

  // --- The camera ---
  aim(view) {
    if (!this.shot) return
    const c = view.camera, { eye, at, fov = 30, lens } = this.shot.look(this.t, this.state, this)
    const y = Math.max(eye[1], this.heightAt(eye[0], eye[2]) + 0.5)
    this.eye = [eye[0], y, eye[2]]
    const far = Math.hypot(at[0] - eye[0], at[1] - y, at[2] - eye[2])
    this.shakes = this.shakes.filter((s) => this.time - s.at < 1.6)
    let much = 0
    for (const s of this.shakes) much += s.much * Math.exp(-(this.time - s.at) * 4.5)
    much = Math.min(much, 1.3) * far * 0.003 * (fov / 30)
    const w = this.time * 17
    c.position.set(eye[0], y, eye[2])
    c.lookAt(at[0] + much * Math.sin(w * 1.1), at[1] + much * Math.sin(w * 1.37 + 1), at[2] + much * Math.sin(w * 0.93 + 2))
    c.fov = fov
    c.far = Math.max(c.far, far * 2)
    c.near = Math.min(Math.max(far * 0.03, 0.12), 25)
    c.updateProjectionMatrix(); c.updateMatrixWorld()
    c.matrixWorldInverse.copy(c.matrixWorld).invert()
    this.right = [c.matrixWorld.elements[0], c.matrixWorld.elements[2]]
    Object.assign(view.now, { x: at[0], y: at[1], z: at[2], far: lens ?? far * (fov / 27), turn: Math.atan2(eye[0] - at[0], eye[2] - at[2]), tilt: Math.asin((y - at[1]) / Math.max(far, 1)), lift: 0 })
    Object.assign(view.goal, view.now)
  }

  // --- Shots ---
  async begin(i) {
    const shot = SHOTS[i]
    this.shot = null
    // What happens before the camera runs.
    for (let t = 0; t < (shot.skip ?? 0); t += TICK) await this.advance(TICK)
    this.state = shot.before?.(this)
    if (shot.until) for (let t = 0; t < 25 && !shot.until(this.state, this); t += TICK) await this.advance(TICK)
    this.state = shot.set?.(this, this.state) ?? this.state ?? {}
    this.t = 0; this.shakes = []; this.said = []
    const heard = this.sounds.length
    this.shot = shot
    for (let t = -(shot.lead ?? 0.5); t < -1e-6; t += TICK) { this.t = 0; shot.act?.(t, this.state, this); await this.advance(TICK) }
    this.sounds.length = heard
    this.count = Math.round(shot.long * FPS)
    this.n = 0
    return this.count
  }

  /** The next picture of this shot, as a JPEG. */
  async next(quality = 0.95) {
    const { shot, ink } = this, speed = typeof shot.speed === 'number' ? shot.speed : 1, whole = speed / FPS
    const open = (whole * 0.5) / MOMENTS
    for (let m = 0; m < MOMENTS; m++) {
      const dt = m ? open : whole - open * (MOMENTS - 1)
      this.t = this.n / FPS + (m * 0.5) / MOMENTS / FPS
      if (!m) shot.act?.(this.t, this.state, this)
      await this.advance(dt)
      ink.globalAlpha = 1 / (m + 1)
      ink.drawImage(this.canvas, 0, 0, this.width, this.height)
    }
    ink.globalAlpha = 1
    this.write(this.n / FPS, shot)
    this.n++; this.frame++
    const blob = await this.out.convertToBlob({ type: 'image/jpeg', quality })
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let text = ''
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(text)
  }

  // --- Words ---
  write(t, shot) {
    const { ink, width: w, height: h } = this, u = h / 1080
    // The first and the last moments come out of the dark.
    const dark = Math.max(shot.fadeIn ? 1 - t / shot.fadeIn : 0, shot.fadeOut ? 1 - (shot.long - t) / shot.fadeOut : 0, shot.dimFrom ? soft((t - shot.dimFrom) / 1) * 0.6 : 0, shot.still ?? 0)
    if (dark > 0) { ink.fillStyle = `rgba(12,11,8,${Math.min(dark, 1)})`; ink.fillRect(0, 0, w, h) }
    const words = (text, x, y, size, k, { bold = 700, tone = '#f4eedb', align = 'left' } = {}) => {
      if (k <= 0) return
      ink.globalAlpha = k
      ink.font = `${bold} ${size * u}px ${FONT}`
      ink.textAlign = align; ink.textBaseline = 'alphabetic'
      ink.shadowColor = 'rgba(0,0,0,.75)'; ink.shadowBlur = 16 * u; ink.shadowOffsetY = 2 * u
      ink.fillStyle = tone
      ink.fillText(text, x * u, y * u)
      ink.shadowColor = 'transparent'; ink.globalAlpha = 1
    }
    for (const c of shot.words ?? []) {
      const k = soft((t - c.from) / 0.3) * soft((c.to - t) / 0.3)
      if (k <= 0) continue
      const slide = (1 - soft((t - c.from) / 0.45)) * 26
      if (c.title) {
        words(c.title, 960, 560 + slide, 190, k, { align: 'center' })
        words(c.sub, 960, 640 + slide, 46, k, { align: 'center', bold: 400 })
        continue
      }
      // A dark ground behind the words, so that they can be read over anything.
      const g = ink.createLinearGradient(0, h, 0, h * 0.62)
      g.addColorStop(0, `rgba(10,9,6,${0.62 * k})`); g.addColorStop(1, 'rgba(10,9,6,0)')
      ink.fillStyle = g; ink.fillRect(0, h * 0.62, w, h * 0.38)
      words(c.text, 110, 930 + slide, 84, k)
      if (c.sub) words(c.sub, 112, 992 + slide, 42, k, { bold: 400, tone: '#ddd5bd' })
    }
    for (const [i, s] of (shot.facts ?? []).entries()) {
      const k = soft((t - s.from) / 0.35) * (shot.factsEnd ? soft((shot.factsEnd - t) / 0.4) : 1)
      const x = i % 2 ? 1010 : 160, y = 330 + Math.floor(i / 2) * 235
      const v = s.value * (0.2 + 0.8 * soft((t - s.from) / 0.9))
      words((s.digits ? v.toFixed(s.digits) : Math.round(v).toLocaleString('en')) + (s.unit ?? ''), x, y, 124, k)
      words(s.name, x + 4, y + 56, 42, k, { bold: 400, tone: '#ddd5bd' })
    }
  }

  // --- Finding somebody to look at ---
  /** Those of an army and trade who live, best first. */
  best(army, role, score) {
    return this.troops.pose.map((p, i) => [p, i]).filter(([p, i]) => p.army === army && p.role === role && !p.dead && !this.troops.housed(i)).map(([p, i]) => [score(p, i), p, i]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0])[0]
  }
  /** How many of an army stand within r metres. */
  crowd(x, z, r, army = -1) { let n = 0; for (const p of this.troops.pose) if (!p.dead && (army < 0 || p.army === army) && Math.abs(p.x - x) < r && Math.abs(p.z - z) < r) n++; return n }
  /** A turn from which nothing stands between the camera and x, z. */
  free(x, z, turn, far) { return [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 2.9].map((k) => turn + k).find((t) => !this.hidden(x, z, t, far) && !this.hidden(x, z, t + 0.15, far)) ?? turn }
  /** A turn with room for the camera all along its way: nobody in front of it, no walls. 0 when there is none. */
  seat(x, z, far, turns, clear = 7) {
    return turns.find((a) => !this.hidden(x, z, a, far) && [1, 0.75, 0.5].every((k) => this.crowd(x + Math.sin(a) * far * k, z + Math.cos(a) * far * k, k === 1 ? clear : clear * 0.6) === 0)) ?? 0
  }
  /** Grass around a point, 0 to 1. */
  grass(x, z) { let g = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) g += this.terrain.grassAt(x + i * 4, z + j * 4) / 25; return g }
  up(x, z, h) { return this.heightAt(x, z) + h }
}

/** Somewhere round a point. */
const round = (f, x, z, turn, far, high) => { const ex = x + Math.sin(turn) * far, ez = z + Math.cos(turn) * far; return [ex, Math.max(f.up(x, z, high), f.up(ex, ez, 0.7)), ez] }
/** Follow somebody without copying every step. */
function trail(s, p, k = 0.04) { s.x = s.x === undefined ? p.x : mix(s.x, p.x, k); s.z = s.z === undefined ? p.z : mix(s.z, p.z, k); s.y = s.y === undefined ? p.y : mix(s.y, p.y, k * 0.7) }
/** Shells at given moments: [when, x, z, size]. */
const fire = (list) => (t, s, f) => { for (const [i, [at, dx, dz, r]] of list.entries()) if (t >= at && !(s.fired ??= {})[i]) { s.fired[i] = true; f.shell(s.cx + dx, s.cz + dz, r) } }

/** So far away the whole round field is in the picture. */
const FULL = 2750

const SHOTS = [
  { name: 'march', long: 5.4, skip: 3, lead: 1, fadeIn: 0.35,
    set: (f) => { const [, p, i] = f.best(1, ROLE.RIFLE, (p, i) => (p.go > 0.5 && p.flat < 0.1 ? f.crowd(p.x, p.z, 16, 1) - (f.hidden(p.x, p.z, -1.2, 22) ? 99 : 0) : 0)); return { p, i, cx: p.x, cz: p.z } },
    act: fire([[0.9, 14, -9, 3.6], [1.7, 9, 11, 3], [2.6, 20, 3, 4.4], [3.6, 7, -13, 3.4], [4.4, 15, 8, 4]]),
    look: (t, s, f) => { trail(s, s.p); const turn = -1.35 + t * 0.05, e = round(f, s.x, s.z, turn, 15 - t * 0.7, 1.1); return { eye: e, at: [s.x + 1.5, s.y + 1.5, s.z], fov: 30 } },
    words: [{ from: 0.5, to: 2.9, text: 'This whole war is simulated', sub: '6,300 fighters at once, in a web browser' }, { from: 3.05, to: 5.3, text: 'Every fighter is on their own', sub: 'They aim, take cover, run and die one by one' }] },
  { name: 'title', long: 4.6, skip: 1, lead: 1,
    set: () => ({ cx: 742, cz: 800 }),
    act: fire([[0.3, 10, -20, 4], [0.8, -10, 10, 3.5], [1.6, 30, -40, 5], [2.3, 5, -55, 4], [3, 25, 5, 4.5]]),
    look: (t, s, f) => { const k = soft(t / 5.4); return { eye: [mix(700, 690, k), f.up(705, 905, mix(9, 46, k)), mix(935, 965, k)], at: [mix(745, 770, k), f.up(745, 800, mix(4, 0, k)), mix(800, 760, k)], fov: 34 } },
    words: [{ from: 0.7, to: 4.4, title: 'BATTLEFIELD', sub: 'simulated in the Blood programming language' }] },
  { name: 'trench', long: 5.4, skip: 2, lead: 1,
    set: () => ({ cx: 660, cz: 640 }),
    act: fire([[1.2, 16, -14, 3], [2.8, 22, 6, 3.6], [4.2, 14, -4, 2.8]]),
    look: (t, s, f) => { const k = t / 5.4; return { eye: [mix(637, 645, k), f.up(640, 660, mix(4.6, 3.8, k)), mix(664, 652, k)], at: [mix(652, 660, k), f.up(652, 640, 0.6), mix(640, 628, k)], fov: 32 } },
    words: [{ from: 0.4, to: 5.0, text: '3,000 humans hold the trenches', sub: 'Tall, short, thin and fat, in five kinds of uniform' }] },
  { name: 'walker', long: 5.4, skip: 1, lead: 1,
    // Where the robots are thickest round a walker, from a little above their heads.
    set: (f) => { const turns = [-1.3, -1, -1.6, -0.7, -1.9, -0.4, -2.3], [, p, i] = f.best(1, ROLE.WALKER, (p) => f.crowd(p.x, p.z, 24, 1) * (p.go > 0.4 ? 1.3 : 1) * (p.x < 1000 ? 1.3 : 1) * (turns.some((a) => !f.hidden(p.x, p.z, a, 36)) ? 1 : 0.01)); return { p, i, cx: p.x, cz: p.z, turn: turns.find((a) => !f.hidden(p.x, p.z, a, 36)) ?? -1.3 } },
    act: (t, s, f) => fire([[1.1, 24, 14], [2.6, 27, -12], [4, 20, 4]].map(([at, away, side]) => [at, -Math.sin(s.turn) * away + Math.cos(s.turn) * side, -Math.cos(s.turn) * away - Math.sin(s.turn) * side, 3.6]))(t, s, f),
    look: (t, s, f) => { trail(s, s.p); return { eye: round(f, s.x, s.z, s.turn + t * 0.05, 34 - t * 1.3, 9.5 - t * 0.5), at: [s.x, s.y + 1.6, s.z], fov: 32 } },
    words: [{ from: 0.4, to: 5.0, text: '3,000 robots come for them', sub: 'Five models, walkers and tanks, each finding its own way' }] },
  { name: 'tank', long: 4.6, skip: 1, lead: 1,
    set: (f) => { const turns = [2.3, 1.9, 2.7, 1.5, 3.1, 1.1, 0.7, 3.6, 4.2], [, p, i] = f.best(0, ROLE.ARMOUR, (p) => (1 + p.go) * Math.pow(1.1 - f.grass(p.x, p.z), 3) * (p.x > 560 ? 1 : 0.2) * (f.seat(p.x, p.z, 19, turns, 5) ? 1 : 0.01)); return { p, i, cx: p.x, cz: p.z, turn: f.seat(p.x, p.z, 19, turns, 5) || 2.3 } },
    act: (t, s, f) => fire([[0.7, 34, 14], [2.1, 30, -15], [3.4, 40, 3]].map(([at, away, side]) => [at, -Math.sin(s.turn) * away + Math.cos(s.turn) * side, -Math.cos(s.turn) * away - Math.sin(s.turn) * side, 4]))(t, s, f),
    look: (t, s, f) => { trail(s, s.p); return { eye: round(f, s.x, s.z, s.turn - t * 0.07, 19 - t * 0.5, 2.4), at: [s.x, s.y + 1.2, s.z], fov: 32 } },
    words: [{ from: 0.4, to: 4.3, text: 'Mud slows them. Craters fill with water.', sub: 'The ground itself is simulated too' }] },
  { name: 'raid', long: 6.8, skip: 0.3, lead: 0.1,
    // The bombers are called to where the robots are thickest, and filmed once they are nearly there.
    before: (f) => { const [, p] = f.best(1, ROLE.RIFLE, (p) => (p.x > 760 && p.x < 960 && Math.abs(p.z - 740) < 330 && f.homes().every((b) => b.stage > 3 || Math.hypot(b.x - p.x, b.z - p.z) > 32) ? f.crowd(p.x, p.z, 22, 1) : 0)); const old = f.planes.now.map((p) => p.state === 1); f.worker.postMessage({ type: 'raid', army: 0, x: p.x, z: p.z }); return { cx: p.x, cz: p.z, old } },
    until: (s, f) => { s.n = f.planes.now.map((p, i) => [Math.hypot(p.x - s.cx, p.z - s.cz), i, p]).filter(([, i, p]) => !s.old[i] && p.state === 1 && p.army === 0 && p.bombs > 0).sort((a, b) => a[0] - b[0]).find(([d]) => d < 570)?.[1]; return s.n !== undefined },
    look: (t, s, f) => {
      const p = f.planes.now[s.n ?? 0] ?? {}
      if (p.state === 1) { s.px = p.x; s.py = p.y; s.pz = p.z; if (t > 2.5) s.t0 ??= t; if (s.t0 === undefined) s.h = p.heading }
      s.px ??= s.cx - 150; s.py ??= 80; s.pz ??= s.cz; s.h ??= 0
      const c = Math.cos(s.h), d = Math.sin(s.h), k = s.t0 === undefined ? 0 : soft((t - s.t0) / 1.5), y0 = f.heightAt(s.cx, s.cz)
      // First behind the plane, then left hanging in the air to watch the bombs land.
      const e0 = [s.px - c * 36 - d * 14, s.py + 8, s.pz - d * 36 + c * 14], e1 = [s.cx - c * 95 - d * 45, y0 + 50, s.cz - d * 95 + c * 45]
      return { eye: e0.map((v, i) => mix(v, e1[i], k)), at: [mix(s.px + c * 16, s.cx, k), mix(s.py - 7, y0 + 4, k), mix(s.pz + d * 16, s.cz, k)], fov: 36, lens: 110 }
    },
    words: [{ from: 0.3, to: 6.3, text: 'Bombers fly in from the edge', sub: 'And every bomb leaves a real crater' }] },
  { name: 'town', long: 6, skip: 1, lead: 0.4,
    set: (f) => {
      const all = f.homes(), turns = [0.8, 0.4, 1.2, 0, 1.6, -0.4, 2, -0.8, 2.4, -1.2, 2.9]
      const list = all.filter((b) => b.stage < 1 && b.x > 660 && b.x < 860 && b.z > 520 && b.z < 960).sort((a, b) => b.hw * b.hd - a.hw * a.hd)
      const clear = (b, a) => { for (let t = Math.max(b.hw, b.hd) + 3; t < 62; t += 2) { const x = b.x + Math.sin(a) * t, z = b.z + Math.cos(a) * t; if (all.some((o) => o !== b && o.stage < 4 && Math.hypot(o.x - x, o.z - z) < Math.max(o.hw, o.hd) + 1)) return false } return true }
      for (const b of list) { const turn = turns.find((a) => clear(b, a)); if (turn !== undefined) return { b, turn, cx: b.x, cz: b.z } }
      return { b: list[0] ?? all[0], turn: 0.8 }
    },
    act: (t, s, f) => { const n = Math.floor((t - 0.9) / 0.5); if (t > 0.9 && n < 8 && n !== s.last) { s.last = n; const b = s.b, k = (n % 4) / 3 - 0.5; f.shell(b.x + Math.cos(s.turn) * k * b.hw * 1.3, b.z - Math.sin(s.turn) * k * b.hd * 1.3, 2.2 + n * 0.18) } },
    look: (t, s, f) => ({ eye: round(f, s.b.x, s.b.z, s.turn + t * 0.03, 60 - t * 1.6, 13), at: [s.b.x, f.up(s.b.x, s.b.z, 6), s.b.z], fov: 32 }),
    words: [{ from: 0.4, to: 5.6, text: '574 buildings, and all of them can fall', sub: 'Windows, walls, roof, then rubble to hide behind' }] },
  { name: 'slow', long: 6, speed: 0.22, skip: 1.5, lead: 0.4,
    set: (f) => { const [, p, i] = f.best(1, ROLE.RIFLE, (p) => f.crowd(p.x, p.z, 7, 1) * (f.hidden(p.x, p.z, -0.7, 24) || f.crowd(p.x + Math.sin(-0.8) * 15, p.z + Math.cos(-0.8) * 15, 6) ? 0.01 : 1)); return { p, i, cx: p.x, cz: p.z, x: p.x, z: p.z, y: p.y } },
    act: fire([[0.5, 0.5, 0.5, 3.2], [1.6, -3, 3, 2.8], [2.8, 3, -3, 3]]),
    look: (t, s, f) => ({ eye: round(f, s.x, s.z, -0.9 + t * 0.06, 17, 2.4), at: [s.x, s.y + 1.7, s.z], fov: 38 }),
    words: [{ from: 0.4, to: 5.6, text: 'Bodies fly, fall and stay', sub: 'Nobody vanishes from this field' }] },
  { name: 'away', long: 12.6, skip: 1, lead: 1,
    set: (f) => { const open = (p) => [[4, 0], [-4, 0], [0, 4], [0, -4]].every(([a, b]) => f.heightAt(p.x + a, p.z + b) - p.y < 0.5), [, p, i] = f.best(0, ROLE.RIFLE, (p) => (Math.hypot(p.x - 650, p.z - 740) < 170 && open(p) ? 1 + p.kick + Math.min(f.crowd(p.x, p.z, 8, 0), 5) : 0) * (f.hidden(p.x, p.z, 0.5, 60) ? 0.01 : 1)); return { p, i, cx: p.x, cz: p.z } },
    look: (t, s, f) => {
      // One long pull from a single soldier up to the whole field.
      if (t < 1.5) trail(s, s.p, 0.06)
      const k = soft((t - 0.5) / 5.4), far = 9 * Math.pow(FULL / 9, k), tilt = mix(0.3, 1.02, soft((t - 1) / 4)), turn = mix(0.5, 0, k), c = Math.pow(k, 5)
      const x = mix(s.x, 768, c), z = mix(s.z, 768, c), y = mix(s.y + 1.1, 0, c)
      return { eye: [x + Math.sin(turn) * Math.cos(tilt) * far, y + Math.sin(tilt) * far, z + Math.cos(turn) * Math.cos(tilt) * far], at: [x, y, z], fov: 27, lens: far }
    },
    dimFrom: 6.3, factsEnd: 12.6,
    facts: [
      { from: 6.8, value: 6300, name: 'fighters and machines at once' }, { from: 7.3, value: 430, name: 'shots every second' },
      { from: 7.9, value: 9.4, digits: 1, unit: ' million', name: 'pieces of ground: wet, grass, damage' }, { from: 8.4, value: 574, name: 'buildings that can break' },
      { from: 9.1, value: 11, unit: ' ms', name: 'for Blood to work out one step' }, { from: 9.6, value: 20, name: 'steps every second, on one thread' },
    ] },
  { name: 'end', long: 3.8, skip: 0, lead: 0, fadeOut: 0.8,
    look: (t) => ({ eye: [768, Math.sin(1.02) * FULL, 768 + Math.cos(1.02) * FULL], at: [768, 0, 768], fov: 27 - t * 0.25, lens: FULL }),
    still: 0.5,
    words: [{ from: 0.2, to: 3.7, title: 'BATTLEFIELD', sub: 'The war is simulated in Blood and runs in a browser' }] },
]
