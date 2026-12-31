// Draws what the simulation made as a plain map, shots/map.png, to check the layout without the renderer.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync, crc32 } from 'node:zlib'
import { Field, COLS, ROWS } from '../src/field.js'

const t0 = performance.now()
const field = new Field(new WebAssembly.Module(readFileSync('src/sim.wasm')), Number(process.argv[2] ?? 7))
console.log(`made in ${(performance.now() - t0).toFixed(0)} ms`, field.stats())
const { cells, props } = field.plan()
const tint = [[124, 132, 86], [110, 92, 74], [30, 24, 20], [190, 180, 160], [220, 90, 60], [80, 110, 130], [230, 220, 190], [60, 60, 70]]
const rgb = Buffer.alloc((COLS * 3 + 1) * ROWS)
const put = (i, j, c) => { if (i >= 0 && j >= 0 && i < COLS && j < ROWS) rgb.set(c, j * (COLS * 3 + 1) + 1 + i * 3) }
for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
  const k = j * COLS + i
  const [wet, grass, damage] = cells.ground.subarray(k * 4, k * 4 + 3)
  const h = cells.levels[k * 2]
  const east = cells.levels[(k + 1 < COLS * ROWS ? k + 1 : k) * 2]
  const light = Math.min(Math.max(1 + (h - east) * 0.9, 0.5), 1.4) * (1 - damage / 900)
  const g = grass / 255
  const ground = [90, 74, 60].map((v, n) => (v + (tint[0][n] - v) * g) * (1 - wet / 900))
  let c = cells.kinds[k] ? tint[cells.kinds[k]] : ground
  if (cells.levels[k * 2 + 1] > h + 0.03) c = [90, 105, 115]
  put(i, j, c.map((v) => Math.min(v * light, 255)))
}
const dot = [[250, 230, 90], [250, 160, 40], [40, 60, 30], [70, 50, 40], [50, 90, 40], [150, 120, 80], [130, 100, 60], [90, 30, 30], [25, 50, 30], [80, 90, 50], [20, 20, 20], [200, 200, 210], [210, 200, 150], [170, 130, 80], [250, 250, 250], [90, 70, 50]]
for (const p of props) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(Math.round(p.x * 2) + a, Math.round(p.z * 2) + b, dot[p.kind])
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}
const head = Buffer.alloc(13)
head.writeUInt32BE(COLS, 0); head.writeUInt32BE(ROWS, 4); head.set([8, 2, 0, 0, 0], 8)
mkdirSync('shots', { recursive: true })
writeFileSync('shots/map.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rgb)), chunk('IEND', Buffer.alloc(0))]))
