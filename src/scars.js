// A picture of every track on the field, seen from above, that the ground shader reads. Vehicles and
// boots are drawn into it as they pass: twice the direction in red and green, tanks in blue, depth in alpha.
import {
  AddEquation, BufferAttribute, CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, MaxEquation,
  Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, Scene, ShaderMaterial, SrcAlphaFactor, WebGLRenderTarget,
} from 'three'
import { DEEP, WIDE } from './field.js'
import { shared } from './look.js'

export class Scars {
  /** `size`: pixels along each side. */
  constructor(renderer, size) {
    this.renderer = renderer
    this.target = new WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8 })
    shared.scars.value = this.target.texture
    this.drawn = 0
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.scene = new Scene()
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    this.geometry = g
    const mesh = new Mesh(g, new ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute vec4 ends;
        attribute vec2 sort;
        varying vec2 across;
        varying vec3 mark;
        varying float deep, along, reach;
        void main() {
          vec2 d = ends.zw - ends.xy;
          float l = max(length(d), 0.001);
          d /= l;
          along = mix(-0.25, l + 0.25, position.x);
          reach = l;
          vec2 p = ends.xy + d * along + vec2(-d.y, d.x) * position.y * 1.9;
          across = vec2(position.y * 1.9, 0.0);
          float turn = 2.0 * atan(d.y, d.x);
          mark = vec3(vec2(cos(turn), sin(turn)) * 0.5 + 0.5, sort.x > 1.5 ? 1.0 : 0.0);
          deep = sort.y * (sort.x < 0.5 ? 0.35 : 1.0);
          gl_Position = vec4(p / vec2(${WIDE.toFixed(1)}, ${DEEP.toFixed(1)}) * 2.0 - 1.0, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 across;
        varying vec3 mark;
        varying float deep, along, reach;
        void main() {
          float gauge = mark.z > 0.5 ? 1.2 : 0.85, wide = mark.z > 0.5 ? 0.34 : 0.17;
          float off = abs(abs(across.x) - gauge);
          float a = deep * smoothstep(wide + 0.16, wide - 0.08, off) * smoothstep(-0.25, 0.1, along) * smoothstep(reach + 0.25, reach - 0.1, along);
          if (a < 0.01) discard;
          gl_FragColor = vec4(mark, a);
        }`,
      depthTest: false, depthWrite: false, transparent: true,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor,
      blendEquationAlpha: MaxEquation, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor,
    }))
    mesh.frustumCulled = false
    this.scene.add(mesh)
  }

  /** Draw more marks: six floats each, both ends, kind and depth. */
  draw(tracks) {
    const n = tracks.length / 6
    if (!n) return
    const ends = new Float32Array(n * 4), sort = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      ends.set(tracks.subarray(i * 6, i * 6 + 4), i * 4)
      sort.set(tracks.subarray(i * 6 + 4, i * 6 + 6), i * 2)
    }
    this.geometry.setAttribute('ends', new InstancedBufferAttribute(ends, 4))
    this.geometry.setAttribute('sort', new InstancedBufferAttribute(sort, 2))
    this.geometry.instanceCount = n
    const r = this.renderer, auto = r.autoClear
    r.setRenderTarget(this.target)
    if (!this.drawn) { r.setClearColor(0x000000, 0); r.clear() }
    r.autoClear = false
    r.render(this.scene, this.camera)
    r.autoClear = auto
    r.setRenderTarget(null)
    this.drawn += n
  }
}
