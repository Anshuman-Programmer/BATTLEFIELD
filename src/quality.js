// How much there is to draw. It starts from what the device seems to be, then follows how long the pictures really take:
// a weak graphics card gets fewer pixels, simpler shapes far away and cheaper light, a strong one everything.

/**
 * From everything to the least. `top` and `budget`: pixels of the picture for each of the page, and millions of them in all. `samples`: for smooth
 * edges. `far` and `near`: sizes of the shadow maps, `taps` how often each is read, `every` how many pictures a near one lasts.
 * `smoke`, `mirror`, `contact`, `lens`: steps in the last passes (0: left out). `lean`: how many times further away than they are things count when
 * their shape is chosen. `ground`: the same for the mesh of the land. `rings` and `blades` of grass. `plain`: the ground without its finest bumps.
 * `rest`: whoever is out of sight moves only every so many pictures. `sharp`: anisotropy.
 */
export const LEVELS = {
  high: { floor: 1.35, top: 1.5, budget: 99, samples: 4, far: 4096, near: 2048, taps: 9, every: 1, smoke: 26, mirror: 44, contact: 12, lens: 64, lean: 1, ground: 1, rings: 3, blades: 9, plain: 0, rest: 1, sharp: 8 },
  medium: { floor: 1, top: 1.5, budget: 2.1, samples: 4, far: 2048, near: 2048, taps: 9, every: 2, smoke: 16, mirror: 28, contact: 8, lens: 24, lean: 1.5, ground: 2, rings: 3, blades: 6, plain: 0, rest: 2, sharp: 4 },
  low: { floor: 0.5, top: 1.4, budget: 1.2, samples: 0, far: 2048, near: 1024, taps: 5, every: 2, smoke: 10, mirror: 16, contact: 6, lens: 0, lean: 2.6, ground: 7, rings: 2, blades: 5, plain: 1, rest: 3, sharp: 2 },
  lowest: { floor: 0.4, top: 1.2, budget: 0.7, samples: 0, far: 1024, near: 1024, taps: 5, every: 3, smoke: 7, mirror: 0, contact: 0, lens: 0, lean: 3.6, ground: 14, rings: 1, blades: 4, plain: 1, rest: 4, sharp: 1 },
}
/** The steps between them: a level, and how much of its width and height is drawn. */
export const RUNGS = [['high', 1], ['high', 0.85], ['medium', 1], ['medium', 0.85], ['low', 1], ['low', 0.82], ['lowest', 1], ['lowest', 0.75]]

/** What holds now. Everybody reads it; only `use` writes it. */
export const quality = { name: 'high', scale: 1, ...LEVELS.high }
export const use = (rung) => { const [name, scale] = RUNGS[rung]; return Object.assign(quality, LEVELS[name], { name, scale }) }

/** Pixels of the picture for each pixel of the page. */
export function ratioFor(width, height, dense) {
  const { floor, top, budget, scale } = quality
  return Math.min(Math.min(Math.max(dense, floor), top), Math.sqrt((budget * 1e6) / Math.max(width * height, 1))) * scale
}

/** Where to begin on this device. `card` is what the graphics card calls itself. */
export function guess({ card = '', touch = false, memory = 8, cores = 8 }) {
  if (/swiftshader|llvmpipe|basic render|software/i.test(card)) return 7
  if (touch) return memory <= 3 || cores <= 4 ? 6 : 4
  if (/mali|adreno|powervr|videocore|intel.*(hd|uhd) graphics|intel.*gma/i.test(card)) return 4
  if (/intel(?!.*arc.*[ab]\d{3})|radeon(\(tm\))? (graphics|vega)|vega \d+ graphics|radeon \d{3}m/i.test(card)) return 3
  return memory <= 4 || cores <= 2 ? 3 : 0
}

const SLOW = 24, GOOD = 17.6
const at = (sorted, part) => sorted[Math.min(Math.floor(sorted.length * part), sorted.length - 1)]

/** Watches how long pictures take and climbs up or down the rungs. */
export class Keeper {
  constructor(rung) {
    this.rung = rung
    this.list = []; this.time = 0
    /** Milliseconds to let pass after a change, how long all has gone well, and since when the present rung holds. */
    this.wait = 1200; this.well = 0; this.held = 0
    /** The rung a try upwards came from, and rungs that have proved too much. */
    this.from = -1
    this.tooMuch = new Set()
    this.slow = SLOW
    /** Where the way down began while pictures came exactly thirty times a second. */
    this.even = -1
  }

  /** The page was hidden, or something else came between: what was counted says nothing. */
  forget() { this.list.length = 0; this.time = 0; this.wait = Math.max(this.wait, 500) }

  move(rung) {
    this.rung = Math.min(Math.max(rung, 0), RUNGS.length - 1)
    this.list.length = 0; this.time = 0; this.wait = 500; this.well = 0; this.held = 0
    return true
  }

  /** One more picture, `ms` after the last. Answers whether the rung has changed. */
  tell(ms) {
    if (ms > 2000) { this.forget(); return false }
    if (this.wait > 0) { this.wait -= ms; return false }
    this.list.push(ms); this.time += ms; this.held += ms
    if (this.time < 1000 || (this.list.length < 12 && this.time < 2500)) return false
    const list = this.list.sort((a, b) => a - b), middle = at(list, 0.5), time = this.time
    // Some phones that save power show thirty pictures a second whatever there is to draw.
    const even = Math.abs(middle - 33.3) < 1 && at(list, 0.85) - at(list, 0.15) < 4
    this.list = []; this.time = 0
    if (!even) this.even = -1
    if (middle > this.slow) {
      this.well = 0
      // A try upwards that fails at once is not made again.
      if (this.from >= 0 && this.held < 6000) { this.tooMuch.add(this.rung); const back = this.from; this.from = -1; return this.move(back) }
      this.from = -1
      if (even) {
        if (this.even < 0) this.even = this.rung
        else if (this.rung >= this.even + 2) { this.slow = 36; const back = this.even; this.even = -1; return this.move(back) }
      }
      if (this.rung === RUNGS.length - 1) return false
      return this.move(this.rung + (middle > 66 ? 3 : middle > 40 ? 2 : 1))
    }
    if (this.held > 6000) this.from = -1
    this.well = middle < GOOD ? this.well + time : 0
    if (this.well < 7000 || this.rung === 0 || this.tooMuch.has(this.rung - 1)) return false
    const from = this.rung
    this.move(from - 1)
    this.from = from
    return true
  }
}
