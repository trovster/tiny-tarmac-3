import type { Ground, Post, Surface, Wall } from '../game/Vehicle'
import { LEVELS } from './Levels'
import type { Crop, End, LevelDef, Mark, Place } from './Levels'

export { LEVELS }
export type { LevelDef }
export interface Point { x: number; z: number }

export const WORLD = { x: 370, z: 250 } // half sizes (m): the wooded hills stand here
export const STOPS = 5
export const BAY = 6.5 // radius of a delivery bay (m)
export const LOST = 48 // metres from the nearest track before you count as lost
/** The depot yard, at the edge of town: middle, and how far the houses round it reach (m). The road leaves to the east. */
export const DEPOT_X = -316, TOWN = { east: -289, reach: 64, yard: 9.5, back: -331 }
const LOOP = 54 // metres of main road that a delivery loop spans
export const SURFACE = { tarmac: { grip: 1, drag: 1 }, dirt: { grip: 0.88, drag: 3 }, grass: { grip: 0.78, drag: 7 }, crop: { grip: 0.7, drag: 11 }, water: { grip: 0.6, drag: 16 } } satisfies Record<string, Surface>
export type SurfaceKind = keyof typeof SURFACE

export interface Track {
  /** road: the main road. loop: round a delivery. cut: a shortcut. spur: a dead end. */
  role: 'road' | 'loop' | 'cut' | 'spur'
  kind: 'tarmac' | 'dirt'; width: number; pts: Point[]
  /** Where a dead end is shut. */
  shut?: { at: Point; yaw: number; kind: End }
}
export interface Rock { x: number; z: number; r: number; height: number; seed: number }
export interface Stop extends Point { place: Place; /** Turn of the building, whose front faces the bay. */ yaw: number; /** Middle of the building. */ at: Point; /** Where packages are left. */ door: Point }
/** A signpost to a delivery. yaw: the way it points. */
export interface Sign extends Post { place: Place; yaw: number }
export interface Site extends Point { kind: Mark; yaw: number; size: number }
export interface Field extends Point { crop: Crop; wide: number; deep: number; yaw: number }
export interface Level {
  def: LevelDef
  tracks: Track[]
  /** The main road, start to finish. */
  road: Point[]
  stops: Stop[]
  sites: Site[]
  fields: Field[]
  /** One beside each end of every delivery loop. */
  signs: Sign[]
  start: Point & { yaw: number }
  rocks: Rock[]
  walls: Wall[]
  /** Telegraph poles beside the road, in order. */
  poles: Point[]
  river: Point[]
  /** The low walls along each side of every bridge. */
  parapets: Wall[]
  rail: Point[]
  /** For the bot: down the main road, round every delivery loop. */
  route: Point[]
  trees: Post[]
  /** Cones at the end of every dead end, and where the road is up. Soft: they go over at a touch. */
  cones: Post[]
}
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 } // Park-Miller
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/** Catmull-Rom through the control points, a point about every `step` metres. */
export function spline(ctrl: Point[], step: number): Point[] {
  const out: Point[] = [], n = ctrl.length
  for (let i = 0; i < n - 1; i++) {
    const p0 = ctrl[Math.max(i - 1, 0)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(i + 2, n - 1)], m = Math.max(2, Math.ceil(dist(p1, p2) / step))
    for (let k = 0; k < m; k++) {
      const t = k / m, t2 = t * t, t3 = t2 * t, f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) })
    }
  }
  out.push(ctrl[n - 1])
  return out
}
export const length = (pts: Point[]) => pts.reduce((s, p, i) => i ? s + dist(pts[i - 1], p) : 0, 0)
/** The point `d` metres along a line, and which way it is heading. */
export function along(pts: Point[], d: number): Point & { yaw: number } {
  let left = Math.max(0, d)
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i])
    if (left <= l || i === pts.length - 1) { const t = Math.min(1, left / (l || 1)), a = pts[i - 1], b = pts[i]; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) } }
    left -= l
  }
  return { ...pts[0], yaw: 0 }
}
const slice = (pts: Point[], from: number, to: number) => {
  const out: Point[] = [along(pts, from)]; let d = 0
  for (let i = 1; i < pts.length; i++) { d += dist(pts[i - 1], pts[i]); if (d > from && d < to) out.push(pts[i]) }
  out.push(along(pts, to))
  return out.map(({ x, z }) => ({ x, z }))
}

/** How far the bot keeps to the driver's left of the middle of the road (m), so that oncoming traffic, in the other lane, doesn't stop for it. */
export const LANE = 1.8
/** A stretch of road moved over to the left lane, easing back to the middle at both ends, where it meets a delivery loop. */
function keepLeft(pts: Point[]): Point[] {
  const at = pts.reduce<number[]>((a, p, i) => (a.push(i ? a[i - 1] + dist(pts[i - 1], p) : 0), a), []), end = at[at.length - 1]
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], yaw = Math.atan2(b.x - a.x, b.z - a.z), off = LANE * Math.min(1, at[i] / 15, (end - at[i]) / 15)
    return { x: p.x + Math.cos(yaw) * off, z: p.z - Math.sin(yaw) * off }
  })
}

/** Closest point of a line to (x, z). */
export function closest(pts: Point[], x: number, z: number) {
  let best = { d: Infinity, x: 0, z: 0 }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l)) : 0
    const px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz)
    if (d < best.d) best = { d, x: px, z: pz }
  }
  return best
}

/** A local (x, z) turned by `yaw` and moved to `o`: the same way round as three.js turns a model. */
export const place = (o: Point, yaw: number, x: number, z: number): Point => ({ x: o.x + x * Math.cos(yaw) + z * Math.sin(yaw), z: o.z - x * Math.sin(yaw) + z * Math.cos(yaw) })

/** Standing stones, giant toadstools and straw bales, one by one, so there is a way between them: x, z, and size or turn. */
export const RING = Array.from({ length: 9 }, (_, i): [number, number] => [Math.cos(i / 9 * Math.PI * 2) * 8, Math.sin(i / 9 * Math.PI * 2) * 8])
export const TOADS: [number, number, number][] = [[-1.6, -0.6, 1.25], [1.5, 0.7, 0.95], [0.4, -2.4, 0.7]], BALES: [number, number, number][] = [[-4, 0, 0.3], [0.5, 2.4, 1.4], [3.6, -1.6, 0.8], [-1, -3.4, 2.2]]

/** What can't be driven through, as [x, z, width, depth] in the model's own frame. Round things are a single number: a radius. */
export const SOLID: Record<Place | Mark, [number, number, number, number][] | number> = {
  farm: [[0, -1, 15, 9], [-12, -1, 5, 5]], fuel: [[0, -4, 11, 6], [-4, 3, 1.4, 1.4], [4, 3, 1.4, 1.4]], barn: [[-2, -1, 13, 10], [9, -2, 5.4, 5.4]],
  stables: [[0, -2, 18, 7]], windmill: [[0, -1, 7, 7], [9, -2, 6, 5]], inn: [[0, -2, 15, 8]], honey: [[-4, -2, 8, 6], [5, -1, 8, 6]],
  chapel: [[2, -1, 12, 7], [-6.5, -1, 5, 5]], camp: [[-7, -2, 5, 6], [0, -3, 5, 6], [7, -2, 5, 6]], sawmill: [[-3, -2, 14, 9], [9, -2, 6, 8]], ranger: [[-2, -1, 11, 8], [8, -2, 3, 3]],
  treehouse: [[0, -1, 6, 6]], cabin: [[0, -1, 11, 8]], lodge: [[0, -2, 20, 9]], workshop: [[0, -2, 16, 9], [11, 0, 4, 4]],
  hill: 0.96, lake: 0, lookout: [[0, 0, 5, 5]], watertower: [[0, 0, 5, 5]], windpump: [[0, 0, 2.6, 2.6]], mast: [[0, 0, 2.4, 2.4]], plane: [[0, 0, 3.6, 21], [0, 1.5, 24, 3.4]],
  bus: [[0, 0, 2.8, 9]], wagons: [[0, 0, 3, 28]], ruins: [[-5, -4, 10, 1], [-10, 1, 1, 10], [4, 3, 7, 1]], stones: [...RING.map(([x, z]): [number, number, number, number] => [x, z, 1.4, 1.4]), [0, 0, 2.4, 1.4]], toadstools: TOADS.map(([x, z, k]) => [x, z, k, k]), picnic: [[0, 0, 7, 6]], tractor: [[0, 0, 2.4, 4.4]], bales: BALES.map(([x, z]) => [x, z, 1.5, 1.5]), logs: [[0, 0, 7, 4]],
  xmastree: [[0, 0, 5, 5]], igloo: 0.95, snowmen: [[0, 0, 7, 2]], pond: 0, cars: [[-3, 0, 2.2, 4.4], [2.5, 1, 2.2, 4.4]], graves: [[0, 0, 9, 5]], tents: [[-4, 0, 5, 5], [4, 1, 5, 5]],
}

/** How far round a landmark is kept clear (m). Hills and water are as wide as their size. */
const REACH: Partial<Record<Mark, number>> = { stones: 10.5, wagons: 12, plane: 11, ruins: 10, xmastree: 11 }
/** Whether a point is in a field, or within `gap` metres of it. */
export function inField(f: Field, p: Point, gap = 0) {
  const dx = p.x - f.x, dz = p.z - f.z, c = Math.cos(f.yaw), s = Math.sin(f.yaw)
  return Math.abs(dx * c - dz * s) < f.wide / 2 + gap && Math.abs(dx * s + dz * c) < f.deep / 2 + gap
}
/** Where the woods are: 0 to 1, in soft patches some 60 m across, spread evenly enough to compare with the share that is wooded. */
export function woodland(seed: number) {
  const hash = (i: number, j: number) => { const n = Math.sin(i * 127.1 + j * 311.7 + seed * 17.3) * 43758.5453; return n - Math.floor(n) }, ease = (t: number) => t * t * (3 - 2 * t)
  const layer = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = ease(x - i), v = ease(z - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v }
  return (x: number, z: number) => { const n = layer(x / 58, z / 58) * 0.75 + layer(x / 21 + 9, z / 21) * 0.25; return Math.max(0, Math.min(1, (n - 0.5) * 1.75 + 0.5)) }
}

export function buildLevel(def: LevelDef): Level {
  const next = seeded(def.seed), pick = (lo: number, hi: number) => lo + next() * (hi - lo)
  const walls: Wall[] = [], rocks: Rock[] = []
  const wall = (x0: number, z0: number, x1: number, z1: number, r: number) => walls.push({ x0, z0, x1, z1, r })
  const chain = (pts: Point[], r: number) => pts.forEach((p, i) => { if (i) wall(pts[i - 1].x, pts[i - 1].z, p.x, p.z, r) })
  const solid = (kind: Place | Mark, at: Point, yaw: number, size: number) => {
    const shape = SOLID[kind]
    if (typeof shape === 'number') { if (shape) wall(at.x, at.z, at.x, at.z, shape * size); return }
    for (const [x, z, w, d] of shape) {
      const r = 0.3, i = Math.max(0, w / 2 - r), j = Math.max(0, d / 2 - r)
      chain([[-i, -j], [i, -j], [i, j], [-i, j], [-i, -j]].map(([u, v]) => place(at, yaw, x + u, z + v)), r)
    }
  }

  // The road is drawn by hand, level by level. It always leaves the depot heading east, because the town is in the way of everything else.
  const z0 = def.road[0][1], road = spline([{ x: DEPOT_X, z: z0 }, ...def.road.map(([x, z]) => ({ x, z }))], 6), total = length(road)
  const tracks: Track[] = [{ role: 'road', kind: 'tarmac', width: 8.4, pts: road }]
  const stops: Stop[] = [], route: Point[] = []
  // Deliveries sit on a loop off the road: in at one end, out at the other, so nobody has to turn round.
  let at = 0
  for (const [f, side, kind] of def.stops) {
    const d = f * total, a = along(road, d), b = along(road, d + LOOP), c = along(road, d + LOOP / 2), l = dist(a, b)
    const tx = (b.x - a.x) / l, tz = (b.z - a.z) / l, ox = tz * side, oz = -tx * side, stop = { x: c.x + ox * 25, z: c.z + oz * 25 }
    const pts = spline([a, { x: stop.x - tx * 13 - ox * 5, z: stop.z - tz * 13 - oz * 5 }, stop, { x: stop.x + tx * 13 - ox * 5, z: stop.z + tz * 13 - oz * 5 }, b].map(({ x, z }) => ({ x, z })), 4)
    const yaw = Math.atan2(-ox, -oz), middle = { x: stop.x + ox * 15, z: stop.z + oz * 15 }
    stops.push({ ...stop, place: kind, yaw, at: middle, door: { x: stop.x + ox * 7.4, z: stop.z + oz * 7.4 } })
    solid(kind, middle, yaw, 1)
    tracks.push({ role: 'loop', kind: 'dirt', width: 5.6, pts })
    route.push(...keepLeft(slice(road, at, d)), ...pts); at = d + LOOP
  }
  route.push(...keepLeft(slice(road, at, total - 4)))
  // Shortcuts leave the road and join it again further on, bowing out to one side.
  for (const [f0, f1, bow] of def.cuts) {
    const p = along(road, f0 * total), q = along(road, f1 * total), l = dist(p, q), nx = -(q.z - p.z) / l, nz = (q.x - p.x) / l
    const mid = (t: number, k: number) => ({ x: p.x + (q.x - p.x) * t + nx * k, z: p.z + (q.z - p.z) * t + nz * k })
    tracks.push({ role: 'cut', kind: 'dirt', width: 5.6, pts: spline([{ x: p.x, z: p.z }, mid(0.3, bow), mid(0.7, bow * 0.7), { x: q.x, z: q.z }], 5) })
  }
  // Dead ends wander off, from the road or from a shortcut, and are shut at the far end.
  const cuts = tracks.filter(t => t.role === 'cut')
  for (const [f, turn, long, bend, kind, on] of def.spurs) {
    const from = on === undefined ? road : cuts[on].pts, p = along(from, f * length(from)), pts: Point[] = [{ x: p.x, z: p.z }], n = Math.round(long / 5)
    for (let i = 0; i < n; i++) { const a = p.yaw + (turn + bend * i / n) * Math.PI / 180, q = pts[i]; pts.push({ x: q.x + Math.sin(a) * 5, z: q.z + Math.cos(a) * 5 }) }
    const end = pts[n], prev = pts[n - 1]
    tracks.push({ role: 'spur', kind: 'dirt', width: 5.4, pts, shut: { at: end, yaw: Math.atan2(end.x - prev.x, end.z - prev.z), kind } })
  }

  // Solid things: the rock round the edge of the world, the town, the landmarks, a cutting round every dead end, and boulders.
  const { x: X, z: Z } = WORLD
  for (const s of [-1, 1]) { wall(-X, s * Z, X, s * Z, 4); wall(s * X, -Z, s * X, Z, 4) }
  // Houses wrap round the yard on three sides, so the only way out of the depot is the road.
  const { east, reach, yard, back } = TOWN, half = 7.2
  chain([[-X, -reach], [east, -reach], [east, -half], [east - 2, -yard], [back, -yard], [back, yard], [east - 2, yard], [east, half], [east, reach], [-X, reach]].map(([x, z]) => ({ x, z: z + z0 })), 0.6)
  const fields: Field[] = def.fields.map(([crop, x, z, wide, deep, turn = 0]) => ({ crop, x, z, wide, deep, yaw: turn * Math.PI / 180 }))
  const sites: Site[] = def.sites.map(([kind, x, z, turn = 0, size = 1]) => ({ kind, x, z, yaw: turn * Math.PI / 180, size }))
  for (const s of sites) solid(s.kind, s, s.yaw, s.size)

  const river = def.river ? spline(def.river.map(([x, z]) => ({ x, z })), 6) : [], rail = def.rail ? spline(def.rail.map(([x, z]) => ({ x, z })), 6) : []
  const parapets: Wall[] = []
  if (river.length) road.forEach((p, i) => {
    if (!i || closest(river, p.x, p.z).d > 11) return
    const q = road[i - 1], l = dist(p, q), nx = -(p.z - q.z) / l * 4.9, nz = (p.x - q.x) / l * 4.9
    for (const s of [-1, 1]) parapets.push({ x0: q.x + nx * s, z0: q.z + nz * s, x1: p.x + nx * s, z1: p.z + nz * s, r: 0.25 })
  })
  walls.push(...parapets)

  const apart = (p: Point, w: Wall) => closest([{ x: w.x0, z: w.z0 }, { x: w.x1, z: w.z1 }], p.x, p.z).d - w.r
  const boxes = tracks.map(({ pts }) => { const xs = pts.map(p => p.x), zs = pts.map(p => p.z); return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] })
  const offTracks = (p: Point, gap: number, not?: Track) => tracks.every((t, i) => { if (t === not) return true; const [x0, x1, z0, z1] = boxes[i], far = gap + t.width / 2; return p.x < x0 - far || p.x > x1 + far || p.z < z0 - far || p.z > z1 + far || closest(t.pts, p.x, p.z).d > far })
  const inTown = (p: Point, gap: number) => p.x < TOWN.east + gap && Math.abs(p.z - z0) < TOWN.reach + gap
  /** Clear ground: nothing solid, no track, stop, water or rail within `gap` metres. */
  const clear = (p: Point, gap: number) => offTracks(p, gap) && walls.every(w => { const far = gap + w.r; return p.x < Math.min(w.x0, w.x1) - far || p.x > Math.max(w.x0, w.x1) + far || p.z < Math.min(w.z0, w.z1) - far || p.z > Math.max(w.z0, w.z1) + far || apart(p, w) > gap }) && !inTown(p, gap + 6) && stops.every(s => dist(s, p) > 11 + gap && dist(s.at, p) > 15 + gap)
    && sites.every(s => dist(s, p) > (s.size > 1 ? s.size * 1.08 : REACH[s.kind] ?? 6.5) + gap)
    && signs.every(s => dist(s, p) > 4 + gap) && (!river.length || closest(river, p.x, p.z).d > 7 + gap) && (!rail.length || closest(rail, p.x, p.z).d > 2.5 + gap)
  const rock = (x: number, z: number, r: number) => { rocks.push({ x, z, r, height: r * (0.9 + next() * 0.7), seed: Math.floor(next() * 1e6) }); wall(x, z, x, z, r * 0.92) }
  for (const t of tracks) if (t.shut) {
    const { at: e, yaw, kind } = t.shut, fx = Math.sin(yaw), fz = Math.cos(yaw), sx = fz, sz = -fx
    // The cutting follows the track, wherever that bends, and leaves every other track open.
    const l = length(t.pts), put = (p: Point, r: number) => { if (offTracks(p, r + 0.8, t) && !inTown(p, r)) rock(p.x, p.z, r) }
    for (let s = -30; s <= 0; s += 4.2) { const p = along(t.pts, l + s), ux = Math.cos(p.yaw), uz = -Math.sin(p.yaw); for (const side of [-1, 1]) put({ x: p.x + ux * side * 7.4, z: p.z + uz * side * 7.4 }, 2.4 + next() * 0.7) }
    for (let s = 4; s <= 12; s += 4) for (const side of [-1, 1]) put({ x: e.x + fx * s + sx * side * 7.4, z: e.z + fz * s + sz * side * 7.4 }, 2.6 + next() * 0.7)
    for (let s = -6; s <= 6; s += 4) put({ x: e.x + fx * 13 + sx * s, z: e.z + fz * 13 + sz * s }, 2.8) // the way on, closed
    if (kind === 'rockfall') for (const s of [-4.2, 0, 4.2]) put({ x: e.x + sx * s, z: e.z + sz * s }, 2.5 + next() * 0.4)
    else wall(e.x - sx * 6.4, e.z - sz * 6.4, e.x + sx * 6.4, e.z + sz * 6.4, kind === 'roadblock' ? 0.7 : 1.4)
  }
  // Signposts stand beside the way in to a delivery, as near the road as they can without any of the board hanging over a track.
  const signs: Sign[] = []
  tracks.filter(t => t.role === 'loop').forEach((t, i) => {
    const { place: name } = stops[i], half = name.length * 0.32 + 1.3
    for (const pts of [t.pts, [...t.pts].reverse()]) {
      const spots = Array.from({ length: 26 * 6 }, (_, k) => { const a = along(pts, 3 + Math.floor(k / 6)), off = (5.4 + Math.floor(k % 6 / 2)) * (k % 2 ? 1 : -1); return { x: a.x + Math.cos(a.yaw) * off, z: a.z - Math.sin(a.yaw) * off, yaw: a.yaw } })
      const at = spots.find(s => [-1, -0.5, 0, 0.5, 1].every(u => { const p = { x: s.x + Math.sin(s.yaw) * half * u, z: s.z + Math.cos(s.yaw) * half * u }; return offTracks(p, 2.4) && walls.every(w => apart(p, w) > 1.2) && dist(p, stops[i]) > BAY + 1 && (!river.length || closest(river, p.x, p.z).d > 8) && (!rail.length || closest(rail, p.x, p.z).d > 4) }))
      if (at) signs.push({ ...at, place: name, r: 0.25, dx: 0, dz: 0, down: false, wobble: 0 })
    }
  })
  const poles: Point[] = []
  if (def.poles) for (let d = 60; d < total - 10; d += 34) {
    const a = along(road, d), p = { x: a.x + Math.cos(a.yaw) * 8.6, z: a.z - Math.sin(a.yaw) * 8.6 }
    if (clear(p, 1.2)) { poles.push(p); wall(p.x, p.z, p.x, p.z, 0.25) }
  }
  // Cones: along both edges of every dead end, and a few lane closures on the main road. Their own random numbers, so the scenery stays where it was.
  const cones: Post[] = [], cone = (p: Point) => cones.push({ ...p, r: 0.3, dx: 0, dz: 0, down: false, wobble: 0, soft: true })
  for (const t of tracks) if (t.shut) for (let k = 0; k < 4; k++) for (const side of [-1, 1]) { const a = along(t.pts, length(t.pts) - 13 - k * 4.4); cone({ x: a.x + Math.cos(a.yaw) * side * 2.3, z: a.z - Math.sin(a.yaw) * side * 2.3 }) } // along the track, however it bends
  const works = seeded(def.seed * 13 + 5), roadworks: number[] = []
  for (let tries = 0; roadworks.length < 3 && tries < 200; tries++) {
    const d = 90 + works() * (total - 190), side = works() < 0.5 ? -1 : 1
    const free = [0, 8, 16, 24, 32].every(k => { const a = along(road, d + k); return tracks.every(t => t.role === 'road' || closest(t.pts, a.x, a.z).d - t.width / 2 > 6) && (!river.length || closest(river, a.x, a.z).d > 14) && (!rail.length || closest(rail, a.x, a.z).d > 8) && poles.every(q => dist(q, a) > 8) })
    if (!free || roadworks.some(r => Math.abs(r - d) < 80)) continue
    roadworks.push(d)
    ;[3.8, 3.1, 2.4, 1.8, 1.8, 1.8, 1.8].forEach((off, i) => { const a = along(road, d + i * 3.5); cone({ x: a.x + Math.cos(a.yaw) * off * side, z: a.z - Math.sin(a.yaw) * off * side }) })
  }
  const scatter = (n: number, ok: (p: Point) => boolean) => { const out: Point[] = []; for (let tries = 0; out.length < n && tries < n * 30; tries++) { const p = { x: pick(-X + 12, X - 12), z: pick(-Z + 12, Z - 12) }; if (ok(p)) out.push(p) } return out }
  for (const p of scatter(def.rocks, p => clear(p, 6) && fields.every(f => !inField(f, p, 4)))) rock(p.x, p.z, 1.2 + next() * 2)
  // Trees: close together in the woods, with a few standing alone in the meadows, and none in the crops.
  const trees: Post[] = [], noise = woodland(def.seed), GAP = 5.4
  for (let x = -X + 9; x < X - 9; x += GAP) for (let z = -Z + 9; z < Z - 9; z += GAP) {
    const p = { x: x + (next() - 0.5) * 3.6, z: z + (next() - 0.5) * 3.6 }, odds = next()
    if (odds < (noise(p.x, p.z) < def.woods ? 0.86 : 0.035) && fields.every(f => !inField(f, p, 2.5)) && clear(p, 2.6)) trees.push({ ...p, r: 0.45, dx: 0, dz: 0, down: false, wobble: 0 })
  }
  return { def, tracks, road, stops, sites, signs, start: { x: DEPOT_X, z: z0, yaw: Math.PI / 2 }, fields, rocks, walls, poles, river, parapets, rail, route, trees, cones }
}

/** The fields and woods as the truck feels them, and the tracks across it. */
export class Terrain implements Ground {
  readonly level: Level
  /** Walls that move: the other vehicles. */
  movers: Wall[] = []
  private boxes: { track: Track; x0: number; x1: number; z0: number; z1: number }[]
  /** Everything that can be knocked over, by 8 m square: there are thousands of trees. */
  private posts = new Map<string, Post[]>()
  constructor(level: Level) {
    this.level = level
    for (const p of [...level.trees, ...level.signs, ...level.cones]) { const k = `${Math.floor(p.x / 8)},${Math.floor(p.z / 8)}`; this.posts.get(k)?.push(p) ?? this.posts.set(k, [p]) }
    this.boxes = level.tracks.map(track => { const xs = track.pts.map(p => p.x), zs = track.pts.map(p => p.z); return { track, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) } })
  }
  heightAt() { return 0 }
  postsNear(x: number, z: number) {
    const out: Post[] = [], i = Math.floor(x / 8), j = Math.floor(z / 8)
    for (let u = i - 1; u <= i + 1; u++) for (let v = j - 1; v <= j + 1; v++) for (const c of this.posts.get(`${u},${v}`) ?? []) if (!c.down && Math.abs(c.x - x) < 7 && Math.abs(c.z - z) < 7) out.push(c)
    return out
  }
  wallsNear(x: number, z: number) { return [...this.level.walls, ...this.movers].filter(w => { const m = 5 + w.r; return x > Math.min(w.x0, w.x1) - m && x < Math.max(w.x0, w.x1) + m && z > Math.min(w.z0, w.z1) - m && z < Math.max(w.z0, w.z1) + m }) }
  /** The nearest track, how far off it is and where. */
  nearest(x: number, z: number) {
    let best = { d: Infinity, x: 0, z: 0, track: this.level.tracks[0] }
    for (const { track, x0, x1, z0, z1 } of this.boxes) {
      const half = track.width / 2
      if (Math.max(x0 - x, x - x1, z0 - z, z - z1) - half > best.d) continue // the whole track is further away than the best so far
      const c = closest(track.pts, x, z)
      if (c.d - half < best.d) best = { ...c, d: c.d - half, track }
    }
    return best
  }
  kindAt(x: number, z: number): SurfaceKind {
    const n = this.nearest(x, z), { river, def, start } = this.level
    if (n.d <= 0 && n.track.kind === 'tarmac') return 'tarmac'
    if (river.length && closest(river, x, z).d < 5.4) return 'water' // the road has bridges, but the dirt has to ford it
    if (n.d <= 0) return 'dirt'
    if (this.level.sites.some(s => s.kind === 'lake' && dist(s, { x, z }) < s.size * 0.84)) return 'water'
    return x < TOWN.east && Math.abs(z - def.road[0][1]) < TOWN.yard && x > start.x - 30 ? 'tarmac' : this.level.fields.some(f => inField(f, { x, z })) ? 'crop' : 'grass' // the depot yard is paved
  }
  /** The field of crops at a point, or undefined on a track through it. */
  fieldAt(x: number, z: number) { return this.kindAt(x, z) === 'crop' ? this.level.fields.find(f => inField(f, { x, z })) : undefined }
  surfaceAt(x: number, z: number): Surface {
    const s = SURFACE[this.kindAt(x, z)], snow = this.level.def.snow
    return snow ? { grip: s.grip * (1 - snow * 0.6), drag: s.drag * (1 + snow * 0.4) } : s
  }
  /** Whether a point is further than LOST from every track. */
  lost(x: number, z: number) { return this.nearest(x, z).d > LOST }
  /** A spot on a track at least `min` metres away, nearest first, that isn't in a closed dead end and passes the test. */
  trackNear(x: number, z: number, min: number, ok: (p: Point) => boolean = () => true): Point {
    let best: Point = this.level.start, d = Infinity
    for (const t of this.level.tracks) {
      const pts = t.shut ? t.pts.slice(0, -4) : t.pts
      for (const p of pts) { const k = dist(p, { x, z }); if (k >= min && k < d && ok(p)) { best = p; d = k } }
    }
    return best
  }
}
