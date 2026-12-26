import { along, length } from '../world/Terrain'
import type { Point } from '../world/Terrain'
import { clamp } from './Vehicle'
import type { Vehicle, Wall } from './Vehicle'

export type Kind = 'pickup' | 'camper' | 'logger' | 'tractor'
export const KINDS: Record<Kind, { length: number; width: number; axle: number; cruise: number; load: number }> = {
  pickup: { length: 5.4, width: 2.4, axle: 1.7, cruise: 9, load: 1 },
  camper: { length: 6.8, width: 2.5, axle: 2, cruise: 7.5, load: 1.5 },
  logger: { length: 8.8, width: 2.6, axle: 2.4, cruise: 7, load: 1.2 },
  tractor: { length: 7.6, width: 2.5, axle: 2, cruise: 5.5, load: 0.8 },
}
/** Who drives, in order: the first levels have the first few. In the snow the first is a plough yellow. */
const FLEET: { kind: Kind; colour: number }[] = [
  { kind: 'pickup', colour: 0x3f86b5 }, { kind: 'tractor', colour: 0x3f8f4a }, { kind: 'logger', colour: 0xe5a02e }, { kind: 'camper', colour: 0x4f9a8f },
]
const FAR = 45 // metres from the truck where a vehicle is off screen: it may vanish and come back here
const LANE = 2.5 // metres to the driver's left of the middle of the road: the road is 8.4 wide, so there is room on the verge
const FROM = 70, TO = 40 // metres of road they leave out at the depot end and at the far end

/** The main road driven the other way, from the far end back towards the depot, in the lane on the driver's left. */
export class Path {
  readonly points: Point[] = []
  length = 0
  private along: number[] = []
  constructor(road: Point[]) {
    const total = length(road)
    for (let s = total - TO; s >= FROM; s -= 3) { const a = along(road, s); this.points.push({ x: a.x - Math.cos(a.yaw) * LANE, z: a.z + Math.sin(a.yaw) * LANE }) } // left of the way they face is right of the road
    this.points.forEach((p, i) => { this.along.push(this.length); const q = this.points[i + 1]; if (q) this.length += Math.hypot(q.x - p.x, q.z - p.z) })
  }
  at(s: number): Point {
    s = clamp(s, 0, this.length)
    let lo = 0, hi = this.along.length - 1
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.along[mid] <= s) lo = mid; else hi = mid - 1 }
    const p = this.points[lo], q = this.points[Math.min(lo + 1, this.points.length - 1)], t = (s - this.along[lo]) / (Math.hypot(q.x - p.x, q.z - p.z) || 1)
    return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }
  }
}

export class Mover {
  x = 0; z = 0; yaw = 0; v = 0
  /** Body roll (rad), positive to the driver's left. */
  lean = 0
  leanSpeed = 0
  /** Seconds spent standing still behind something. */
  blocked = 0
  honk = 0
  wall: Wall
  /** Distance along the path (m): the middle of the vehicle. */
  s: number
  readonly kind: Kind
  readonly colour: number
  readonly size
  readonly path: Path
  constructor(kind: Kind, colour: number, path: Path, s: number) {
    this.kind = kind; this.colour = colour; this.s = s; this.path = path; this.size = KINDS[kind]
    this.wall = { x0: 0, z0: 0, x1: 0, z1: 0, r: this.size.width / 2 }
    this.place(0)
  }
  /** Both axles follow the lane. */
  place(dt: number) {
    const { axle, length, width, load } = this.size, a = this.path.at(this.s - axle), b = this.path.at(this.s + axle), old = this.yaw
    this.x = (a.x + b.x) / 2; this.z = (a.z + b.z) / 2; this.yaw = Math.atan2(b.x - a.x, b.z - a.z)
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), h = (length - width) / 2
    Object.assign(this.wall, { x0: this.x - fx * h, z0: this.z - fz * h, x1: this.x + fx * h, z1: this.z + fz * h })
    if (!dt) return
    const turn = Math.atan2(Math.sin(this.yaw - old), Math.cos(this.yaw - old)) / dt // positive turning left
    this.leanSpeed += ((clamp(-turn * this.v * 0.045 * load, -0.22, 0.22) - this.lean) * 34 - this.leanSpeed * 2.2) * dt
    this.lean += this.leanSpeed * dt
  }
}

const toSegment = (p: Point, w: Wall) => {
  const dx = w.x1 - w.x0, dz = w.z1 - w.z0, t = clamp(((p.x - w.x0) * dx + (p.z - w.z0) * dz) / (dx * dx + dz * dz || 1), 0, 1)
  return Math.hypot(p.x - w.x0 - dx * t, p.z - w.z0 - dz * t)
}

/** A few vehicles that come the other way down the main road. They slow for bends, stop and honk for anything in the way, and wrap round to the far end when nobody can see. */
export class Traffic {
  movers: Mover[]
  honks: Mover[] = []
  private truck: Wall = { x0: 0, z0: 0, x1: 0, z1: 0, r: 1.5 }
  /** snow: the first vehicle is the plough. */
  constructor(count: number, road: Point[], snow = false) {
    const path = new Path(road)
    this.movers = FLEET.slice(0, count).map(({ kind, colour }, i) => new Mover(kind, snow && i === 0 ? 0xffbe3d : colour, path, path.length * (i + 0.5) / count))
  }
  step(dt: number, truck: Vehicle) {
    this.honks = []
    const { x, z } = truck.position, fx = Math.sin(truck.yaw) * 2.25, fz = Math.cos(truck.yaw) * 2.25
    Object.assign(this.truck, { x0: x - fx, z0: z - fz, x1: x + fx, z1: z + fz })
    const far = (p: Point) => Math.hypot(p.x - x, p.z - z) > FAR
    for (const m of this.movers) {
      const front = m.size.length / 2, stuck = m.blocked > 8 // after a long wait, stop being polite to other traffic
      let gap = Infinity, truckAhead = false
      for (let d = 0.5; d < 5 + m.v * m.v / 8; d += 1) {
        const p = m.path.at(m.s + front + d)
        if (toSegment(p, this.truck) < m.size.width / 2 + this.truck.r + 0.2) { gap = d; truckAhead = true; break }
        if (!stuck && this.movers.some(o => o !== m && toSegment(p, o.wall) < (m.size.width + o.size.width) / 2 + 0.3)) { gap = d; break }
      }
      const end = m.s + front >= m.path.length - 1 // the end of its road, where it waits for the truck to go away
      const a = m.path.at(m.s + 2), b = m.path.at(m.s + 5), c = m.path.at(m.s + 9)
      const bend = Math.abs(Math.sin(Math.atan2(b.x - a.x, b.z - a.z) - Math.atan2(c.x - b.x, c.z - b.z)))
      const want = end ? 0 : Math.min(bend > 0.2 ? 4 : m.size.cruise, gap === Infinity ? 99 : Math.sqrt(10 * Math.max(0, gap - 2.5)))
      m.v = Math.max(0, m.v + clamp(want - m.v, -9 * dt, 3 * dt))
      if (m.v < 0.1 && want < 0.5) m.blocked += dt; else if (m.v > 0.5) m.blocked = 0
      m.honk -= dt
      if (truckAhead && m.blocked > 1 && m.honk <= 0) { m.honk = 2.8; this.honks.push(m) }
      m.s = Math.min(m.path.length - front, m.s + m.v * dt)
      m.place(dt)
      // Out of sight at one end, back in at the other. A vehicle stuck for a long time far from the truck does the same.
      if ((end || m.blocked > 5) && far(m) && far(m.path.at(m.size.axle + 0.1)) && !this.movers.some(o => o !== m && o.s < m.size.length + 4)) { m.s = m.size.length / 2 + 0.1; m.blocked = 0; m.place(0) }
    }
  }
}
