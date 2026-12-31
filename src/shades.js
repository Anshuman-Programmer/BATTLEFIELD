// The shadow of everybody who moves. The shadow maps only reach so far and show little under clouds, so each
// figure also darkens the ground itself: closely under its feet, and in a soft streak away from the low sun.
import { AddEquation, BufferAttribute, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, ZeroFactor } from 'three'
import { DEEP, WIDE } from './field.js'
import { COMMON, shared } from './look.js'

const ALONG = 10, ACROSS = 5
/** Squares of two metres in which the shadows are counted. */
const CELL = 2, CELLS_WIDE = Math.ceil(WIDE / CELL) + 2, CELLS_DEEP = Math.ceil(DEEP / CELL) + 2

export class Shades {
  constructor(count) {
    const g = new InstancedBufferGeometry(), spots = [], index = []
    // A net instead of one square, so that it can follow the ground.
    for (let j = 0; j <= ACROSS; j++) for (let i = 0; i <= ALONG; i++) spots.push(i / ALONG, (j / ACROSS) * 2 - 1, 0)
    for (let j = 0; j < ACROSS; j++) for (let i = 0; i < ALONG; i++) { const a = j * (ALONG + 1) + i, b = a + ALONG + 1; index.push(a, b, a + 1, a + 1, b, b + 1) }
    g.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3))
    g.setIndex(index)
    // Place, heading and strength; half length, half width and height.
    for (const name of ['i0', 'i1']) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage))
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: shared,
      vertexShader: /* glsl */ `
        ${COMMON}
        attribute vec4 i0, i1;
        varying vec2 at;
        varying vec4 body;
        varying float dark, span;
        void main() {
          vec2 away = normalize(-SUN.xz), side = vec2(-away.y, away.x);
          float wide = max(i1.x, i1.y) * 1.35, throwLength = i1.z * length(SUN.xz) / SUN.y;
          at = away * mix(-wide, throwLength + wide, position.x) + side * position.y * wide;
          vec2 p = i0.xy + at;
          vec2 l = texture2D(levels, clamp(p / FIELD, 0.0, 1.0)).rg;
          vec3 world = vec3(p.x, max(l.r, l.g), p.y);
          // Coarse ground far away may stand a little higher than the true one.
          float far = distance(world, cameraPosition);
          world += normalize(cameraPosition - world) * (0.17 + max(wide - 0.7, 0.0) * 0.16 + far * 0.0022);
          body = vec4(cos(i0.z), sin(i0.z), i1.xy); 
          // Whoever lies under muddy water leaves no shadow on it, and on water any shadow is weak.
          vec2 own = texture2D(levels, clamp(i0.xy / FIELD, 0.0, 1.0)).rg;
          dark = i0.w * (1.0 - smoothstep(0.05, 0.4, own.g - own.r) * mix(1.0, 0.5, smoothstep(0.6, 1.2, i1.z))); span = max(throwLength, 0.1);
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${COMMON}
        varying vec2 at;
        varying vec4 body;
        varying float dark, span;
        // How far outside its outline a place is, as a part of its size.
        float outside(vec2 p) { vec2 q = vec2(p.x * body.x + p.y * body.y, p.y * body.x - p.x * body.y) / body.zw; return pow(pow(abs(q.x), 3.0) + pow(abs(q.y), 3.0), 0.3333); }
        void main() {
          vec2 away = normalize(-SUN.xz);
          float under = smoothstep(1.35, 0.35, outside(at)) * 0.62;
          float s = max(dot(at, away), 0.0), aside = abs(dot(at, vec2(-away.y, away.x)));
          float wide = length(vec2(dot(away, vec2(-body.y, body.x)) * body.z, dot(away, body.xy) * body.w));
          float reach = s / span;
          float streak = smoothstep(1.12, 0.45, aside / wide) * smoothstep(1.0, 0.25, reach) * smoothstep(-0.9, 0.1, dot(at, away) / max(body.z, body.w)) * 0.46;
          float a = max(under, streak) * dark;
          if (a < 0.01) discard;
          gl_FragColor = vec4(0.0, 0.0, 0.0, a);
        }`,
      transparent: true, depthWrite: false,
      // The alpha underneath says how much of the ground is not a mirror: what is mirrored there darkens as much as the rest.
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: ZeroFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    }))
    this.mesh.frustumCulled = false
    // Before smoke and tracers.
    this.mesh.renderOrder = 3
    this.count = 0
    this.crowd = new Float32Array(CELLS_WIDE * CELLS_DEEP)
  }

  begin() { this.count = 0 }

  /** Half its length and half its width, how tall it is, and how strong the shadow is, 0 to 1. */
  add(x, z, heading, long, wide, tall, dark) {
    const { i0, i1 } = this.mesh.geometry.attributes, n = this.count++
    i0.setXYZW(n, x, z, heading, dark)
    i1.setXYZW(n, long, wide, tall, 0)
  }

  /** Where many lie in a heap they share one shadow; else each would darken it again until it is black. */
  share() {
    const { crowd } = this, a = this.mesh.geometry.attributes.i0.array, b = this.mesh.geometry.attributes.i1.array
    const at = (o) => {
      const x = Math.min(Math.max(a[o] / CELL, 0), CELLS_WIDE - 2), z = Math.min(Math.max(a[o + 1] / CELL, 0), CELLS_DEEP - 2)
      const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j
      return [j * CELLS_WIDE + i, (1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v, Math.min(b[o] * b[o + 1] * 7.3, 9) / (CELL * CELL) * a[o + 3]]
    }
    crowd.fill(0)
    for (let n = 0; n < this.count; n++) {
      const [c, p, q, r, s, m] = at(n * 4)
      crowd[c] += p * m; crowd[c + 1] += q * m; crowd[c + CELLS_WIDE] += r * m; crowd[c + CELLS_WIDE + 1] += s * m
    }
    for (let n = 0; n < this.count; n++) {
      const [c, p, q, r, s, m] = at(n * 4), own = (p * p + q * q + r * r + s * s) * m
      const others = p * crowd[c] + q * crowd[c + 1] + r * crowd[c + CELLS_WIDE] + s * crowd[c + CELLS_WIDE + 1] - own
      b[n * 4 + 3] = 1 / (1 + Math.max(others, 0) * 1.6)
    }
    for (let n = 0; n < this.count; n++) a[n * 4 + 3] *= b[n * 4 + 3]
  }

  end() {
    this.share()
    const g = this.mesh.geometry
    g.instanceCount = this.count
    this.mesh.visible = this.count > 0
    for (const name of ['i0', 'i1']) { const v = g.attributes[name]; v.clearUpdateRanges(); v.addUpdateRange(0, this.count * 4); v.needsUpdate = true }
  }
}
