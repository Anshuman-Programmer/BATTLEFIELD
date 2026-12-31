// The camera: looks at a point on the ground from a distance, a turn and a height.
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three'
import { DEEP, RIM, toRim, WIDE } from './field.js'

const FOV = 27
const NEAREST = 5
/** How far from the target one may go before the picture shows more than the field, for this shape of window. */
const farthest = (aspect) => (RIM - 12) / (Math.tan((FOV * Math.PI) / 360) * Math.hypot(1, aspect) * 1.19)
/** Keys by their place on the keyboard: right, towards the visitor, turn, tilt, further away. */
const KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1], ArrowLeft: [-1], KeyD: [1], ArrowRight: [1],
  KeyQ: [0, 0, 1], KeyE: [0, 0, -1], KeyR: [0, 0, 0, 1], KeyF: [0, 0, 0, -1],
  Equal: [0, 0, 0, 0, -1], NumpadAdd: [0, 0, 0, 0, -1], Minus: [0, 0, 0, 0, 1], NumpadSubtract: [0, 0, 0, 0, 1], ShiftLeft: [], ShiftRight: [],
}
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)

export class View {
  constructor(canvas, heightAt) {
    this.camera = new PerspectiveCamera(FOV, 1, 1, 6500)
    this.heightAt = heightAt
    /** Where it is and where it wants to be: x and z of the target, distance, turn, tilt in radians. */
    this.aspect = 16 / 9
    this.now = { x: WIDE / 2, z: DEEP / 2, y: 0, far: 1100, turn: 0, tilt: 0.88, lift: 0 }
    this.goal = { ...this.now }
    this.ease = 7
    this.ray = new Raycaster()
    this.canvas = canvas
    /** Fingers or mouse buttons on the picture, and the keys that are down. */
    this.held = new Map()
    this.keys = new Set()
    /** Set by src/main.js: a click, a double click, the visitor moved away, the visitor did anything at all. */
    this.onclick = this.ondouble = this.onpan = this.onuse = null
    /** The visitor has chosen the direction, so nothing else should turn the camera. */
    this.turned = false
    let button = 0, moved = 0, clicked = null
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId)
      if (!this.held.size) {
        moved = 0
        // Not every mouse or touchpad makes a right-drag easy: Shift, Ctrl or the wheel button do the same.
        button = e.button === 0 && (e.shiftKey || e.ctrlKey || e.metaKey) ? 2 : e.button
      } else moved = 99
      this.held.set(e.pointerId, { x: e.clientX, y: e.clientY })
    })
    canvas.addEventListener('pointermove', (e) => {
      const held = this.held.get(e.pointerId)
      if (!held) return
      const before = [...this.held.values()].map((p) => ({ ...p }))
      const dx = e.clientX - held.x, dy = e.clientY - held.y
      moved += Math.abs(dx) + Math.abs(dy)
      held.x = e.clientX; held.y = e.clientY
      // A hand is never quite still: a click is not yet a drag.
      if (moved < 5) return
      this.ease = 18
      if (this.held.size > 1) this.pinch(before.slice(0, 2), [...this.held.values()].slice(0, 2))
      else if (button === 0) {
        const scale = (this.now.far * 2 * Math.tan((FOV * Math.PI) / 360)) / canvas.clientHeight
        this.pan(-dx * scale, (-dy * scale) / Math.max(Math.sin(this.goal.tilt), 0.3))
      } else this.swing(-dx * 0.005, dy * 0.004)
    })
    const drop = (e) => {
      if (!this.held.delete(e.pointerId) || this.held.size || e.type !== 'pointerup' || moved >= 5 || button !== 0) return
      const again = clicked && e.timeStamp - clicked.at < 350 && Math.hypot(e.clientX - clicked.x, e.clientY - clicked.y) < 30
      clicked = again ? null : { at: e.timeStamp, x: e.clientX, y: e.clientY }
      if (again) this.ondouble?.(e.clientX, e.clientY)
      else this.onclick?.(e.clientX, e.clientY)
    }
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, drop)
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault()
      this.ease = 9
      // Some browsers count lines instead of pixels, and a pinch on a touchpad comes as small steps with Ctrl.
      const by = e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey ? 6 : 1)
      this.zoom(Math.exp(clamp(by, -240, 240) * 0.0016), e.clientX, e.clientY)
    }, { passive: false })
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !(e.code in KEYS)) return
      e.preventDefault()
      this.keys.add(e.code)
    })
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => this.keys.clear())
  }

  // --- What the visitor's hands do, whatever they hold ---
  /** Along the picture: metres to the right and towards the visitor. */
  pan(right, near) {
    const s = Math.sin(this.goal.turn), c = Math.cos(this.goal.turn)
    this.onpan?.()
    this.goal.x += right * c + near * s
    this.goal.z += -right * s + near * c
    this.limit()
    this.onuse?.()
  }
  swing(turn, tilt) {
    this.turned = true
    this.goal.turn += turn
    this.goal.tilt = clamp(this.goal.tilt + tilt, 0.05, 1.5)
    this.onuse?.()
  }
  /** Closer (below 1) or further away, towards a point of the screen if there is one. */
  zoom(by, px, py) {
    const before = this.goal.far
    this.goal.far = clamp(before * by, NEAREST, farthest(this.aspect))
    const at = px !== undefined && this.goal.far < before && this.pick(px, py)
    if (at) {
      const k = 1 - this.goal.far / before
      this.goal.x += (at.x - this.goal.x) * k
      this.goal.z += (at.z - this.goal.z) * k
    }
    this.limit()
    this.onuse?.()
  }
  /** Two fingers: apart or together zooms, round each other or sideways turns, up and down tilts. */
  pinch([a, b], [c, d]) {
    const angle = (p, q) => Math.atan2(q.y - p.y, q.x - p.x), apart = (p, q) => Math.max(Math.hypot(q.x - p.x, q.y - p.y), 20)
    let twist = angle(c, d) - angle(a, b)
    twist -= Math.round(twist / (Math.PI * 2)) * Math.PI * 2
    this.swing(twist - ((c.x + d.x - a.x - b.x) / 2) * 0.004, ((c.y + d.y - a.y - b.y) / 2) * 0.005)
    this.zoom(apart(a, b) / apart(c, d))
  }
  /** Keys that are down move the camera for as long as they are. */
  press(dt) {
    if (!this.keys.size) return
    let right = 0, near = 0, turn = 0, tilt = 0, zoom = 0
    for (const code of this.keys) { const [r = 0, n = 0, t = 0, u = 0, z = 0] = KEYS[code] ?? []; right += r; near += n; turn += t; tilt += u; zoom += z }
    this.ease = 10
    const far = this.goal.far * dt * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.7 : 0.7)
    if (right || near) this.pan(right * far, near * far)
    if (turn || tilt) this.swing(turn * dt * 1.5, tilt * dt * 0.8)
    if (zoom) this.zoom(Math.exp(zoom * dt * 1.5))
  }

  /** The further away, the closer to the middle one has to look: nothing beyond the rim fills the picture. */
  limit() {
    const most = farthest(this.aspect)
    this.goal.far = Math.min(this.goal.far, most)
    const room = (RIM - 5) * (1 - Math.min(this.goal.far / most, 1))
    const x = this.goal.x - WIDE / 2, z = this.goal.z - DEEP / 2, k = Math.min(room / Math.max(Math.hypot(x, z), 1), 1)
    this.goal.x = WIDE / 2 + x * k
    this.goal.z = DEEP / 2 + z * k
  }

  /** Go somewhere, at once or smoothly. */
  go(place, jump = false) {
    Object.assign(this.goal, { lift: 0 }, place)
    const spin = Math.round((this.now.turn - this.goal.turn) / (Math.PI * 2)) * Math.PI * 2
    this.now.turn -= spin
    this.ease = 2.6
    this.turned = false
    this.limit()
    if (jump) Object.assign(this.now, this.goal, { y: this.heightAt(this.goal.x, this.goal.z) })
  }

  /** The ground under a point of the screen, found by walking along the line of sight. */
  pick(px, py) {
    const box = this.canvas.getBoundingClientRect()
    this.ray.setFromCamera(new Vector2(((px - box.left) / box.width) * 2 - 1, 1 - ((py - box.top) / box.height) * 2), this.camera)
    const { origin: o, direction: d } = this.ray.ray
    let step = Math.max(this.now.far / 400, 0.2)
    for (let t = 0; t < 4200; t += step) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t
      if (y < this.heightAt(x, z)) {
        const inside = toRim(x, z) > 0
        return inside ? new Vector3(x, this.heightAt(x, z), z) : null
      }
      step = Math.max(step, (y - 40) * 0.5)
    }
    return null
  }

  step(dt, aspect) {
    if (aspect !== this.aspect) { this.aspect = aspect; this.limit() }
    this.press(dt)
    const k = 1 - Math.exp(-dt * this.ease), n = this.now, g = this.goal
    n.far *= Math.pow(g.far / n.far, k)
    for (const name of ['x', 'z', 'turn', 'tilt', 'lift']) n[name] += (g[name] - n[name]) * k
    n.y += (this.heightAt(n.x, n.z) + (n.far < 60 ? 0.8 : 0) + n.lift - n.y) * (1 - Math.exp(-dt * 8))
    const flat = Math.cos(n.tilt) * n.far, c = this.camera
    c.position.set(n.x + Math.sin(n.turn) * flat, n.y + Math.sin(n.tilt) * n.far, n.z + Math.cos(n.turn) * flat)
    // Never under the ground.
    const x = clamp(c.position.x, 0, WIDE), z = clamp(c.position.z, 0, DEEP)
    c.position.y = Math.max(c.position.y, this.heightAt(x, z) + 0.7)
    c.lookAt(n.x, n.y, n.z)
    c.aspect = aspect
    // A narrow window steps back, so that the width of the field still fits.
    c.fov = FOV
    c.near = clamp(n.far * 0.06, 0.15, 25)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    c.matrixWorldInverse.copy(c.matrixWorld).invert()
  }
}
