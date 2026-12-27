import { Group, Mesh, MeshBasicMaterial, Scene, Vector3, WebGLRenderer } from 'three'
import { boxMesh, boxSize, TrafficModel, Truck, vehicleMood, wrapBoxes } from '../models'
import { dispose, Scenery, THEMES } from '../world/Scenery'
import { Batch, snow } from '../world/Shapes'
import { billed, UI, unlocked } from '../ui/UI'
import { Bot } from './Bot'
import { Overhead } from './Camera'
import { headlights, Puffs, SkidMarks } from './Effects'
import { Input } from './Input'
import { Light } from './Mood'
import { LEVELS, Run, starsFor } from './Run'
import type { Pack, RunEvent } from './Run'
import { Sound } from './Sound'
import { loadMuted, saveMuted, saveLevel } from './Storage'
import { CAPACITY } from './Vehicle'
import type { Crop } from '../world/Levels'
import { STOPS } from '../world/Terrain'

const STEP = 1 / 120, WHITE = 0xfff6e4, YELLOW = 0xffbe3d, INK = 0x24262c
const ease = (t: number) => t * t * (3 - 2 * t)

interface Flight { mesh: Mesh; from: Vector3; to: () => Vector3; age: number; length: number; height: number; spin: number; size: [number, number]; done: () => void }

/** The arrow round the truck, the marker over the target, and the boxes lying about. All drawn, never felt. */
class Pointers {
  readonly root = new Group()
  private arrow = new Group()
  private marker = new Group()
  private ring: Mesh
  private tint = new MeshBasicMaterial({ color: WHITE, depthTest: false, transparent: true })
  private boxes = new Map<number, Mesh>()
  constructor() {
    const arrow = (grow: number): [number, number][] => [[0, 1.5 + grow * 1.5], [1.25 + grow * 1.3, -0.35 - grow * 0.4], [0.5 + grow, -0.35 - grow * 0.4], [0.5 + grow, -1.2 - grow], [-0.5 - grow, -1.2 - grow], [-0.5 - grow, -0.35 - grow * 0.4], [-1.25 - grow * 1.3, -0.35 - grow * 0.4]]
    const dark = new MeshBasicMaterial({ color: INK, depthTest: false, transparent: true })
    const outline = new Mesh(new Batch().poly(INK, arrow(0.24)).geometry(), dark), face = new Mesh(new Batch().poly(WHITE, arrow(0)).geometry(), this.tint)
    outline.renderOrder = 20; face.renderOrder = 21
    this.arrow.add(outline, face)
    const cone = new Mesh(new Batch().cone(WHITE, 1, 1.5, { y: 1.5, rx: Math.PI }, 4).geometry(), this.tint), shell = new Mesh(new Batch().cone(INK, 1.32, 1.95, { y: 1.72, rx: Math.PI }, 4).geometry(), dark)
    shell.renderOrder = 18; cone.renderOrder = 19
    this.marker.add(shell, cone)
    const g = new Batch(), n = 28, r = (a: number, d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d]
    for (let i = 0; i < n; i += 2) { const a = i / n * Math.PI * 2, b = (i + 1.2) / n * Math.PI * 2; g.poly(YELLOW, [r(a, 1.9), r(b, 1.9), r(b, 2.3), r(a, 2.3)]) }
    this.ring = new Mesh(g.geometry(), new MeshBasicMaterial({ color: YELLOW }))
    this.root.add(this.arrow, this.marker, this.ring)
  }
  update(run: Run, truck: Vector3, time: number, visible: boolean) {
    const t = run.target, distance = Math.hypot(t.x - truck.x, t.z - truck.z) || 1, dx = (t.x - truck.x) / distance, dz = (t.z - truck.z) / distance, near = distance < 11 || run.done
    this.arrow.visible = visible && !near; this.marker.visible = visible && !run.done
    this.tint.color.set(t.kind === 'stop' ? YELLOW : WHITE)
    this.arrow.position.set(truck.x + dx * 6.4, 4, truck.z + dz * 6.4)
    this.arrow.rotation.y = Math.atan2(dx, dz); this.arrow.scale.setScalar(1.05 + Math.sin(time * 6) * 0.06)
    this.marker.position.set(t.x, (t.kind === 'stop' ? 4.4 : 2.4) + Math.abs(Math.sin(time * 4)) * 0.9, t.z); this.marker.rotation.y = time * 2
    this.ring.visible = visible && t.kind === 'pack'
    this.ring.position.set(t.x, 0.05, t.z); this.ring.rotation.y = -time; this.ring.scale.setScalar(1 + Math.sin(time * 5) * 0.06)
    const live: Pack[] = run.dropped
    for (const [id, m] of this.boxes) if (!live.some(b => b.id === id)) { m.removeFromParent(); this.boxes.delete(id) }
    for (const b of live) {
      let m = this.boxes.get(b.id)
      if (!m) { this.boxes.set(b.id, m = boxMesh(1.7)); this.root.add(m) }
      m.visible = !b.from || b.age > 0.9
      const pop = b.from ? 1 : Math.min(1, b.age * 3)
      m.position.set(b.x, 0.02 + (1 - pop) * 3, b.z); m.scale.setScalar(ease(pop)); m.rotation.y = b.id * 1.3
    }
    return near || !visible ? null : { x: this.arrow.position.x + dx * 2.6, z: this.arrow.position.z + dz * 2.6, metres: Math.max(10, Math.round(distance / 10) * 10) }
  }
  clear() { for (const m of this.boxes.values()) m.removeFromParent(); this.boxes.clear() }
}

/** What flies up when the truck goes through each crop, and off the grass. */
const STALKS: Record<Crop, number[]> = { wheat: [0xf2d070, 0xd9ae48], corn: [0x8fb548, 0xf2c14e], lavender: [0xad8fdc, 0x8a68c4], sunflowers: [0xffc42e, 0x6f9a42], pumpkins: [0xf08a2a, 0xffc070], cabbages: [0xb4d48e, 0x7fae72], firs: [0x4f8a52, 0x3a6b42] }
const GRASS = 0xb4b27a

type Mode = 'title' | 'playing' | 'paused' | 'results'

export class Game {
  readonly renderer: WebGLRenderer
  readonly input = new Input()
  readonly ui: UI
  run!: Run
  mode: Mode = 'title'
  private scene = new Scene()
  private view = new Overhead()
  private light: Light
  private scenery?: Scenery
  private truck = new Truck()
  private beams = headlights()
  private pointers = new Pointers()
  private skids = new SkidMarks()
  private puffs = new Puffs()
  private flights: Flight[] = []
  private dock = new Group()
  private traffic: TrafficModel[] = []
  private sound?: Sound
  private muted = loadMuted()
  private bot?: Bot
  private index = 0
  private shown = 0
  private accumulator = 0
  private last = 0
  private time = 0
  private ending = 0
  private chirp = 3
  private told = new Set<string>()
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer)
    this.scene.add(this.truck.root, this.pointers.root, this.beams, this.skids.mesh, this.puffs.mesh, this.dock)
    this.ui = new UI(parent, this.input, {
      start: i => this.start(i), resume: () => this.pause(), restart: () => this.start(this.index), menu: () => this.title(), pause: () => this.pause(), mute: () => this.mute(), preview: i => this.mood(i),
    })
    this.ui.muted(this.muted)
    const { signal } = this.controller
    const sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    // Tapping the road sounds the horn.
    canvas.addEventListener('pointerdown', e => { if (this.mode === 'playing') this.input.press('horn', 'tap' + e.pointerId) }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) canvas.addEventListener(type, e => this.input.release('horn', 'tap' + e.pointerId), { signal })
    // Sound needs a tap or key press first, which ?level= skips.
    const wake = () => { if (this.mode === 'playing') this.wake() }
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.title()
    this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  private resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.view.resize(w, h); this.view.update(this.run.vehicle, this.run.vehicle.position, 0, this.aside, true)
    this.draw()
  }
  private get aside() { return this.mode === 'title' ? innerWidth > innerHeight ? 0.2 : 0.0001 : 0 }
  private wake() {
    try { this.sound ??= new Sound(this.muted); this.sound.setActive(true) } catch { /* sound is optional */ }
  }
  /** The truck's headlamps. They come on by themselves after dark, and L switches them. */
  private lights(on: boolean) { this.beams.visible = on; this.truck.lights(on) }
  private mood(i: number) {
    const def = LEVELS[i], m = this.light.set(def.mood)
    this.scenery?.mood(m.glow); vehicleMood(m.glow)
    this.lights(m.glow > 0); this.beams.material.opacity = m.glow ? m.glow ** 2 : 0.6
    const christmas = def.mood === 'christmas'
    snow.value = def.snow > 0 ? 1 : 0; wrapBoxes(christmas)
  }
  private load(run: Run) {
    this.run = run
    if (this.scenery) { this.scenery.root.removeFromParent(); dispose(this.scenery.root) }
    this.scenery = new Scenery(run.terrain)
    for (const m of this.traffic) m.root.removeFromParent()
    this.traffic = run.traffic.movers.map(m => new TrafficModel(m))
    this.scene.add(this.scenery.root, ...this.traffic.map(m => m.root))
    this.flights.forEach(f => f.mesh.removeFromParent()); this.flights = []
    this.dock.clear(); this.pointers.clear(); this.skids.clear()
    this.shown = run.onboard; this.accumulator = 0; this.ending = 0; this.last = performance.now()
    this.input.clear()
  }
  /** The bot drives the latest level behind the title. */
  title() {
    this.mode = 'title'
    const i = Math.max(0, LEVELS.findLastIndex((_, i) => unlocked(i)))
    this.load(new Run(LEVELS[i])); this.bot = new Bot(this.run)
    for (let t = 0; t < 20; t += STEP) this.run.step(STEP, this.bot.input(STEP)) // start somewhere down the road
    this.run.events = []
    this.mood(i); this.sound?.setActive(false); this.ui.title()
    this.view.update(this.run.vehicle, this.run.vehicle.position, 0, this.aside, true)
  }
  start(i: number) {
    this.mode = 'playing'; this.index = i; this.bot = undefined
    this.wake(); this.sound?.play('tap')
    this.load(new Run(LEVELS[i])); this.mood(i); this.ui.play()
    this.view.update(this.run.vehicle, this.run.vehicle.position, 0, 0, true)
    setTimeout(() => { if (this.mode === 'playing' && this.run.time < 1) this.tip('start', `Deliver all five ${this.ui.box}s. Look for the signposts.`) }, 500)
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(); this.sound?.setActive(false) }
    else if (this.mode === 'paused') { this.mode = 'playing'; this.ui.play(); this.sound?.setActive(true); this.last = performance.now() }
    this.input.clear()
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  private tip(id: string, text: string, warn = false) { if (this.told.has(id)) return; this.told.add(id); this.ui.toast(text, warn) }
  private finish() {
    const { def, time, lost } = this.run, stars = starsFor(def, time, lost), { best, record } = saveLevel(def.id, time, stars)
    this.mode = 'results'
    this.ui.results(this.index, this.run, stars, best, record, i => this.sound?.play('star', i))
    this.input.clear()
  }

  private fly(size: number, from: Vector3, to: () => Vector3, length: number, height: number, done: () => void, end = size, spin = 0) {
    const mesh = boxMesh(size); mesh.position.copy(from); this.scene.add(mesh)
    this.flights.push({ mesh, from, to, age: 0, length, height, spin, size: [1, end / size], done })
  }
  private react(e: RunEvent) {
    const { x, z } = e.at, n = this.run.onboard, quiet = this.mode === 'title', near = Math.max(0, 1 - Math.hypot(x - this.run.vehicle.position.x, z - this.run.vehicle.position.z) / 60)
    if (!quiet && ['bump', 'done', 'honk'].includes(e.type)) this.sound?.play(e.type as 'bump', e.power, near)
    switch (e.type) {
      case 'pickup': {
        const slot = n - 1, size = boxSize(slot)
        this.fly(1.7, new Vector3(e.pack!.x, 0.1, e.pack!.z), () => this.truck.slot(slot), 0.34, 2.6, () => { this.shown = Math.max(this.shown, Math.min(n, this.run.onboard)) }, size)
        this.puffs.burst(e.pack!.x, 0.6, e.pack!.z, [YELLOW, WHITE], 8, 0.2, 5)
        if (!quiet) this.sound?.play('pickup', n)
        break
      }
      case 'knock': {
        this.shown = Math.min(this.shown, n)
        const b = e.pack!
        this.fly(boxSize(n), this.truck.slot(n), () => new Vector3(b.x, 0.05, b.z), 0.9, 6, () => { this.puffs.burst(b.x, 0.2, b.z, [this.scenery!.dust], 7, 0.4, 3, 0); if (!quiet) this.sound?.play('land') }, 1.7, 9)
        if (!quiet) { this.sound?.play('knock'); this.view.shake(0.8); this.ui.toast(e.bill ? `${billed(e.bill)}. Go back for that ${this.ui.box}` : 'You dropped one! Go back for it', true) }
        break
      }
      case 'bump': if (!quiet && e.power! > 2) this.view.shake(e.power! * 0.09); break
      case 'drop': {
        this.shown = n
        const p = this.run.level.stops[e.stop!], spot = new Vector3(p.door.x, 0.06, p.door.z)
        this.fly(boxSize(n), this.truck.slot(n), () => spot, 0.4, 3, () => { const m = boxMesh(1.05); m.position.copy(spot); m.rotation.y = e.stop! * 0.7; this.dock.add(m); if (!quiet) this.sound?.play('drop', n) }, 1.05, 4)
        if (!quiet && !this.run.done) this.ui.toast(`Delivered ${e.stop! + 1} of ${STOPS}`)
        break
      }
      case 'bill':
        if (e.bill === 'crop') { if (!quiet) this.ui.toast(billed('crop'), true); break }
        if (e.bill === 'cone') { this.puffs.burst(x, 0.8, z, [0xf07a22, WHITE], 5, 0.2, 5); if (!quiet) { this.view.shake(0.12); this.ui.toast(billed('cone'), true) } break }
        this.puffs.burst(x, 1.2, z, e.bill === 'pole' ? [0x6b4f3a, 0x8a6547] : e.bill === 'sign' ? [WHITE, 0x8a6547] : this.run.def.snow ? [0xf4f8ff, 0x2f6f46] : THEMES[this.run.def.mood].tints as number[], 14, 0.24, 6)
        if (!quiet) { this.view.shake(0.45); this.sound?.play('knock'); this.ui.toast(billed(e.bill!), true) }
        break
      case 'lost': if (!quiet) this.ui.toast('Lost? Follow the arrow', true); break
      case 'found': if (!quiet) this.ui.toast('Back on track'); break
      case 'done': this.puffs.burst(x, 2, z, [YELLOW, WHITE, 0x4f9a8f, 0xdf3b30], 40, 0.28, 11); this.ending = 1.5; break
    }
  }

  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    if (this.input.consume('mute')) this.mute()
    if (this.input.consume('pause') && (this.mode === 'playing' || this.mode === 'paused')) this.pause()
    if (this.mode === 'paused' || document.hidden) return
    if (this.input.consume('lights') && this.mode === 'playing') { this.lights(!this.beams.visible); this.sound?.play('tap') }
    if (this.input.consume('reset') && this.mode === 'playing') { this.run.recover(); this.view.update(this.run.vehicle, this.run.vehicle.position, 0, 0, true) }
    const s = this.run, v = s.vehicle
    this.time += dt; this.accumulator += dt
    while (this.accumulator >= STEP) {
      this.input.update(STEP, v.yaw)
      s.step(STEP, this.bot ? this.bot.input(STEP) : this.input)
      this.accumulator -= STEP
    }
    for (const e of s.events.splice(0)) this.react(e)

    this.truck.update(v, this.accumulator / STEP, dt, this.shown, this.time)
    const at = this.truck.root.position
    this.beams.position.set(this.truck.root.position.x, 0, this.truck.root.position.z); this.beams.rotation.y = v.yaw
    this.scenery!.update(dt, this.time, this.view.focus, this.view.reach)
    const down = this.scenery!.crush(at, v.yaw), crop = down && s.terrain.fieldAt(at.x, at.z)?.crop
    if (crop) for (let i = 0; i < Math.min(3, down); i++) this.puffs.burst(at.x, 0.9, at.z, STALKS[crop], 2, 0.2, 6)
    s.traffic.movers.forEach((m, i) => this.traffic[i].update(m, dt))
    this.skids.update(v)
    this.smoke(dt)
    this.puffs.update(dt)
    this.flights = this.flights.filter(f => {
      f.age += dt
      const t = Math.min(1, f.age / f.length), to = f.to()
      f.mesh.position.lerpVectors(f.from, to, t); f.mesh.position.y += Math.sin(Math.PI * t) * f.height
      f.mesh.rotation.set(f.spin * t * 0.7, f.spin * t, 0); f.mesh.scale.setScalar(f.size[0] + (f.size[1] - f.size[0]) * t)
      if (t < 1) return true
      f.mesh.removeFromParent(); f.done(); return false
    })
    this.view.update(v, at, dt, this.aside)
    const label = this.pointers.update(s, at, this.time, this.mode === 'playing')
    if (this.mode === 'playing') {
      this.sound?.update(v, this.input.throttle, this.input.isHeld('horn'))
      if ((this.chirp -= dt) < 0 && !this.run.def.snow) { const night = this.run.def.mood === 'night'; this.chirp = (night ? 9 : 2.5) + Math.random() * (night ? 12 : 6); this.sound?.play(night ? 'owl' : 'bird') }
      const p = label && new Vector3(label.x, 4, label.z).project(this.view.camera)
      this.ui.update(s, this.shown, p && { x: (p.x + 1) / 2 * this.canvas.clientWidth, y: (1 - p.y) / 2 * this.canvas.clientHeight, metres: label.metres })
      if (s.done && (this.ending -= dt) <= 0) this.finish()
    } else this.sound?.update(v, 0, false)
    this.draw()
    this.adapt(raw)
  }
  private smoke(dt: number) {
    const v = this.run.vehicle, f = v.forward, dust = this.scenery!.dust
    v.wheels.forEach((w, i) => { if (w.grounded && w.surface.drag > 2 && v.speed > 3 && Math.random() < dt * v.speed * 0.9) this.puffs.add(w.point.x, 0.2, w.point.z, w.surface.drag > 14 ? 0xcfeef0 : w.surface.drag > 3 && !this.run.def.snow ? GRASS : dust, 0.4 + Math.random() * 0.5, 0.9, v.velocity.x * 0.1, 0.6, v.velocity.z * 0.1)
      if (w.skid > 0.25 && w.grounded && Math.random() < dt * 26) this.puffs.add(w.point.x, 0.25, w.point.z, 0xf0ebe0, 0.32 + Math.random() * 0.4, 0.75, v.velocity.x * 0.18 + (i % 2 ? 1 : -1) * f.z * 0.6, 0.7, v.velocity.z * 0.18 - (i % 2 ? 1 : -1) * f.x * 0.6) })
    if (Math.random() < dt * (this.input.throttle && this.mode === 'playing' ? 9 : 2.5)) { // exhaust, from the stack behind the cab
      const x = v.position.x + f.x * 1.68 - f.z * 1.22, z = v.position.z + f.z * 1.68 + f.x * 1.22
      this.puffs.add(x, 3.3, z, 0x8d8a88, 0.2 + Math.random() * 0.14, 0.7, 0, 1.4, 0)
    }
  }
  private draw() { this.light.follow(this.view.focus, this.view.reach); this.renderer.render(this.scene, this.view.camera) }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.renderer.setPixelRatio(this.ratio); this.draw() } // not resize(), which makes the camera jump
  }
  /** For development: sets the number of boxes on board. */
  boxes(n: number) { this.run.vehicle.setBoxes(Math.min(CAPACITY, n)); this.shown = Math.min(CAPACITY, n) }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); if (this.scenery) dispose(this.scenery.root); this.renderer.dispose(); this.ui.root.remove() }
}
