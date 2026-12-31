// One picture: shadow maps, the scene in high range, contact shadows, mist and the final colours.
import {
  DepthTexture, HalfFloatType, LessEqualCompare, LinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RepeatWrapping, LinearMipmapLinearFilter,
  RedFormat, Scene, ShaderMaterial, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget, BackSide, SphereGeometry,
} from 'three'
import { COMMON, DETAIL_SHADER, SUN, shared } from './look.js'
import { BETWEEN, DEEP, WIDE } from './field.js'
import { quality } from './quality.js'

const flat = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

export class Frame {
  constructor(renderer) {
    this.renderer = renderer
    this.screen = new Mesh(new PlaneGeometry(2, 2))
    this.screen.frustumCulled = false
    this.stage = new Scene()
    this.stage.add(this.screen)
    this.lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

    // The noise every surface uses.
    const noise = new WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 8 })
    this.pass(new ShaderMaterial({ vertexShader: flat, fragmentShader: DETAIL_SHADER, depthTest: false }), noise)
    shared.detail.value = noise.texture

    this.refine()
    this.sky = new Mesh(new SphereGeometry(1, 48, 24), new ShaderMaterial({
      uniforms: shared, side: BackSide, depthWrite: false,
      vertexShader: 'varying vec3 dir; void main() { dir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `${COMMON} varying vec3 dir; void main() { gl_FragColor = vec4(skyColor(normalize(dir)), 1.0); }`,
    }))
    this.sky.frustumCulled = false
    this.sky.renderOrder = 5

    const uniforms = { ...shared, color: { value: null }, depth: { value: null }, shade: { value: null }, back: { value: new Matrix4() }, eye: { value: new Vector3() }, clip: { value: new Vector2() }, texel: { value: new Vector2() }, lensHeight: { value: 1 }, projectionMatrix_: { value: new Matrix4() }, viewMatrix_: { value: new Matrix4() }, haze: { value: 1 }, steps: this.steps }
    this.uniforms = uniforms
    const space = this.space = /* glsl */ `
      ${COMMON}
      uniform sampler2D color, depth, shade;
      uniform mat4 back;
      uniform vec3 eye;
      uniform vec2 clip, texel;
      uniform float lensHeight;
      uniform mat4 projectionMatrix_, viewMatrix_;
      uniform float haze;
      // Steps for smoke, mirrors, contact shadows and blur.
      uniform vec4 steps;
      varying vec2 vUv;
      // Metres to the edge of the map, less outside it; the border wanders a little.
      float inside(vec3 p) {
        return toRim(p.xz) + (texture2D(detail, p.xz / 230.0).a - 0.5) * 34.0;
      }
      vec3 blot(vec2 p) {
        float a = texture2D(detail, p / 390.0).a * 0.65 + texture2D(detail, p / 150.0 + 0.37).a * 0.35;
        float b = texture2D(detail, p / 270.0 + 0.61).a;
        vec3 land = mix(vec3(0.115, 0.155, 0.055), vec3(0.235, 0.245, 0.095), smoothstep(0.3, 0.7, a));
        // Bare mud goes on where the strip between the lines leaves the map, and in patches elsewhere.
        float strip = 1.0 - smoothstep(35.0, 175.0, abs(p.x - ${BETWEEN.toFixed(1)} + (b - 0.5) * 210.0) + (a - 0.5) * 120.0);
        return mix(land, vec3(0.095, 0.066, 0.046), max(strip, 0.7 * smoothstep(0.56, 0.72, b)));
      }
      vec3 worldAt(vec2 uv, float d) { vec4 p = back * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      float farAt(float d) { return clip.x * clip.y / (clip.y - d * (clip.y - clip.x)); }`
    this.shadeMaterial = new ShaderMaterial({
      uniforms, vertexShader: flat, depthTest: false,
      // Contact shadows: how much of the space just above each point is filled.
      fragmentShader: /* glsl */ `
        ${space}
        void main() {
          float d = texture2D(depth, vUv).r;
          if (d >= 1.0) { gl_FragColor = vec4(1.0, 1e4, 0.0, 1.0); return; }
          vec3 p = worldAt(vUv, d);
          float far = farAt(d);
          vec3 px = worldAt(vUv + vec2(texel.x, 0.0), texture2D(depth, vUv + vec2(texel.x, 0.0)).r) - p;
          vec3 mx = p - worldAt(vUv - vec2(texel.x, 0.0), texture2D(depth, vUv - vec2(texel.x, 0.0)).r);
          vec3 py = worldAt(vUv + vec2(0.0, texel.y), texture2D(depth, vUv + vec2(0.0, texel.y)).r) - p;
          vec3 my = p - worldAt(vUv - vec2(0.0, texel.y), texture2D(depth, vUv - vec2(0.0, texel.y)).r);
          vec3 n = normalize(cross(dot(px, px) < dot(mx, mx) ? px : mx, dot(py, py) < dot(my, my) ? py : my));
          float perPixel = far * lensHeight * texel.y;
          float reach = clamp(perPixel * 26.0, 0.55, 4.5);
          float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
          float sum = 0.0;
          for (int i = 0; i < 12; i++) {
            if (float(i) >= steps.z) break;
            float t = (float(i) + 0.5) / steps.z, a = turn + float(i) * 2.39996;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * vec2(texel.x, texel.y) * (t * reach / perPixel);
            vec3 v = worldAt(uv, texture2D(depth, uv).r) - p;
            float l = length(v);
            sum += max(dot(v, n) / (l + 0.001) - 0.12, 0.0) * smoothstep(reach * 1.5, reach * 0.3, l);
          }
          gl_FragColor = vec4(clamp(1.0 - sum / steps.z * 2.5, 0.0, 1.0), far, 0.0, 1.0);
        }`,
    })
    this.finish = new ShaderMaterial({
      uniforms, vertexShader: flat, depthTest: false,
      fragmentShader: /* glsl */ `
        ${space}
        float contact(float far) {
          float sum = 0.0, all = 0.0;
          for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
            vec2 s = texture2D(shade, vUv + (vec2(x, y) + 0.5) * texel).rg;
            float w = 1.0 / (0.02 + abs(s.g - far) / far * 40.0);
            sum += s.r * w; all += w;
          }
          return sum / all;
        }
        // Follow a mirrored ray over the picture until it goes behind something.
        vec4 mirrored(vec3 p, vec3 dir, float far) {
          mat4 there = projectionMatrix_ * viewMatrix_;
          float t = 0.02 * far + 0.05, before = 0.0, jump = far * 0.005 + 0.05, longer = steps.y < 44.0 ? exp(4.59 / steps.y) : 1.11;
          for (int i = 0; i < 44; i++) {
            if (float(i) >= steps.y) break;
            vec4 q = there * vec4(p + dir * t, 1.0);
            if (q.w <= 0.0) break;
            vec2 uv = q.xy / q.w * 0.5 + 0.5;
            if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break;
            float behind = q.w - farAt(texture2D(depth, uv).r);
            if (behind > 0.0) {
              if (behind > jump * 2.5 + 0.9) { before = t; t += jump; jump *= longer; continue; }
              float lo = before, hi = t;
              for (int k = 0; k < 5; k++) {
                float m = (lo + hi) * 0.5;
                q = there * vec4(p + dir * m, 1.0);
                uv = q.xy / q.w * 0.5 + 0.5;
                if (q.w > farAt(texture2D(depth, uv).r)) hi = m; else lo = m;
              }
              vec2 edge = smoothstep(vec2(0.0), vec2(0.06), min(uv, 1.0 - uv));
              return vec4(texture2D(color, uv).rgb, edge.x * edge.y);
            }
            before = t;
            t += jump;
            jump *= longer;
          }
          return vec4(0.0);
        }
        const float SMOKE_TOP = 125.0;
        // Smoke rolls along the edge of the map, thin at first, then so thick that nothing beyond it can be seen.
        // Noise with a height as well: between two slices of the flat one, each moved to a place of its own.
        float lumps(vec3 q, float wide, float tall, float lod) {
          float h = q.y / tall, i = floor(h), f = h - i;
          f = f * f * (3.0 - 2.0 * f);
          vec2 at = q.xz / wide;
          return mix(textureLod(detail, at + i * vec2(0.373, 0.619), lod).a, textureLod(detail, at + (i + 1.0) * vec2(0.373, 0.619), lod).a, f);
        }
        float billow(vec3 q) {
          q += time * vec3(0.9, -1.1, 0.5);
          return lumps(q, 420.0, 52.0, 3.0) * 0.55 + lumps(q.zyx, 170.0, 21.0, 2.0) * 0.30 + lumps(q, 62.0, 8.0, 1.0) * 0.15;
        }
        float smokeAt(vec3 q, float n) {
          float edge = toRim(q.xz), wall = smoothstep(105.0, -70.0, edge) * smoothstep(SMOKE_TOP, 20.0, q.y);
          // Solid inside, with round edges.
          return smoothstep(0.0, 0.22, wall * 1.25 + (n - 0.5) * 2.1 * (1.0 - wall * 0.6) - 0.30) * smoothstep(125.0, 60.0, edge);
        }
        float smokeFar = 0.0;
        // How it looks along a ray: colour, and how much still comes through.
        vec4 smoke(vec3 ray, float far) {
          // It counts from where the ray leaves the clear middle, so that one never looks at the field through it.
          vec2 o = eye.xz - FIELD * 0.5, r = ray.xz;
          float inner = toRim(FIELD * 0.5) - 126.0, a = max(dot(r, r), 1e-6), b = dot(o, r), gap = b * b - a * (dot(o, o) - inner * inner);
          // A ray that misses the middle counts from where it comes nearest to it, so there is no seam between the two.
          float from = max((sqrt(max(gap, 0.0)) - b) / a, 0.0), to = min(far, from + 520.0);
          if (ray.y < 0.0) from = max(from, (eye.y - SMOKE_TOP) / -ray.y);
          else to = min(to, max(SMOKE_TOP - eye.y, 0.0) / max(ray.y, 1e-4));
          if (to <= from) return vec4(0.0, 0.0, 0.0, 1.0);
          smokeFar = from;
          vec3 sum = vec3(0.0);
          float through = 1.0, step_ = (to - from) / steps.x, t = from + step_ * mix(0.5, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), steps.w > 0.0 ? 1.0 : 0.12);
          // The noise that hides the steps is smoothed by the last pass. Without that pass there is hardly any.
          for (int i = 0; i < 26; i++, t += step_) {
            // Nothing is seen through what is already thick.
            if (float(i) >= steps.x || through < 0.01) break;
            vec3 q = eye + ray * t;
            float n = billow(q), thick = smokeAt(q, n);
            if (thick < 0.004) continue;
            // Bright where less of it lies towards the sun, dark in its folds and near the ground.
            float lit = clamp(0.36 + (n - billow(q + SUN * 15.0)) * 3.0 + (n - 0.5) * 0.9 + q.y * 0.0026, 0.0, 1.0);
            vec3 tone = mix(vec3(0.085, 0.080, 0.070), vec3(0.36, 0.335, 0.295), lit);
            float stop = 1.0 - exp(-thick * step_ * 0.06);
            sum += tone * stop * through;
            through *= 1.0 - stop;
          }
          return vec4(sum, through);
        }
        void main() {
          vec4 all = texture2D(color, vUv);
          vec3 c = all.rgb;
          float d = texture2D(depth, vUv).r;
          vec3 p = worldAt(vUv, min(d, 0.99999));
          vec3 ray = p - eye;
          float far = d >= 1.0 ? 3000.0 : length(ray);
          ray = normalize(ray);
          if (steps.y > 0.0 && d < 1.0 && all.a < 0.985) {
            vec3 r = normalize(vec3(ray.x, abs(ray.y) + 0.004, ray.z) + (vec3(texture2D(detail, p.xz / 3.1 + time * 0.006).rgb) - 0.5) * vec3(0.03, 0.0, 0.03));
            vec4 m = mirrored(p, r, far);
            c += (m.rgb - softSky(r) * 0.74) * (1.0 - all.a) * m.a;
            c = max(c, 0.0);
          }
          if (steps.z > 0.0 && d < 1.0) c *= mix(0.30, 1.0, contact(farAt(d)));

          // Towards the edge of the map only the colours of the land are left: grass, dry grass and mud run into each other.
          if (d < 1.0) c = mix(c, blot(p.xz), haze * pow(1.0 - smoothstep(-55.0, 105.0, inside(p)), 1.9));

          // Damp air: thicker near the ground, paler towards the sun.
          float toSun = pow(max(dot(ray, SUN), 0.0), 4.0);
          vec3 air = mix(vec3(0.33, 0.335, 0.33), vec3(0.80, 0.64, 0.45), toSun * 0.7);
          if (d < 1.0) {
            float a = max(eye.y, 0.0) / 55.0, b = max(p.y, -2.0) / 55.0;
            float thick = abs(a - b) < 0.01 ? exp(-a) : (exp(-b) - exp(-a)) / (a - b);
            c = mix(c, air, (1.0 - exp(-pow(far * thick / 620.0, 1.55))) * 0.92);
          }
          // Mist lies in the low places and over the river, in slow banks.
          float roof = 0.9 + 1.5 * texture2D(detail, p.xz / 210.0 + time * vec2(0.0011, 0.0004)).a;
          // Judged over a wide area, so that it gathers in valleys and not in every trench.
          vec2 at = clamp(p.xz / FIELD, 0.02, 0.98), o = vec2(13.0, 5.0) / FIELD;
          float level = (texture2D(levels, at + o).r + texture2D(levels, at - o).r + texture2D(levels, at + vec2(-o.x, o.y) * 0.6).r + texture2D(levels, at + vec2(o.x, -o.y) * 0.6).r) * 0.25;
          float low = smoothstep(0.35, -0.95, level);
          float banks = smoothstep(0.42, 0.66, texture2D(detail, p.xz / 160.0 - time * vec2(0.0016, 0.0003)).a * 0.7 + texture2D(detail, p.xz / 47.0 + time * vec2(0.003, 0.0)).a * 0.3);
          float deep = max(roof - max(p.y, level - 0.2), 0.0) / max(abs(ray.y), 0.09);
          float mist = d < 1.0 ? (1.0 - exp(-min(deep, far) * 0.05 * low * (0.12 + banks))) : 0.0;
          c = mix(c, air * 1.12, min(mist, mix(0.5, 0.26, smoothstep(0.35, 0.8, -ray.y))) * smoothstep(25.0, 130.0, far));

          vec4 bank = smoke(ray, far);
          // A long way off it pales into the air like everything else.
          bank.rgb = mix(bank.rgb, air * 0.9 * (1.0 - bank.a), (1.0 - exp(-pow(smokeFar / 780.0, 1.6))) * 0.8);
          // Land beyond the edge, and the sky low above it, never show through or over the smoke.
          float lost = d < 1.0 ? smoothstep(45.0, -50.0, toRim(p.xz)) : smoothstep(0.10, -0.02, ray.y), dimmed = lost > 0.0 ? 0.86 + 0.28 * billow(p) : 1.0;
          vec3 dim = mix(vec3(0.235, 0.22, 0.195), air * 0.9, (1.0 - exp(-pow(far / 1300.0, 1.6))) * 0.7) * dimmed;
          c = mix(c, mix(c, dim, lost) * bank.a + bank.rgb, haze);

          // Film: a soft shoulder that leaves everything below paper white alone.
          vec3 x = max(c, 0.0) * 1.26;
          // A little more depth in the darks.
          x = mix(x, x * x / (x + 0.018), 0.55);
          x = mix(x, 0.72 + 0.28 * (1.0 - exp(-(x - 0.72) / 0.28)), step(0.72, x));
          float grey = dot(x, vec3(0.2126, 0.7152, 0.0722));
          x = mix(vec3(grey), x, 1.04);
          vec2 q = vUv - 0.5;
          x *= 1.0 - 0.22 * smoothstep(0.35, 0.85, length(q * vec2(1.0, 0.9)));
          vec3 s = mix(x * 12.92, 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x));
          gl_FragColor = vec4(s + (hash1(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
        }`,
    })
  }

  /** The edge of the map is out of focus. How far a place is from the edge counts, not where it is on the screen. */
  get lens_() {
    return this.blurring ??= new ShaderMaterial({
      uniforms: Object.assign(this.uniforms, { done: { value: null }, pixel: { value: new Vector2() } }),
      vertexShader: flat, depthTest: false,
      fragmentShader: /* glsl */ `
        ${this.space}
        uniform sampler2D done;
        uniform vec2 pixel;
        float blurred(vec2 uv) {
          float d = texture2D(depth, uv).r;
          if (d >= 1.0) return 1.0;
          vec3 p = worldAt(uv, d);
          float edge = inside(p);
          // What is close to the eye stays sharp, unless it is off the map.
          return pow(1.0 - smoothstep(-70.0, 190.0, edge), 2.1) * max(smoothstep(12.0, 170.0, distance(p, eye)), smoothstep(16.0, -14.0, edge));
        }
        void main() {
          vec3 own = texture2D(done, vUv).rgb;
          float mine = blurred(vUv);
          float wide = mine * 0.007 / pixel.y;
          // The sky only near the horizon, so that the land runs into it softly.
          bool high = texture2D(depth, vUv).r >= 1.0 && normalize(worldAt(vUv, 0.9999) - eye).y > 0.16;
          if (wide < 0.6 || high) {
            // Far things are only a few pixels large, so their edges are drawn crisply, never beyond what lies around them.
            float d = texture2D(depth, vUv).r, crisp = d < 1.0 ? smoothstep(90.0, 420.0, farAt(d)) * 0.62 : 0.0;
            if (crisp > 0.0) {
              vec3 n = texture2D(done, vUv + vec2(0.0, pixel.y)).rgb, s = texture2D(done, vUv - vec2(0.0, pixel.y)).rgb;
              vec3 e = texture2D(done, vUv + vec2(pixel.x, 0.0)).rgb, w = texture2D(done, vUv - vec2(pixel.x, 0.0)).rgb;
              vec3 lo = min(own, min(min(n, s), min(e, w))), hi = max(own, max(max(n, s), max(e, w))), room = (hi - lo) * 0.3 + 0.012;
              own = clamp(own + (own - (n + s + e + w) * 0.25) * crisp * 1.6, lo - room, hi + room);
            }
            gl_FragColor = vec4(own, 1.0);
            return;
          }
          // Squares, so that lights spread the way they do in a lens.
          vec3 sum = own * own;
          float all = 1.0, start = hash1(gl_FragCoord.xy) * 6.283;
          for (int i = 1; i < 64; i++) {
            if (float(i) >= steps.w) break;
            float t = sqrt(float(i) / steps.w), a = start + float(i) * 2.39996;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * t * wide * pixel;
            // What is sharp does not smear into what is not.
            float w = clamp(blurred(uv) / mine, 0.04, 1.0);
            vec3 s = texture2D(done, uv).rgb;
            sum += s * s * w; all += w;
          }
          gl_FragColor = vec4(sqrt(sum / all), 1.0);
        }`,
    })
  }

  pass(material, target) {
    this.screen.material = material
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.stage, this.lens)
    this.renderer.setRenderTarget(null)
  }

  /** Follow src/quality.js. The sizes of the picture itself are seen to by `resize`. */
  refine() {
    this.steps ??= { value: new Vector4() }
    this.steps.value.set(quality.smoke, quality.mirror, quality.contact, quality.lens)
    for (const name of ['far', 'near']) {
      const size = Math.min(quality[name], this.renderer.capabilities.maxTextureSize)
      if (this[name]?.size === size) continue
      this[name]?.target.dispose()
      this[name] = this.shadowMap(size, name)
      shared.shadowTexels.value[name === 'far' ? 'z' : 'w'] = 1 / size
    }
  }

  shadowMap(size, name) {
    const depthTexture = new DepthTexture(size, size, UnsignedIntType)
    depthTexture.compareFunction = LessEqualCompare
    depthTexture.minFilter = depthTexture.magFilter = LinearFilter
    const target = new WebGLRenderTarget(size, size, { depthTexture, format: RedFormat })
    shared[name === 'far' ? 'shadowFar' : 'shadowNear'].value = depthTexture
    return { size, name, target, camera: new OrthographicCamera(-1, 1, 1, -1, 1, 2000), at: new Vector3(NaN), radius: 0 }
  }

  /** Aim a shadow map at a point. Answers whether it has to be drawn again. */
  aim(map, centre, radius) {
    const { camera, size } = map
    camera.position.copy(SUN).multiplyScalar(1000)
    camera.up.set(0, 1, 0)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    // Whole texels only, or the shadows would crawl as the camera moves.
    const texel = (radius * 2) / size
    const c = centre.clone().applyMatrix4(camera.matrixWorldInverse)
    c.x = Math.round(c.x / texel) * texel
    c.y = Math.round(c.y / texel) * texel
    if (map.radius === radius && Math.hypot(c.x - map.at.x, c.y - map.at.y) < radius * 0.12) return false
    map.at.set(c.x, c.y, 0)
    map.radius = radius
    camera.left = c.x - radius; camera.right = c.x + radius; camera.bottom = c.y - radius; camera.top = c.y + radius
    camera.updateProjectionMatrix()
    const m = shared[map.name === 'far' ? 'shadowFarMatrix' : 'shadowNearMatrix'].value
    m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse)
    shared.shadowTexels.value[map.name === 'far' ? 'x' : 'y'] = texel
    return true
  }

  /** Draw the depth of `world` as the sun sees it. */
  drawShadow(map, world, arrange) {
    arrange(map.camera)
    const swapped = []
    world.traverse((m) => {
      if (!m.isMesh) return
      swapped.push([m, m.material, m.visible])
      if (m.userData.depth) m.material = m.userData.depth
      else m.visible = false
    })
    this.renderer.setRenderTarget(map.target)
    this.renderer.clear()
    this.renderer.render(world, map.camera)
    this.renderer.setRenderTarget(null)
    for (const [m, material, visible] of swapped) { m.material = material; m.visible = visible }
  }

  resize(width, height) {
    const { samples } = quality, half = quality.contact ? 1 : 0, lens = quality.lens ? 1 : 0, made = `${width} ${height} ${samples} ${half} ${lens}`
    if (this.made === made) return
    this.made = made
    this.main?.dispose(); this.half?.dispose(); this.done?.dispose()
    // What a level does without takes no room.
    this.done = new WebGLRenderTarget(lens ? width : 1, lens ? height : 1, { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter })
    this.main = new WebGLRenderTarget(width, height, { type: HalfFloatType, samples, depthTexture: new DepthTexture(width, height, UnsignedIntType), minFilter: LinearFilter, magFilter: LinearFilter })
    this.half = new WebGLRenderTarget(half ? width >> 1 : 1, half ? height >> 1 : 1, { type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter })
    this.uniforms.color.value = this.main.texture
    this.uniforms.depth.value = this.main.depthTexture
    this.uniforms.shade.value = this.half.texture
  }

  /** `soft`: whether the edge of the map is hidden. */
  draw(world, camera, soft = true) {
    const u = this.uniforms
    this.renderer.setRenderTarget(this.main)
    this.renderer.clear()
    this.renderer.render(world, camera)
    u.back.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert()
    u.projectionMatrix_.value.copy(camera.projectionMatrix)
    u.viewMatrix_.value.copy(camera.matrixWorldInverse)
    u.eye.value.copy(camera.position)
    u.clip.value.set(camera.near, camera.far)
    u.lensHeight.value = 2 * Math.tan((camera.fov * Math.PI) / 360)
    u.texel.value.set(1 / this.half.width, 1 / this.half.height)
    if (quality.contact) this.pass(this.shadeMaterial, this.half)
    u.haze.value = soft ? 1 : 0
    if (!soft || !quality.lens) return this.pass(this.finish, null)
    const lens = this.lens_
    this.pass(this.finish, this.done)
    u.done.value = this.done.texture
    u.pixel.value.set(1 / this.done.width, 1 / this.done.height)
    this.pass(lens, null)
  }
}

export const MIDDLE = new Vector3(WIDE / 2, 0, DEEP / 2)
