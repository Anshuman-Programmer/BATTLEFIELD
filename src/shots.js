// Bullets, shells and sparks in flight: bright streaks, each a thin strip that always faces the camera.
import { BufferAttribute, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, ShaderMaterial } from 'three'
import { shared } from './look.js'

const MOST = 4096
/** For each kind of shot: length of the streak, half its width, brightness, height of its arc. The last is a spark. */
const LOOK = [[3.2, 0.007, 1.9, 0], [3.2, 0.007, 1.9, 0], [4, 0.016, 2.6, 0], [9, 0.07, 4.5, 0], [2.2, 0.07, 0.5, 34], [1.6, 0.09, 4, 1.5], [1, 0.05, 0, 0], [0.35, 0.012, 4, 0]]
export const SPARK = 7

export class Shots {
  constructor() {
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    for (const name of ['from', 'to', 'look']) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(MOST * 4).fill(name === 'from' ? -1e6 : 0), 4).setUsage(DynamicDrawUsage))
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: shared, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor,
      vertexShader: /* glsl */ `
        // Start and birth; end and time on the way; length, width, brightness, arc (below 0: a falling spark).
        attribute vec4 from, to, look;
        uniform float time;
        varying vec2 at;
        varying float power;
        vec3 along(float t) {
          vec3 p = mix(from.xyz, to.xyz, t);
          if (look.w < 0.0) p.y -= 4.9 * pow(t * to.w, 2.0); else p.y += look.w * 4.0 * t * (1.0 - t);
          return p;
        }
        void main() {
          float t = (time - from.w) / max(to.w, 0.01), far = max(distance(from.xyz, to.xyz), 0.1);
          if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 head = along(t), tail = along(max(t - look.x / far, 0.0));
          vec3 p = mix(tail, head, position.x), d = normalize(head - tail + 1e-4);
          vec3 side = normalize(cross(d, cameraPosition - p));
          // Never thinner than about a pixel, but fainter instead.
          float wide = max(look.y, distance(cameraPosition, p) * 0.00032);
          power = look.z * (look.w < 0.0 ? 1.0 - t : 1.0) * mix(1.0, look.y / wide, 0.6);
          at = position.xy;
          gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * wide, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 at;
        varying float power;
        void main() {
          float a = (1.0 - at.y * at.y) * at.x * at.x * smoothstep(1.0, 0.96, at.x);
          gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * power * a, 0.0);
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 11
    this.next = 0
  }

  add(kind, x0, y0, z0, x1, y1, z1, time, now) {
    const a = this.mesh.geometry.attributes, i = this.next++ % MOST, [long, wide, bright, arc] = LOOK[kind]
    a.from.setXYZW(i, x0, y0, z0, now)
    a.to.setXYZW(i, x1, y1, z1, Math.max(time, 0.03))
    a.look.setXYZW(i, long, wide, bright, kind === SPARK ? -1 : arc)
    a.from.needsUpdate = a.to.needsUpdate = a.look.needsUpdate = true
  }

  sparks(x, y, z, n, speed, now) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, up = Math.random() * 1.2 - 0.15, v = speed * (0.3 + Math.random()), time = 0.25 + Math.random() * 0.6
      this.add(SPARK, x, y, z, x + Math.cos(a) * v * time, y + up * v * time, z + Math.sin(a) * v * time, time, now)
    }
  }
}
