// Tries every way to move the camera in real Chrome: mouse, keys, buttons and fingers. Start `npm run dev` first.
// Usage: node scripts/controls.mjs [folder for pictures]
import { chromium } from 'playwright-core'

const shots = process.argv[2]
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
let failed = 0
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(ok ? 'ok    ' : 'FAILED', name, more) }
page.on('pageerror', (e) => check('no errors', false, e.message))
const picture = (name) => shots && page.screenshot({ path: `${shots}/${name}.png` })
const rest = (ms = 350) => page.waitForTimeout(ms)
const at = () => page.evaluate(() => { const { x, z, far, turn, tilt } = view.goal; return { x, z, far, turn, tilt, who: followed() } })
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
/** Start from the same view, do something, and see what became of the camera. */
async function from(act, place = { x: 806, z: 560, far: 62, turn: -0.5, tilt: 0.4 }) {
  await page.evaluate((p) => look(p), place)
  await rest(150)
  const a = await at(); await act(); await rest(120)
  return [a, await at()]
}
const drag = async (dx, dy, button = 'left') => { await page.mouse.move(683, 380); await page.mouse.down({ button }); await page.mouse.move(683 + dx, 380 + dy, { steps: 6 }); await page.mouse.up({ button }) }
const hold = async (key, ms = 400) => { await page.keyboard.down(key); await rest(ms); await page.keyboard.up(key) }

await page.goto(`http://localhost:${process.env.PORT ?? 5291}/`)
await page.waitForFunction(() => window.measured?.ready, null, { timeout: 90000 })
await rest(900)
check('the hint shows on the first visit', await page.isVisible('#hint'))
await picture('desk')
let [a, b] = await from(() => drag(150, 60))
check('drag moves', far(a, b) > 3 && a.turn === b.turn, far(a, b).toFixed(1))
;[a, b] = await from(() => drag(150, 60, 'right'))
check('right-drag turns', far(a, b) < 0.01 && a.turn !== b.turn && a.tilt !== b.tilt)
;[a, b] = await from(async () => { await page.keyboard.down('Shift'); await drag(150, 0); await page.keyboard.up('Shift') })
check('Shift and drag turns', far(a, b) < 0.01 && a.turn !== b.turn)
;[a, b] = await from(() => page.mouse.wheel(0, -300))
check('wheel zooms in', b.far < a.far)
for (const [key, seen] of [['w', (a, b) => far(a, b) > 3], ['ArrowLeft', (a, b) => far(a, b) > 3], ['q', (a, b) => b.turn > a.turn], ['e', (a, b) => b.turn < a.turn], ['r', (a, b) => b.tilt > a.tilt], ['f', (a, b) => b.tilt < a.tilt], ['=', (a, b) => b.far < a.far], ['-', (a, b) => b.far > a.far]]) {
  ;[a, b] = await from(() => hold(key))
  check(`key ${key}`, seen(a, b))
  await rest(100)
  check(`key ${key} stops`, JSON.stringify(await at()) === JSON.stringify(b))
}
;[a, b] = await from(async () => { await page.hover('#camera [data-hold=Equal]'); await page.mouse.down(); await rest(500); await page.mouse.up(); await rest(200) })
check('zoom button', b.far < a.far * 0.7, (b.far / a.far).toFixed(2))
;[a, b] = await from(async () => { await page.focus('#camera [data-hold=KeyQ]'); await page.keyboard.press('Enter'); await rest(300) })
check('turn button from the keyboard', b.turn > a.turn)
;[a, b] = await from(async () => { await page.mouse.dblclick(500, 420); await rest(200) })
check('double click goes closer', b.far < a.far && far(a, b) > 1)

// Following: click somebody, turn, zoom, move away.
await page.evaluate(() => watch('human')); await rest(1500)
await page.evaluate(() => { const g = { ...view.goal }; look({ ...g, far: 30, tilt: 0.5 }) }); await rest(300)
const mark = await page.evaluate(() => {
  const c = document.getElementById('field').getBoundingClientRect(), list = []
  troops.pose.forEach((p, i) => { if (p.dead || troops.housed(i)) return; const v = view.camera.position.clone().set(p.x, p.y + 0.9, p.z), d = v.distanceTo(view.camera.position); v.project(view.camera); const x = ((v.x + 1) / 2) * c.width, y = ((1 - v.y) / 2) * c.height; if (v.z < 1 && x > 250 && x < 1150 && y > 180 && y < 600) list.push([d, x, y]) })
  return list.sort((p, q) => p[0] - q[0])[0]
})
if (mark) await page.mouse.click(mark[1], mark[2])
await rest(900)
a = await at()
check('click follows a fighter', a.who >= 0, `number ${a.who}`)
await picture('follow')
await drag(120, 0, 'right'); await page.mouse.wheel(0, 200); await rest(150); b = await at()
check('turning and zooming go on following', b.who === a.who && b.turn !== a.turn && b.far !== a.far)
await drag(150, 0); b = await at()
check('moving away lets go', b.who === -1)
await page.evaluate(() => watch('tank')); await rest(200); a = await at(); await page.keyboard.press('Escape')
check('Escape lets go', a.who >= 0 && (await at()).who === -1)
await page.keyboard.press('x'); await rest(100)
const holes = await page.evaluate(() => { window.sent = 0; const post = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, ...o) { if (m.type === 'explode') sent++; return post.call(this, m, ...o) }; return sent })
await page.mouse.click(683, 420); await rest(100)
check('clicks still drop shells', (await page.evaluate(() => sent)) === holes + 1 && (await at()).who === -1)
await page.keyboard.press('Escape')
check('Escape puts the shells away', (await page.getAttribute('#shell', 'aria-pressed')) === 'false')

// Fingers.
const touch = await page.context().newCDPSession(page)
const fingers = async (from, to) => {
  const point = ([x, y], id) => ({ x, y, id })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: from.map(point) })
  for (let k = 1; k <= 8; k++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: from.map(([x, y], i) => point([x + ((to[i][0] - x) * k) / 8, y + ((to[i][1] - y) * k) / 8], i)) })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
await page.setViewportSize({ width: 390, height: 844 }); await rest(500)
;[a, b] = await from(() => fingers([[200, 400]], [[120, 440]]))
check('one finger moves', far(a, b) > 1 && a.turn === b.turn)
;[a, b] = await from(() => fingers([[170, 400], [220, 400]], [[90, 400], [300, 400]]))
check('fingers apart zoom in', b.far < a.far * 0.5 && Math.abs(b.turn - a.turn) < 0.05, (b.far / a.far).toFixed(2))
;[a, b] = await from(() => fingers([[120, 400], [280, 400]], [[200, 320], [200, 480]]))
check('fingers round each other turn', Math.abs(Math.abs(b.turn - a.turn) - Math.PI / 2) < 0.2, (b.turn - a.turn).toFixed(2))
;[a, b] = await from(() => fingers([[150, 350], [250, 350]], [[150, 430], [250, 430]]))
check('two fingers down tilt', b.tilt > a.tilt)
check('nothing is held any more', await page.evaluate(() => view.held.size === 0 && view.keys.size === 0))
await page.evaluate(() => { document.getElementById('hint').hidden = false }); await picture('phone')
await page.evaluate(() => document.getElementById('known').click())
check('the hint goes and is remembered', !(await page.isVisible('#hint')) && (await page.evaluate(() => localStorage.getItem('knows-the-controls'))) === '1')
if (shots) { await page.setViewportSize({ width: 1920, height: 1080 }); await rest(500); await picture('wide') }
await browser.close()
console.log(failed ? `${failed} failed` : 'all fine')
process.exit(failed ? 1 : 0)
