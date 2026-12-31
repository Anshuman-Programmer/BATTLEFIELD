// What each part of a picture costs the graphics card, in milliseconds. Start `npm run dev` first.
// With `without` it leaves out one sort of thing after the other instead, to show what each costs.
// Usage: node scripts/passes.mjs [strong] [without] [views=battle,field] [high medium low lowest] [low:{"smoke":4} ...]: levels of src/quality.js, with changes if need be.
import { chromium } from 'playwright-core'
const said = process.argv.slice(2), strong = said.includes('strong'), places = (said.find((a) => a.startsWith('views='))?.slice(6) ?? 'battle,field').split(',')
const without = said.includes('without')
const sets = said.filter((a) => a !== 'strong' && a !== 'without' && !a.startsWith('views='))
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', ...(strong ? [] : ['--force_low_power_gpu'])] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
page.on('pageerror', (e) => console.log(e.message))
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/warning X\d+/.test(m.text()) && console.log(m.text().slice(0, 900)))
await page.goto(`http://localhost:${process.env.PORT ?? 5291}/?quality=lowest`)
await page.waitForFunction(() => window.measured?.ready, null, { timeout: 90000 })
await page.evaluate(() => {
  const { renderer } = frame, gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), render = renderer.render.bind(renderer), open = []
  if (!ext) throw new Error('no timers')
  window.spent = {}
  renderer.render = (scene, camera) => {
    const name = scene === world ? (camera === frame.far.camera ? 'wide shadow' : camera === frame.near.camera ? 'near shadow' : 'scene') : frame.screen.material === frame.shadeMaterial ? 'contact' : frame.screen.material === frame.finish ? 'finish' : frame.screen.material === frame.blurring ? 'lens' : 'other'
    const query = gl.createQuery()
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query); render(scene, camera); gl.endQuery(ext.TIME_ELAPSED_EXT)
    open.push([name, query, spent])
    while (open.length && gl.getQueryParameter(open[0][1], gl.QUERY_RESULT_AVAILABLE)) { const [n, q, to] = open.shift(); (to[n] ??= []).push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q) }
  }
})
/** Hide one sort of thing and show all others. */
const hide = (sort) => page.evaluate((sort) => {
  const living = new Set(troops.kinds.flatMap((k) => k.meshes)), dead = new Set(troops.bodies.meshes)
  for (const m of world.children) {
    const a = m.geometry.attributes, is = living.has(m) ? 'living' : dead.has(m) ? 'dead' : a.spot ? 'grass' : a.chunk ? 'ground' : a.start ? 'smoke' : m === frame.sky ? 'sky' : m === troops.shades.mesh ? 'shades' : a.i0 ? 'things' : 'houses'
    m.material.visible = is !== sort
  }
}, sort)
for (const place of places) for (const set of sets.length ? sets : ['high', 'medium', 'low', 'lowest']) {
  const i = set.indexOf(':'), name = i < 0 ? set : set.slice(0, i), own = i < 0 ? {} : JSON.parse(set.slice(i + 1))
  await page.evaluate(([p, n, o]) => { look(p); setQuality(n, o) }, [place, name, own])
  for (const sort of without ? ['', 'ground', 'things', 'houses', 'grass', 'living', 'dead', 'shades', 'smoke', 'sky'] : ['']) {
  await hide(sort)
  await page.waitForTimeout(sort ? 250 : 700)
  await page.evaluate(() => { spent = {}; measured.frames.length = 0 })
  await page.waitForTimeout(without ? 900 : 1400)
  const parts = await page.evaluate(() => { const n = spent.scene?.length || 1; return Object.entries(spent).filter(([k]) => k !== 'other').map(([k, l]) => [k, [...l].sort((a, b) => a - b)[l.length >> 1], l.length / n]) })
  // What is not drawn for every picture counts for its share.
  console.log(place.padEnd(7), parts.reduce((s, [, ms, often]) => s + ms * often, 0).toFixed(1).padStart(6), 'ms:', parts.map(([k, ms, often]) => `${k} ${ms.toFixed(1)}${often < 0.95 ? ` (${often.toFixed(2)})` : ''}`).join(', '), '|', set, sort && `without ${sort}`)
  }
}
await browser.close()
