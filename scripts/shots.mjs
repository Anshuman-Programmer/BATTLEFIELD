// Opens the running site in real Chrome and saves screenshots to shots/. Start `npm run dev` first.
// Usage: node scripts/shots.mjs [place ...]. A place is a button's name, or name=x,z,far,turn,tilt.
// `blast` shows a shell as it goes off and two seconds later, `barrage` a town after thirty of them.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const all = ['battle', 'field', 'trench', 'strip', 'town', 'street', 'river', 'farm', 'hills', 'north', 'south', 'rear', 'camp']
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : all
mkdirSync('shots', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let failed = false
// One page for all: each page holds a few hundred megabytes on the graphics card.
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
const said = new Set()
const complain = (m) => { failed = true; if (!said.has(m)) console.log(m.slice(0, 1800)); said.add(m) }
page.on('pageerror', (e) => complain(e.message))
// Notes from Direct3D's compiler (X3595 and the like) are not faults.
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/warning X\d+/.test(m.text()) && complain(m.text()))
const opened = Date.now()
await page.goto(`http://localhost:${process.env.PORT ?? 5291}/?quality=${process.env.QUALITY ?? 'high'}`)
try {
  await page.waitForFunction(() => window.measured?.ready, null, { timeout: 30000 })
  const loaded = Date.now() - opened
  await page.keyboard.press('h')
  for (const want of wanted) {
    const [name, numbers] = want.split('=')
    if (name === 'blast') {
      await page.evaluate(() => { look({ x: 734, z: 830, far: 70, turn: 0.2, tilt: 0.3 }) })
      // Taking a picture takes a while, so every moment gets a shell of its own.
      for (const [i, wait] of [[1, 150], [2, 420], [3, 1100], [4, 3200]]) {
        await page.evaluate(() => shell(734, 830, 4.2))
        await page.waitForTimeout(wait)
        await page.screenshot({ path: `shots/blast-${i}.png` })
        await page.waitForTimeout(2500)
      }
      continue
    }
    if (name === 'ways') {
      // Every kind of blast side by side, a moment after they go off and once the earth has fallen.
      const ways = ['plain', 'fountain', 'fan', 'black', 'fire', 'white', 'double', 'water', 'road']
      await page.evaluate(() => look({ x: 748, z: 886, far: 175, turn: 0, tilt: 0.2 }))
      await page.waitForTimeout(1500)
      for (const [i, wait] of [[1, 260], [2, 900], [3, 2600]]) {
        await page.evaluate((w) => w.forEach((way, i) => show(way, 692 + i * 14, 888)), ways)
        await page.waitForTimeout(wait)
        await page.screenshot({ path: `shots/ways-${i}.png` })
        await page.waitForTimeout(6000)
      }
      continue
    }
    if (name === 'barrage') {
      await page.evaluate(() => { look({ x: 744, z: 690, far: 120, turn: 0.3, tilt: 0.42 }); for (let i = 0; i < 30; i++) setTimeout(() => shell(719 + (i * 37) % 60, 662 + (i * 23) % 50, 3 + (i % 4)), i * 60) })
      await page.waitForTimeout(2300)
      await page.screenshot({ path: 'shots/barrage-1.png' })
      await page.waitForTimeout(8000)
      await page.screenshot({ path: 'shots/barrage-2.png' })
      continue
    }
    if (name.startsWith('watch-')) {
      // Close to one of them, a moment after the camera has got there.
      await page.evaluate((n) => watch(n), name.slice(6))
      // A flight needs some seconds to get here.
      await page.waitForTimeout(name === 'watch-bomber' ? 9500 : 2600)
      await page.screenshot({ path: `shots/${name}.png` })
      continue
    }
    if (name === 'bodies') {
      // Shells among the robots nearest to the camera: thrown, then at rest.
      await page.evaluate(() => { look('battle'); const { x, z } = near(); look({ x, z, far: 21, turn: -0.9, tilt: 0.5 }); for (let i = 0; i < 5; i++) setTimeout(() => shell(x + (i * 5) % 12 - 6, z + (i * 7) % 14 - 7, 2.6), i * 90) })
      for (const [i, wait] of [[1, 450], [2, 500], [3, 5000]]) { await page.waitForTimeout(wait); await page.screenshot({ path: `shots/bodies-${i}.png` }) }
      continue
    }
    if (name === 'raid') {
      await page.evaluate(() => { look({ x: 764, z: 762, far: 210, turn: -0.5, tilt: 0.3 }); raid(0, 784, 842) })
      for (const [i, wait] of [[1, 8300], [2, 2600], [3, 900]]) { await page.waitForTimeout(wait); await page.screenshot({ path: `shots/raid-${i}.png` }) }
      continue
    }
    if (name === 'speed') {
      // Seconds are counted by the browser itself, with nothing else running on the page.
      console.log(`speed ready to look at after ${(loaded / 1000).toFixed(1)} s`)
      // The first moments, while the graphics card still gets everything ready, count on their own.
      for (const [n, place] of [all[0], ...all].entries()) {
        if (!n) console.log('speed first moments:')
        await page.evaluate((p) => look(p), place)
        await page.waitForTimeout(n ? 700 : 0)
        const frames = await page.evaluate(() => new Promise((done) => { measured.frames.length = 0; setTimeout(() => done([...measured.frames].slice(3).sort((a, b) => a - b)), 1500) }))
        console.log(`speed ${place.padEnd(7)} ${(1000 / (frames.reduce((a, b) => a + b, 0) / frames.length)).toFixed(0)} frames a second, slowest ${frames.at(-1).toFixed(0)} ms, ${(await page.evaluate(() => measured.triangles) / 1e6).toFixed(1)} M triangles`)
      }
      continue
    }
    const [x, z, far, turn, tilt] = (numbers ?? '').split(',').map(Number)
    await page.evaluate((p) => look(p), numbers ? { x, z, far, turn, tilt } : name)
    // Six drawn frames: enough for the shadow maps and the detail levels to settle.
    await page.evaluate(() => new Promise((done) => { let n = 6; const next = () => (n-- ? requestAnimationFrame(next) : done()); next() }))
    await page.screenshot({ path: `shots/${name}.png` })
  }
  console.log(await page.evaluate(() => ({ counts: measured.counts, stats: measured.stats, drawCalls: measured.drawCalls, triangles: measured.triangles })))
} catch (e) { complain(e.message) }
await browser.close()
process.exit(failed ? 1 : 0)
