// Lets the armies fight for some minutes without a picture and says how it goes. Usage: node scripts/war.mjs [minutes] [seed]
import { readFileSync } from 'node:fs'
import { Field, ROLE, STATE, UNIT } from '../src/field.js'

const [minutes = 6, seed = 7] = process.argv.slice(2).map(Number)
const field = new Field(new WebAssembly.Module(readFileSync(new URL('../src/sim.wasm', import.meta.url))), seed)
field.plan()
let t = performance.now()
console.log(`${field.deploy(seed)} units, deployed in ${(performance.now() - t).toFixed(0)} ms`)
const shots = [0, 0, 0, 0, 0, 0, 0], names = Object.keys(ROLE)
const stages = () => field.buildings().reduce((a, b) => (a[b.stage]++, a), [0, 0, 0, 0, 0])
console.log(`stages at the start ${stages()}`)
let worst = 0, total = 0, blasts = 0, boxes = 0
for (let s = 1; s <= minutes * 60; s++) {
  for (let k = 0; k < 20; k++) {
    t = performance.now(); field.step(); const took = performance.now() - t
    worst = Math.max(worst, took); total += took
    for (const x of field.shots()) shots[x.kind]++
    blasts += field.events().filter((e) => e.kind === 0).length
    boxes += field.changes().length
  }
  if (s % 30) continue
  const u = field.units(), n = u.length / UNIT.SIZE, x = [[], []], roles = [{}, {}]
  let jumps = 0
  for (let i = 0; i < n; i++) {
    const at = i * UNIT.SIZE, [army, role, state] = u.subarray(at)
    if (state === STATE.JUMP) jumps++
    if (state === STATE.DEAD) continue
    roles[army][names[role]] = (roles[army][names[role]] ?? 0) + 1
    if (state === STATE.MARCH) x[army].push(u[at + UNIT.X])
    for (let k = 3; k < 12; k++) if (!Number.isFinite(u[at + k])) throw new Error(`unit ${i} has no number at ${k}`)
  }
  const { humans, robots, humansLost, robotsLost, broken, stuck } = field.score()
  x[1].sort((a, b) => a - b)
  console.log(`${String(s).padStart(4)} s  humans ${humans} (lost ${humansLost})  robots ${robots} (lost ${robotsLost}, through ${broken})  stuck ${stuck}  jumping ${jumps}  robots at x ${[0, 0.25, 0.5, 0.75].map((q) => Math.round(x[1][Math.floor(q * x[1].length)] ?? 0)).join('/')}  tanks ${roles[0].ARMOUR ?? 0}:${roles[1].ARMOUR ?? 0} walkers ${roles[1].WALKER ?? 0}`)
}
const secs = minutes * 60
console.log(`a second: ${shots.map((n, i) => `${['rifle', 'robot', 'auto', 'tank', 'howitzer', 'rocket', 'bomb'][i]} ${(n / secs).toFixed(1)}`).join(', ')}; blasts ${(blasts / secs).toFixed(1)}, changed boxes a tick ${(boxes / secs / 20).toFixed(1)}`)
console.log(`tick ${(total / secs / 20).toFixed(2)} ms, worst ${worst.toFixed(1)} ms; craters ${field.stats().craters}, tracks ${field.stats().tracks}; stages ${stages()}`)
