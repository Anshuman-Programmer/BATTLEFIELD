// Bodies that are thrown: each is twenty points held together by its bones, falling, tumbling and
// coming to rest on the ground as it is there. (Points remember where they were, so speed needs no
// bookkeeping: Verlet's method.) The simulation in Blood says who dies and how hard; this is only how it looks.
// Whoever has come to rest is handed over to src/fallen.js, which keeps and draws them all.
import { Quaternion, Vector3 } from 'three'
import { ROLE } from './field.js'
import { BONES, Fallen, MOVING, WORDS } from './fallen.js'

const STEP = 1 / 60
/** A shell wakes those at rest only while fewer than this move: close to the camera, and where nobody sees it.
    Late in the battle a hundred may lie round every crater, and rows must be left for those who are killed. */
const WOKEN = 160, WOKEN_FAR = 30, SEEN = 220
/** So many steps without moving, and it rests. */
const CALM = 20
/** Points. Left is -z. Each limb begins at a point of its own on the trunk, so that a robot can lose it. */
const SL = 0, SR = 1, HL = 2, HR = 3, NECK = 4, CROWN = 5, ARM_L = 6, ELBOW_L = 7, HAND_L = 8, ARM_R = 9, ELBOW_R = 10, HAND_R = 11, LEG_L = 12, KNEE_L = 13, FOOT_L = 14, LEG_R = 15, KNEE_R = 16, FOOT_R = 17, GRIP = 18, MUZZLE = 19
const POINTS = 20
/** For each bone of src/models.js: the points it runs between, and the bone it hangs from. */
const SEGMENTS = [null, null, [LEG_L, KNEE_L, 1], [KNEE_L, FOOT_L, 2], [LEG_R, KNEE_R, 1], [KNEE_R, FOOT_R, 4], [GRIP, MUZZLE, 0], [ARM_L, ELBOW_L, 1], [ELBOW_L, HAND_L, 7], [ARM_R, ELBOW_R, 1], [ELBOW_R, HAND_R, 9], [NECK, CROWN, 1]]
/** Which bone of the living figure moves each point. */
const MOVED_BY = [1, 1, 1, 1, 1, 1, 6, 6, 6, 6, 6, 6, 2, 3, 3, 4, 5, 5, 6, 6]
/** And which bone of a body holds it. */
const HELD_BY = [1, 1, 1, 1, 11, 11, 7, 8, 8, 9, 10, 10, 2, 3, 3, 4, 5, 5, 6, 6]

/** Where the joints are on a figure that stands upright. */
const JOINTS = {
  human: [[0, 1.42, -0.2], [0, 1.42, 0.2], [0, 0.94, -0.11], [0, 0.94, 0.11], [0, 1.48, 0], [0.02, 1.66, 0], [0, 1.42, -0.21], [0.24, 1.24, -0.17], [0.52, 1.35, 0.05], [0, 1.42, 0.21], [0.12, 1.2, 0.25], [0.24, 1.33, 0.12], [0, 0.94, -0.105], [0, 0.48, -0.105], [0, 0.07, -0.105], [0, 0.94, 0.105], [0, 0.48, 0.105], [0, 0.07, 0.105], [0.05, 1.38, 0.1], [0.95, 1.4, 0.1]],
  robot: [[0, 1.5, -0.24], [0, 1.5, 0.24], [0, 1.02, -0.15], [0, 1.02, 0.15], [0, 1.56, 0], [0, 1.76, 0], [0, 1.5, -0.27], [0.18, 1.27, -0.24], [0.52, 1.34, 0.06], [0, 1.5, 0.27], [0.08, 1.25, 0.29], [0.3, 1.36, 0.12], [0, 1.02, -0.15], [0, 0.54, -0.15], [0, 0.07, -0.15], [0, 1.02, 0.15], [0, 0.54, 0.15], [0, 0.07, 0.15], [0.2, 1.38, 0.1], [1.0, 1.4, 0.1]],
}
const SIZE = [0.12, 0.12, 0.12, 0.12, 0.1, 0.12, 0.06, 0.05, 0.045, 0.06, 0.05, 0.045, 0.09, 0.065, 0.06, 0.09, 0.065, 0.06, 0.03, 0.03]
/** The joints that can come apart. */
const JOINT = { ARM_L: 1, ARM_R: 2, LEG_L: 4, LEG_R: 8, HEAD: 16 }

function rigOf(name) {
  const at = JOINTS[name], links = []
  const far = (a, b) => Math.hypot(...at[a].map((v, i) => v - at[b][i]))
  // Kind 0 holds a distance, 1 keeps at least, 2 at most. `part` is the joint that must still be whole.
  const hold = (a, b, part = 0) => links.push([a, b, far(a, b), 0, part])
  const apart = (a, b, k, part = 0) => links.push([a, b, k, 1, part])
  for (const [a, b] of [[SL, SR], [HL, HR], [SL, HL], [SR, HR], [SL, HR], [SR, HL]]) hold(a, b)
  for (const p of [SL, SR, HL, HR]) hold(NECK, p, JOINT.HEAD)
  hold(NECK, CROWN)
  for (const p of [HL, HR]) apart(CROWN, p, far(CROWN, p) * 0.86, JOINT.HEAD)
  for (const [trunk, root, mid, end, part, hip] of [[SL, ARM_L, ELBOW_L, HAND_L, JOINT.ARM_L, 0], [SR, ARM_R, ELBOW_R, HAND_R, JOINT.ARM_R, 0], [HL, LEG_L, KNEE_L, FOOT_L, JOINT.LEG_L, 1], [HR, LEG_R, KNEE_R, FOOT_R, JOINT.LEG_R, 1]]) {
    links.push([trunk, root, far(trunk, root), 0, part])
    hold(root, mid); hold(mid, end)
    // Elbows and knees do not fold flat.
    apart(root, end, (far(root, mid) + far(mid, end)) * (hip ? 0.5 : 0.42))
    if (hip) { apart(mid, SL, 0.42, part); apart(mid, SR, 0.42, part) }
    else { apart(mid, HL, 0.24, part); apart(mid, HR, 0.24, part); apart(end, NECK, 0.2, part) }
  }
  apart(KNEE_L, KNEE_R, 0.15); apart(FOOT_L, FOOT_R, 0.14); apart(HAND_L, HAND_R, 0.1)
  links.push([KNEE_L, KNEE_R, 0.72, 2, JOINT.LEG_L | JOINT.LEG_R])
  hold(GRIP, MUZZLE)
  const rest = SEGMENTS.map((s, bone) => (bone === 1 ? new Vector3(0, at[HL][1], 0) : s ? new Vector3(...at[s[0]]) : new Vector3()))
  const along = SEGMENTS.map((s) => (s ? new Vector3(...at[s[1]]).sub(new Vector3(...at[s[0]])).normalize() : null))
  return { at, links: Float64Array.from(links.flat()), rest, along }
}
const RIGS = { human: rigOf('human'), robot: rigOf('robot') }

const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), D = new Vector3(), P = new Vector3(), Q = new Quaternion(), ARC = new Quaternion()
const quats = Array.from({ length: BONES }, () => new Quaternion())
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)
const NOWHERE = Array.from({ length: BONES }, () => new Vector3())
const any = (lo, hi) => lo + (hi - lo) * Math.random()

export class Bodies {
  /** `kinds` are those of src/troops.js; all with legs leave a body, but only people and small robots have joints. */
  constructor(kinds, heightAt) {
    this.heightAt = heightAt
    this.rigs = kinds.map((k) => (k.stride && k.role !== ROLE.WALKER ? RIGS[k.army ? 'robot' : 'human'] : null))
    this.fallen = new Fallen(kinds.map((k, i) => (k.stride ? { ...k, rest: this.rest(i) } : null)), heightAt)
    this.meshes = this.fallen.meshes
    this.rows = Array.from({ length: MOVING }, (_, i) => MOVING - 1 - i)
    this.moving = new Set()
    this.over = 0
  }

  /** Where each bone of a kind begins. */
  rest(kind) { return this.rigs[kind]?.rest ?? NOWHERE }

  /** Somebody has been killed in `pose` and is thrown at `push` metres a second. `floor`: what is under the feet if not the ground, a square { x, y, z, wide }. False when too many fly already. */
  add(pose, kind, push, floor) {
    const rig = this.rigs[kind]
    if (!rig || !this.rows.length) return false
    const b = this.body(kind, rig, pose.army ? 0.3 : 0.12, pose)
    const strength = Math.hypot(push[0], push[1], push[2])
    // Somebody in an upper room lies on its floor, unless thrown out of the window. It ends at the wall: whoever goes over the sill falls to the ground.
    b.floor = floor
    if (b.floor) push = [push[0] * 0.5, push[1] * 0.4, push[2] * 0.5]
    // Robots come apart when they are hit hard. People stay whole.
    if (pose.army === 1 && strength > 6) for (const joint of Object.values(JOINT)) if (Math.random() < (strength - 4) * 0.055) b.lost |= joint
    // They turn over about the axis across the throw, and a little about any other.
    const flat = Math.hypot(push[0], push[2]) || 1, spin = any(0.35, 1.1) * Math.min(strength, 12) * 0.62 * (Math.random() < 0.8 ? 1 : -1)
    const wx = (push[2] / flat) * spin + any(-1, 1) * strength * 0.16, wy = any(-1, 1) * strength * 0.28, wz = (-push[0] / flat) * spin + any(-1, 1) * strength * 0.16
    const loose = 0.5 + strength * 0.16
    for (let p = 0; p < POINTS; p++) {
      const [x, y, z] = pose.joint(MOVED_BY[p], rig.at[p])
      const rx = x - pose.x, ry = y - pose.y - 1, rz = z - pose.z, o = p * 3
      const v = [push[0] + wy * rz - wz * ry + any(-loose, loose), push[1] + wz * rx - wx * rz + any(-loose, loose), push[2] + wx * ry - wy * rx + any(-loose, loose)]
      b.now[o] = x; b.now[o + 1] = y; b.now[o + 2] = z
      for (let a = 0; a < 3; a++) b.was[o + a] = b.now[o + a] - v[a] * STEP
    }
    // The weapon flies its own way.
    for (const p of [GRIP, MUZZLE]) { b.was[p * 3] -= any(-2, 2) * STEP; b.was[p * 3 + 1] -= any(0.5, 2.5) * STEP; b.was[p * 3 + 2] -= any(-2, 2) * STEP }
    if (b.lost & JOINT.HEAD) b.was[CROWN * 3 + 1] -= any(2, 6) * STEP
    b.facing.setFromAxisAngle(Y.set(0, 1, 0), -pose.heading)
    this.write(b)
    return true
  }

  body(kind, rig, burnt, { lot, size, phase }) {
    const b = { id: this.rows.pop(), kind, rig, now: new Float64Array(POINTS * 3), was: new Float64Array(POINTS * 3), age: 0, calm: 0, lost: 0, lot, size, phase, burnt, floor: null, facing: new Quaternion(), middle: new Vector3() }
    this.fallen.kind[b.id] = kind
    this.moving.add(b)
    return b
  }

  /** One who rests is to move again: its points from its bones. Nothing when too many fly already. */
  wake(id) {
    const f = this.fallen, kind = f.kind[id], rig = this.rigs[kind]
    if (!rig || !this.rows.length) return null
    const w = f.data.subarray(id * WORDS, id * WORDS + WORDS)
    const b = this.body(kind, rig, w[5], { lot: w[4], size: w[3], phase: w[15] })
    for (let p = 0; p < POINTS; p++) {
      const o = HELD_BY[p] * 8
      P.set(...rig.at[p]).sub(rig.rest[HELD_BY[p]]).applyQuaternion(Q.fromArray(w, o))
      const x = P.x + w[o + 4], z = P.z + w[o + 6]
      b.now.set([w[0] + x, w[1] + P.y + w[o + 5] + x * w[6] + z * w[7], w[2] + z], p * 3)
    }
    b.was.set(b.now)
    // The weapon turns with this.
    b.facing.fromArray(w, 48)
    b.lost = f.lost[id]
    b.floor = f.floors.get(id) ?? null
    b.age = 0.2
    f.remove(id)
    this.write(b)
    return b
  }

  /** A shell throws those who already lie there as well. */
  blast(x, y, z, r) {
    const wide = r * 2.6 + 1
    // Those who were thrown a moment ago were thrown by this very shell.
    for (const b of this.moving) if (b.age >= 0.15) this.fling(b, x, z, r, wide)
    const { eye, data } = this.fallen, most = Math.hypot(eye.x - x, eye.y - y, eye.z - z) < SEEN ? WOKEN : WOKEN_FAR
    // The closest first. The others go down with the ground.
    const far = (id) => Math.hypot(data[id * WORDS] - x, data[id * WORDS + 2] - z)
    for (const id of this.fallen.near(x, z, wide).sort((a, b) => far(a) - far(b))) {
      if (this.moving.size >= most) break
      const b = this.wake(id)
      if (b) this.fling(b, x, z, r, wide)
    }
  }

  fling(b, x, z, r, wide) {
    const d = Math.hypot(b.middle.x - x, b.middle.z - z)
    if (d > wide) return
    const near = 1 - d / wide, v = Math.min((2 + r * 3) * (0.3 + near), 13)
    for (let p = 0; p < POINTS; p++) {
      const o = p * 3, dx = b.now[o] - x, dz = b.now[o + 2] - z, l = Math.hypot(dx, dz) + 0.4
      b.was[o] = b.now[o] - ((dx / l) * v * 0.7 + any(-2, 2)) * STEP
      b.was[o + 1] = b.now[o + 1] - (v * any(0.5, 1)) * STEP
      b.was[o + 2] = b.now[o + 2] - ((dz / l) * v * 0.7 + any(-2, 2)) * STEP
    }
    b.age = 0.2; b.calm = 0
  }

  /** Floors are gone where `gone` says so: whoever lay on one falls. */
  drop(gone) {
    for (const b of this.moving) if (b.floor && gone(b.middle.x, b.floor.y, b.middle.z)) { b.floor = null; b.calm = 0 }
    for (const [id, floor] of [...this.fallen.floors]) {
      const o = id * WORDS
      if (!gone(this.fallen.data[o], floor.y, this.fallen.data[o + 2])) continue
      const b = this.wake(id)
      if (b) b.floor = null
      else this.fallen.drop(id)
    }
  }

  step(dt) {
    this.over = Math.min(this.over + dt, STEP * 4)
    let steps = 0
    while (this.over >= STEP) {
      this.over -= STEP
      steps++
      for (const b of this.moving) if (b.calm < CALM) this.move(b)
    }
    if (steps) for (const b of this.moving) {
      this.write(b)
      if (b.calm < CALM && b.age < 12) continue
      // It has come to rest: over to the others, exactly as it is.
      const f = this.fallen, { id } = b, o = id * WORDS
      f.lay(f.data.subarray(o, o + WORDS), b.kind, b.lost, f.shade.subarray(id * 7, id * 7 + 7), this.floored(b) ? b.floor : null)
      this.moving.delete(b)
      this.rows.push(id)
    }
  }

  /** Is there a floor under it, above the ground? */
  floored({ floor: f, middle: m }) { return f && Math.abs(m.x - f.x) < f.wide && Math.abs(m.z - f.z) < f.wide && m.y > f.y - 0.3 }

  move(b) {
    const { now, was, rig: { links } } = b
    b.age += STEP
    let most = 0
    for (let p = 0; p < POINTS; p++) {
      const o = p * 3
      for (let a = 0; a < 3; a++) {
        const v = (now[o + a] - was[o + a]) * 0.996
        was[o + a] = now[o + a]
        now[o + a] += v - (a === 1 ? 9.8 * STEP * STEP : 0)
      }
    }
    for (let round = 0; round < 7; round++) {
      for (let l = 0; l < links.length; l += 5) {
        const long = links[l + 2], kind = links[l + 3]
        if (links[l + 4] & b.lost) continue
        const i = links[l] * 3, j = links[l + 1] * 3
        const dx = now[j] - now[i], dy = now[j + 1] - now[i + 1], dz = now[j + 2] - now[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9
        if (kind === 1 ? d >= long : kind === 2 ? d <= long : false) continue
        const k = ((d - long) / d) * 0.5
        now[i] += dx * k; now[i + 1] += dy * k; now[i + 2] += dz * k
        now[j] -= dx * k; now[j + 1] -= dy * k; now[j + 2] -= dz * k
      }
      if (round % 3 === 0) { this.knee(b, LEG_L, KNEE_L, FOOT_L, JOINT.LEG_L); this.knee(b, LEG_R, KNEE_R, FOOT_R, JOINT.LEG_R) }
    }
    // The ground: nothing sinks in, and wet mud holds what touches it.
    for (let p = 0; p < POINTS; p++) {
      const o = p * 3, f = b.floor
      const on = f && Math.abs(now[o] - f.x) < f.wide && Math.abs(now[o + 2] - f.z) < f.wide
      const y = (on ? f.y : this.heightAt(now[o], now[o + 2])) + SIZE[p] * 0.85
      if (now[o + 1] < y) {
        now[o + 1] = y
        was[o + 1] = y + Math.min(was[o + 1] - y, 0) * 0.1
        was[o] = now[o] - (now[o] - was[o]) * 0.6
        was[o + 2] = now[o + 2] - (now[o + 2] - was[o + 2]) * 0.6
      }
      most = Math.max(most, Math.abs(now[o] - was[o]) + Math.abs(now[o + 1] - was[o + 1]) + Math.abs(now[o + 2] - was[o + 2]))
    }
    b.calm = most < 0.004 ? b.calm + 1 : 0
  }

  /** A knee bends one way only. */
  knee(b, hip, knee, foot, part) {
    if (b.lost & part) return
    const n = b.now, at = (p, a) => n[p * 3 + a]
    // Forward is across the shoulders and up the spine.
    Y.set(at(SL, 0) + at(SR, 0) - at(HL, 0) - at(HR, 0), at(SL, 1) + at(SR, 1) - at(HL, 1) - at(HR, 1), at(SL, 2) + at(SR, 2) - at(HL, 2) - at(HR, 2))
    Z.set(at(HR, 0) - at(HL, 0), at(HR, 1) - at(HL, 1), at(HR, 2) - at(HL, 2))
    X.crossVectors(Y, Z).normalize()
    // With the thigh raised, "in front of the knee" turns with it.
    D.set(at(knee, 0) - (at(hip, 0) + at(foot, 0)) / 2, at(knee, 1) - (at(hip, 1) + at(foot, 1)) / 2, at(knee, 2) - (at(hip, 2) + at(foot, 2)) / 2)
    const wrong = -D.dot(X)
    if (wrong <= 0) return
    for (const [p, k] of [[knee, 0.5], [hip, -0.25], [foot, -0.25]]) { n[p * 3] += X.x * wrong * k; n[p * 3 + 1] += X.y * wrong * k; n[p * 3 + 2] += X.z * wrong * k }
  }

  /** Turn the points into the turn and place of every bone, for the graphics card. */
  write(b) {
    const n = b.now, get = (v, p) => v.set(n[p * 3], n[p * 3 + 1], n[p * 3 + 2]), { rig } = b, f = this.fallen, out = f.data, at = b.id * WORDS
    const m = b.middle.set((n[SL * 3] + n[SR * 3] + n[HL * 3] + n[HR * 3]) / 4, (n[1] + n[4] + n[7] + n[10]) / 4, (n[2] + n[5] + n[8] + n[11]) / 4)
    // It stands or lies on this: what is drawn larger or smaller stays on the ground.
    const under = this.floored(b) ? b.floor.y : this.heightAt(m.x, m.z), foot = m.y - clamp(m.y - under, 0, 1.3)
    const put = (bone, x, y, z) => {
      const o = at + bone * 8, q = quats[bone]
      out[o] = q.x; out[o + 1] = q.y; out[o + 2] = q.z; out[o + 3] = q.w
      out[o + 4] = x - m.x; out[o + 5] = y - foot; out[o + 6] = z - m.z; out[o + 7] = b.phase
    }
    quats[0].copy(b.facing)
    // The trunk, from hips and shoulders.
    Y.set(n[0] + n[3] - n[6] - n[9], n[1] + n[4] - n[7] - n[10], n[2] + n[5] - n[8] - n[11]).normalize()
    Z.set(n[3] - n[0] + n[9] - n[6], n[4] - n[1] + n[10] - n[7], n[5] - n[2] + n[11] - n[8])
    X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y)
    fromAxes(quats[1], X, Y, Z)
    put(1, (n[6] + n[9]) / 2, (n[7] + n[10]) / 2, (n[8] + n[11]) / 2)
    for (let bone = 2; bone < BONES; bone++) {
      const [from, to, parent] = SEGMENTS[bone], q = quats[parent]
      get(D, to).sub(get(X, from)).normalize()
      ARC.setFromUnitVectors(Y.copy(rig.along[bone]).applyQuaternion(q), D)
      Q.multiplyQuaternions(ARC, q)
      quats[bone].copy(Q)
      put(bone, X.x, X.y, X.z)
    }
    out.set([m.x, foot, m.z, b.size, b.lot, b.burnt, 0, 0], at)
    f.lost[b.id] = b.lost
    // The shadow is stretched the way the body lies.
    const dx = n[NECK * 3] - n[FOOT_L * 3], dz = n[NECK * 3 + 2] - n[FOOT_L * 3 + 2]
    f.shade.set([m.x, m.z, Math.atan2(dz, dx), 0.4 + 0.42 * Math.hypot(dx, dz), 0.42, 0.3, clamp(1.5 - (m.y - this.heightAt(m.x, m.z)) * 0.6, 0, 1)], b.id * 7)
    f.mark(b.id)
  }
}

/** The turn that takes the axes to these three, which are square to one another. */
export function fromAxes(q, x, y, z) {
  const t = x.x + y.y + z.z
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); return q.set((y.z - z.y) * s, (z.x - x.z) * s, (x.y - y.x) * s, 0.25 / s) }
  if (x.x > y.y && x.x > z.z) { const s = 2 * Math.sqrt(1 + x.x - y.y - z.z); return q.set(0.25 * s, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s) }
  if (y.y > z.z) { const s = 2 * Math.sqrt(1 + y.y - x.x - z.z); return q.set((y.x + x.y) / s, 0.25 * s, (z.y + y.z) / s, (z.x - x.z) / s) }
  const s = 2 * Math.sqrt(1 + z.z - x.x - y.y)
  return q.set((z.x + x.z) / s, (z.y + y.z) / s, 0.25 * s, (x.y - y.x) / s)
}
