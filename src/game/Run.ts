import { BAY, buildLevel, LEVELS, STOPS, Terrain } from '../world/Terrain'
import type { Field, Level, LevelDef, Point } from '../world/Terrain'
import { CAPACITY, TUNING, Vehicle } from './Vehicle'
import type { DriveInput } from './Vehicle'
import { Traffic } from './Traffic'

export { LEVELS }
export const KNOCK_SPEED = 4 // a hit harder than this (m/s) throws off the top package
const GRACE = 1 // seconds before another package can be lost
const LAND = 0.9 // seconds a dropped package spends in the air
export const starsFor = (def: LevelDef, time: number, lost: number) => [true, time <= def.par, lost === 0]

/** What you pay for hitting, how much (£), and why. */
export const BILLS = {
  crop: { cost: 20, why: 'Pay the farmer' }, // once for each field
  tree: { cost: 50, why: 'The truck needs fixing' },
  cone: { cost: 5, why: 'That was a cone' },
  sign: { cost: 100, why: 'Pay the owner' },
  pole: { cost: 200, why: 'Bill from the council' },
}
export type Bill = keyof typeof BILLS

export interface Pack extends Point { id: number; age: number; from?: Point }
export type RunEvent = { type: 'pickup' | 'drop' | 'done' | 'bump' | 'knock' | 'bill' | 'lost' | 'found' | 'honk'; at: Point; power?: number; pack?: Pack; stop?: number; bill?: Bill }

/** One delivery run: the whole game without any drawing. The truck starts with every package aboard. */
export class Run {
  readonly def: LevelDef
  readonly level: Level
  readonly terrain: Terrain
  readonly vehicle = new Vehicle()
  /** Other vehicles, coming the other way down the main road. */
  readonly traffic: Traffic
  events: RunEvent[] = []
  time = 0
  running = false
  done = false
  /** Index of the next stop. */
  stop = 0
  dropped: Pack[] = []
  /** Packages thrown off by hard hits. */
  lost = 0
  /** How many of each thing you have hit and have to pay for. */
  readonly hits: Record<Bill, number> = { crop: 0, tree: 0, cone: 0, sign: 0, pole: 0 }
  /** True once you have been far from every track for a while. */
  astray = false
  private trampled = new Set<Field>()
  private away = 0
  private grace = 0
  private settle = 0
  private toppled = 0
  private ids = 0

  constructor(def: LevelDef) {
    this.def = def
    this.level = buildLevel(def)
    this.terrain = new Terrain(this.level)
    this.traffic = new Traffic(def.traffic, this.level.road, def.snow > 0)
    this.terrain.movers = this.traffic.movers.map(m => m.wall) // the same objects, which move
    const s = this.level.start
    this.vehicle.reset(s.x, s.z, s.yaw)
    this.vehicle.setBoxes(CAPACITY)
  }
  /** Everything you have to pay (£). */
  get owed() { return (Object.keys(BILLS) as Bill[]).reduce((sum, b) => sum + this.hits[b] * BILLS[b].cost, 0) }
  get onboard() { return this.vehicle.boxes }
  /** Where the arrow points: a dropped package first, then the next delivery. */
  get target(): Point & { kind: 'pack' | 'stop' } {
    const p = this.dropped[0]
    if (p) return { x: p.x, z: p.z, kind: 'pack' }
    return { ...this.level.stops[Math.min(this.stop, STOPS - 1)], kind: 'stop' }
  }
  private emit(type: RunEvent['type'], more: Partial<RunEvent> = {}) { this.events.push({ type, at: { x: this.vehicle.position.x, z: this.vehicle.position.z }, ...more }) }

  step(dt: number, input: DriveInput) {
    const v = this.vehicle
    if (this.done) input = { steer: 0, throttle: 0, brake: 0, handbrake: 1 }
    else if (input.throttle || input.brake) this.running = true
    if (this.running && !this.done) this.time += dt
    v.step(dt, input, this.terrain)
    this.toppled = v.up.y < 0.4 ? this.toppled + dt : 0
    if (this.toppled > 1.5 || !Number.isFinite(v.position.x)) this.recover()
    this.grace -= dt
    this.traffic.step(dt, v)
    for (const m of this.traffic.honks) this.emit('honk', { at: { x: m.x, z: m.z } })
    for (const p of this.dropped) p.age += dt
    if (this.done) return

    const { wall, hit, bump, felled } = v.events
    for (const c of felled) this.charge(this.level.signs.some(s => s === c) ? 'sign' : c.soft ? 'cone' : 'tree', c)
    const field = this.terrain.fieldAt(v.position.x, v.position.z)
    if (field && !this.trampled.has(field)) { this.trampled.add(field); this.charge('crop', v.position) }
    if (wall > 1) { this.emit('bump', { power: wall }); for (const m of this.traffic.movers) if (Math.hypot(m.x - v.position.x, m.z - v.position.z) < 8) m.leanSpeed += wall * 0.12 }
    else if (bump > 0.8) this.emit('bump', { power: bump * 0.5 })
    if (wall > KNOCK_SPEED) this.knock(hit && this.level.poles.find(p => p.x === hit.x0 && p.z === hit.z0))

    // Lost: a long way from every track for a few seconds.
    const far = this.terrain.lost(v.position.x, v.position.z)
    this.away = far ? this.away + dt : 0
    if (far && this.away > 2 && !this.astray) { this.astray = true; this.emit('lost') }
    else if (!far && this.astray) { this.astray = false; this.emit('found') }

    this.collect()
    const stop = this.level.stops[this.stop]
    if (stop && this.onboard && Math.hypot(v.position.x - stop.x, v.position.z - stop.z) < BAY && v.speed < 1.5) this.settle += dt; else this.settle = 0
    if (stop && this.settle > 0.4) {
      this.settle = 0
      v.setBoxes(this.onboard - 1); this.emit('drop', { stop: this.stop }); this.stop++
      if (this.stop === STOPS) { this.done = true; this.emit('done') }
    }
  }
  private collect() {
    const v = this.vehicle, f = v.forward
    for (const b of [...this.dropped]) {
      if (b.from && b.age < LAND || this.onboard === CAPACITY) continue
      const dx = b.x - v.position.x, dz = b.z - v.position.z
      if (Math.abs(dx * f.x + dz * f.z) > TUNING.halfLength + 0.9 || Math.abs(dx * f.z - dz * f.x) > TUNING.halfWidth + 0.9) continue
      this.dropped.splice(this.dropped.indexOf(b), 1)
      v.setBoxes(this.onboard + 1); this.emit('pickup', { pack: b })
    }
  }
  private charge(bill: Bill, { x, z }: Point) { this.hits[bill]++; this.emit('bill', { bill, at: { x, z } }) }
  /** A hard hit: a bill if it was a telegraph pole, and the top package lands on the nearest track, clear of the truck and of other packages. */
  private knock(pole?: Point) {
    if (this.grace > 0) return
    this.grace = GRACE
    if (pole) this.charge('pole', pole)
    if (!this.onboard) return
    const { x, z } = this.vehicle.position
    const spot = this.terrain.trackNear(x, z, 8, p => !this.dropped.some(b => Math.hypot(b.x - p.x, b.z - p.z) < 3))
    const pack = { ...spot, id: ++this.ids, age: 0, from: { x, z } }
    this.dropped.push(pack)
    this.vehicle.setBoxes(this.onboard - 1)
    this.lost++
    this.emit('knock', { pack, bill: pole && 'pole' })
  }
  /** Puts the truck back on the nearest track, facing along it. */
  recover() {
    const v = this.vehicle, n = this.terrain.trackNear(v.position.x || 0, v.position.z || 0, 0) // never in a closed dead end
    const pts = this.level.tracks.find(t => t.pts.includes(n))?.pts ?? this.level.road, at = Math.max(0, pts.indexOf(n))
    const a = pts[Math.max(0, at - 1)], b = pts[Math.min(pts.length - 1, at + 1)], yaw = v.yaw || 0
    const along = Math.atan2(b.x - a.x, b.z - a.z), back = Math.cos(yaw - along) < 0
    v.reset(n.x, n.z, back ? along + Math.PI : along)
    this.toppled = 0; this.away = 0
  }
}

