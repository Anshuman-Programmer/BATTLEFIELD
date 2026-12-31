// Does the picture settle on the right level? Devices are played by a table: milliseconds each rung takes them.
import { guess, Keeper, RUNGS } from '../src/quality.js'
let failed = 0
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(ok ? 'ok    ' : 'FAILED', name, more) }
/** Run for so many seconds on a screen that shows a picture every `beat` ms. Answers the rungs it went through. */
function run(costs, from, seconds, beat = 1000 / 60, keeper = new Keeper(from)) {
  const way = [keeper.rung]
  for (let t = 0; t < seconds * 1000;) {
    const ms = Math.max(Math.ceil(costs[keeper.rung] / beat - 0.01), 1) * beat
    t += ms
    if (keeper.tell(ms)) way.push(keeper.rung)
  }
  return way
}
const last = (way) => way.at(-1)
let way = run(Array(8).fill(4), 0, 60)
check('a strong card keeps everything', way.length === 1)
way = run([150, 120, 70, 55, 30, 22, 14, 10], 0, 60)
check('a weak card gets down fast', last(way) >= 6 && way.length < 9, way.join(' '))
way = run([10, 9, 8, 7, 6, 5, 4, 3], 4, 90)
check('a good phone climbs up', last(way) === 0, way.join(' '))
way = run([60, 50, 30, 28, 12, 10, 8, 6], 4, 300)
check('a try that fails is not made again', last(way) === 4 && way.length === 3, way.join(' '))
way = run(Array(8).fill(10), 4, 300, 1000 / 30)
check('thirty pictures a second to save power do not cost quality', last(way) === 4, way.join(' '))
way = run([80, 70, 60, 50, 45, 40, 30, 25], 4, 30)
check('too slow even at the bottom: stay there', last(way) === 7, way.join(' '))
const keeper = new Keeper(2)
for (let i = 0; i < 9; i++) keeper.tell(5000)
check('a hidden page says nothing', keeper.rung === 2)
const level = (o) => RUNGS[guess(o)][0]
check('strong computer', level({ card: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Ti Direct3D11)' }) === 'high' && level({ card: 'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics)' }) === 'high' && level({ card: 'ANGLE (AMD, AMD Radeon RX 6700 XT)' }) === 'high')
check('graphics in the processor', level({ card: 'ANGLE (Intel, Intel(R) UHD Graphics 770)' }) === 'low' && level({ card: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)' }) === 'medium' && level({ card: 'ANGLE (AMD, AMD Radeon(TM) Graphics)' }) === 'medium')
check('phones', level({ card: 'Apple GPU', touch: true }) === 'low' && level({ card: 'Adreno (TM) 610', touch: true, memory: 3 }) === 'lowest')
check('no graphics card at all', guess({ card: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))' }) === 7)
process.exit(failed ? 1 : 0)
