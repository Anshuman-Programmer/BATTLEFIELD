// The camera: looks at a point on the ground from a distance, a turn and a height.
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three'
import { DEEP, RIM, toRim, WIDE } from './field.js'

const FOV = 27
const NEAREST = 5
/** How far from the target one may go before the picture shows more than the field, for this shape of window. */
const farthest = (aspect) => (RIM - 12) / (Math.tan((FOV * Math.PI) / 360) * Math.hypot(1, aspect) * 1.19)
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
    let held = null
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId)
      held = { x: e.clientX, y: e.clientY, button: e.button, moved: 0 }
      this.ease = 14
    })
    canvas.addEventListener('pointermove', (e) => {
      if (!held) return
      const dx = e.clientX - held.x, dy = e.clientY - held.y
      held.moved += Math.abs(dx) + Math.abs(dy)
      held.x = e.clientX; held.y = e.clientY
      if (held.button === 0) {
        const scale = (this.now.far * 2 * Math.tan((FOV * Math.PI) / 360)) / canvas.clientHeight
        const s = Math.sin(this.goal.turn), c = Math.cos(this.goal.turn), up = dy / Math.max(Math.sin(this.goal.tilt), 0.3)
        this.goal.x -= (dx * c + up * s) * scale
        this.goal.z -= (-dx * s + up * c) * scale
      } else {
        this.goal.turn -= dx * 0.005
        this.goal.tilt = clamp(this.goal.tilt + dy * 0.004, 0.05, 1.5)
      }
      this.limit()
    })
    canvas.addEventListener('pointerup', (e) => {
      if (held && held.moved < 5 && held.button === 0) this.onclick?.(e.clientX, e.clientY)
      held = null
    })
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault()
      this.ease = 9
      const before = this.goal.far
      this.goal.far = clamp(before * Math.exp(clamp(e.deltaY, -240, 240) * 0.0016), NEAREST, farthest(this.aspect))
      // Zoom towards the place under the pointer.
      const at = this.pick(e.clientX, e.clientY)
      if (at && this.goal.far < before) {
        const k = 1 - this.goal.far / before
        this.goal.x += (at.x - this.goal.x) * k
        this.goal.z += (at.z - this.goal.z) * k
      }
      this.limit()
    }, { passive: false })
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
