// What a shell throws up: mud and dirt that fall back, smoke that drifts off, clods and splinters.
import { BufferAttribute, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from 'three'
import { COMMON, LIGHT, shared } from './look.js'
import { COPIES, Builder, STUFF } from './solids.js'

const PUFFS = 32768
const LUMPS = 1600
const DUST = 0, JET = 1, SMOKE = 2, WHITE = 2.3, FLASH = 3, SPLASH = 4, FIRE = 5
/**
 * No two shells go off alike. `often` is the chance of each way on soft ground; the rest is measured against a plain one:
 * how much fire, how many spikes of earth, how high and how flat they fly, the skirt of dust, the smoke and how it climbs.
 */
const WAYS = {
  plain: { often: 27, fire: 1, spikes: 1, high: 1, flat: 0.25, skirt: 1, smoke: 1, climb: 1, bits: 1 },
  // It dug itself in before it went off: a tall, narrow column of earth and hardly any fire.
  fountain: { often: 22, fire: 0.2, spikes: 1.35, high: 1.6, flat: 0, skirt: 0.45, smoke: 0.4, climb: 0.7, bits: 1.4 },
  // It went off as it touched the ground: a low, wide fan.
  fan: { often: 20, fire: 1.3, spikes: 1.15, high: 0.62, flat: 0.9, skirt: 1.6, smoke: 0.75, climb: 0.5, bits: 1.2 },
  black: { often: 15, fire: 0.7, spikes: 0.5, high: 0.8, flat: 0.3, skirt: 0.8, smoke: 1.9, climb: 1.4, bits: 0.6 },
  fire: { often: 7, fire: 3.4, spikes: 0.45, high: 0.8, flat: 0.4, skirt: 0.7, smoke: 1.5, climb: 1.15, bits: 0.6, trails: 8, big: true },
  white: { often: 4, fire: 0.4, spikes: 0.3, high: 0.7, flat: 0.3, skirt: 0.5, smoke: 1.1, climb: 0.8, bits: 0.3, trails: 13, big: true },
  double: { often: 5, fire: 1, spikes: 0.8, high: 0.9, flat: 0.3, skirt: 0.9, smoke: 0.8, climb: 0.9, bits: 0.8, big: true },
  // These depend on what it falls on.
  water: { often: 0, fire: 0.12, spikes: 1.5, high: 1.5, flat: 0.06, skirt: 0.9, smoke: 0.12, climb: 0.5, bits: 0.12 },
  road: { often: 0, fire: 1.4, spikes: 0.45, high: 0.75, flat: 0.8, skirt: 1.8, smoke: 0.7, climb: 0.7, bits: 1.7 },
}

export class Blasts {
  /** `groundAt` tells how deep the water is at a place, and how much of it is road. */
  constructor(heightAt, groundAt) {
    this.heightAt = heightAt
    this.groundAt = groundAt
    /** Earth of one hole has one colour: where in the range from wet loam to pale clay, and how far it varies. */
    this.tone = 0; this.vary = 1
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    // Start: place and birth. Go: speed and life. Look: size, growth, kind, lot.
    for (const name of ['start', 'go', 'looks']) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(PUFFS * 4).fill(name === 'start' ? -1e6 : 0), 4).setUsage(DynamicDrawUsage))
    this.puffs = new Mesh(g, new ShaderMaterial({
      uniforms: shared,
      vertexShader: /* glsl */ `
        ${COMMON}
        attribute vec4 start, go, looks;
        varying vec2 at, sunward;
        varying float age, kind, lotOf, low, drawn;
        varying vec3 world;
        void main() {
          float t = time - start.w;
          age = t / go.w; kind = looks.z; lotOf = looks.w; at = position.xy; drawn = 1.0;
          if (t < 0.0 || age >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 p = start.xyz, right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float size = looks.x, turn = lotOf * 6.28;
          bool flies = kind > 0.5 && kind < 1.5 || kind > 3.5 && kind < 4.5;
          if (flies) {
            // Thrown earth and water: up, over, and down again, drawn out along the way it goes.
            float drag = (1.0 - exp(-t * 0.55)) / 0.55;
            p += go.xyz * drag + vec3(0.0, -4.9 * t * t, 0.0);
            vec3 v = go.xyz * exp(-t * 0.55) + vec3(0.0, -9.8 * t, 0.0);
            size += looks.y * (1.0 - exp(-t * 1.6));
            vec2 s = vec2(dot(v, right), dot(v, up));
            drawn = 1.0 + min(length(s) * 0.16, 2.6);
            turn = atan(s.y, s.x + 1e-4) - 1.5708;
          } else {
            // Air stops it within a second; then heat lifts it and the wind takes it along.
            float quick = kind < 0.5 ? 2.2 : kind > 4.5 ? 5.0 : 2.8, slow = (1.0 - exp(-t * quick)) / quick;
            p += go.xyz * slow + vec3(1.1, 0.5, -0.4) * t * step(1.5, kind) * step(kind, 2.5) * smoothstep(0.0, 3.0, t) + vec3(0.5, 0.05, -0.2) * t * step(kind, 0.5);
            size += looks.y * (kind > 4.5 ? 1.0 - exp(-t * 9.0) : 1.0 - exp(-t * 1.3) + 0.09 * t);
            turn += t * (lotOf - 0.5) * 0.5;
          }
          mat2 m = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
          vec2 q = m * (position.xy * vec2(1.0, drawn));
          // Where the sun is, as the puff sees it.
          sunward = transpose(m) * vec2(dot(SUN, right), dot(SUN, up));
          world = p + (right * q.x + up * q.y) * size;
          low = flies || kind < 0.5 ? (world.y - start.y) / max(size, 0.05) : kind < 3.5 && kind > 2.5 ? (world.y - start.y) / max(size, 0.05) + 0.5 : 1.0;
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${COMMON}
        ${LIGHT}
        varying vec2 at, sunward;
        varying float age, kind, lotOf, low, drawn;
        varying vec3 world;
        // How thick it is here: big billows with smaller ones on them, that roll slowly.
        float thick(vec2 q, bool flies) {
          vec2 o = vec2(lotOf * 3.7, lotOf * 9.1), s = q * vec2(1.0, flies ? drawn * 0.35 : 1.0);
          vec2 w = (texture2D(detail, s * 0.05 + o.yx + age * 0.03).ar - 0.5) * 0.12;
          float a = texture2D(detail, s * 0.105 + o + w).a, b = texture2D(detail, s * 0.29 + o.yx - w * 1.4).a, c = texture2D(detail, s * 0.5 + o).r;
          return 1.0 - dot(q, q) + (a - 0.5) * 1.7 + (b - 0.5) * 0.95 + (c - 0.5) * (flies ? 0.9 : 0.35);
        }
        void main() {
          float r = length(at);
          if (r > 1.0) discard;
          if (kind > 2.5 && kind < 3.5) {
            float f = (1.0 - age) * smoothstep(1.0, 0.0, r) * smoothstep(-0.35, 0.45, low);
            gl_FragColor = vec4(vec3(2.6, 2.1, 1.4) * f * f * 1.4, 0.0);
            return;
          }
          bool flies = kind > 0.5 && kind < 1.5 || kind > 3.5 && kind < 4.5, splash = kind > 3.5 && kind < 4.5;
          float body = thick(at, flies), rim = smoothstep(1.0, 0.55, r);
          if (kind > 4.5) {
            // Burning gas: white at the heart, then yellow, dull red in the folds, and soot.
            float hot = clamp(body * 1.15 - 0.15 - age * 1.25, 0.0, 1.0), a = smoothstep(0.02, 0.42, body - 0.25 * age) * rim * (1.0 - smoothstep(0.55, 1.0, age));
            vec3 fire = mix(vec3(0.045, 0.035, 0.03), vec3(0.75, 0.16, 0.03), smoothstep(0.02, 0.3, hot));
            fire = mix(fire, vec3(2.9, 1.35, 0.4), smoothstep(0.25, 0.6, hot));
            fire = mix(fire, vec3(4.2, 3.4, 2.2), smoothstep(0.6, 0.95, hot));
            gl_FragColor = vec4(fire * a, a * 0.85);
            return;
          }
          // It thins from the edges and from the holes in it, not all at once.
          float worn = flies ? 0.3 + 0.75 * age : 0.12 + 0.85 * age;
          float a = smoothstep(worn, worn + (flies ? 0.4 : 0.75), body) * rim * smoothstep(-0.35, 0.45, low) * (1.0 - smoothstep(flies ? 0.6 : 0.3, 1.0, age));
          a *= smoothstep(0.0, flies ? 0.01 : 0.05, age) * (flies ? 0.97 : kind < 0.5 ? 0.6 : 0.78);
          if (splash) a *= 0.6;
          if (a < 0.004) discard;
          // The side towards the sun is bright, the folds behind it lie in shade.
          float shade = clamp(0.5 + (body - thick(at + sunward * 0.22, flies)) * 1.1 + dot(at, sunward) * 0.28, 0.0, 1.0);
          vec3 dirt = mix(c_wetMud * 0.55, c_mud * 0.85, lotOf);
          // Smoke of a shell is nearly black at first; it pales as it mixes with air.
          vec3 soot = mix(vec3(0.035, 0.032, 0.03), mix(vec3(0.15, 0.135, 0.12), vec3(0.25, 0.24, 0.225), lotOf), smoothstep(0.0, 0.55, age));
          // Burning phosphorus makes thick white smoke.
          if (kind > 2.15 && kind < 2.5) soot = mix(vec3(0.62, 0.61, 0.58), vec3(0.40, 0.40, 0.39), smoothstep(0.1, 0.8, age)) * (0.85 + 0.2 * lotOf);
          vec3 paint = splash ? vec3(0.25, 0.235, 0.21) : flies ? dirt : kind < 0.5 ? mix(c_mud, c_stone, 0.18 + 0.3 * lotOf) * 0.9 : soot;
          vec3 ambient = vec3(0.50, 0.51, 0.52), sun = SUN_LIGHT * 0.62 * sunGap(world.xz);
          vec3 lit = ambient * (0.62 + 0.38 * shade) + sun * shade * shade;
          gl_FragColor = vec4(paint * lit * a, a);
        }`,
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }))
    this.puffs.frustumCulled = false
    this.puffs.renderOrder = 10
    this.puff = 0

    const b = new Builder()
    b.lump([0, 0, 0], [0.5, 0.36, 0.42], 4, 6, 0.6, STUFF.EARTH, 77)
    const shape = b.geometry(), lumps = new InstancedBufferGeometry()
    for (const name of ['position', 'normal', 'stuff', 'shade']) lumps.setAttribute(name, shape.getAttribute(name))
    for (const name of ['i0', 'i1']) lumps.setAttribute(name, new InstancedBufferAttribute(new Float32Array(LUMPS * 4), 4).setUsage(DynamicDrawUsage))
    lumps.instanceCount = 0
    this.lumps = new Mesh(lumps, COPIES.paint)
    this.lumps.frustumCulled = false
    this.flying = []
  }

  add(x, y, z, vx, vy, vz, life, size, growth, kind, now) {
    const a = this.puffs.geometry.attributes, i = this.puff++ % PUFFS
    a.start.setXYZW(i, x, y, z, now)
    a.go.setXYZW(i, vx, vy, vz, life)
    a.looks.setXYZW(i, size, growth, kind, this.tone + this.vary * Math.random())
    for (const name of ['start', 'go', 'looks']) a[name].needsUpdate = true
  }

  /** Which way a shell goes off here. */
  wayOf(x, z, size) {
    const { deep, road } = this.groundAt(x, z)
    if (deep > 0.35) return 'water'
    if (road > 0.6 && Math.random() < 0.75) return 'road'
    const names = Object.keys(WAYS).filter((n) => size > 2.3 || !WAYS[n].big)
    let left = Math.random() * names.reduce((n, k) => n + WAYS[k].often, 0)
    return names.find((n) => (left -= WAYS[n].often) < 0) ?? 'plain'
  }

  /** Something that burns or smokes as it flies off in an arc, and leaves a trail behind it. */
  trail(x, y, z, vx, vy, vz, size, white, now) {
    const any = (lo, hi) => lo + (hi - lo) * Math.random(), n = 26, ground = this.heightAt(x, z) - 0.5
    for (let i = 1; i <= n; i++) {
      const t = i * 0.055, drag = (1 - Math.exp(-t * 0.5)) / 0.5, h = y + vy * drag - 4.9 * t * t
      if (h < ground) return
      const px = x + vx * drag, pz = z + vz * drag, fade = 1 - 0.55 * (i / n)
      if (!white || i % 5 === 0) this.add(px, h, pz, 0, any(-0.3, 0.6), 0, any(0.25, 0.5), size * 0.8 * fade, size * 0.5, FIRE, now + t)
      this.add(px, h, pz, any(-0.3, 0.3), any(-0.4, 0.3), any(-0.3, 0.3), white ? any(2.2, 4.2) : any(1.0, 2.0), size * (white ? 0.9 : 0.6), size * (white ? 2.1 : 1.3) * fade, white ? WHITE : SMOKE, now + t)
    }
  }

  /** A shell with a crater of radius `size` has gone off. `wet` below 0: against a wall. `way` picks one of WAYS. */
  shell({ x, y, z, size, wet, way }, now) {
    this.tone = Math.random() * 0.6; this.vary = 0.4
    this.burst(x, y, z, size, wet, way ?? this.wayOf(x, z, size), now)
    this.tone = 0; this.vary = 1
  }

  burst(x, y, z, size, wet, name, now) {
    const any = (lo, hi) => lo + (hi - lo) * Math.random()
    const k = size / 3, root = Math.sqrt(k), wall = wet < 0, way = WAYS[name], water = name === 'water'
    // Even two of a kind differ: in how much they throw, how long they last, and which way they lean.
    const luck = any(0.8, 1.25), long = any(0.8, 1.35), many = (n) => Math.round(n * Math.min(0.25 + k * 0.65, 1.2))
    const slant = any(0, 6.283), tilt = any(0, 0.3), lx = Math.cos(slant) * tilt, lz = Math.sin(slant) * tilt
    // One bright instant, and a fireball that has burnt out before it has finished growing.
    this.add(x, y + 0.5 * k, z, 0, 0, 0, 0.09, 6.5 * k * Math.min(0.35 + 0.65 * way.fire, 1.7), 2, FLASH, now)
    const burning = name === 'fire'
    for (let i = 0; i < many(9 * way.fire); i++) {
      const a = any(0, 6.283), v = any(1, 9) * root
      this.add(x, y + any(0.1, 0.8) * k, z, Math.cos(a) * v, any(1, burning ? 15 : 9) * root, Math.sin(a) * v, any(0.16, 0.42) * (burning ? 2.6 : 1), any(0.4, 0.8) * k, any(0.7, 1.5) * k * (burning ? 1.5 : 1), FIRE, now + any(0, burning ? 0.16 : 0.03))
    }
    if (wall) {
      // Plaster and brick dust burst out of the wall and roll down it.
      const dust = any(0.6, 1.4), chips = any(0.6, 1.6)
      for (let i = 0; i < many(34 * dust); i++) { const a = any(0, 6.283), v = any(1, 9) * root; this.add(x + any(-0.4, 0.4), y + any(-0.6, 0.6), z + any(-0.4, 0.4), Math.cos(a) * v, any(-1.5, 5), Math.sin(a) * v, any(1.6, 4.5) * long, any(0.3, 0.8) * k + 0.15, any(1.2, 2.6) * k + 0.4, i % 5 ? DUST : SMOKE, now + any(0, 0.08)) }
      for (let i = 0; i < many(60 * chips) + 10; i++) this.fling(x, y, z, any(2, 11), any(0.05, 0.24))
      return
    }
    // Spikes of earth: each a handful of clods one behind the other, fast ones thin and dark, most of them steep.
    const spikes = many(17 * way.spikes * luck)
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * 6.283 + any(-0.3, 0.3), low = Math.random() < way.flat
      const lean = low ? any(0.5, 1.05) : any(0.03, way.high > 1.3 ? 0.2 : 0.42), top = any(9, 21) * root * way.high * (1 - lean * 0.35)
      for (let n = 0; n < 8; n++) {
        const v = top * (1 - n * 0.105), wide = any(0.16, 0.3) * k * (1 + n * 0.22) * (water ? 1.35 : 1)
        this.add(x + Math.cos(a) * size * lean * 0.45, y + 0.1, z + Math.sin(a) * size * lean * 0.45, (Math.cos(a) * lean + lx) * v + any(-0.4, 0.4), v, (Math.sin(a) * lean + lz) * v + any(-0.4, 0.4), any(1.1, 1.9) + v * 0.07, wide, any(0.5, 1.1) * k * (water ? 1.5 : 1), water ? (n === 7 && i % 3 === 0 ? JET : SPLASH) : wet > 0.93 && (i + n) % 2 ? SPLASH : JET, now + n * 0.006)
      }
    }
    // A skirt of dust that the blast drives out over the ground, or a ring of spray over water.
    for (let i = 0, n = many(30 * way.skirt); i < n; i++) {
      const a = (i / n) * 6.283 + any(-0.12, 0.12), v = any(7, 19) * root * Math.min(0.6 + 0.4 * way.skirt, 1.2)
      this.add(x + Math.cos(a) * size * 0.4, y + 0.25, z + Math.sin(a) * size * 0.4, Math.cos(a) * v, water ? any(1.5, 4.5) : any(0.1, 1.3), Math.sin(a) * v, water ? any(0.8, 1.5) : any(1.4, 3.4) * long, any(0.35, 0.8) * k, any(1.2, 2.4) * k * (water ? 0.6 : 1), water ? SPLASH : DUST, now + 0.015)
    }
    // Black smoke from the middle, that climbs, rolls and drifts off grey.
    for (let i = 0; i < many(30 * way.smoke * luck); i++) {
      const a = any(0, 6.283), climb = Math.pow(Math.random(), 1.3), v = any(0.3, 4.5) * (1 - climb * 0.6) * root, up = (2 + 17 * climb * way.climb) * root
      this.add(x + Math.cos(a) * 0.25 * size, y + any(0.3, 1.4) * k, z + Math.sin(a) * 0.25 * size, Math.cos(a) * v + lx * up, up, Math.sin(a) * v + lz * up, (any(3.5, 6) + 4.5 * climb) * long, any(0.5, 1.1) * k, any(1.5, 3.4) * k, name === 'white' ? WHITE : SMOKE, now + any(0.02, burning ? 0.45 : 0.14))
    }
    for (let i = 0; i < (way.trails ?? 0); i++) { const a = any(0, 6.283), v = any(5, 13) * root; this.trail(x, y + 0.6, z, Math.cos(a) * v, any(6, 15) * root, Math.sin(a) * v, any(0.2, 0.36) * k, name === 'white', now) }
    for (let i = 0; i < many(60 * way.bits); i++) this.fling(x, y + 0.3, z, any(5, 19) * root * Math.min(way.high, 1.25), 0.05 + 0.26 * Math.pow(Math.random(), 2.2) * root)
    // What lay there goes off as well, a moment later and a step aside.
    if (name === 'double') for (let i = 0, n = Math.random() < 0.4 ? 2 : 1; i < n; i++) {
      const a = any(0, 6.283), d = size * any(0.7, 1.4), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      this.burst(px, this.heightAt(px, pz), pz, size * any(0.55, 0.85), wet, Math.random() < 0.5 ? 'fan' : 'black', now + 0.16 + i * 0.17 + any(0, 0.12))
    }
  }

  /** A bullet strikes the ground or a wall at the end of its way. */
  strike({ kind, x0, z0, x1: x, y1: y, z1: z, time, end }, now) {
    const any = (lo, hi) => lo + (hi - lo) * Math.random(), at = now + time, k = kind === 2 ? 1.9 : 1
    const far = Math.hypot(x - x0, z - z0) || 1, bx = (x0 - x) / far, bz = (z0 - z) / far
    if (end === 2) {
      // Dust and chips fly back out of the wall.
      for (let i = 0; i < 4; i++) this.add(x, y, z, bx * any(0.8, 3.5) + any(-0.8, 0.8), any(-0.2, 1.4), bz * any(0.8, 3.5) + any(-0.8, 0.8), any(0.6, 1.7), 0.07 * k, any(0.25, 0.6) * k, DUST, at)
      for (let i = 0; i < 2 + kind; i++) this.fling(x + bx * 0.2, y, z + bz * 0.2, any(1.5, 4.5), any(0.03, 0.085) * k, time)
    } else {
      this.add(x, y, z, bx * 0.4, any(2.4, 4.6) * k, bz * 0.4, any(0.45, 0.8), 0.06 * k, any(0.15, 0.3) * k, JET, at)
      this.add(x, y + 0.05, z, any(-0.4, 0.4), any(0.2, 0.7), any(-0.4, 0.4), any(0.6, 1.3), 0.1 * k, any(0.25, 0.5) * k, DUST, at)
    }
  }

  /** What a muzzle shows: kinds as in src/shots.js. */
  muzzle({ kind, x0: x, y0: y, z0: z, x1, y1, z1, time }, now) {
    const any = (lo, hi) => lo + (hi - lo) * Math.random()
    const far = Math.hypot(x1 - x, z1 - z) || 1, dx = (x1 - x) / far, dz = (z1 - z) / far
    if (kind < 3) {
      // A flash, and now and then a wisp of smoke that hangs in front of the muzzle.
      if (Math.random() < 0.2) this.add(x + dx * 0.3, y, z + dz * 0.3, dx * any(0.6, 2), any(0.1, 0.5), dz * any(0.6, 2), any(0.7, 1.5), 0.08, any(0.3, 0.6), SMOKE, now)
      return this.add(x + dx * 0.15, y, z + dz * 0.15, 0, 0, 0, 0.05, kind === 2 ? 0.5 : any(0.16, 0.3), 0, FLASH, now)
    }
    if (kind === 5) {
      // A rocket leaves its smoke along the way.
      for (let i = 0; i < 22; i++) { const t = i / 22; this.add(x + (x1 - x) * t, y + (y1 - y) * t + 6 * t * (1 - t), z + (z1 - z) * t, any(-0.3, 0.3), any(0, 0.5), any(-0.3, 0.3), any(1.2, 2.6), 0.12, any(0.4, 0.8), SMOKE, now + t * time) }
      for (let i = 0; i < 5; i++) this.add(x - dx, y, z - dz, -dx * any(2, 7), any(0, 1), -dz * any(2, 7), any(0.8, 1.6), 0.2, any(0.6, 1.2), DUST, now)
      return this.add(x, y, z, 0, 0, 0, 0.09, 0.8, 0, FLASH, now)
    }
    this.add(x, y, z, 0, 0, 0, 0.1, kind === 4 ? 2.6 : 2.1, 0.5, FLASH, now)
    for (let i = 0; i < 12; i++) { const v = any(2, 17); this.add(x, y, z, dx * v + any(-1.6, 1.6), any(-0.2, kind === 4 ? 7 : 1.8), dz * v + any(-1.6, 1.6), any(1, 2.8), any(0.2, 0.45), any(0.7, 1.7), i % 3 ? DUST : SMOKE, now) }
    // The blast shakes water and dust off the ground beneath.
    for (let i = 0; i < 8; i++) { const a = any(0, 6.283); this.add(x + Math.cos(a), this.heightAt(x, z) + 0.2, z + Math.sin(a), Math.cos(a) * any(2, 5), any(0.1, 0.8), Math.sin(a) * any(2, 5), any(0.9, 1.8), 0.3, any(0.6, 1.2), DUST, now) }
  }

  /** A tank, a gun or a big robot is hit for the last time: it bursts, its shells burn off in a jet, or it just chokes. */
  brew({ x, y, z, size }, now) {
    const any = (lo, hi) => lo + (hi - lo) * Math.random(), luck = Math.random(), jet = luck > 0.7, dull = luck < 0.25
    for (let i = 0; i < (dull ? 2 : 5); i++) this.add(x + any(-1, 1), y + any(0, 1.4), z + any(-1, 1), 0, 2, 0, 0.09, size * any(0.6, 1.1), 1.5, FLASH, now + i * any(0.03, 0.12))
    for (let i = 0; i < (dull ? 9 : 26); i++) this.add(x + any(-1.2, 1.2), y + any(0, 1.6), z + any(-1.2, 1.2), any(-3, 3), any(2, 9), any(-3, 3), any(0.35, 1.1), any(0.6, 1.3), any(1, 2.4), FIRE, now + any(0, 0.25))
    if (jet) for (let i = 0; i < 46; i++) { const t = i * 0.045; this.add(x + any(-0.2, 0.2), y + 0.8, z + any(-0.2, 0.2), any(-1.2, 1.2), any(17, 30) * (1 - t * 0.33), any(-1.2, 1.2), any(0.3, 0.55), any(0.3, 0.5), any(0.7, 1.3), FIRE, now + 0.3 + t) }
    else if (!dull) for (let i = 0; i < 5; i++) { const a = any(0, 6.283), v = any(5, 11); this.trail(x, y + 1, z, Math.cos(a) * v, any(7, 13), Math.sin(a) * v, any(0.22, 0.36), false, now) }
    for (let i = 0; i < (dull ? 52 : 34); i++) { const a = any(0, 6.283), v = any(0.5, 5); this.add(x, y + any(0, 1.5), z, Math.cos(a) * v, any(2, dull ? 7 : 11), Math.sin(a) * v, any(3, 7), any(0.4, 1), any(1.3, 3), SMOKE, now + any(0, dull ? 1.6 : 0.3)) }
    for (let i = 0; i < (dull ? 8 : 26); i++) this.fling(x, y + 0.8, z, any(5, 13), any(0.08, 0.3))
  }

  /** Smoke and fire from a wreck, a little at a time. */
  smoulder(x, y, z, size, strong, now) {
    const any = (lo, hi) => lo + (hi - lo) * Math.random()
    this.add(x + any(-0.4, 0.4) * size, y, z + any(-0.4, 0.4) * size, any(0, 0.6), any(1.6, 3.2) * (0.5 + strong), any(-0.4, 0.2), any(4, 8), 0.35 * size, any(1.1, 2.4) * size * (0.4 + 0.6 * strong), SMOKE, now)
    if (strong > 0.2) for (let i = 0; i < 3; i++) this.add(x + any(-0.5, 0.5) * size, y + any(-0.2, 0.3), z + any(-0.5, 0.5) * size, any(-0.2, 0.4), any(1.2, 3), any(-0.2, 0.2), any(0.35, 0.8), any(0.3, 0.7) * size, 0.35 * size, FIRE, now + any(0, 0.1))
  }

  /** Part of a building has come down. */
  collapse({ kind, x, y, z, size }, now) {
    const any = (lo, hi) => lo + (hi - lo) * Math.random()
    const n = kind >= 4 ? 90 : 34
    for (let i = 0; i < n; i++) {
      const a = any(0, 6.283), d = Math.sqrt(Math.random()) * size * 0.85, v = any(1, 5)
      this.add(x + Math.cos(a) * d, y + any(0.2, kind >= 4 ? 5 : 3), z + Math.sin(a) * d, Math.cos(a) * v, any(0.2, 3), Math.sin(a) * v, any(3, 7.5), any(1, 1.9), any(2, 4.2), i % 4 ? DUST : SMOKE, now + any(0, 0.5))
    }
    for (let i = 0; i < n * 0.7; i++) this.fling(x + any(-0.5, 0.5) * size, y + any(1, 5), z + any(-0.5, 0.5) * size, any(2, 7), any(0.12, 0.42))
  }

  /** `wait`: seconds until it starts. */
  fling(x, y, z, speed, size, wait = 0) {
    if (this.flying.length >= LUMPS) this.flying.shift()
    const a = Math.random() * 6.283, up = 0.45 + 0.5 * Math.random(), flat = Math.sqrt(1 - up * up)
    this.flying.push({ x, y, z, vx: Math.cos(a) * flat * speed, vy: up * speed, vz: Math.sin(a) * flat * speed, turn: a, lean: 0, spin: (Math.random() - 0.5) * 14, size, lot: Math.random(), still: 0, wait })
  }

  step(dt) {
    const { i0, i1 } = this.lumps.geometry.attributes
    this.flying = this.flying.filter((f) => f.still < 9)
    this.flying.forEach((f, i) => {
      if (f.wait > 0) f.wait -= dt
      else if (f.still > 0) f.still += dt
      else {
        f.vy -= 9.8 * dt
        f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt
        f.lean += f.spin * dt; f.turn += f.spin * 0.4 * dt
        const ground = this.heightAt(f.x, f.z)
        if (f.y < ground + f.size * 0.2 && f.vy < 0) {
          f.y = ground + f.size * 0.1
          if (Math.hypot(f.vx, f.vy, f.vz) < 4) f.still = 0.01
          else { f.vy *= -0.22; f.vx *= 0.35; f.vz *= 0.35; f.spin *= 0.4 }
        }
      }
      i0.setXYZW(i, f.x, f.y - Math.max(f.still - 8, 0) * f.size, f.z, f.turn)
      i1.setXYZW(i, f.wait > 0 ? 0 : f.size, f.lean, f.lot, 1.2)
    })
    this.lumps.geometry.instanceCount = this.flying.length
    this.lumps.visible = this.flying.length > 0
    i0.needsUpdate = i1.needsUpdate = true
  }
}
