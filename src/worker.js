// Runs the Blood simulation on its own thread, on a fixed tick, and reports only what changed.
import wasmUrl from './sim.wasm?url'
import { Field } from './field.js'

const TICK_MS = 50
let field, nextAt = 0, tracks = 0, propsSeen = 0, stepMs = 0

function report() {
  const boxes = field.changes(), events = field.events(), stats = field.stats()
  const said = { type: 'tick', boxes, events, stats }
  // The armies: where everybody is, what they fired, how it stands.
  said.units = field.units()
  said.shots = field.shots()
  said.score = field.score()
  said.planes = field.planes()
  if (events.some((e) => e.kind > 0 && e.kind < 5)) said.buildings = field.buildings()
  if (stats.propsChanged !== propsSeen) { propsSeen = stats.propsChanged; said.props = field.props() }
  if (stats.tracks > tracks) { said.tracks = field.tracks(tracks, stats.tracks); tracks = stats.tracks }
  said.stats.stepMs = stepMs
  postMessage(said, [said.units.buffer, said.planes.buffer, ...boxes.flatMap((b) => [b.levels.buffer, b.ground.buffer, b.kinds.buffer])])
}

function loop() {
  const now = performance.now()
  if (now - nextAt > TICK_MS * 4) nextAt = now
  while (nextAt <= now) {
    const t = performance.now()
    field.step()
    stepMs += (performance.now() - t - stepMs) * 0.05
    report()
    nextAt += TICK_MS
  }
  setTimeout(loop, Math.max(0, nextAt - performance.now()))
}

onmessage = async ({ data }) => {
  if (data.type === 'explode') field.explode(data.x, data.z, data.r)
  if (data.type === 'raid') field.raid(data.army, data.x, data.z)
  // While a film is made, the picture says when the next tick is due.
  if (data.type === 'step') { const t = performance.now(); field.step(); stepMs += (performance.now() - t - stepMs) * 0.05; report(); return postMessage({ type: 'stepped' }) }
  if (data.type === 'ground') postMessage({ type: 'ground', at: field.ground(data.x, data.z) })
  if (data.type !== 'start') return
  const module = await WebAssembly.compile(await (await fetch(wasmUrl)).arrayBuffer())
  field = new Field(module, data.seed)
  // The fighting has gone on for a while when the visitor arrives.
  const army = field.deploy(data.seed)
  for (let i = 0; i < 360; i++) field.step()
  const plan = field.plan()
  plan.army = army
  field.changes()
  propsSeen = plan.stats.propsChanged
  tracks = plan.stats.tracks
  postMessage({ type: 'ready', plan })
  nextAt = performance.now()
  if (!data.film) loop()
}
