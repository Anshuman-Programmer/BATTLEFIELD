// How long a picture takes in the zoomed-out views. Usage: node scripts/pace.mjs
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
page.on('pageerror', (e) => console.log(e.message))
await page.goto(`http://localhost:${process.env.PORT ?? 5291}/`)
await page.waitForFunction(() => window.measured?.ready, null, { timeout: 40000 })
const places = { field: 'field', zoom1: { x: 700, z: 800, far: 800, turn: 0.2, tilt: 0.7 }, zoom2: { x: 620, z: 700, far: 450, turn: 0.2, tilt: 0.6 }, town: 'town', battle: 'battle' }
for (const round of [1, 2]) for (const [name, place] of Object.entries(places)) {
  await page.evaluate((p) => look(p), place)
  await page.waitForTimeout(1000)
  const r = await page.evaluate(() => new Promise((done) => { measured.frames.length = 0; setTimeout(() => { const f = measured.frames.slice(3).sort((a, b) => a - b); done([f[f.length >> 1], f[Math.floor(f.length * 0.95)], measured.triangles / 1e6]) }, 2500) }))
  console.log(round, name.padEnd(7), `middle ${r[0].toFixed(1)} ms, slow ${r[1].toFixed(1)} ms, ${r[2].toFixed(1)} M triangles`)
}
await browser.close()
