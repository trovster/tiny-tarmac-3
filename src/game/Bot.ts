import { apart, clamp } from './Vehicle'
import type { DriveInput } from './Vehicle'
import type { Run } from './Run'
import { BAY } from '../world/Terrain'

const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** Drives the main road and round every delivery loop. It sets each level's par and drives behind the title screen. */
export class Bot {
  private run: Run
  private at = 0
  private out: DriveInput = { steer: 0, throttle: 0, brake: 0, handbrake: 0 }
  constructor(run: Run) { this.run = run }
  input(_dt: number): DriveInput {
    const { route, stops } = this.run.level, v = this.run.vehicle, p = v.position
    // Nearest route point, searching a little way ahead only, so loops that cross the road don't confuse it.
    let best = Infinity
    for (let i = this.at; i < Math.min(route.length, this.at + 30); i++) { const d = Math.hypot(route[i].x - p.x, route[i].z - p.z); if (d < best) { best = d; this.at = i } }
    const look = 6 + v.speed * 0.45
    let j = this.at, run = 0
    while (j < route.length - 1 && run < look) { run += Math.hypot(route[j + 1].x - route[j].x, route[j + 1].z - route[j].z); j++ }
    const aim = route[j], err = angle(Math.atan2(aim.x - p.x, aim.z - p.z) - v.yaw)
    // Corner speed from how much the road turns over the next 30 m.
    let k = this.at, ahead = 0
    while (k < route.length - 1 && ahead < 30) { ahead += Math.hypot(route[k + 1].x - route[k].x, route[k + 1].z - route[k].z); k++ }
    const turn = Math.abs(angle(Math.atan2(route[k].x - route[this.at].x, route[k].z - route[this.at].z) - Math.atan2(route[Math.min(this.at + 3, route.length - 1)].x - route[this.at].x, route[Math.min(this.at + 3, route.length - 1)].z - route[this.at].z)))
    let want = clamp(15 - turn * 18, 6.5, 14)
    const stop = stops[this.run.stop]
    if (stop) { const d = Math.hypot(stop.x - p.x, stop.z - p.z); if (d < 38) want = Math.min(want, d < BAY - 1.5 ? 0 : Math.max(2.2, (d - 4) * 0.55)) }
    // Another vehicle in the way, within braking distance? It keeps to its own lane, so oncoming traffic isn't, but a delivery loop on the other side crosses theirs.
    // One that has stopped for the bot is waited for only a moment: someone has to go first.
    for (let j = this.at, d = 0; j < route.length - 1 && d < 6 + v.speed * 1.1; j++) {
      const q = route[j]; d = Math.hypot(q.x - p.x, q.z - p.z)
      if (d > 3 && this.run.traffic.movers.some(m => (m.v > 0.5 || m.blocked < 1) && apart(q.x, q.z, q.x, q.z, m.wall) < 1.7)) { want = Math.min(want, Math.sqrt(8 * Math.max(0, d - 6))); break }
    }
    const speed = v.signedSpeed
    this.out.steer = clamp(-err * 1.8, -1, 1)
    this.out.throttle = speed < want ? 1 : 0
    this.out.brake = speed > want + 1 ? 1 : 0
    return this.out
  }
}
