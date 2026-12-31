// Every soldier, robot, tank, vehicle and gun: its shapes, and the rig that src/troops.js moves its parts by.
// The shapes themselves are in humans.js and robots.js.
import { ROLE } from './field.js'
import { STYLES, human, jeep, tank, truck } from './humans.js'
import { mortar } from './mortars.js'
import { STYLES as MAKES, crawler, hauler, robot, scout, walker } from './robots.js'

/** 0 body, 1 turret or trunk, 2 and 3 left thigh and shin, 4 and 5 right, 6 weapon, 7 and 8 left arm, 9 and 10 right, 11 head. */
export const BONE = { BODY: 0, TOP: 1, THIGH: 2, SHIN: 3, WEAPON: 6 }

const LEGS = (hip, knee, shoulder, stride, swing) => ({ LEGGED: 1, HIP: hip.toFixed(3), KNEE: knee.toFixed(3), PIVOT: `vec2(0.0, ${shoulder.toFixed(3)})`, SWING: swing.toFixed(3), stride })
const TURRET = (x, y) => ({ AXIS: x.toFixed(3), PIVOT: `vec2(${x.toFixed(3)}, ${y.toFixed(3)})`, stride: 0 })
const CAR = (x, y, r, z, xs) => ({ ...TURRET(x, y), WHEELED: 1, WR: r.toFixed(3), WZ: z.toFixed(3), WX: `vec3(${[0, 1, 2].map((i) => (xs[i] ?? 0).toFixed(3))})` })
const RIG = { human: { ...LEGS(0.92, 0.48, 1.42, 1.65, 0.62), PEOPLE: 1 }, robot: LEGS(1.02, 0.54, 1.5, 1.8, 0.60), walker: LEGS(1.95, 1.0, 2.7, 3.3, 0.5), tank: TURRET(0.1, 2.12), crawler: TURRET(-0.25, 1.86), gun: TURRET(0, 1.15), jeep: CAR(-0.55, 1.72, 0.39, 0.68, [1.12, -1.02]), truck: CAR(0, 1, 0.5, 0.88, [2.0, -1.15, -2.25]), scout: CAR(-0.2, 1.36, 0.42, 0.78, [1.2, 0, -1.2]), hauler: CAR(0, 1, 0.58, 0.95, [2.05, -1.0, -2.3]) }

/** For each army and role: its rig, its shapes from fine to coarse, and the radius that holds it. */
export function catalogue() {
  const all = (make) => [make(2), make(1), make(0)]
  const foot = [ROLE.RIFLE, ROLE.MACHINE_GUN, ROLE.ROCKET, ROLE.SAPPER]
  const list = []
  for (const role of foot) {
    // Soldiers come in several styles; `size` is the range of how large each is drawn.
    STYLES.forEach((size, style) => list.push({ army: 0, role, style, size, rig: RIG.human, name: 'human', shapes: all((f) => human(role, f, style)), radius: 1.6 }))
    // Several makes of robot; every one of them keeps its style for good.
    MAKES.forEach(({ size }, style) => list.push({ army: 1, role, style, size, rig: RIG.robot, name: 'robot', shapes: all((f) => robot(role, f, style)), radius: 1.7 }))
  }
  list.push({ army: 0, role: ROLE.ARMOUR, rig: RIG.tank, name: 'tank', shapes: all(tank), radius: 5.5 })
  list.push({ army: 1, role: ROLE.ARMOUR, rig: RIG.crawler, name: 'crawler', shapes: all(crawler), radius: 5.5 })
  list.push({ army: 1, role: ROLE.WALKER, rig: RIG.walker, name: 'walker', shapes: all(walker), radius: 3.6 })
  list.push({ army: 0, role: ROLE.JEEP, rig: RIG.jeep, name: 'jeep', shapes: all(jeep), radius: 3 })
  list.push({ army: 0, role: ROLE.TRUCK, rig: RIG.truck, name: 'truck', shapes: all(truck), radius: 4.2 })
  list.push({ army: 1, role: ROLE.JEEP, rig: RIG.scout, name: 'scout', shapes: all(scout), radius: 3 })
  list.push({ army: 1, role: ROLE.TRUCK, rig: RIG.hauler, name: 'hauler', shapes: all(hauler), radius: 4.2 })
  list.push({ army: 0, role: ROLE.CANNON, rig: RIG.gun, name: 'gun', shapes: all((f) => mortar(false, f)), radius: 3.6 })
  list.push({ army: 1, role: ROLE.CANNON, rig: RIG.gun, name: 'gun', shapes: all((f) => mortar(true, f)), radius: 3.6 })
  return list
}
