// How long a picture takes. Start `npm run dev` first. Usage: node scripts/pace.mjs [weak] [phone] [cpu=4] [quality=low] [place ...]
// `weak` draws with the graphics built into the processor, `phone` on a small, dense screen, `cpu=4` with a processor four times slower.
import { chromium } from 'playwright-core'
const said = process.argv.slice(2), has = (name) => said.includes(name), value = (name) => said.find((a) => a.startsWith(`${name}=`))?.split('=')[1]
const views = { field: 'field', zoom1: { x: 700, z: 800, far: 800, turn: 0.2, tilt: 0.7 }, zoom2: { x: 620, z: 700, far: 450, turn: 0.2, tilt: 0.6 }, town: 'town', battle: 'battle', trench: 'trench', river: 'river' }
const wanted = said.filter((a) => a in views)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', ...(has('weak') ? ['--force_low_power_gpu'] : [])] })
const page = await browser.newPage(has('phone') ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1920, height: 1080 } })
page.on('pageerror', (e) => console.log(e.message))
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/warning X\d+/.test(m.text()) && console.log(m.text().slice(0, 600)))
if (value('cpu')) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +value('cpu') })
const opened = Date.now()
await page.goto(`http://localhost:${process.env.PORT ?? 5291}/${value('quality') ? `?quality=${value('quality')}` : ''}`)
await page.waitForFunction(() => window.measured?.ready, null, { timeout: 180000 })
console.log(`ready after ${((Date.now() - opened) / 1000).toFixed(1)} s on`, await page.evaluate(() => { const gl = document.getElementById('field').getContext('webgl2'); return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) }))
for (const name of wanted.length ? wanted : ['field', 'zoom2', 'battle', 'river']) {
  await page.evaluate((p) => look(p), views[name])
  await page.waitForTimeout(1800)
  const r = await page.evaluate(() => new Promise((done) => { measured.frames.length = measured.work.length = 0; setTimeout(() => {
    const sorted = (list) => list.slice(3).sort((a, b) => a - b), f = sorted(measured.frames), w = sorted(measured.work), c = document.getElementById('field')
    done([f[f.length >> 1], f[Math.floor(f.length * 0.95)], w[w.length >> 1], measured.triangles / 1e6, `${c.width}x${c.height}`, measured.quality ?? ''])
  }, 2500) }))
  console.log(name.padEnd(7), `middle ${r[0].toFixed(1)} ms (${(1000 / r[0]).toFixed(0)} a second), slow ${r[1].toFixed(1)} ms, script ${r[2].toFixed(1)} ms, ${r[3].toFixed(1)} M triangles, ${r[4]} ${r[5]}`)
}
await browser.close()
