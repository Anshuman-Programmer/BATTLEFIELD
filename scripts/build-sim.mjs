// Compiles sim/ (Blood) to src/sim.wasm with the pinned toolchain. It is looked for in .tools/ here,
// then in the neighbouring warehouse project. BLOOD, BLOOD_CC and BLOOD_WASM_LD override it.
import { execFile } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { promisify } from 'node:util'

const root = fileURLToPath(new URL('..', import.meta.url))
const BLOOD_VERSION = '0.0.28'
const exe = process.platform === 'win32' ? '.exe' : ''
const homes = [join(root, '.tools'), join(root, '../robot-simaltion/.tools')]
const pinned = (path, fallback) => homes.map((home) => join(home, path)).find(existsSync) ?? fallback

const blood = process.env.BLOOD ?? pinned(`blood-${BLOOD_VERSION}/bin/blood${exe}`, 'blood')
const env = { ...process.env }
env.BLOOD_CC ??= pinned(`llvm-22.1.8/bin/clang${exe}`, 'clang')
env.BLOOD_WASM_LD ??= pinned(`llvm-22.1.8/bin/wasm-ld${exe}`, 'wasm-ld')

const start = promisify(execFile)
let failed = false
async function run(...args) {
  try {
    const { stdout, stderr } = await start(blood, args, { cwd: join(root, 'sim'), env, maxBuffer: 1 << 26 })
    return stdout + stderr
  } catch (e) {
    // Say it, but let whatever runs beside it finish and be heard too.
    failed = true
    return `FAILED: blood ${args.join(' ')}\n${e.stdout ?? ''}${e.stderr || e.message}\n`
  }
}

const version = await run('--version')
if (!version.includes(BLOOD_VERSION)) throw new Error(`need Blood ${BLOOD_VERSION}, found ${version}`)

// Two minutes of the whole battle take longer than the half minute a test usually gets.
const LONG = 'battlefield.robots leap trenches, nobody walks through a house, and the armies keep apart'
if (process.argv[2] === 'test') {
  process.stdout.write(await run('check'))
  // Lint and the tests do not depend on each other.
  for (const said of await Promise.all([run('lint'), run('test', '--release', `--timeout=${LONG}=120`)])) process.stdout.write(said)
} else {
  const out = join(root, 'src/sim.wasm')
  process.stdout.write(await run('build', 'battlefield', '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '-o', out))
  if (!failed) console.log(`src/sim.wasm ${(statSync(out).size / 1024).toFixed(1)} KB`)
}
process.exit(failed ? 1 : 0)
