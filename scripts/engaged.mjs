// How many are close enough to fire, and how many do? Usage: node scripts/engaged.mjs [seconds]
import { readFileSync } from 'node:fs'
import { Field, ROLE, STATE, UNIT } from '../src/field.js'
const f = new Field(new WebAssembly.Module(readFileSync(new URL('../src/sim.wasm', import.meta.url))), 7)
f.plan(); const n = f.deploy(7); f.step(1100); f.shots()
const fired = new Set(), near = [new Map(), new Map()], secs = +process.argv[2] || 20
let shots = 0
for (let t = 0; t < secs * 20; t++) {
  f.step(); shots += f.shots().length; f.events(); f.changes()
  const u = f.units()
  for (let i = 0; i < n; i++) if (u[i * UNIT.SIZE + UNIT.KICK] > 0.9) fired.add(i)
}
const u = f.units(), all = Array.from({ length: n }, (_, i) => ({ i, army: u[i * UNIT.SIZE], role: u[i * UNIT.SIZE + 1], state: u[i * UNIT.SIZE + 2], x: u[i * UNIT.SIZE + 3], z: u[i * UNIT.SIZE + 5] })).filter((p) => p.state !== STATE.DEAD)
for (const army of [0, 1]) {
  const own = all.filter((p) => p.army === army), foe = all.filter((p) => p.army !== army)
  const by = [60, 105, 150, 200, 260, 999].map((r) => own.filter((p) => foe.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < r)).length)
  console.log(`${army ? 'robots' : 'humans'} ${own.length}: a foe within 60/105/150/200/260/any m ${by.join('/')}; fired in ${secs} s: ${own.filter((p) => fired.has(p.i)).length}`)
}
console.log(`${(shots / secs).toFixed(0)} shots a second`)
