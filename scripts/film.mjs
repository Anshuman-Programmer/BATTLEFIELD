// Makes the film: node scripts/film.mjs draft|final [shot ...]. Start `npm run dev` first.
// Draft and final are the same take; only the size differs. Pictures go straight to ffmpeg, what there is to hear to film/sounds.json.
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const [kind = 'draft', ...only] = process.argv.slice(2)
const [width, height, crf, ratio] = kind === 'final' ? [1920, 1080, 15, 1.5] : [640, 360, 24, 1.35]
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width, height } })
page.on('pageerror', (e) => { console.log('ERROR', e.message); process.exitCode = 1 })
page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)))
await page.goto(`http://localhost:${process.env.PORT ?? 5291}/?film`)
await page.waitForFunction(() => window.measured?.ready && window.makeFilm, null, { timeout: 60000 })
const names = await page.evaluate((o) => { makeFilm(o); return film.shots.map((s) => s.name) }, { width, height, ratio })
const out = `film/${kind}${only.length ? '-part' : ''}-silent.mp4`
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '30', '-i', '-', '-c:v', 'libx264', '-preset', kind === 'final' ? 'slow' : 'veryfast', '-crf', String(crf), '-maxrate', '22M', '-bufsize', '44M', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
const began = Date.now(), cuts = []
let frames = 0
for (const [i, name] of names.entries()) {
  if (only.length && !only.includes(name)) continue
  const count = await page.evaluate((i) => film.begin(i), i)
  cuts.push([name, frames / 30, count / 30])
  for (let n = 0; n < count; n++) {
    const picture = Buffer.from(await page.evaluate((q) => film.next(q), kind === 'final' ? 0.98 : 0.92), 'base64')
    if (!ff.stdin.write(picture)) await new Promise((r) => ff.stdin.once('drain', r))
    frames++
  }
  console.log(`${name.padEnd(8)} ${count} pictures, ${((Date.now() - began) / 1000).toFixed(0)} s so far`)
}
ff.stdin.end()
await new Promise((r) => ff.on('close', r))
writeFileSync('film/sounds.json', JSON.stringify({ long: frames / 30, cuts, sounds: await page.evaluate(() => film.sounds) }))
console.log(out, `${(frames / 30).toFixed(1)} s of film`, JSON.stringify(await page.evaluate(() => ({ score: measured.score, stepMs: measured.stats.stepMs, craters: measured.stats.craters }))))
await browser.close()
