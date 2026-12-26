import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { modules } from './harness.mjs'

const { server, result: [{ Vehicle }, T, R, { Bot }, { stickDrive }, Storage, { unlocked }, { Truck }] } =
  await modules(['game/Vehicle', 'world/Terrain', 'game/Run', 'game/Bot', 'game/Input', 'game/Storage', 'ui/UI', 'models'])
after(() => server.close())
const DT = 1 / 120, idle = { steer: 0, throttle: 0, brake: 0, handbrake: 0 }
const open = { surfaceAt: () => ({ grip: 1, drag: 1 }), heightAt: () => 0, postsNear: () => [], wallsNear: () => [] }
function truck(boxes = 0, speed = 0) {
  const v = new Vehicle(); v.setBoxes(boxes); v.reset(0, 0, 0); drive(v, 1)
  while (v.speed < speed) v.step(DT, { ...idle, throttle: 1 }, open)
  return v
}
function drive(v, seconds, input = idle, world = open, each) {
  for (let t = 0; t < seconds; t += DT) { v.step(DT, { ...idle, ...(typeof input === 'function' ? input(t) : input) }, world); each?.(v) }
}
/** A swerve: hard one way, then hard the other. */
const flick = t => ({ steer: t < 0.7 ? 1 : t < 1.4 ? -1 : 0, throttle: 1 })
const level = id => T.LEVELS.find(l => l.id === id)
const LEVELS = T.LEVELS.map(def => { const lv = T.buildLevel(def); return { def, lv, terrain: new T.Terrain(lv), total: T.length(lv.road) } })
/** Open grass on the first level, a long way from every track. */
const OFF = { x: -240, z: -190 }
const only = (lv, role) => lv.tracks.filter(t => t.role === role)

test('levels: the road runs inside the walls, and every stop is on a loop off it', () => {
  for (const { def, lv, terrain } of LEVELS) {
    assert(lv.road.every(p => Math.abs(p.x) < T.WORLD.x - 20 && Math.abs(p.z) < T.WORLD.z - 20), def.id)
    assert.equal(lv.stops.length, T.STOPS)
    for (const s of lv.stops) assert(terrain.nearest(s.x, s.z).d < 1, `${def.id}: stop ${s.x},${s.z} is off the tracks`)
    assert.deepEqual(T.buildLevel(def).stops, lv.stops, 'always the same level')
  }
})
test('levels: no two have the same road, even turned over, or the same deliveries', () => {
  const line = (lv, flip) => Array.from({ length: 21 }, (_, i) => T.along(lv.road, i / 20 * T.length(lv.road))).map(p => ({ x: p.x, z: p.z * flip }))
  for (const [i, a] of LEVELS.entries()) for (const b of LEVELS.slice(i + 1)) {
    for (const flip of [1, -1]) { const other = line(b.lv, flip), apart = line(a.lv, 1).reduce((s, p, k) => s + T.dist(p, other[k]), 0) / 21; assert(apart > 60, `${a.def.id} and ${b.def.id} are only ${apart.toFixed(0)} m apart`) }
    assert.notDeepEqual(a.lv.stops.map(s => s.place), b.lv.stops.map(s => s.place))
  }
})
test('fields: every one can be driven through, and none has a tree, a building or a delivery in it', () => {
  for (const { def, lv, terrain } of LEVELS) {
    assert(lv.fields.length >= 4, def.id)
    for (const [i, f] of lv.fields.entries()) {
      const what = `${def.id}: the ${f.crop} at ${f.x},${f.z}`
      assert(!lv.trees.some(t => T.inField(f, t)), `${what} has trees in it`)
      for (const w of lv.walls) for (const k of [0, 0.25, 0.5, 0.75, 1]) assert(!T.inField(f, { x: w.x0 + (w.x1 - w.x0) * k, z: w.z0 + (w.z1 - w.z0) * k }, w.r) || lv.parapets.includes(w), `${what} has a wall in it at ${w.x0.toFixed(0)},${w.z0.toFixed(0)}`)
      for (const s of lv.stops) assert(!T.inField(f, s, T.BAY), `${what} is on the ${s.place}`)
      for (const g of lv.fields.slice(i + 1)) assert(Math.hypot(f.x - g.x, f.z - g.z) > 40, `${what} is on another field`)
      assert(terrain.fieldAt(f.x + 3, f.z + 3) === f || terrain.fieldAt(f.x - 9, f.z - 9) === f, what)
    }
  }
})
test('run: cutting through a field costs one payment to the farmer, however long you stay in it', () => {
  const r = new R.Run(T.LEVELS[0]), f = r.level.fields.find(f => f.crop === 'wheat' && f.x < 0)
  for (const turn of [0, 1]) { place(r, { x: f.x - 10, z: f.z }, Math.PI / 2); for (let t = 0; t < 2; t += DT) r.step(DT, { ...idle, throttle: 1 }); place(r, { x: f.x + 90, z: f.z - 40 + turn }) }
  assert.equal(r.hits.crop, 1); assert.equal(r.hits.tree, 0); assert.equal(r.owed, 20); assert.equal(r.onboard, 5)
})
test('levels: nothing solid stands on a track you can use', () => {
  for (const { def, lv } of LEVELS) for (const t of lv.tracks.filter(t => !t.shut)) for (const p of t.pts) for (const w of lv.walls)
    assert(T.closest([{ x: w.x0, z: w.z0 }, { x: w.x1, z: w.z1 }], p.x, p.z).d - w.r > t.width / 2, `${def.id}: a wall on a ${t.role} at ${p.x.toFixed(0)},${p.z.toFixed(0)}`)
})
test('levels: no boulder, hill or landmark stands on a delivery', () => {
  for (const { def, lv } of LEVELS) for (const s of lv.stops) {
    for (const r of lv.rocks) assert(T.dist(r, s.at) - r.r > 9, `${def.id}: a rock ${T.dist(r, s.at).toFixed(0)} m from the ${s.place}`)
    for (const m of lv.sites) assert(T.dist(m, s.at) - (m.size > 1 ? m.size : 6) > 9, `${def.id}: the ${m.kind} is on the ${s.place}`)
  }
})
test('rivers: bridges on the road are dry, dirt tracks ford the water, and nothing solid stands in it', () => {
  const wet = LEVELS.filter(({ lv }) => lv.river.length); assert(wet.length >= 3)
  let fords = 0
  for (const { def, lv, terrain } of wet) {
    const over = t => t.pts.filter(p => T.closest(lv.river, p.x, p.z).d < 4)
    assert(over(lv.tracks[0]).length, `${def.id}: the road never crosses the river`)
    for (const p of over(lv.tracks[0])) assert.equal(terrain.kindAt(p.x, p.z), 'tarmac', def.id)
    for (const t of lv.tracks.slice(1)) for (const p of over(t)) { assert.equal(t.role, 'cut', `${def.id}: a ${t.role} in the river`); assert.equal(terrain.kindAt(p.x, p.z), 'water'); fords++ }
    for (const w of lv.walls) if (!lv.parapets.includes(w) && Math.abs(w.x0) < T.WORLD.x - 5 && Math.abs(w.z0) < T.WORLD.z - 5) assert(T.closest(lv.river, w.x0, w.z0).d - w.r > 6, `${def.id}: something stands in the river at ${w.x0.toFixed(0)},${w.z0.toFixed(0)}`)
  }
  assert(fords)
})
test('levels: shortcuts really are shorter, and none of them misses a delivery', () => {
  for (const { def, lv, total } of LEVELS) {
    const cuts = only(lv, 'cut'); assert(cuts.length >= 2, def.id)
    for (const [i, t] of cuts.entries()) {
      const [from, to] = def.cuts[i], [a, b] = [t.pts[0], t.pts.at(-1)]
      assert(T.closest(lv.road, a.x, a.z).d < 0.5 && T.closest(lv.road, b.x, b.z).d < 0.5, 'joins the road at both ends')
      assert((to - from) * total > T.length(t.pts) + 30, `${def.id}: a shortcut that saves nothing`)
      assert(!def.stops.some(([at]) => at > from && at < to), `${def.id}: a shortcut past a delivery`)
    }
  }
})
test('levels: there are plenty of dead ends, each really is shut, and none has a way round', () => {
  for (const { def, lv, terrain } of LEVELS) {
    const spurs = only(lv, 'spur'); assert(spurs.length >= 5 && spurs.every(t => t.shut), def.id)
    for (const t of spurs) {
      const { at, yaw, kind } = t.shut, v = new Vehicle(), from = T.along(t.pts, T.length(t.pts) - 22), past = () => (v.position.x - at.x) * Math.sin(yaw) + (v.position.z - at.z) * Math.cos(yaw)
      for (const sway of [0, 0.6, -0.6]) {
        v.reset(from.x, from.z, from.yaw); v.setBoxes(0)
        drive(v, 9, tt => ({ throttle: 1, steer: sway * Math.sin(tt) }), terrain, v => assert(past() < 4 && Math.hypot(v.position.x - at.x, v.position.z - at.z) < 40, `${def.id}: got ${past().toFixed(1)} m past a ${kind}`))
      }
    }
  }
})
test('depot: houses on three sides, so the road is the only way out', () => {
  for (const { def, lv, terrain } of LEVELS) for (const yaw of [-Math.PI / 2, 0, Math.PI, -2.4, -0.7]) { // west, south, north and between
    const v = new Vehicle(); v.reset(lv.start.x, lv.start.z, yaw)
    drive(v, 9, { throttle: 1 }, terrain, ({ position: p }) => assert(p.x > T.TOWN.east || p.x > T.TOWN.back && Math.abs(p.z - lv.start.z) < T.TOWN.yard, `${def.id}: into the houses at ${p.x.toFixed(0)},${p.z.toFixed(0)}`))
  }
})
test('signposts: one beside each way in to every delivery, off the roads, pointing down the track', () => {
  for (const { def, lv, terrain } of LEVELS) {
    assert.equal(lv.signs.length, T.STOPS * 2, def.id)
    for (const [i, t] of only(lv, 'loop').entries()) for (const [k, pts] of [t.pts, [...t.pts].reverse()].entries()) {
      const s = lv.signs[i * 2 + k], half = s.place.length * 0.32 + 1.3, what = `${def.id}: the ${s.place} sign at ${s.x.toFixed(0)},${s.z.toFixed(0)}`
      assert.equal(s.place, lv.stops[i].place); assert(T.dist(s, pts[0]) < 22, `${what} is ${T.dist(s, pts[0]).toFixed(0)} m from the turning`)
      for (let u = -1; u <= 1; u += 0.1) assert(terrain.nearest(s.x + Math.sin(s.yaw) * half * u, s.z + Math.cos(s.yaw) * half * u).d > 1.3, `${what} is over a track`)
      const near = (x, z) => T.dist({ x, z }, lv.stops[i]); assert(near(s.x + Math.sin(s.yaw), s.z + Math.cos(s.yaw)) < near(s.x, s.z), `${what} points the wrong way`)
    }
  }
})
test('surfaces: tarmac grips, dirt is looser, grass drags, water drags more, and snow takes grip from all of them', () => {
  const { lv, terrain: t } = LEVELS[0], road = lv.road[40], dirt = only(lv, 'loop')[0].pts[4], grass = OFF
  assert.deepEqual([road, dirt, grass].map(p => t.kindAt(p.x, p.z)), ['tarmac', 'dirt', 'grass'])
  const [a, b, c] = [road, dirt, grass].map(p => t.surfaceAt(p.x, p.z))
  assert(a.grip > b.grip && b.grip > c.grip && a.drag < b.drag && b.drag < c.drag)
  const pines = LEVELS[2], wet = pines.lv.river.filter(p => pines.terrain.nearest(p.x, p.z).d > 8), over = pines.lv.road.filter(p => T.closest(pines.lv.river, p.x, p.z).d < 3)
  assert(wet.length && wet.every(p => pines.terrain.kindAt(p.x, p.z) === 'water' && pines.terrain.surfaceAt(p.x, p.z).drag > c.drag))
  assert(over.length && over.every(p => pines.terrain.kindAt(p.x, p.z) === 'tarmac'), 'the bridges are dry')
  const snowy = LEVELS[4], r = snowy.lv.road[40]
  assert(snowy.terrain.surfaceAt(r.x, r.z).grip < 0.8)
})
test('surfaces: the same truck is slower on grass than on tarmac, and slower still in the crops', () => {
  const top = kind => { const v = truck(5), w = { ...open, surfaceAt: () => T.SURFACE[kind] }; drive(v, 14, { throttle: 1 }, w); return v.speed }
  assert(top('grass') < top('tarmac') - 1.5 && top('crop') < top('grass') - 1, ['tarmac', 'grass', 'crop'].map(top).join(' / '))
})

test('truck: settles level and still', () => {
  for (const n of [0, 5]) { const v = truck(n); drive(v, 3); assert(v.up.y > 0.999); assert(v.speed < 0.02); assert.equal(v.grounded, 4) }
})
test('truck: steering right turns to the driver\'s right', () => {
  const v = truck(0, 5); drive(v, 1, { steer: 1 }) // heading south, so right is west
  assert(v.position.x < -0.5, String(v.position.x))
})
test('truck: bumps into round things with its nose, not only with its tail', () => {
  const v = truck(), wall = { x0: 0, z0: 14, x1: 0, z1: 14, r: 3 }; let hit = 0
  for (let t = 0; t < 4; t += DT) { v.step(DT, { ...idle, throttle: 1 }, { ...open, wallsNear: () => [wall] }); hit = Math.max(hit, v.events.wall) }
  assert(hit > 2); assert(v.position.z < 14 - 3 - 3.4, `the nose is ${(v.position.z + 3.75 - 11).toFixed(1)} m inside it`)
})
test('truck: a full load leans further, and neither ever topples', () => {
  const peak = n => { const v = truck(n, 10); let most = 0; drive(v, 4, flick, open, v => { most = Math.max(most, Math.abs(v.lean)); assert(v.up.y > 0.9) }); return most }
  const empty = peak(0), full = peak(5)
  assert(empty > 0.1 && full > empty * 1.2, `${empty} / ${full}`)
})
test('wheels: nothing shows through the bed, however hard the truck rocks', () => {
  const model = new Truck(), ray = new Raycaster(), down = new Vector3(), at = new Vector3()
  /** Looks straight down on an empty bed: the first thing to be seen has to be the planks. */
  const check = (v, what) => {
    model.update(v, 1, DT, 0, 0); model.root.updateMatrixWorld(true)
    const bed = model.root.children[1]
    for (let x = -1.3; x <= 1.31; x += 0.2) for (const z of [-3.4, -2.7, -2.45, -2.2, -1.95, -1.7, -0.6, 0.6, 1.3]) {
      bed.localToWorld(at.set(x, 2.5, z)); down.set(0, -1, 0).transformDirection(bed.matrixWorld)
      ray.set(at, down)
      const [hit] = ray.intersectObject(model.root).filter(h => h.object.visible)
      assert(hit.object.parent === bed && Math.abs(bed.worldToLocal(hit.point).y - 1.12) < 0.02, `${what}: something shows through the bed at ${x.toFixed(2)}, ${z}`)
    }
  }
  for (const n of [0, 5]) {
    const v = truck(n, 12); let k = 0
    check(v, 'level')
    drive(v, 4, flick, open, v => { if (k++ % 6 === 0) check(v, `${n} boxes, lean ${v.lean.toFixed(2)}`) })
  }
})

const place = (run, p, yaw = 0) => { run.vehicle.reset(p.x, p.z, yaw); run.step(DT, idle) }
test('run: starts full, and the arrow points to the first stop', () => {
  for (const def of T.LEVELS) { const r = new R.Run(def); assert.equal(r.onboard, 5); assert.equal(r.target.kind, 'stop'); assert.deepEqual([r.target.x, r.target.z], [r.level.stops[0].x, r.level.stops[0].z]) }
})
test('run: delivers one package per stop, in order, and finishes after five', () => {
  const r = new R.Run(T.LEVELS[0])
  for (let i = 0; i < 5; i++) {
    assert.equal(r.stop, i); place(r, r.level.stops[i])
    for (let t = 0; t < 1; t += DT) r.step(DT, idle)
    assert.equal(r.onboard, 4 - i)
  }
  assert(r.done); assert.equal(r.stop, 5)
})
test('run: a moving truck, or one outside the bay, delivers nothing', () => {
  const r = new R.Run(T.LEVELS[0]), s = r.level.stops[0]
  place(r, s); r.vehicle.velocity.set(0, 0, 8); for (let t = 0; t < 0.3; t += DT) { r.vehicle.velocity.set(0, 0, 8); r.step(DT, idle) }
  assert.equal(r.onboard, 5)
  place(r, { x: s.x + T.BAY + 3, z: s.z }); for (let t = 0; t < 2; t += DT) r.step(DT, idle)
  assert.equal(r.onboard, 5)
})
test('run: a hard hit loses one package onto a track, and the arrow points to it', () => {
  const r = new R.Run(T.LEVELS[0]), wall = r.level.walls.find(w => w.r === 4 && w.z0 === w.z1 && w.z0 > 0)
  r.vehicle.reset(0, wall.z0 - 20, 0); r.vehicle.velocity.z = 12
  for (let t = 0; t < 3 && !r.lost; t += DT) r.step(DT, { ...idle, throttle: 1 })
  for (let t = 0; t < 0.5; t += DT) r.step(DT, idle)
  assert.equal(r.lost, 1); assert.equal(r.onboard, 4); assert.equal(r.hits.pole, 0, 'only a pole is billed')
  const [p] = r.dropped; assert.deepEqual([r.target.x, r.target.z], [p.x, p.z]); assert(r.terrain.nearest(p.x, p.z).d < 0.5)
  assert(!r.level.tracks.some(t => t.shut && t.pts.slice(-4).some(q => Math.hypot(q.x - p.x, q.z - p.z) < 3)), 'dropped into a dead end')
  r.dropped.forEach(d => { d.age = 2 }); place(r, p); assert.equal(r.onboard, 5); assert.equal(r.dropped.length, 0)
})
test('run: a tree goes over with a thump, once, and costs a repair but no package', () => {
  const r = new R.Run(T.LEVELS[0]), c = r.level.trees.find(c => r.level.walls.every(w => T.closest([{ x: w.x0, z: w.z0 }, { x: w.x1, z: w.z1 }], c.x, c.z).d - w.r > 25)), felled = []
  r.vehicle.reset(c.x, c.z - 9, 0); r.vehicle.velocity.z = 10
  for (let t = 0; t < 2; t += DT) { r.step(DT, { ...idle, throttle: 1 }); felled.push(...r.events.splice(0).filter(e => e.type === 'bill' && e.bill === 'tree' && e.at.x === c.x && e.at.z === c.z)) }
  assert.equal(felled.length, 1); assert(c.down); assert.equal(r.owed, 50 * r.level.trees.filter(p => p.down).length); assert.equal(r.lost, 0); assert.equal(r.onboard, 5)
})
test('cones: eight at the end of every dead end, a few lane closures on the road, and none on anything solid', () => {
  for (const { def, lv } of LEVELS) {
    const ends = lv.tracks.filter(t => t.shut).length, works = (lv.cones.length - ends * 8) / 7
    assert(Number.isInteger(works) && works >= 2, `${def.id}: ${works} lane closures`)
    for (const c of lv.cones) {
      assert(c.soft && c.r === 0.3)
      for (const w of lv.walls) assert(T.closest([{ x: w.x0, z: w.z0 }, { x: w.x1, z: w.z1 }], c.x, c.z).d - w.r > c.r, `${def.id}: a cone on a wall at ${c.x.toFixed(0)},${c.z.toFixed(0)}`)
    }
    assert.deepEqual(T.buildLevel(def).cones.map(c => [c.x, c.z]), lv.cones.map(c => [c.x, c.z]), 'always in the same places')
  }
})
test('run: a cone goes over at a touch for £5, hardly slows the truck, and costs no package', () => {
  const r = new R.Run(T.LEVELS[0]), c = r.level.cones.find(c => r.level.walls.every(w => T.closest([{ x: w.x0, z: w.z0 }, { x: w.x1, z: w.z1 }], c.x, c.z).d - w.r > 12))
  r.vehicle.reset(c.x, c.z - 9, 0); r.vehicle.velocity.z = 6
  for (let t = 0; t < 1.5; t += DT) r.step(DT, { ...idle, throttle: 1 })
  assert(c.down); assert.equal(r.hits.cone, 1); assert.equal(r.owed, 5); assert.equal(r.lost, 0); assert.equal(r.onboard, 5); assert(r.vehicle.speed > 4, 'a cone is not a wall')
})
test('traffic: the same vehicles in the same places, every time, in the lane the bot is not in', () => {
  const [a, b] = [0, 1].map(() => new R.Run(T.LEVELS[2]))
  for (let t = 0; t < 30; t += DT) { a.step(DT, idle); b.step(DT, idle) }
  assert.deepEqual(a.traffic.movers.map(m => [m.x, m.z, m.v]), b.traffic.movers.map(m => [m.x, m.z, m.v]))
  assert(a.traffic.movers.every(m => m.v > 1), 'they drive')
  for (const { def, lv } of LEVELS) for (const m of new R.Run(def).traffic.movers) { // the driver's left of the way they face is the right of the road
    const n = T.closest(lv.road, m.x, m.z)
    assert(Math.abs(n.d - 2.5) < 0.4, `${def.id}: ${m.kind} is ${n.d.toFixed(1)} m off the middle`)
  }
})
test('traffic: a vehicle stops and honks for a truck in its way, without touching it', () => {
  const r = new R.Run(T.LEVELS[0]), m = r.traffic.movers[0], p = m.path.at(m.s + 14), bumps = [], honks = []
  place(r, p, m.yaw)
  for (let t = 0; t < 6; t += DT) { r.step(DT, idle); for (const e of r.events.splice(0)) (e.type === 'honk' ? honks : bumps).push(e) }
  assert(m.v < 0.1); assert(honks.length >= 1); assert.equal(bumps.length, 0)
  assert(Math.hypot(m.x - p.x, m.z - p.z) > 6, 'it stopped short of the truck')
  place(r, r.level.start, 0); for (let t = 0; t < 4; t += DT) r.step(DT, idle)
  assert(m.v > 5, 'and sets off again')
})
test('traffic: at the end of its road a vehicle waits for the truck to go, then comes back in at the other end', () => {
  const r = new R.Run(T.LEVELS[0]), m = r.traffic.movers[0], end = m.path.length - m.size.length / 2
  m.s = end; m.place(0); place(r, m.path.at(end - 10), m.yaw)
  for (let t = 0; t < 3; t += DT) r.step(DT, idle)
  assert(m.s > end - 1 && m.v === 0, 'waits while the truck is near')
  place(r, r.level.start, 0); for (let t = 0; t < 1; t += DT) r.step(DT, idle)
  assert(m.s < 30, `back at the start of its road, not ${m.s.toFixed(0)}`)
})
test('run: a signpost goes over too, and you pay its owner, but it costs no package', () => {
  const r = new R.Run(T.LEVELS[0]), [s] = r.level.signs, x = Math.sin(s.yaw), z = Math.cos(s.yaw)
  r.vehicle.reset(s.x - x * 7, s.z - z * 7, s.yaw); r.vehicle.velocity.set(x * 9, 0, z * 9)
  for (let t = 0; t < 1; t += DT) r.step(DT, idle)
  assert(s.down); assert.equal(r.hits.sign, 1); assert.equal(r.owed, 100); assert.equal(R.BILLS.sign.why, 'Pay the owner'); assert.equal(r.lost, 0); assert.equal(r.onboard, 5)
})
test('run: crashing into a telegraph pole loses a package and brings a bill from the council, every time', () => {
  for (const def of T.LEVELS.filter(l => l.poles)) {
    const r = new R.Run(def), p = r.level.poles[3], n = T.closest(r.level.road, p.x, p.z), x = (p.x - n.x) / n.d, z = (p.z - n.z) / n.d
    for (const times of [1, 2]) {
      r.vehicle.reset(p.x - x * 12, p.z - z * 12, Math.atan2(x, z)); r.vehicle.velocity.set(x * 10, 0, z * 10)
      for (let t = 0; t < 2; t += DT) r.step(DT, idle)
      assert.equal(r.hits.pole, times); assert.equal(r.owed, 200 * times); assert.equal(r.lost, times); assert.equal(r.onboard, 5 - times)
    }
    assert(r.events.some(e => e.type === 'knock' && e.bill === 'pole'))
  }
})
test('run: far from every track for a few seconds is lost, but the arrow stays on the delivery', () => {
  const r = new R.Run(T.LEVELS[0]), p = OFF
  assert(r.terrain.nearest(p.x, p.z).d > T.LOST, 'pick a point further from the road')
  place(r, p); for (let t = 0; t < 3; t += DT) r.step(DT, idle)
  assert(r.astray); assert.deepEqual([r.target.kind, r.target.x, r.target.z], ['stop', r.level.stops[0].x, r.level.stops[0].z])
  assert(r.events.some(e => e.type === 'lost'))
  place(r, r.level.road[30]); r.step(DT, idle)
  assert(!r.astray); assert.equal(r.target.kind, 'stop')
})
test('run: recovering puts the truck on a track, upright, facing along it', () => {
  const r = new R.Run(T.LEVELS[0]); r.vehicle.reset(OFF.x, OFF.z, 2); r.vehicle.rotation.setFromAxisAngle({ x: 0, y: 0, z: 1 }, 3)
  for (let t = 0; t < 3; t += DT) r.step(DT, idle)
  assert(r.vehicle.up.y > 0.9); assert(r.terrain.nearest(r.vehicle.position.x, r.vehicle.position.z).d < 1)
})
test('run: recovering never puts the truck in the closed end of a track', () => {
  for (const def of T.LEVELS) {
    const r = new R.Run(def), closed = r.level.tracks.filter(t => t.shut).flatMap(t => t.pts.slice(-4))
    for (const p of closed) { r.vehicle.reset(p.x, p.z, 0); r.recover(); const v = r.vehicle.position; assert(!closed.some(q => Math.hypot(q.x - v.x, q.z - v.z) < 1), `${def.id}: put back in a dead end near ${p.x.toFixed(0)},${p.z.toFixed(0)}`) }
  }
})
test('run: stars', () => {
  const [d] = T.LEVELS
  assert.deepEqual(R.starsFor(d, d.par, 0), [true, true, true]); assert.deepEqual(R.starsFor(d, d.par + 1, 2), [true, false, false])
})

test('the bot finishes every level in the par time, without dropping a package or getting lost', () => {
  for (const def of T.LEVELS) {
    const r = new R.Run(def), bot = new Bot(r)
    while (!r.done && r.time < def.par * 2) { r.step(DT, bot.input(DT)); assert(!r.astray, `${def.id}: the bot got lost`) }
    assert(r.done, `${def.id} not finished`); assert.equal(r.lost, 0)
    assert.equal(r.hits.tree + r.hits.crop + r.hits.sign + r.hits.pole, 0, `${def.id}: the bot hit more than cones`); assert.equal(r.owed, 5 * r.hits.cone) // it drives straight through the roadworks
    assert(r.time <= def.par && r.time > def.par * 0.9, `${def.id}: par ${def.par} but the bot took ${r.time.toFixed(1)}`)
  }
})

test('thumbstick: turns the short way round to the heading, and backs up when pulled behind', () => {
  assert.equal(stickDrive(0.1, 0, 0).throttle, 0)
  assert(stickDrive(1, 0, 0).steer < 0); assert(stickDrive(1, 0, Math.PI).steer > 0)
  const ahead = stickDrive(0, 1, 0); assert.equal(ahead.throttle, 1); assert(Math.abs(ahead.steer) < 1e-6)
  const back = stickDrive(0, -1, 0); assert.equal(back.throttle, 0); assert.equal(back.brake, 1)
})

test('progress: finishing a level opens the next, stars are kept, and unreadable data starts fresh', () => {
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) } })
  assert.deepEqual([0, 1, 2].map(unlocked), [true, false, false])
  Storage.saveLevel('meadow', 100, [true, true, false])
  assert.deepEqual([0, 1, 2].map(unlocked), [true, true, false])
  assert.deepEqual(Storage.saveLevel('meadow', 120, [true, false, true]), { best: { time: 100, stars: [true, true, true] }, record: false })
  for (const bad of ['{oops', '7', '{"time":"x"}', '[]']) { data.set('tt3-forest:best:meadow', bad); assert.equal(Storage.loadBest('meadow'), null, bad); assert(!unlocked(1)) }
  globalThis.location = { search: '?unlock' }
  try { assert(T.LEVELS.every((_, i) => unlocked(i))) } finally { delete globalThis.location }
  assert(!unlocked(1))
})
