// Where the concrete roads run: for every square metre the way along the road and the distance from its middle,
// so that the ground shader can lay slabs that follow each bend.
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three'
import { DEEP, WIDE } from './field.js'

/** How far beside a road its numbers still reach, in metres. */
const MARGIN = 2

/** Four numbers for each square metre: metres along the road, metres from its middle, half its width (0: no concrete), heading. */
export function paving(roads) {
  const data = new Float32Array(WIDE * DEEP * 4)
  const near = new Float32Array(WIDE * DEEP).fill(1e9)
  const taken = new Uint8Array(WIDE * DEEP)
  roads.filter((r) => r.paved).forEach((road, n) => {
    let along = 0
    for (let k = 0; k < road.points.length - 1; k++) {
      const [ax, az] = road.points[k], [bx, bz] = road.points[k + 1]
      const long = Math.hypot(bx - ax, bz - az)
      if (long < 0.01) continue
      const dx = (bx - ax) / long, dz = (bz - az) / long, r = road.half + MARGIN
      for (let j = Math.max(Math.floor(Math.min(az, bz) - r), 0); j <= Math.min(Math.max(az, bz) + r, DEEP - 1); j++) {
        for (let i = Math.max(Math.floor(Math.min(ax, bx) - r), 0); i <= Math.min(Math.max(ax, bx) + r, WIDE - 1); i++) {
          const x = i + 0.5 - ax, z = j + 0.5 - az, u = x * dx + z * dz, v = z * dx - x * dz
          const past = Math.max(-u, u - long, 0), d = Math.hypot(past, v)
          if (d > r) continue
          const c = j * WIDE + i, own = taken[c] === n + 1
          if (taken[c] && !own) {
            // Two roads meet: the one laid first goes on, and here it has no edge.
            if (d < road.half + 0.8 && Math.abs(data[c * 4 + 1]) < data[c * 4 + 2] + 0.8) { data[c * 4 + 2] += 3; continue }
            if (Math.abs(data[c * 4 + 1]) < data[c * 4 + 2] || d > road.half + 0.8) continue
          }
          if (own && d >= near[c]) continue
          near[c] = d
          taken[c] = n + 1
          data.set([along + u, v, road.half, Math.atan2(dz, dx)], c * 4)
        }
      }
      along += long
    }
  })
  const t = new DataTexture(data, WIDE, DEEP, RGBAFormat, FloatType)
  t.minFilter = t.magFilter = NearestFilter
  t.needsUpdate = true
  return t
}
