// Checks the module the site really ships, from outside, without the Blood tests' help.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { ARMY, DEEP, Field, FLIGHT, KIND, PLANE, PROP, STATE, UNIT, WIDE } from '../src/field.js'

const module = new WebAssembly.Module(readFileSync(new URL('../src/sim.wasm', import.meta.url)))
assert.deepEqual(WebAssembly.Module.imports(module), [], 'the simulation needs nothing from its host')

const field = new Field(module, 7)
const plan = field.plan()
const { cells } = plan

// Every cell holds sane numbers, and water never lies below the ground.
let water = 0, bad = 0
for (let i = 0; i < cells.kinds.length; i++) {
  const ground = cells.levels[i * 2], top = cells.levels[i * 2 + 1]
  if (!(ground > -8 && ground < 80 && top >= ground && top - ground < 4) || cells.kinds[i] >= KIND.length) bad++
  if (top > ground + 0.02) water++
}
assert.equal(bad, 0, 'cells out of range')
assert.ok(water / cells.kinds.length > 0.02 && water / cells.kinds.length < 0.15, `water covers ${(water / cells.kinds.length * 100).toFixed(1)}%`)

// Trees and fences stand on open ground, not in rivers, houses or trenches.
const kindAt = (x, z) => KIND[cells.kinds[Math.floor(z * 2) * cells.wide + Math.floor(x * 2)]]
for (const p of plan.props.filter((p) => [PROP.TREE, PROP.FIR, PROP.HEDGE, PROP.FENCE].includes(p.kind))) assert.equal(kindAt(p.x, p.z), 'open ground')

// A shell reports its event, changes only cells near it, and the page can follow along.
field.changes(); field.events()
field.explode(736, 704, 4)
const boxes = field.changes()
assert.ok(boxes.length > 0)
for (const b of boxes) assert.ok(b.x > 1408 && b.x + b.wide < 1536 && b.z > 1348 && b.z + b.deep < 1468, 'a change far from the shell')
const [event] = field.events()
assert.equal(event.kind, 0)
assert.equal(event.size, 4)
assert.equal(field.events().length, 0, 'events are told once')
assert.equal(field.changes().length, 0, 'changes are told once')

// Its crater fills over the next minutes.
const depth = () => field.ground(736, 704).water
const start = depth()
field.step(20 * 60)
const minute = depth()
field.step(20 * 180)
assert.ok(minute > start + 0.1 && depth() >= minute, `the crater fills: ${start.toFixed(2)}, ${minute.toFixed(2)}, ${depth().toFixed(2)}`)

// The armies come, fight, bomb each other, and every number that reaches the page is a number.
const war = new Field(module, 7)
const men = war.deploy(7)
assert.ok(men > 6400 && war.units().length === men * UNIT.SIZE, `${men} units`)
war.raid(ARMY.ROBOTS, 664, 684)
const seen = new Set(), flew = new Set()
for (let s = 0; s < 60; s++) {
  war.step(20)
  const units = war.units(), planes = war.planes()
  assert.ok(units.every(Number.isFinite) && planes.every(Number.isFinite), 'not a number')
  for (let i = 0; i < men; i++) {
    const o = i * UNIT.SIZE
    seen.add(units[o + UNIT.STATE])
    assert.ok(units[o + UNIT.X] >= 0 && units[o + UNIT.X] <= WIDE && units[o + UNIT.Z] >= 0 && units[o + UNIT.Z] <= DEEP, 'somebody left the field')
  }
  for (let i = 0; i < PLANE.MOST; i++) flew.add(planes[i * PLANE.SIZE + PLANE.STATE])
  for (const shot of war.shots()) assert.ok(shot.kind <= 6 && shot.time > 0)
}
for (const state of [STATE.HOLD, STATE.MARCH, STATE.JUMP, STATE.DEAD]) assert.ok(seen.has(state), `nobody was in state ${state}`)
assert.ok(flew.has(FLIGHT.FLYING))
const score = war.score()
assert.ok(score.humans > 2900 && score.robots > 2900 && score.humansLost > 0 && score.robotsLost > 0, JSON.stringify(score))
assert.ok(plan.buildings.length >= 440, 'the villages have been built')

// Time a fresh field under fire, not the one above whose craters are full and which has nothing left to do.
const busy = new Field(module, 8)
busy.plan()
for (let i = 0; i < 60; i++) busy.explode(684 + (i * 37) % 160, 484 + (i * 53) % 300, 3 + (i % 3))
const t = performance.now()
busy.step(2000)
const tick = (performance.now() - t) / 2000
assert.ok(tick < 5, `a tick takes ${tick} ms`)
console.log(`ok: ${plan.buildings.length} buildings, ${plan.stats.posts} places to fire from, ${plan.stats.craters} craters, tick ${tick.toFixed(4)} ms with 60 fresh craters`)
