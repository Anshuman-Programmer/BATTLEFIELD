// Draws both armies. The simulation says twenty times a second where everybody is; this file moves
// them smoothly in between and lets the graphics card bend their legs, turn turrets and work the guns.
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Quaternion, Sphere, Vector3 } from 'three'
import { STAGE } from './buildings.js'
import { ROLE, STATE, UNIT } from './field.js'
import { crude, detail, MOVING, SHADOWS, WORDS } from './fallen.js'
import { catalogue } from './models.js'
import { quality } from './quality.js'
import { Bodies, fromAxes } from './ragdoll.js'
import { Shades } from './shades.js'
import { FLESH, lot, troopMaterials } from './solids.js'

const vertexShader = /* glsl */ `
  attribute float stuff, shade, bone;
  // Place and heading; aim from heading, pitch, stride phase, how much it strides; low, kick, fallen, lot; slope ahead and aside, burnt, scale.
  attribute vec4 i0, i1, i2, i3;
  // Turn and nod of the head, lift of the left and the right arm; lying flat; vehicles: turn of the front wheels.
  attribute vec4 i4;
  attribute vec2 i5;
  ${FLESH}
  varying vec3 world, nrm, local;
  varying float vStuff, vShade, vLot, vScroll, vBurnt;
  vec2 spin(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  void bend(inout vec3 p, inout vec3 n, vec2 at, float a) { p.xy = spin(p.xy - at, a) + at; n.xy = spin(n.xy, a); }
  void main() {
    vec3 p = position, n = normal;
    local = position; vStuff = stuff; vShade = shade; vLot = i2.w; vBurnt = i3.z; vScroll = i1.z;
    flesh(p, n, bone, i2.w);
    float low = i2.x, kick = i2.y;
    #ifdef LEGGED
      float go = i1.w, size = HIP / 0.92;
      if (bone > 1.5 && bone < 5.5) {
        float right = step(3.5, bone), ph = i1.z + right * 3.14159;
        // The knee gives as the leg swings forward, and both give when it ducks.
        float knee = max(cos(ph), 0.0) * 1.15 * go + low * 1.85 + 0.06;
        float thigh = sin(ph) * SWING * go + knee * 0.32 + low * 0.42;
        if (mod(bone, 2.0) > 0.5) bend(p, n, vec2(0.0, KNEE), -knee);
        bend(p, n, vec2(0.0, HIP), thigh);
      } else {
        if (bone > 10.5) {
          // The head looks about by itself.
          bend(p, n, vec2(0.0, PIVOT.y + 0.1 * size), i4.y + i5.x * 1.1);
          p.xz = spin(p.xz, i4.x); n.xz = spin(n.xz, i4.x);
        }
        if (bone > 6.5 && bone < 8.5) bend(p, n, PIVOT, i4.z);
        if (bone > 8.5 && bone < 10.5) bend(p, n, PIVOT, i4.w);
        if (bone > 5.5 && bone < 10.5) {
          bend(p, n, PIVOT, i1.y + i5.x * 1.42);
          p.x -= kick * 0.07 * size;
        }
        // Lean into the run, crouch forward when ducked, swing with the step.
        float lean = 0.13 * go + 0.38 * low - kick * 0.03;
        bend(p, n, vec2(0.0, HIP), -lean);
        float yaw = i1.x + sin(i1.z) * 0.10 * go;
        p.xz = spin(p.xz, yaw); n.xz = spin(n.xz, yaw);
      }
      p.y += (abs(cos(i1.z)) * 0.045 * go - 0.44 * low * low) * size;
      // Flat on the ground, propped on the elbows.
      if (i5.x > 0.0) {
        bend(p, n, vec2(0.0, 0.10 * size), -1.45 * i5.x);
        p.x -= 0.75 * size * i5.x;
        p.y += 0.06 * i5.x + (p.x * i3.x + p.z * i3.y) * i5.x * (1.0 - i2.z);
      }
      // Shot down: over backwards or forwards, one arm of the clock or the other.
      float fallen = i2.z;
      if (fallen > 0.0) {
        float way = fract(i2.w * 7.0) > 0.45 ? 1.0 : -1.0;
        // Whoever lay flat already stays so.
        bend(p, n, vec2(0.0, 0.12 * size), way * fallen * 1.5 * (1.0 - i5.x));
        p.y += fallen * 0.05 * size * (1.0 - i5.x);
        float twist = (fract(i2.w * 13.0) - 0.5) * 2.2 * fallen;
        p.xz = spin(p.xz, twist); n.xz = spin(n.xz, twist);
        // Lie along the slope, not in the air above it.
        p.y += (p.x * i3.x + p.z * i3.y) * fallen;
      }
    #else
      #ifdef WHEELED
      if (bone > 11.5) {
        // Wheels roll, and the front pair turns into the bend.
        float wx = bone < 12.5 ? WX.x : bone < 13.5 ? WX.y : WX.z, wz = sign(p.z) * WZ;
        bend(p, n, vec2(wx, WR), -i1.z / WR);
        if (bone < 12.5) {
          p.xz = spin(p.xz - vec2(wx, wz), i5.y) + vec2(wx, wz); n.xz = spin(n.xz, i5.y);
        }
      } else
      #endif
      if (bone > 0.5) {
        if (bone > 5.5) {
          p.x -= kick * kick * 0.42;
          bend(p, n, PIVOT, i1.y);
        }
        p.x -= AXIS;
        p.xz = spin(p.xz, i1.x); n.xz = spin(n.xz, i1.x);
        p.x += AXIS;
        // A burnt-out turret sits crooked in its ring.
        p.y += i3.z * (p.x * 0.07 - p.z * 0.05);
      }
      // The hull follows the ground and rocks back when the gun fires.
      p.y += p.x * (i3.x + kick * 0.018) + p.z * i3.y;
      n = normalize(n - vec3(i3.x, 0.0, i3.y) * n.y);
    #endif
    p *= i3.w;
    p.xz = spin(p.xz, i0.w); n.xz = spin(n.xz, i0.w);
    world = p + i0.xyz; nrm = n;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }`

/** Half the length, half the width and the height that throw a shadow. */
const OUTLINE = { [ROLE.ARMOUR]: [3.3, 1.75, 2.1], [ROLE.WALKER]: [0.95, 1.05, 3.5], [ROLE.CANNON]: [1.6, 1.3, 1.4], [ROLE.TRUCK]: [3.2, 1.2, 2.5], [ROLE.JEEP]: [1.9, 0.95, 1.5] }
const ON_FOOT = [0.36, 0.42, 1.75]
const NAMES = ['i0', 'i1', 'i2', 'i3', 'i4', 'i5']
/** How each carries its weapon on the move: low, across the chest, at the trail, ready. */
const CARRY = [-0.38, 0.8, -0.66, -0.12]
/** 0 to 1 and back within `t` from 0 to 1, with a hold in the middle. */
const arch = (t) => (t <= 0 || t >= 1 ? 0 : Math.min(1, Math.sin(t * Math.PI) * 1.6))
const TICK = 0.05
/** Those on foot differ in size, robots more than people; an entry of the catalogue may say otherwise. */
const SIZES = [[0.94, 1.07], [0.92, 1.12]]
/** Seconds after which one who has fallen by the shader below lies still for good. */
const STILL = 1.5
const TURN = Math.PI * 2
const around = (a) => a - Math.round(a / TURN) * TURN
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)

const rigOf = (kind) => ({ hip: +kind.rig.HIP, knee: +kind.rig.KNEE, shoulder: +kind.rig.PIVOT.match(/, ([\d.]+)/)[1], swing: +kind.rig.SWING })
const bend = (p, y, a) => { const s = Math.sin(a), c = Math.cos(a), x = p[0], h = p[1] - y; p[0] = c * x - s * h; p[1] = s * x + c * h + y }
const twist = (p, a) => { const s = Math.sin(a), c = Math.cos(a), x = p[0], z = p[2]; p[0] = c * x - s * z; p[2] = s * x + c * z }

class Pose {
  x = 0; y = 0; z = 0
  /** Turn and nod of the head, lift of both arms, lying flat, turn of the front wheels. */
  look = 0; nod = 0; left = 0; right = 0; flat = 0; steer = 0
  /** How the engine and the ground shake a vehicle. */
  rock = 0; roll = 0
  /** Its own size, seconds it has lain still, and whether src/fallen.js has its body. */
  size = 1; down = 0; body = false
  /** Where a point of the figure is now: the same bends as in the shader above. */
  joint(bone, at) {
    const p = [...at], { hip, knee, shoulder, swing } = this.rig, size = hip / 0.92, { go, low, phase, flat, fallen } = this
    if (bone > 1 && bone < 6) {
      const ph = phase + (bone > 3 ? Math.PI : 0), give = Math.max(Math.cos(ph), 0) * 1.15 * go + low * 1.85 + 0.06
      if (bone % 2) bend(p, knee, -give)
      bend(p, hip, Math.sin(ph) * swing * go + give * 0.32 + low * 0.42)
    } else {
      if (bone === 11) { bend(p, shoulder + 0.1 * size, this.nod + flat * 1.1); twist(p, this.look) }
      if (bone === 7 || bone === 8) bend(p, shoulder, this.left)
      if (bone === 9 || bone === 10) bend(p, shoulder, this.right)
      if (bone > 5 && bone < 11) { bend(p, shoulder, this.pitch + flat * 1.42); p[0] -= this.kick * 0.07 * size }
      bend(p, hip, -(0.13 * go + 0.38 * low - this.kick * 0.03))
      twist(p, this.aim + Math.sin(phase) * 0.1 * go)
    }
    p[1] += (Math.abs(Math.cos(phase)) * 0.045 * go - 0.44 * low * low) * size
    if (flat > 0) { bend(p, 0.1 * size, -1.45 * flat); p[0] -= 0.75 * size * flat; p[1] += 0.06 * flat }
    if (fallen > 0) {
      const part = (k) => { const v = Math.fround(this.lot) * k; return v - Math.floor(v) }
      bend(p, 0.12 * size, (part(7) > 0.45 ? 1 : -1) * fallen * 1.5 * (1 - flat))
      p[1] += fallen * 0.05 * size * (1 - flat)
      twist(p, (part(13) - 0.5) * 2.2 * fallen)
    }
    twist(p, this.heading)
    return [p[0] + this.x, p[1] + this.y, p[2] + this.z]
  }
}

export class Troops {
  constructor(count, heightAt) {
    this.heightAt = heightAt
    this.count = count
    this.kinds = catalogue().map((k) => {
      const { stride, ...defines } = k.rig
      const made = troopMaterials(vertexShader, defines), shapes = stride ? [...k.shapes, crude(k.shapes[k.shapes.length - 1])] : k.shapes
      return { ...k, shapes, stride, size: k.size ?? (stride && k.role !== ROLE.WALKER ? SIZES[k.army] : [1, 1]), joints: stride ? rigOf(k) : null, meshes: shapes.map((shape) => {
        const g = new InstancedBufferGeometry()
        for (const name of ['position', 'normal', 'stuff', 'shade', 'bone']) g.setAttribute(name, shape.getAttribute(name))
        const mesh = new Mesh(g, made.paint)
        mesh.frustumCulled = false
        mesh.visible = false
        mesh.userData.depth = made.depth
        return mesh
      }) }
    })
    /** The styles there are for each army and role. */
    this.styles = new Map()
    this.kinds.forEach((k, i) => { const of = k.army * 10 + k.role; this.styles.set(of, [...(this.styles.get(of) ?? []), i]) })
    /** How many have held each place before: with a new one comes a new look. */
    this.lives = new Uint32Array(count)
    this.kind = new Uint8Array(count)
    this.bodies = new Bodies(this.kinds, heightAt)
    this.meshes = [...this.kinds.flatMap((k) => k.meshes), ...this.bodies.meshes]
    this.shades = new Shades(count + MOVING + SHADOWS)
    this.shades.room = count + MOVING + SHADOWS
    this.meshes.push(this.shades.mesh)
    this.was = this.is = null
    this.at = 0
    /** Smoothed values the simulation has no need of: how much each strides, and the slope under it. */
    this.go = new Float32Array(count)
    this.slope = new Float32Array(count * 2)
    /** When each last fired, and which way it faced a moment ago. */
    this.fired = new Float32Array(count).fill(-99)
    this.faced = new Float32Array(count)
    /** What sets each apart: four numbers from 0 to 1. */
    this.ways = Float32Array.from({ length: count * 4 }, (_, i) => lot(i * 7 + 11))
    this.ball = new Sphere(new Vector3(), 1)
    this.pose = Array.from({ length: count }, () => new Pose())
    /** Who was in the last picture, and how long the others have not been moved. */
    this.seen = new Uint8Array(count).fill(1)
    this.missed = new Float32Array(count)
    this.beat = 0
  }

  /** The newest word from the simulation. */
  take(units, now) {
    // Where one of the dead has been replaced the body stays. (Nothing may have been drawn for a while.)
    if (this.is) for (let i = 0, o = 0; i < this.count; i++, o += UNIT.SIZE) {
      if (this.is[o + UNIT.STATE] !== STATE.DEAD || (units[o + UNIT.STATE] === STATE.DEAD && units[o + UNIT.SINCE] >= this.is[o + UNIT.SINCE])) continue
      const p = this.pose[i]
      if (this.kinds[this.kind[i]].stride && !p.body) { this.place(i, 1, 9, now); if (!p.body) this.lay(i) }
      p.body = false; p.down = 0
      this.go[i] = this.slope[i * 2] = this.slope[i * 2 + 1] = 0
      this.lives[i]++
      // A gun is only manned again.
      if (p.role !== ROLE.CANNON) this.dress(i)
    }
    this.was = this.is ?? units
    this.is = units
    this.at = now
    if (this.sized) return
    // Nobody changes army or trade, so each style needs room only for those of its trade.
    this.sized = true
    const room = new Map()
    this.pose.forEach((p, i) => {
      p.army = units[i * UNIT.SIZE]; p.role = units[i * UNIT.SIZE + UNIT.ROLE]
      this.dress(i)
      const of = p.army * 10 + p.role
      room.set(of, (room.get(of) ?? 0) + 1)
    })
    for (const k of this.kinds) {
      const n = room.get(k.army * 10 + k.role) ?? 1
      for (const m of k.meshes) for (const name of NAMES) m.geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(n * (name === 'i5' ? 2 : 4)), name === 'i5' ? 2 : 4).setUsage(DynamicDrawUsage))
    }
  }

  /** Style, colours and size of whoever has this place now. */
  dress(i) {
    const p = this.pose[i], life = this.lives[i] * 7919, all = this.styles.get(p.army * 10 + p.role)
    this.kind[i] = all[Math.floor(lot(i * 17 + 3 + life) * all.length)]
    const { size: [lo, hi], joints } = this.kinds[this.kind[i]]
    p.size = lo + (hi - lo) * lot(i * 23 + 9 + life)
    p.lot = lot(i * 13 + 5 + life)
    p.rig = joints
  }

  /** The houses as they are now. Whoever lay on a floor or a roof that is gone comes down. */
  town(homes, plan) {
    const fell = homes.filter((b, i) => this.homes && b.stage !== this.homes[i].stage && b.stage >= STAGE.NO_ROOF)
    this.homes = homes; this.plan = plan
    if (fell.length) this.bodies.drop((x, y, z) => fell.some((b) => this.gone(b, x, y, z)))
  }

  /** Is a floor at this height no longer there? */
  gone(b, x, y, z) {
    if (b.stage < STAGE.NO_ROOF) return false
    const c = Math.cos(b.angle), s = Math.sin(b.angle), dx = x - b.x, dz = z - b.z, u = dx * c + dz * s, v = dz * c - dx * s
    if (Math.abs(u) > b.hw + 2.5 || Math.abs(v) > b.hd + 2.5) return false
    // Without its roof a house still has its floors.
    return b.stage === STAGE.COLLAPSED || this.plan.wings.slice(b.firstWing, b.firstWing + b.wings).some((w) => Math.abs(u - w.u) < w.hw + 1 && Math.abs(v - w.v) < w.hd + 1 && y > b.base + w.tall - 1)
  }

  /** What somebody lies on above the ground: the floor behind the window, or the deck of a bridge. */
  floor(i, p) {
    const c = Math.cos(p.heading), s = Math.sin(p.heading), y = this.is[i * UNIT.SIZE + UNIT.Y]
    if (this.housed(i)) return y - this.heightAt(p.x, p.z) > 0.7 && !this.homes.some((b) => this.gone(b, p.x, y, p.z)) ? { x: p.x - 2 * c, y, z: p.z - 2 * s, wide: 2.2 } : null
    const deck = this.deck(p.x, p.z)
    return deck === null ? null : { x: p.x, y: deck, z: p.z, wide: 3.2 }
  }

  /** The height of a bridge here, or null. */
  deck(x, z) {
    for (const [i, b] of this.plan.bridges.entries()) {
      const c = Math.cos(b.angle), s = Math.sin(b.angle), u = (x - b.x) * c + (z - b.z) * s, v = (z - b.z) * c - (x - b.x) * s
      if (Math.abs(u) < b.half && Math.abs(v) < b.side) return i % 2 ? b.deck + 0.75 * Math.cos((u / b.half) * 1.45) - 0.12 : b.deck
    }
    return null
  }

  /** The ground has changed in these boxes of cells. */
  settle(boxes) { this.bodies.fallen.settle(boxes) }

  /** Does this one fire from a window or a roof? */
  housed(i) { return this.is[i * UNIT.SIZE + UNIT.HOUSED] > 0 }

  /** Seconds since somebody last changed what they do. */
  age(i) { return this.is[i * UNIT.SIZE + UNIT.SINCE] }

  /** Where everybody is at this moment, between the last two ticks. */
  step(dt, now, far) {
    if (!this.is) return
    this.bodies.step(dt)
    // Seen from high up they are drawn a little larger, or nobody would find them.
    const grow = clamp((far - 130) / 560, 0, 1) + 0.45 * clamp((far - 700) / 700, 0, 1), k = clamp((now - this.at) / TICK, 0, 1)
    // The fallen are as large as the living, from wherever one looks.
    const { foot, walker } = this.bodies.fallen.grow
    foot.value = 1 + grow * 1.5; walker.value = 1 + grow * 0.75
    const { rest } = quality
    this.beat++
    for (let i = 0; i < this.count; i++) {
      // Whoever is out of sight, or no more than a dot, is not moved for every picture.
      if (!this.seen[i] && (i + this.beat) % rest) { this.missed[i] += dt; continue }
      this.place(i, k, dt + this.missed[i], now)
      this.missed[i] = 0
      const p = this.pose[i]
      p.scale = p.size * (this.kinds[this.kind[i]].stride && p.role !== ROLE.WALKER ? foot : walker).value
    }
  }

  /** Where one of them is, `k` of the way from the last tick but one to the last. */
  place(i, k, dt, now) {
    const { was, is } = this, o = i * UNIT.SIZE, p = this.pose[i], kind = this.kinds[this.kind[i]]
    const state = is[o + UNIT.STATE], role = is[o + UNIT.ROLE], dead = state === STATE.DEAD
    const jumped = Math.hypot(is[o + UNIT.X] - was[o + UNIT.X], is[o + UNIT.Z] - was[o + UNIT.Z]) > 3
    const mix = (f) => (jumped ? is[o + f] : was[o + f] + (is[o + f] - was[o + f]) * k)
    const turn = (f) => (jumped ? is[o + f] : was[o + f] + around(is[o + f] - was[o + f]) * k)
    p.x = mix(UNIT.X); p.y = mix(UNIT.Y); p.z = mix(UNIT.Z)
    p.heading = turn(UNIT.HEADING)
    p.aim = around(turn(UNIT.AIM) - p.heading)
    const walked = jumped || is[o + UNIT.WALKED] < was[o + UNIT.WALKED] ? is[o + UNIT.WALKED] : mix(UNIT.WALKED)
    const speed = Math.max(is[o + UNIT.WALKED] - was[o + UNIT.WALKED], 0) / TICK
    p.kick = is[o + UNIT.KICK] > was[o + UNIT.KICK] ? is[o + UNIT.KICK] : mix(UNIT.KICK)
    p.low = mix(UNIT.LOW)
    // Beyond 1 they lie down.
    p.flat = clamp(p.low - 1, 0, 1)
    p.low = Math.min(p.low, 1) * (1 - p.flat)
    if (is[o + UNIT.KICK] > 0.8) this.fired[i] = now
    p.fallen = 0; p.burnt = 0
    p.dead = dead
    p.pitch = mix(UNIT.PITCH)
    if (kind.stride) {
      const want = state === STATE.JUMP ? 0.8 : clamp(speed / (role === ROLE.WALKER ? 1.4 : 1.7), 0, 1)
      this.go[i] += (want - this.go[i]) * (1 - Math.exp(-dt * 9))
      p.go = dead ? 0 : this.go[i]
      // In a leap the legs stay apart; digging moves the body up and down.
      p.phase = state === STATE.JUMP ? 1.2 : (walked / kind.stride) * Math.PI * 2
      if (state === STATE.DIG) { const w = now * 5 + i; p.low = 0.42 + 0.22 * Math.sin(w); p.pitch = -0.75 + 0.45 * Math.cos(w) }
      // Weapons hang low until there is something to fire at.
      else if (!dead && state !== STATE.JUMP) this.act(i, p, now, speed)
      // They cannot twist further than a waist allows.
      p.aim = clamp(p.aim, -1.5, 1.5)
      if (dead) { const t = clamp((is[o + UNIT.SINCE] - TICK + k * TICK) / (role === ROLE.WALKER ? 1.1 : 0.5), 0, 1); p.fallen = t * t * (3 - 2 * t); p.low *= 1 - p.fallen; p.burnt = p.army ? 0.55 * p.fallen : 0.12 * p.fallen }
    } else { p.go = 0; p.phase = walked; if (!dead) this.idle(i, p, now, dt, speed) }
    if ((!kind.stride && role !== ROLE.CANNON) || p.flat > 0 || (dead && kind.stride)) {
      const long = kind.stride ? 1 : 2.2, wide = kind.stride ? 1 : 1.2, steep = kind.stride ? 0.9 : 0.35
      const c = Math.cos(p.heading), s = Math.sin(p.heading), h = (x, z) => { const y = this.heightAt(x, z); return Math.abs(y - p.y) > 1.1 ? p.y : y }
      const ahead = (h(p.x + c * long, p.z + s * long) - h(p.x - c * long, p.z - s * long)) / (2 * long), aside = (h(p.x - s * wide, p.z + c * wide) - h(p.x + s * wide, p.z - c * wide)) / (2 * wide)
      const e = 1 - Math.exp(-dt * 6)
      this.slope[i * 2] += (clamp(ahead, -steep, steep) - this.slope[i * 2]) * e
      this.slope[i * 2 + 1] += (clamp(aside, -steep * 0.65, steep * 0.65) - this.slope[i * 2 + 1]) * e
    }
    if (!kind.stride && dead) p.burnt = clamp(is[o + UNIT.SINCE] / 1.5, 0, 1)
    if (!dead || !kind.stride || p.body) return
    // The simulation lets the dead sink through a bridge.
    if (!this.housed(i)) p.y = this.deck(p.x, p.z) ?? p.y
    // Those who fall in front of the visitor fall as bodies do. (The first word may tell of old dead.)
    if (is[o + UNIT.SINCE] < 0.25 && role !== ROLE.WALKER) {
      const { fallen, burnt } = p
      p.fallen = 0; p.burnt = 0; p.go = this.go[i]
      p.body = this.bodies.add(p, this.kind[i], [is[o + UNIT.PX], is[o + UNIT.PY], is[o + UNIT.PZ]], this.floor(i, p))
      if (p.body) return
      p.fallen = fallen; p.burnt = burnt; p.go = 0
    }
    // The others are bent by the shader, and lie as it has left them.
    p.down = p.fallen === 1 ? p.down + dt : 0
    if (p.down > STILL) this.lay(i)
  }

  /** Hand over the body of one who has fallen by the shader: every bone turned and placed as it is there. */
  lay(i) {
    const p = this.pose[i], words = new Float32Array(WORDS), rest = this.bodies.rest(this.kind[i]), floor = this.floor(i, p)
    const c = Math.cos(p.heading), s = Math.sin(p.heading), ahead = this.slope[i * 2], aside = this.slope[i * 2 + 1]
    // The house may have come down since.
    if (this.housed(i) && !floor) p.y = this.heightAt(p.x, p.z)
    words.set([p.x, p.y, p.z, p.size, p.lot, p.burnt, c * ahead - s * aside, s * ahead + c * aside])
    for (let bone = 1; bone < WORDS / 8; bone++) {
      const { x, y, z } = rest[bone], at = p.joint(bone, [x, y, z])
      const [X, Y, Z] = [[x + 1, y, z], [x, y + 1, z], [x, y, z + 1]].map((q) => { const a = p.joint(bone, q); return new Vector3(a[0] - at[0], a[1] - at[1], a[2] - at[2]) })
      const q = fromAxes(new Quaternion(), X, Y, Z)
      words.set([q.x, q.y, q.z, q.w, at[0] - p.x, at[1] - p.y, at[2] - p.z, p.phase], bone * 8)
    }
    this.bodies.fallen.lay(words, this.kind[i], 0, [p.x, p.z, p.heading, ...this.outline(p)], floor)
    p.body = true
  }

  /** People, robots and walkers: gait, bearing, and what they do while there is nothing to fire at. */
  act(i, p, now, speed) {
    const w = i * 4, a = this.ways[w], b = this.ways[w + 1], c = this.ways[w + 2], d = this.ways[w + 3]
    const quiet = now - this.fired[i], go = this.go[i], t = now + a * 100
    p.look = p.nod = p.left = p.right = 0
    // Long and short steps, stiff and loose ones.
    p.phase = p.phase * (0.9 + 0.22 * a) + b * 6.283
    p.go = go * (0.82 + 0.34 * b)
    if (p.role === ROLE.WALKER) {
      // It sways over each foot and sweeps the ground with its guns.
      p.low = Math.max(p.low, 0.05 + 0.05 * Math.sin(t * (0.8 + b)) * (1 - go))
      if (quiet > 3) { const k = Math.min(quiet - 3, 1); p.aim += k * (0.35 + 0.3 * c) * Math.sin(t * (0.35 + 0.3 * d)); p.pitch += k * 0.1 * Math.sin(t * 0.7) }
      return
    }
    const robot = p.army === 1
    // Some robots drag a damaged leg.
    if (robot && c > 0.86) { p.phase += 0.7 * Math.sin(p.phase); p.go *= 0.8 }
    if (go > 0.3 && p.flat < 0.1) {
      if (Math.abs(p.pitch) < 0.03) p.pitch = CARRY[(d * 4) | 0] * (robot ? 0.6 : 1)
      // A few run bent double, most upright.
      if (!robot && c < 0.35) p.low = Math.max(p.low, 0.16 + 0.3 * c)
      p.nod = 0.06 * Math.sin(p.phase * 2)
      p.look = 0.4 * Math.sin(t * (0.5 + 0.5 * a)) * b
    }
    if (quiet < 1.4) {
      // After a shot: the hand goes to the bolt, or a fresh magazine goes in.
      if (!robot && p.role === ROLE.RIFLE) p.right = -0.5 * arch((quiet - 0.25) / 0.7)
      else if (quiet > 0.35) p.left = -0.7 * arch((quiet - 0.35) / 1.0) * (c > 0.4 ? 1 : 0)
      return
    }
    if (go > 0.3) return
    // Standing about: breathing, looking round, and every so often something to do.
    p.low += 0.02 * Math.sin(t * (1.3 + 0.5 * b))
    if (robot) {
      // The head turns in steps, like a machine that measures.
      const s = t * (0.45 + 0.4 * b), f = s - Math.floor(s), at = (n) => (lot(n * 31 + i) - 0.5) * 2.4
      const k = clamp(f * 5, 0, 1)
      p.look = at(Math.floor(s) - 1) * (1 - k) + at(Math.floor(s)) * k
    } else { p.look = 0.7 * Math.sin(t * 0.31 + b * 6) * Math.sin(t * 0.17); p.nod = 0.12 * Math.sin(t * 0.43) }
    if (p.role === ROLE.SAPPER) { const s = 0.5 + 0.5 * Math.sin(t * (1.1 + 0.5 * a)); p.low = Math.max(p.low, 0.55 * s); p.pitch = -0.5 * s; return }
    const span = 7 + 9 * c, s = t / span, done = (s - Math.floor(s)) * span / 3.2
    if (done < 1 && p.flat < 0.1) {
      const k = arch(done)
      switch ((lot(Math.floor(s) * 17 + i) * 6) | 0) {
        case 0: p.left = k * 1.5; p.look *= 1 - k; break // points ahead
        case 1: p.right = k * (1.9 + 0.35 * Math.sin(now * 9)); break // waves the others on
        case 2: p.pitch = k * 0.95; p.nod = -0.25 * k; p.left = -0.3 * k; break // looks at the weapon
        case 3: p.low = Math.max(p.low, 0.9 * k); break // goes down on one knee
        case 4: p.right = k * 2.3; p.nod = 0.15 * k; break // hand to the helmet
        default: p.aim += 0.9 * k * (d > 0.5 ? 1 : -1) // turns to a neighbour
      }
    }
  }

  /** Tanks, guns and vehicles: engines shake them, crews look round, front wheels turn. */
  idle(i, p, now, dt, speed) {
    const w = i * 4, a = this.ways[w], b = this.ways[w + 1], c = this.ways[w + 2], t = now + a * 100, quiet = now - this.fired[i]
    const turned = around(p.heading - this.faced[i])
    this.faced[i] = p.heading
    if (p.role === ROLE.CANNON) return
    p.y += 0.006 * Math.sin(now * 55 + i) + 0.02 * Math.min(speed / 5, 1) * Math.sin(p.phase * 1.7 + i)
    if (quiet > 5 && p.role !== ROLE.TRUCK) p.aim += Math.min(quiet - 5, 1) * (0.25 + 0.5 * b) * Math.sin(t * (0.2 + 0.25 * c))
    if (dt > 0) p.steer += (clamp((turned / dt / Math.max(speed, 1)) * 2.6, -0.55, 0.55) - p.steer) * (1 - Math.exp(-dt * 6))
    p.rock = 0.022 * Math.min(speed / 4, 1) * Math.sin(p.phase * 0.9 + a * 6)
    p.roll = 0.018 * Math.min(speed / 4, 1) * Math.sin(p.phase * 0.63 + b * 6)
  }

  /** Everything is thrown by a shell, the dead too. */
  blast(x, y, z, r) { this.bodies.blast(x, y, z, r) }

  /** The shadow of one of them: half length, half width, height, strength. Nobody in an upper room has one on the ground outside, and in a leap it grows faint. */
  outline(p) {
    const up = p.y - this.heightAt(p.x, p.z), lying = Math.max(p.flat, p.fallen)
    let [long, wide, tall] = OUTLINE[p.role] ?? ON_FOOT
    if (!OUTLINE[p.role]) { long += lying * 0.5; tall *= (1 - 0.8 * lying) * (1 - 0.3 * p.low) }
    return [long, wide, tall, clamp(1.6 - up * 0.7, 0, 1)]
  }

  /** Hand the graphics card those this camera sees. `even` forces the coarse shapes, for shadows. */
  arrange(frustum, eye, even = -1) {
    if (!this.is) return
    const counts = this.kinds.map((k) => k.meshes.map(() => 0)), shaded = even < 0, { slope } = this
    if (shaded) this.shades.begin()
    for (let i = 0; i < this.count; i++) {
      const p = this.pose[i], at = this.kind[i], kind = this.kinds[at]
      if (shaded) this.seen[i] = 0
      if (p.body) continue
      this.ball.center.set(p.x, p.y + kind.radius * 0.5, p.z)
      this.ball.radius = kind.radius * p.scale
      if (!frustum.intersectsSphere(this.ball)) continue
      const far = eye ? eye.distanceTo(this.ball.center) : 0
      if (shaded) this.seen[i] = 1
      if (shaded) { const [long, wide, tall, dark] = this.outline(p), s = p.scale; if (dark > 0) this.shades.add(p.x, p.z, p.heading, long * s, wide * s, tall * s, dark) }
      // The crudest have no weapons: they are for shadows, and for graphics cards that need them.
      const level = Math.min(even >= 0 ? even : detail(far, kind.radius), even >= 0 || quality.lean > 1 ? kind.meshes.length - 1 : 2)
      const a = kind.meshes[level].geometry.attributes, n = counts[at][level]++ * 4
      // One by one: lists made anew for each of thousands would keep the garbage collector busy.
      const i0 = a.i0.array, i1 = a.i1.array, i2 = a.i2.array, i3 = a.i3.array, i4 = a.i4.array, i5 = a.i5.array
      i0[n] = p.x; i0[n + 1] = p.y; i0[n + 2] = p.z; i0[n + 3] = p.heading
      i1[n] = p.aim; i1[n + 1] = p.pitch; i1[n + 2] = p.phase; i1[n + 3] = p.go
      i2[n] = p.low; i2[n + 1] = p.kick; i2[n + 2] = p.fallen; i2[n + 3] = p.lot
      i3[n] = slope[i * 2] + p.rock; i3[n + 1] = slope[i * 2 + 1] + p.roll; i3[n + 2] = p.burnt; i3[n + 3] = p.scale
      i4[n] = p.look; i4[n + 1] = p.nod; i4[n + 2] = p.left; i4[n + 3] = p.right
      i5[n / 2] = p.flat; i5[n / 2 + 1] = p.steer
    }
    this.bodies.fallen.arrange(frustum, eye, even, shaded ? this.shades : null, this.bodies.moving)
    if (shaded) this.shades.end()
    this.kinds.forEach((k, at) => k.meshes.forEach((m, level) => {
      const n = counts[at][level]
      m.geometry.instanceCount = n
      m.visible = n > 0
      if (n) for (const name of NAMES) { const v = m.geometry.attributes[name]; v.clearUpdateRanges(); v.addUpdateRange(0, n * v.itemSize); v.needsUpdate = true }
    }))
  }
}
