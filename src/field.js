// The one place that knows the WebAssembly surface of sim/exports.blood.

export const CELL = 0.5
export const COLS = 3072
export const ROWS = 3072
export const WIDE = COLS * CELL
export const DEEP = ROWS * CELL
/** The field is round: metres from its middle to the rim. */
export const RIM = 756
export const toRim = (x, z) => RIM - Math.hypot(x - WIDE / 2, z - DEEP / 2)
/** The middle of the strip between the armies: humans to the west of it, robots to the east. */
export const BETWEEN = 782
export const KIND = ['open ground', 'road', 'trench', 'rubble', 'building', 'river', 'bridge', 'railway']
export const PROP = { GUN_PIT: 0, DUGOUT: 1, TREE: 2, STUMP: 3, HEDGE: 4, FENCE: 5, BROKEN_FENCE: 6, WAGON: 7, FIR: 8, BUSH: 9, POLE: 10, HEDGEHOG: 11, TENT: 12, DEPOT: 13, TOWER: 14, WRECKAGE: 15 }
export const LINE = { FRONT: 0, SUPPORT: 1, RESERVE: 2, CONNECTING: 3, SAP: 4, WIRE: 5 }
export const ROADS = { HIGHWAY: 0, STREET: 1, LANE: 2, TRACKS: 3 }
export const BUILDING = { HOUSE: 0, CHURCH: 1, FACTORY: 2, STATION: 3, WAREHOUSE: 4, TOWN_HALL: 5, APARTMENTS: 6, SCHOOL: 7, HOSPITAL: 8, HOTEL: 9, MILL: 10, BREWERY: 11, FARMHOUSE: 12, BARN: 13 }
export const ROOF = { GABLE: 0, FLAT: 1, SAW: 2, SPIRE: 3, HIP: 4, MANSARD: 5, SILO: 6, STACK: 7 }
export const ARMY = { HUMANS: 0, ROBOTS: 1 }
export const ROLE = { RIFLE: 0, MACHINE_GUN: 1, ROCKET: 2, SAPPER: 3, ARMOUR: 4, CANNON: 5, WALKER: 6, TRUCK: 7, JEEP: 8 }
export const STATE = { HOLD: 0, MARCH: 1, JUMP: 2, DEAD: 3, DIG: 4 }
/** Floats for each unit, in this order. */
export const UNIT = { ARMY: 0, ROLE: 1, STATE: 2, X: 3, Y: 4, Z: 5, HEADING: 6, AIM: 7, PITCH: 8, WALKED: 9, LOW: 10, KICK: 11, SINCE: 12, HEALTH: 13, STUCK: 14, PX: 15, PY: 16, PZ: 17, HOUSED: 18, SIZE: 19 }
export const FLIGHT = { GONE: 0, FLYING: 1, FALLING: 2, WRECK: 3 }
export const PLANE = { ARMY: 0, STATE: 1, X: 2, Y: 3, Z: 4, HEADING: 5, PITCH: 6, ROLL: 7, SINCE: 8, BOMBS: 9, SIZE: 10, MOST: 12 }
const SCORE = ['humans', 'robots', 'humansLost', 'robotsLost', 'broken', 'stuck']
const STATS = ['tick', 'buildings', 'posts', 'craters', 'tracks', 'props', 'propsChanged', 'fingerprint', 'roadLines', 'roadPoints', 'trenchLines', 'trenchPoints']
const GROUND = ['height', 'wet', 'grass', 'damage', 'water', 'kind', 'mud', 'soldier', 'tank', 'exposure', 'sight', 'reach']

/** Cut a flat list of floats into records. */
const records = (floats, names) =>
  Array.from({ length: floats.length / names.length }, (_, i) => Object.fromEntries(names.map((name, k) => [name, floats[i * names.length + k]])))

export class Field {
  /** @param {WebAssembly.Module} module */
  constructor(module, seed) {
    this.wasm = new WebAssembly.Instance(module, {}).exports
    this.wasm.__wasm_call_ctors?.()
    this.handle = this.wasm.bf_new(seed)
    if (this.handle === 0n) throw new Error('the simulation did not start')
  }

  /** Lend a buffer of `count` items to `use`, then answer a copy of it. */
  lend(Type, count, use) {
    const bytes = Math.max(count * Type.BYTES_PER_ELEMENT, 16)
    const ptr = this.wasm.blood_alloc(bytes, 16) >>> 0
    if (ptr === 0) throw new Error('out of WebAssembly memory')
    try {
      const said = use(ptr, count)
      return { said, data: new Type(this.wasm.memory.buffer, ptr, count).slice() }
    } finally {
      this.wasm.blood_free(ptr, bytes)
    }
  }

  step(ticks = 1) { return this.wasm.bf_step(this.handle, ticks) }
  explode(x, z, r) { return this.wasm.bf_explode(this.handle, x, z, r) }

  /** Bring both armies onto the field. */
  deploy(seed) { return (this.army = this.wasm.bf_deploy(this.handle, seed)) }
  /** Every unit as UNIT.SIZE floats, one after another. */
  units() { return this.lend(Float32Array, this.army * UNIT.SIZE, (p, n) => this.wasm.bf_units(this.handle, p, n)).data }
  /** Every plane as PLANE.SIZE floats. */
  planes() { return this.lend(Float32Array, PLANE.MOST * PLANE.SIZE, (p, n) => this.wasm.bf_planes(this.handle, p, n)).data }
  raid(army, x, z) { return this.wasm.bf_raid(this.handle, army, x, z) }
  shots() { return this.list((p, n) => this.wasm.bf_shots(this.handle, p, n), ['kind', 'x0', 'y0', 'z0', 'x1', 'y1', 'z1', 'time', 'end'], 1500) }
  score() {
    const { data } = this.lend(Uint32Array, SCORE.length, (p, n) => this.wasm.bf_score(this.handle, p, n))
    return Object.fromEntries(SCORE.map((name, i) => [name, data[i]]))
  }

  stats(deep = false) {
    const { data } = this.lend(Uint32Array, STATS.length, (p, n) => this.wasm.bf_stats(this.handle, deep ? 1 : 0, p, n))
    return Object.fromEntries(STATS.map((name, i) => [name, data[i]]))
  }

  /** The rules of the ground at one place. */
  ground(x, z) {
    const { data } = this.lend(Float32Array, GROUND.length, (p, n) => this.wasm.bf_ground(this.handle, x, z, p, n))
    return Object.fromEntries(GROUND.map((name, i) => [name, data[i]]))
  }

  /** A box of cells. `levels` holds ground and water surface, `ground` wetness, grass, damage and road. */
  cells(x, z, wide, deep) {
    const n = wide * deep
    let kinds, ground
    const { data: levels } = this.lend(Float32Array, n * 2, (a, an) => {
      ground = this.lend(Uint8Array, n * 4, (b, bn) => {
        kinds = this.lend(Uint8Array, n, (c, cn) => {
          if (!this.wasm.bf_cells(this.handle, x, z, wide, deep, a, an, b, bn, c, cn)) throw new Error('bad box of cells')
        }).data
      }).data
    })
    return { x, z, wide, deep, levels, ground, kinds }
  }

  /** The boxes that changed since the last call, joined where they overlap. */
  changes() {
    const { said, data } = this.lend(Uint32Array, 256 * 4, (p, n) => this.wasm.bf_dirty(this.handle, p, n))
    const boxes = []
    for (let i = 0; i < said; i++) {
      let [x0, z0, x1, z1] = data.subarray(i * 4, i * 4 + 4)
      for (let k = boxes.length - 1; k >= 0; k--) {
        const b = boxes[k]
        if (b[0] > x1 || b[2] < x0 || b[1] > z1 || b[3] < z0) continue
        x0 = Math.min(x0, b[0]); z0 = Math.min(z0, b[1]); x1 = Math.max(x1, b[2]); z1 = Math.max(z1, b[3])
        boxes.splice(k, 1)
        k = boxes.length
      }
      boxes.push([x0, z0, x1, z1])
    }
    return boxes.map(([x0, z0, x1, z1]) => this.cells(x0, z0, x1 - x0 + 1, z1 - z0 + 1))
  }

  list(call, names, room = 0) {
    const count = room || call(0, 0)
    const { said, data } = this.lend(Float32Array, count * names.length, call)
    return records(data.subarray(0, Math.min(said, count) * names.length), names)
  }

  buildings() { return this.list((p, n) => this.wasm.bf_buildings(this.handle, p, n), ['kind', 'x', 'z', 'angle', 'hw', 'hd', 'base', 'stage', 'health', 'firstWing', 'wings', 'firstOpening', 'openings']) }
  wings() { return this.list((p, n) => this.wasm.bf_wings(this.handle, p, n), ['u', 'v', 'hw', 'hd', 'tall', 'floors', 'roof']) }
  openings() { return this.list((p, n) => this.wasm.bf_openings(this.handle, p, n), ['wing', 'side', 'along', 'sill', 'wide', 'tall', 'door']) }
  props() { return this.list((p, n) => this.wasm.bf_props(this.handle, p, n), ['kind', 'x', 'z', 'angle', 'size']) }
  events() { return this.list((p, n) => this.wasm.bf_events(this.handle, p, n), ['kind', 'x', 'z', 'y', 'size', 'wet'], 256) }
  bridges() { return this.list((p, n) => this.wasm.bf_bridges(p, n), ['x', 'z', 'angle', 'half', 'side', 'deck']) }

  /** Track marks from number `from` on, six floats each: both ends, kind, depth. */
  tracks(from, total) {
    return this.lend(Float32Array, Math.max(total - from, 0) * 6, (p, n) => this.wasm.bf_tracks(this.handle, from, p, n)).data
  }

  lines(which, lines, points) {
    let at
    const { data } = this.lend(Float32Array, lines * 4, (a, an) => {
      at = this.lend(Float32Array, points * 2, (b, bn) => this.wasm.bf_lines(this.handle, which, a, an, b, bn)).data
    })
    return records(data, ['kind', 'first', 'count', 'half']).map((l) => ({
      kind: l.kind % 64, half: l.half, paved: l.kind >= 64,
      points: Array.from({ length: l.count }, (_, i) => [at[(l.first + i) * 2], at[(l.first + i) * 2 + 1]]),
    }))
  }

  /** Everything the renderer needs at the start. */
  plan() {
    const s = this.stats()
    return {
      stats: s, cells: this.cells(0, 0, COLS, ROWS),
      roads: this.lines(0, s.roadLines, s.roadPoints), trenches: this.lines(1, s.trenchLines, s.trenchPoints),
      buildings: this.buildings(), wings: this.wings(), openings: this.openings(),
      props: this.props(), tracks: this.tracks(0, s.tracks), bridges: this.bridges(),
    }
  }
}
