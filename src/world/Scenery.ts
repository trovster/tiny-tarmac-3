import { Color, DoubleSide, DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three'
import type { BufferGeometry, Material, Object3D } from 'three'
import type { Post } from '../game/Vehicle'
import { glow } from '../game/Effects'
import type { Crop, Mood } from './Levels'
import { blot, conifer, ENDS, hill, leafy, MARKS, PLACES, signpost } from './Places'
import type { Moving, Slope } from './Places'
import { Batch, flat, Grid, seeded, shade, snowy, turf } from './Shapes'
import type { Colour } from './Shapes'
import { BAY, closest, inField, spline, TOWN, WORLD } from './Terrain'
import type { Field, Level, Point, Terrain, Track } from './Terrain'
import { town, YELLOW } from './Town'
import type { Kit } from './Town'

type XZ = [number, number]

/** The colours of each season. sorts: which trees grow, and tints: what is painted over their leaves. drift: what floats past in the air. */
interface Theme { grass: number; hollow: number; crest: number; litter: number; dirt: number; rut: number; tarmac: number; line: number; rock: readonly number[]; hill: readonly number[]; bush: readonly number[]; flowers: readonly number[]; sorts: readonly ('leafy' | 'birch' | 'fir' | 'snowy')[]; tints: readonly number[]; drift: 'butterflies' | 'leaves' | 'seeds' | 'fireflies' | 'snow' }
export const THEMES: Record<Mood, Theme> = {
  summer: { grass: 0x92ad50, hollow: 0x7a9845, crest: 0xb4c465, litter: 0x66803c, dirt: 0xb08a5a, rut: 0x8a6742, tarmac: 0x4c4c54, line: 0xf0e6d0, rock: [0xa3a196, 0xb3afa2, 0x8d8b82], hill: [0x6f8f42, 0x86a24a, 0x7a9945], bush: [0x5f8a3f, 0x76994a, 0x4f7a3c], flowers: [0xf2c14e, 0xe8728f, 0xfff6e4, 0x9a7ad0], sorts: ['leafy', 'leafy', 'birch', 'fir'], tints: [0x7fa344, 0x6a9440, 0x95b04c, 0x5c8a44, 0x86a53e], drift: 'butterflies' },
  autumn: { grass: 0xb0a452, hollow: 0x968c44, crest: 0xcdb865, litter: 0x9c6a38, dirt: 0x9a6c44, rut: 0x744e32, tarmac: 0x4e4a50, line: 0xf0dcc4, rock: [0x9d938a, 0xb0a498, 0x857b74], hill: [0x8d8040, 0xa89148, 0x9a8642], bush: [0xb5632e, 0xa8873a, 0x8a7a38, 0xc98a34], flowers: [0xe8a12c, 0xd9563a, 0xf4ead6], sorts: ['leafy', 'leafy', 'leafy', 'birch'], tints: [0xe07a28, 0xc9442a, 0xeba82f, 0xb5531f, 0xd8902c, 0x9a9238], drift: 'leaves' },
  pines: { grass: 0x7d9a5c, hollow: 0x678552, crest: 0x9ab072, litter: 0x5f5f3e, dirt: 0x8f7354, rut: 0x6d543c, tarmac: 0x4a4c54, line: 0xe8e4d6, rock: [0x8f9698, 0xa2a8a8, 0x7a8184], hill: [0x5a7a4c, 0x6d8c56, 0x7d8a72], bush: [0x4a7048, 0x5d8350, 0x3f6548], flowers: [0xb184d6, 0xfff6e4, 0xe8728f], sorts: ['fir', 'fir', 'fir', 'birch'], tints: [0x3f7550, 0x356848, 0x4d8252, 0x2f5f4a], drift: 'seeds' },
  night: { grass: 0x84a06a, hollow: 0x6c8a60, crest: 0x9ab47c, litter: 0x5a6a4a, dirt: 0x8f7c62, rut: 0x6d5c4a, tarmac: 0x4c4e5a, line: 0xf6efe0, rock: [0x8d9198, 0x9da2a8, 0x787c84], hill: [0x5f7d5c, 0x6f8d64, 0x678560], bush: [0x5f8a5c, 0x74956a, 0x517a55], flowers: [0xfff6e4, 0xb9a0e0, 0x9fd0ff], sorts: ['leafy', 'birch', 'fir', 'fir'], tints: [0x6f9a5c, 0x5a8a58, 0x7fa364, 0x4d7d58], drift: 'fireflies' },
  christmas: { grass: 0xe6ecf8, hollow: 0xc9d4e9, crest: 0xffffff, litter: 0xc4cde0, dirt: 0xb3a59c, rut: 0x8d7f78, tarmac: 0x62656f, line: 0xf6f3ec, rock: [0x8b8a94, 0x9d9ca6, 0x777682], hill: [0xdfe7f5, 0xeef3fc, 0xe4ebf8], bush: [0x6c8a62, 0x7f9a72, 0x5c7a56], flowers: [0xb3271d], sorts: ['snowy'], tints: [0xffffff, 0xe6f2ea, 0xf2fbf0, 0xdce9e6], drift: 'snow' },
}

/** Rolling grass, though the ground is flat: the light is bent as if it had slopes. Worked out for each pixel, so it is sharp at any distance and costs no geometry. */
function meadow({ grass, hollow, crest }: Theme) {
  const m = new MeshLambertMaterial()
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { cGrass: { value: new Color(grass) }, cHollow: { value: new Color(hollow) }, cCrest: { value: new Color(crest) } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vAt; uniform vec3 cGrass, cHollow, cCrest;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float roll(vec2 p) { return noise(p * 0.05) * 0.7 + noise(p * 0.13 + 9.0) * 0.3; }`)
      .replace('#include <color_fragment>', `
        float high = roll(vAt), patchy = noise(vAt * 0.11 + 7.0) * 0.6 + noise(vAt * 0.31) * 0.4;
        float steps = floor(patchy * 7.0) / 7.0; // soft patches with a hint of an edge, to sit with the flat-shaded models
        float blades = noise(vec2(vAt.x * 5.0 + vAt.y * 1.4, vAt.y * 1.9));
        diffuseColor.rgb = mix(cHollow, cGrass, smoothstep(0.15, 0.6, high * 0.55 + steps * 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, cCrest, smoothstep(0.56, 0.85, high) * 0.55 + smoothstep(0.62, 0.7, patchy) * 0.16);
        diffuseColor.rgb *= 0.93 + 0.12 * blades;`)
      .replace('#include <normal_fragment_maps>', `
        vec2 slope = vec2(roll(vAt + vec2(0.8, 0.0)) - high, roll(vAt + vec2(0.0, 0.8)) - high) * 6.0;
        normal = normalize((viewMatrix * vec4(normalize(vec3(-slope.x, 1.0, -slope.y)), 0.0)).xyz);`)
  }
  return m
}

/** A line across the map, smoothed, that flat strips can be laid along: by distance from its start, and off to one side. */
class Path {
  readonly pts: Point[]
  readonly length: number
  private d: number[] = [0]
  private nx: number[] = []
  private nz: number[] = []
  constructor(line: Point[]) {
    const p = this.pts = spline(line, 1.7)
    for (let i = 1; i < p.length; i++) this.d.push(this.d[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z))
    this.length = this.d[p.length - 1]
    p.forEach((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; this.nx.push(-(b.z - a.z) / l); this.nz.push((b.x - a.x) / l) })
  }
  /** Where you are `d` metres along and `side` metres to the right. */
  at(d: number, side = 0) {
    let i = 1; while (i < this.pts.length - 1 && this.d[i] < d) i++
    const t = Math.max(0, Math.min(1, (d - this.d[i - 1]) / (this.d[i] - this.d[i - 1] || 1))), a = this.pts[i - 1], b = this.pts[i], nx = this.nx[i - 1] + (this.nx[i] - this.nx[i - 1]) * t, nz = this.nz[i - 1] + (this.nz[i] - this.nz[i - 1]) * t
    return { x: a.x + (b.x - a.x) * t + nx * side, z: a.z + (b.z - a.z) * t + nz * side, yaw: Math.atan2(nz, -nx) }
  }
  /** Lays a strip in one unbroken piece. rough: how far its edges wander (m). */
  lay(g: Grid, colour: Colour, width: number, y: number, side = 0, from = 0, to = this.length, rough = 0, rand: () => number = Math.random) {
    const ds = [from, ...this.d.filter(d => d > from + 0.2 && d < to - 0.2), to], edge = (s: number): XZ[] => { let w = 0; return ds.map(d => { w = w * 0.6 + (rand() - 0.5) * rough; const p = this.at(d, side + s * (width / 2 + w)); return [p.x, p.z] }) }
    const a = edge(-1), b = edge(1)
    for (let i = 0; i < ds.length - 1; i += 14) { // in short pieces, so what is out of sight isn't drawn
      const n = Math.min(ds.length, i + 15), [x, z] = a[i], near = (e: XZ[]) => e.slice(i, n).map(([u, v]): XZ => [u - x, v - z])
      g.at(x, z).band(colour, near(a), near(b), y)
    }
  }
}

export function dispose(o: Object3D) {
  o.traverse(c => { const m = c as Mesh; m.geometry?.dispose(); (m as InstancedMesh).isInstancedMesh && (m as InstancedMesh).dispose(); for (const x of [m.material ?? []].flat() as Material[]) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() } })
}

const m4 = new Matrix4(), q = new Quaternion(), e3 = new Euler(), v3 = new Vector3(), s3 = new Vector3(), tone = new Color()

/** How many trees of one kind can be seen at once. */
const MOST = 420
/** Trees. They topple when the truck hits them. */
class Trees {
  readonly meshes: InstancedMesh[]
  private posts: Post[]
  private state: { kind: number; size: number; yaw: number; tilt: number; speed: number; tint: Color }[]
  constructor(posts: Post[], models: BufferGeometry[], tints: readonly number[], material: Material, rand: () => number) {
    this.posts = posts
    this.state = posts.map(() => { const kind = Math.floor(rand() * models.length); return { kind, size: 0.72 + rand() * 0.5, yaw: rand() * 6.28, tilt: 0, speed: 0, tint: shade(tints[Math.floor(rand() * tints.length)], 0.9 + rand() * 0.2) } })
    this.meshes = models.map(g => { const m = new InstancedMesh(g, material, MOST); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(DynamicDrawUsage); return m })
  }
  private put(i: number) {
    const p = this.posts[i], s = this.state[i], fall = new Quaternion().setFromAxisAngle(v3.set(p.dz, 0, -p.dx), s.tilt)
    const m = this.meshes[s.kind]
    if (m.count >= MOST) return
    m.setColorAt(m.count, s.tint)
    m.setMatrixAt(m.count++, m4.compose(v3.set(p.x, 0, p.z), fall.multiply(q.setFromEuler(e3.set(0, s.yaw, 0))), s3.setScalar(s.size)))
  }
  /** Draws only the ones near enough to be seen. */
  update(dt: number, focus: Point, reach: number) {
    for (const m of this.meshes) { m.count = 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true }
    this.posts.forEach((p, i) => {
      const s = this.state[i]
      if (p.down && s.tilt < 1.5) { s.speed += (3 + Math.sin(s.tilt) * 14) * dt; s.tilt = Math.min(1.5, s.tilt + s.speed * dt) }
      if (Math.abs(p.x - focus.x) < reach + 8 && Math.abs(p.z - focus.z) < reach + 8) this.put(i)
    })
  }
}
/** Traffic cones: they go over at a touch and slide off, so they are drawn one at a time, only near enough to be seen. */
class Cones {
  readonly mesh: InstancedMesh
  private posts: Post[]
  private state: { tilt: number; speed: number; slide: number }[]
  constructor(posts: Post[], material: Material) {
    this.posts = posts
    this.state = posts.map(() => ({ tilt: 0, speed: 0, slide: 0 }))
    const c = new Batch().box(0x2f3138, 0.74, 0.08, 0.74).cylinder(0xf07a22, 0.28, 0.4, { y: 0.08 }, 9, 0.2).cylinder(0xf6f1e4, 0.21, 0.24, { y: 0.44 }, 9, 0.15).cylinder(0xf07a22, 0.15, 0.3, { y: 0.66 }, 9, 0.06)
    this.mesh = new InstancedMesh(c.geometry(), material, Math.max(1, posts.length)); this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  }
  update(dt: number, focus: Point, reach: number) {
    let n = 0
    this.posts.forEach((p, i) => {
      const t = this.state[i]
      if (p.down) { // over it goes, with one bounce, and a slide the way the truck was heading
        t.slide = Math.min(1, t.slide + dt * 1.6)
        if (t.tilt < 1.5 || t.speed < 0) {
          t.speed += (5 + 16 * Math.sin(Math.min(1.5, t.tilt))) * dt * 2.5; t.tilt += t.speed * dt
          if (t.tilt > 1.5) { t.tilt = 1.5; t.speed = t.speed > 2 ? -t.speed * 0.28 : 0 }
        }
      } else if (p.wobble) { t.speed += Math.min(3, p.wobble); p.wobble = 0 }
      else { t.speed += (-t.tilt * 260 - t.speed * 3.2) * dt; t.tilt += t.speed * dt }
      if (Math.abs(p.x - focus.x) > reach + 8 || Math.abs(p.z - focus.z) > reach + 8) return
      const far = t.slide * (2 - t.slide) * 3, y = Math.sin(Math.PI * t.slide) * 1.1 + (p.down ? 0.2 * t.slide : 0)
      const lean = new Quaternion().setFromAxisAngle(v3.set(p.dz, 0, -p.dx).normalize(), p.dx || p.dz ? t.tilt : 0)
      this.mesh.setMatrixAt(n++, m4.compose(v3.set(p.x + p.dx * far, y, p.z + p.dz * far), lean.multiply(q.setFromEuler(e3.set(0, t.slide * 5, 0))), s3.setScalar(1)))
    })
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true
  }
}
/** The trees. Leaves are drawn in greys, to be tinted. */
const TREES = {
  leafy: (rand: () => number) => { const b = new Batch(); leafy(b, 0xffffff, 2.35, rand); return b.geometry() },
  birch: (rand: () => number) => { const b = new Batch(); leafy(b, 0xffffff, 1.7, rand, 0, 0, 0xffffff); b.blob(0xf2f2f2, 1.2, { y: 4.4, sy: 0.9 }).blob(0xffffff, 0.7, { x: -0.2, y: 5.2, z: -0.2, sy: 0.9 }, 0); return b.geometry() },
  fir: () => { const b = new Batch(); conifer(b, 0xffffff, 1.2); return b.geometry() },
  snowy: () => { const b = new Batch(); conifer(b, 0x2f6f46, 1.15, 0, 0, 0, true); return b.geometry() },
}

/** What grows in each crop: how far apart, how wide the rows are, whether it is tall enough to throw a shadow, the soil, and one plant. */
const CROPS: Record<Crop, { gap: number; row: number; tall?: boolean; soil: number; tints: readonly number[]; plant: (b: Batch) => void }> = {
  wheat: { gap: 0.95, row: 1.15, soil: 0xc49a42, tints: [0xe9c25a, 0xf2d070, 0xdcb04a], plant: b => { for (let i = 0; i < 6; i++) b.cone([0xffffff, 0xe0e0e0, 0xc4c4c4, 0xf4f4f4, 0xd4d4d4, 0xffffff][i], 0.17, 1.05 + (i % 3) * 0.12, { x: Math.cos(i * 1.05) * 0.34, z: Math.sin(i * 1.05) * 0.38, ry: i, rx: 0.3, rz: 0.2 }, 3) } },
  corn: { gap: 1.25, row: 1.75, tall: true, soil: 0x8d7146, tints: [0x7fa83f, 0x8fb548, 0x6f9a3c], plant: b => { b.cylinder(0xd8d8d8, 0.08, 2, {}, 3); for (let i = 0; i < 6; i++) b.cone(i % 2 ? 0xffffff : 0xd4d4d4, 0.2, 1.05, { y: 0.8 + i * 0.2, ry: i * 1.05, rx: 1.25 }, 3); b.cone(0xffe08a, 0.2, 0.6, { y: 1.9 }, 4) } },
  lavender: { gap: 0.8, row: 1.9, soil: 0x9a9460, tints: [0x9a78d0, 0x8a68c4, 0xad8fdc], plant: b => { b.blob(0x9fc08a, 0.5, { y: 0.22, sy: 0.6 }, 0); for (let i = 0; i < 6; i++) b.cone(i % 2 ? 0xffffff : 0xdadada, 0.15, 0.95, { x: Math.cos(i * 1.05) * 0.3, z: Math.sin(i * 1.05) * 0.3, y: 0.1, ry: -i * 1.05, rz: -0.35 }, 4) } },
  sunflowers: { gap: 1.5, row: 1.9, tall: true, soil: 0x8f7a48, tints: [0xffffff, 0xfff0d0, 0xf4f4e4], plant: b => { b.cylinder(0x5f8a3a, 0.08, 1.9, {}, 3); for (let i = 0; i < 3; i++) b.box(i % 2 ? 0x6f9a42 : 0x5a8438, 0.42, 0.05, 0.8, { x: Math.sin(i * 1.57) * 0.42, y: 0.8 + i * 0.16, z: Math.cos(i * 1.57) * 0.42, ry: i * 1.57 }); const t = { y: 1.9, z: 0.1, rx: 0.35 }; b.cylinder(0xffc42e, 0.62, 0.07, t, 9).cylinder(0xffd95a, 0.5, 0.1, t, 7).cylinder(0x5a3a22, 0.28, 0.14, t, 8) } },
  pumpkins: { gap: 2.3, row: 2.5, tall: true, soil: 0x80603f, tints: [0xffffff, 0xffe2c4, 0xf2d0a8], plant: b => { for (let i = 0; i < 6; i++) b.blob(i % 2 ? 0xe8781e : 0xf59a3a, 0.4, { x: Math.cos(i * 1.047) * 0.28, y: 0.38, z: Math.sin(i * 1.047) * 0.28, ry: -i * 1.047 }, 0); b.cylinder(0x5f7a3a, 0.08, 0.3, { y: 0.62, rz: 0.3 }, 5); for (let i = 0; i < 4; i++) b.box(i % 2 ? 0x5f8a3a : 0x739a48, 0.6, 0.04, 0.6, { x: Math.cos(i * 1.7 + 0.6) * 0.95, y: 0.1 + i * 0.03, z: Math.sin(i * 1.7 + 0.6) * 0.95, ry: i }) } },
  cabbages: { gap: 1.25, row: 1.6, soil: 0x86663f, tints: [0xffffff, 0xe6f0d8, 0xd4e6cc], plant: b => { for (let i = 0; i < 6; i++) b.blob(i % 2 ? 0x7fae72 : 0x93bd7c, 0.36, { x: Math.cos(i * 1.05) * 0.32, y: 0.14, z: Math.sin(i * 1.05) * 0.32, sy: 0.5 }, 0); b.blob(0xb4d48e, 0.3, { y: 0.3 }, 0) } },
  firs: { gap: 2.7, row: 2.9, tall: true, soil: 0x8a7a50, tints: [0x4f8a52, 0x43784a, 0x5f9a58], plant: b => conifer(b, 0xffffff, 0.52) },
}
/** A quarter of a field of crops: in four, so that what is off the screen isn't drawn. Whatever the truck drives over is flattened, and stays flat. */
class Crops {
  readonly mesh: InstancedMesh
  private plants: { x: number; z: number; yaw: number; flat: boolean }[] = []
  private cells = new Map<string, number[]>()
  private centre: Point
  private mud: Color
  private size: number
  constructor(field: Field, terrain: Terrain, material: Material, rand: () => number, snow: boolean, quarter: number) {
    const { gap, row, tall, tints, plant } = CROPS[field.crop], b = new Batch(), c = Math.cos(field.yaw), s = Math.sin(field.yaw), colours: Color[] = [], { river, rail, signs } = terrain.level, ring = field.crop === 'wheat' && terrain.level.def.mood === 'night'
    this.mud = new Color(CROPS[field.crop].soil); this.centre = field; this.size = Math.hypot(field.wide, field.deep) / 2
    plant(b); if (snow) b.blob(0xf4f8ff, 0.26, { x: 0.1, y: 0.5, sy: 0.6 }, 0)
    for (let v = -field.deep / 2 + 0.8; v < field.deep / 2 - 0.5; v += row) for (let u = -field.wide / 2 + 0.8; u < field.wide / 2 - 0.5; u += gap) {
      if ((u < 0 ? 1 : 0) + (v < 0 ? 2 : 0) !== quarter) continue
      const a = u + (rand() - 0.5) * gap * 0.35, d = v + (rand() - 0.5) * 0.24, x = field.x + a * c + d * s, z = field.z - a * s + d * c
      if (terrain.nearest(x, z).d < 0.7 || river.length && closest(river, x, z).d < 7.4 || rail.length && closest(rail, x, z).d < 3.4 || signs.some(p => Math.hypot(p.x - x, p.z - z) < 2)) continue
      const r = Math.hypot(u, v), way = Math.atan2(v, u), k = `${Math.floor(x / 4)},${Math.floor(z / 4)}`, circles = ring && (r < 5 || r > 9 && r < 12 || r > 12 && r < 19 && Math.abs(Math.sin(way * 3)) < 0.14 || [0, 1, 2, 3, 4, 5].some(i => Math.hypot(u - Math.cos(i * Math.PI / 3) * 20, v - Math.sin(i * Math.PI / 3) * 20) < 3.2)) // someone has been here before you
      this.cells.get(k)?.push(this.plants.length) ?? this.cells.set(k, [this.plants.length])
      this.plants.push({ x, z, yaw: circles ? way : field.yaw + (rand() - 0.5) * 0.7, flat: circles }); colours.push(circles ? new Color(0xfff0c0).multiplyScalar(1.5) : shade(tints[Math.floor(rand() * tints.length)], 0.9 + rand() * 0.16)) // pale straw, to show up at night
    }
    const g = b.geometry(), n = g.attributes.normal
    if (!tall) for (let i = 0; i < n.count; i++) { v3.fromBufferAttribute(n, i).multiplyScalar(0.3); v3.y += 0.8; v3.normalize(); n.setXYZ(i, v3.x, v3.y, v3.z) } // lit as one soft surface, not as thousands of spikes
    const m = this.mesh = new InstancedMesh(g, material, this.plants.length); m.castShadow = !!tall; m.receiveShadow = true
    this.plants.forEach((_, i) => { this.put(i); m.setColorAt(i, colours[i]) })
    m.computeBoundingSphere()
  }
  private put(i: number) {
    const p = this.plants[i], k = 0.86 + (i * 7 % 10) / 32
    this.mesh.setMatrixAt(i, m4.compose(v3.set(p.x, 0.02, p.z), q.setFromEuler(e3.set(p.flat ? 0.12 : 0, p.yaw, 0)), p.flat ? s3.set(1.25, 0.13, 1.35) : s3.setScalar(k)))
  }
  /** Flattens what is under the truck, and says how many plants went down. */
  crush({ x, z }: Point, yaw: number) {
    if (Math.hypot(x - this.centre.x, z - this.centre.z) > this.size + 5) return 0
    const fx = Math.sin(yaw), fz = Math.cos(yaw), i = Math.floor(x / 4), j = Math.floor(z / 4); let n = 0
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const k of this.cells.get(`${a},${b}`) ?? []) {
      const p = this.plants[k], dx = p.x - x, dz = p.z - z
      if (p.flat || Math.abs(dx * fx + dz * fz) > 3.5 || Math.abs(dx * fz - dz * fx) > 1.5) continue
      p.flat = true; p.yaw = yaw; this.put(k); n++; this.mesh.getColorAt(k, tone); this.mesh.setColorAt(k, tone.lerp(this.mud, 0.5))
    }
    if (n) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true
    return n
  }
}

/** Small things in the air, wherever you look: they leave the picture on one side and come back on the other. */
const DRIFTS = { // [how many, colours, size, across and down (m/s), how high, wobble]
  butterflies: { n: 16, colours: [0xffffff, 0xf2c14e, 0x7fb4e8, 0xf29a5a], size: 0.3, vx: 0.5, vz: 0.2, vy: 0, high: 2.6, sway: 1.5, lit: false },
  leaves: { n: 70, colours: [0xe07a28, 0xc9442a, 0xeba82f, 0xb5531f], size: 0.32, vx: 1.7, vz: 0.7, vy: -1.1, high: 13, sway: 0.8, lit: false },
  seeds: { n: 34, colours: [0xffffff, 0xf4f1e0], size: 0.13, vx: 0.9, vz: -0.4, vy: 0.05, high: 8, sway: 0.7, lit: true },
  fireflies: { n: 60, colours: [0xe8ff7a, 0xffe08a], size: 0.16, vx: 0.15, vz: 0.1, vy: 0, high: 2.8, sway: 1.8, lit: true },
  snow: { n: 170, colours: [0xffffff, 0xeaf1ff], size: 0.15, vx: 0.9, vz: 0.5, vy: -2.6, high: 16, sway: 0.5, lit: true },
}
function drift(kind: keyof typeof DRIFTS, rand: () => number): { mesh: InstancedMesh; move: Moving } {
  const { n, colours, size, vx, vz, vy, high, sway, lit } = DRIFTS[kind], flying = kind === 'butterflies', round = kind === 'snow' || kind === 'seeds' || kind === 'fireflies', g = round ? new Batch().blob(0xffffff, 0.5, {}, 0).geometry() : new PlaneGeometry(1, 0.7).rotateX(-Math.PI / 2)
  const mesh = new InstancedMesh(g, lit ? new MeshBasicMaterial() : new MeshLambertMaterial({ side: DoubleSide }), n), bits = Array.from({ length: n }, () => [rand(), rand(), rand(), rand() * 6.28])
  mesh.frustumCulled = false; bits.forEach((_, i) => mesh.setColorAt(i, new Color(colours[i % colours.length])))
  const wrap = (v: number, middle: number, span: number) => middle + ((v - middle) % span + span * 1.5) % span - span / 2
  return { mesh, move: (t, focus, reach) => {
    const span = reach * 2 + 6
    bits.forEach(([a, b, c, d], i) => {
      const x = wrap(a * span + t * vx + Math.sin(t * 0.9 + d) * sway, focus.x, span), z = wrap(b * span + t * vz + Math.cos(t * 0.7 + d) * sway, focus.z, span), y = 0.4 + ((c * high + t * vy) % high + high) % high
      const k = size * (kind === 'fireflies' ? Math.max(0, Math.sin(t * 1.6 + d * 3)) * 1.6 : 1)
      mesh.setMatrixAt(i, m4.compose(v3.set(x, y, z), q.setFromEuler(e3.set(flying ? 0.2 : Math.sin(t * 2 + d) * 0.9, t * (flying ? 0.4 : 0.8) + d, flying ? Math.sin(t * 15 + d) * 0.9 : Math.cos(t * 1.7 + d) * 0.9)), s3.setScalar(k)))
    })
    mesh.instanceMatrix.needsUpdate = true
  } }
}

/** Everything you see of a level that stands still, and a few things that don't. */
export class Scenery {
  readonly root = new Group()
  private lit: Object3D[] = []
  private glass = new MeshLambertMaterial({ vertexColors: true })
  private pools: MeshBasicMaterial[] = []
  private moving: Moving[] = []
  private trees: Trees
  private crops: Crops[]
  private cones: Cones
  /** The colour of dust off the tracks. */
  readonly dust: number

  constructor(terrain: Terrain) {
    const { level } = terrain, { def } = level, theme = THEMES[def.mood], rand = seeded(def.seed * 7 + 1), solid = def.snow > 0 ? snowy : flat, z0 = level.start.z, paint = solid(), plain = flat()
    turf.colour = theme.grass
    const signs = new Group(), kit: Kit = { ground: new Grid(), solid: new Grid(), glass: new Grid(), lit: new Grid(), rand, pick: list => list[Math.floor(rand() * list.length)], signs: [signs], lamps: [] }
    this.dust = def.snow ? 0xf4f6fb : new Color(theme.dirt).lerp(new Color(0xffffff), 0.3).getHex()

    const floor = new Mesh(new PlaneGeometry((WORLD.x + 200) * 2, (WORLD.z + 200) * 2).rotateX(-Math.PI / 2), meadow(theme)); floor.receiveShadow = true
    this.root.add(floor, signs)
    this.water(level, kit, theme, terrain); this.rails(level.rail, kit, terrain)
    this.roads(level.tracks, kit, theme)
    town(kit, z0, level.road)

    const slope: Slope = { layers: theme.hill, trees: def.snow ? [0x2f6f46, 0x3a7a50] : theme.tints, snow: def.snow > 0 }
    // Buildings at the deliveries, landmarks, and whatever shuts the dead ends.
    const spot = (at: Point, ry: number, size = 1) => ({ kit, b: kit.solid.put(at, ry), g: kit.glass.put(at, ry), l: kit.lit.put(at, ry), f: kit.ground.put(at, ry), at, ry, slope, paint, moving: this.moving, root: this.root, size })
    for (const s of level.stops) {
      PLACES[s.place](spot(s.at, s.yaw))
      const g = kit.ground.at(s.x, s.z)
      for (let k = 0; k < 24; k += 2) { const a = k / 24 * Math.PI * 2, b = (k + 1.25) / 24 * Math.PI * 2, r = (t: number, d: number): XZ => [Math.cos(t) * d, Math.sin(t) * d]; g.poly(YELLOW, [r(a, BAY - 0.55), r(b, BAY - 0.55), r(b, BAY), r(a, BAY)], { y: 0.066 }) }
    }
    for (const s of level.signs) this.moving.push(signpost(s, this.root))
    for (const s of level.sites) MARKS[s.kind](spot(s, s.yaw, s.size))
    for (const { shut } of level.tracks) if (shut) {
      ENDS[shut.kind](spot(shut.at, shut.yaw))
    }
    this.poles(level.poles, kit)

    // Rock: mossy boulders with rubble round them, and wooded hills all round the edge of the world.
    for (const r of level.rocks) {
      const b = kit.solid.at(r.x, r.z), c = theme.rock[r.seed % theme.rock.length], turn = r.seed % 6
      b.blob(shade(c, 0.86 + (r.seed % 40) / 160), r.r, { y: r.r * 0.05, sy: r.height / r.r * 0.8, sx: 1 + (r.seed % 7) / 24, ry: turn, rx: (r.seed % 5) / 9 }, 1)
      b.blob(shade(c, 1.06), r.r * 0.62, { x: Math.cos(turn) * r.r * 0.62, y: r.r * 0.1, z: Math.sin(turn) * r.r * 0.62, sy: 0.8, ry: turn * 2 }, 1)
      if (!def.snow) b.blob(theme.hill[r.seed % 3], r.r * 0.6, { x: -r.r * 0.12, y: r.height * 0.66, z: -r.r * 0.1, sy: 0.3, ry: turn }, 0)
      for (let i = 0; i < 4; i++) { const a = turn + i * 1.7, d = r.r * (1.15 + rand() * 0.5), s = 0.14 + rand() * 0.34; b.blob(shade(c, 0.8 + rand() * 0.35), s, { x: Math.cos(a) * d, y: s * 0.4, z: Math.sin(a) * d, sy: 0.75, ry: a }, 0) }
    }
    for (let i = 0; i < 62; i++) {
      const t = i / 62 * Math.PI * 2, r = 20 + rand() * 22, s = 1 / Math.max(Math.abs(Math.cos(t)) / (WORLD.x + r * 0.95), Math.abs(Math.sin(t)) / (WORLD.z + r * 0.95)), x = Math.cos(t) * s, z = Math.sin(t) * s
      if (x < TOWN.east && Math.abs(z - z0) < TOWN.reach + r) continue
      hill(kit.solid.at(x, z), r, 9 + rand() * 9, rand, slope)
    }

    this.clutter(terrain, kit, theme)
    this.trees = new Trees(level.trees, theme.sorts.map(t => TREES[t](rand)), theme.tints, paint, rand); this.root.add(...this.trees.meshes)
    const litter = new Color(theme.litter).lerp(new Color(theme.grass), 0.45) // fallen leaves, under the woods
    level.trees.forEach((t, i) => { if (level.trees.some((o, j) => j !== i && Math.abs(j - i) < 3 && Math.hypot(o.x - t.x, o.z - t.z) < 9)) kit.ground.at(t.x, t.z).poly(shade(litter, 0.95 + rand() * 0.08), blot(3.2 + rand() * 1.4, 12, rand, 0.4), { y: 0.0035 + rand() * 0.0025 }) })
    this.crops = level.fields.flatMap(f => {
      const soil = def.snow ? 0xd3dbea : CROPS[f.crop].soil, g = kit.ground.put(f, f.yaw), { wide: w, deep: d } = f
      g.quad(shade(theme.grass, 1.08), w + 3, d + 3, 0, 0, 0.0066).quad(soil, w, d, 0, 0, 0.007); for (let v = -d / 2 + 0.8; v < d / 2; v += CROPS[f.crop].row) g.quad(shade(soil, 0.84), w - 0.4, CROPS[f.crop].row * 0.42, 0, v, 0.0075)
      return [0, 1, 2, 3].map(i => new Crops(f, terrain, plain, rand, def.snow > 0, i))
    })
    this.root.add(...this.crops.map(c => c.mesh))
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { const { mesh, move } = drift(theme.drift, rand); this.root.add(mesh); this.moving.push(move) }
    this.cones = new Cones(level.cones, paint); this.root.add(this.cones.mesh)

    this.root.add(...kit.ground.meshes(flat(), false), ...kit.solid.meshes(paint), ...kit.glass.meshes(this.glass, false))
    this.lit = kit.lit.meshes(new MeshBasicMaterial({ vertexColors: true }), false); this.root.add(...this.lit)
    // Pools of light under the lamps at night.
    for (const l of kit.lamps) {
      const material = glow(64, 64, l.colour ?? 0xffa84a, (u, v) => 0.75 * Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2) ** 1.7), m = new Mesh(new PlaneGeometry(l.r * 2, l.r * 2).rotateX(-Math.PI / 2), material)
      m.position.set(l.x, 0.12, l.z); this.pools.push(material); this.lit.push(m); this.root.add(m)
    }
  }

  /** Tarmac with patches, streaks, cracks and tufts of grass; dirt with ruts and a stony crown. */
  private roads(tracks: Track[], { ground: g, rand }: Kit, t: Theme) {
    const soft = new Color(t.grass).lerp(new Color(t.dirt), 0.42), verge = new Color(t.dirt).lerp(new Color(t.grass), 0.25), dusty = new Color(t.tarmac).lerp(new Color(t.grass), 0.42)
    for (const k of tracks) {
      const p = new Path(k.pts), L = p.length
      if (k.kind === 'dirt') {
        p.lay(g, soft, k.width + 2.6, 0.02, 0, 0, L, 0.75, rand); p.lay(g, t.dirt, k.width, 0.024, 0, 0, L, 0.4, rand)
        for (const s of [-1.28, 1.28]) for (let d = 0; d < L;) { const l = 7 + rand() * 16; p.lay(g, shade(t.rut, 0.94 + rand() * 0.14), 0.62 + rand() * 0.24, 0.028, s, d, Math.min(L, d + l), 0.16, rand); d += l + (rand() < 0.3 ? rand() * 2.5 : 0) }
        for (let d = 2; d < L; d += 3 + rand() * 6) p.lay(g, shade(t.dirt, 1.1 + rand() * 0.1), 0.5 + rand() * 0.6, 0.027, (rand() - 0.5) * 0.6, d, Math.min(L, d + 1.5 + rand() * 4), 0.35, rand)
        for (let d = 1; d < L; d += 1.1) { const q = p.at(d, (rand() < 0.5 ? -1 : 1) * (k.width / 2 - 0.4 + rand() * 1.5)), s = 0.1 + rand() * 0.2; g.at(q.x, q.z).blob(shade(t.rock[0], 0.8 + rand() * 0.4), s, { y: 0.05, sy: 0.6, ry: rand() * 6 }, 0) }
        if (k.role !== 'spur' || !k.shut) continue
        // Tyre marks that swing round and head back: a clue, if you look for it.
        for (const s of [-1.1, 1.1]) for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI, c = p.at(Math.max(0, L - 34)); g.at(c.x, c.z).quad(shade(t.rut, 0.7), 0.34, 1.1, Math.cos(a) * (2.2 + s * 0.6), Math.sin(a) * (2.2 + s * 0.6), 0.031, -a) }
        continue
      }
      p.lay(g, soft, k.width + 5, 0.008, 0, 0, L, 0.9, rand); p.lay(g, verge, k.width + 2, 0.012, 0, 0, L, 0.45, rand)
      const gate = TOWN.east - k.pts[0].x // inside the yard there is only concrete
      p.lay(g, t.tarmac, k.width, 0.04, 0, gate, L, 0.16, rand)
      for (let d = gate; d < L - 8; d += 2.5 + rand() * 5) p.lay(g, shade(t.tarmac, 0.82 + rand() * 0.34), 0.6 + rand() * 2.2, 0.0425 + rand() * 0.002, (rand() - 0.5) * 5.4, d, d + 1.5 + rand() * 6) // repairs
      for (const s of [-2.9, -1.2, 1.2, 2.9]) for (let d = gate + rand() * 9; d < L - 14; d += 9 + rand() * 18) p.lay(g, shade(t.tarmac, 0.78), 0.32, 0.0452, s + (rand() - 0.5) * 0.3, d, d + 4 + rand() * 9) // worn by tyres
      for (let d = gate; d < L - 5; d += 6 + rand() * 9) { // cracks
        let s = (rand() - 0.5) * 5, at = p.at(d, s)
        for (let i = 0; i < 5; i++) { s += (rand() - 0.5) * 1.6; const to = p.at(d += 0.5 + rand() * 0.8, s), l = Math.hypot(to.x - at.x, to.z - at.z); g.at(at.x, at.z).quad(shade(t.tarmac, 0.6), 0.07, l, (to.x - at.x) / 2, (to.z - at.z) / 2, 0.0462, Math.atan2(to.x - at.x, to.z - at.z)); at = to }
      }
      for (const s of [-1, 1]) for (let d = gate + 2; d < L;) { const l = 8 + rand() * 26; p.lay(g, shade(t.line, 0.86 + rand() * 0.14), 0.2, 0.05, s * (k.width / 2 - 0.5), d, Math.min(L, d + l)); d += l + rand() * 1.4 }
      for (let d = gate + 4; d < L - 4; d += 8) p.lay(g, shade(t.line, 0.88 + rand() * 0.12), 0.2, 0.05, 0, d, d + 3.2)
      for (let d = 4; d < L - 4; d += 4 + rand() * 10) { // grass creeping over the edges
        const s = rand() < 0.5 ? -1 : 1, q = p.at(d, s * (k.width / 2 + 0.3)), l = 1.4 + rand() * 3.4, w = 0.5 + rand() * 1.1
        if (q.x > TOWN.east + 4) g.at(q.x, q.z).poly(shade(t.grass, 0.88 + rand() * 0.14), blot(1, 12, rand, 0.22).map(([u, v]): XZ => [u * w, v * l]), { y: 0.054 + rand() * 0.003, ry: q.yaw })
      }
      // A turning circle where the road runs out.
      const e = p.at(L), end = g.at(e.x, e.z)
      end.poly(verge, blot(9.4, 22, rand, 0.12), { y: 0.0122 }).disc(t.tarmac, 8, 0, 0, 0.0402, 24)
      for (let i = 0; i < 6; i++) end.quad(shade(t.tarmac, 0.84 + rand() * 0.3), 1 + rand() * 3, 0.8 + rand() * 2, (rand() - 0.5) * 8, (rand() - 0.5) * 8, 0.0426 + i * 0.0004, rand() * 3)
    }
    // Dust and tyre marks where the dirt meets the tarmac, at one turning in three.
    const road = tracks[0].pts; let turning = 0
    for (const k of tracks) if (k.kind === 'dirt') for (const [a, b] of [[k.pts[0], k.pts[2]], [k.pts[k.pts.length - 1], k.pts[k.pts.length - 3]]]) {
      if (closest(road, a.x, a.z).d > 1 || turning++ % 3) continue
      const ry = Math.atan2(b.x - a.x, b.z - a.z), x = Math.sin(ry), z = Math.cos(ry), f = g.at(a.x, a.z)
      f.poly(dusty, blot(1, 18, rand, 0.2).map(([u, v]): XZ => [u * 4.6, v * 3]), { x: x * 2.6, y: 0.0472, z: z * 2.6, ry }).poly(verge, blot(1, 18, rand, 0.18).map(([u, v]): XZ => [u * 3.9, v * 2.1]), { x: x * 4.1, y: 0.0535, z: z * 4.1, ry })
      for (const s of [-1.28, 1.28]) f.quad(shade(t.rut, 0.9), 0.55, 6, x * 3.4 + z * s, z * 3.4 - x * s, 0.0545, ry)
    }
    // Where the road crosses itself, one set of lines gives way to the other.
    const fine = tracks[0].pts
    for (let i = 0; i < fine.length; i++) for (let j = i + 12; j < fine.length; j++) if (Math.hypot(fine[i].x - fine[j].x, fine[i].z - fine[j].z) < 1.6) { const c = fine[i], n = fine[i + 1], ry = Math.atan2(n.x - c.x, n.z - c.z); g.at(c.x, c.z).quad(shade(t.tarmac, 1.02), 9.4, 9.4, 0, 0, 0.0505, ry); for (const a of [0, 1, 2, 3]) { const w = ry + a * Math.PI / 2; g.at(c.x, c.z).quad(t.line, 3.4, 0.4, Math.sin(w) * 5.6 + Math.cos(w) * 2, Math.cos(w) * 5.6 - Math.sin(w) * 2, 0.0512, w) } }
  }

  /** A shallow river, its banks, and wooden bridges over it. */
  private water({ river, parapets }: Level, { ground: g, solid, rand }: Kit, t: Theme, terrain: Terrain) {
    if (!river.length) return
    const p = new Path(river), L = p.length
    p.lay(g, shade(t.hollow, 0.94), 20, 0.0071, 0, 0, L, 2.4, rand); p.lay(g, 0xb9a878, 15, 0.0078, 0, 0, L, 1.4, rand)
    // The water covers dirt tracks, which ford it, and the sandy verges of the road, but not the road.
    p.lay(g, 0x5fa9ae, 11.5, 0.031, 0, 0, L, 0.8, rand); p.lay(g, 0x3f8e9c, 8, 0.032, 0, 0, L, 1.2, rand); p.lay(g, 0x2f7788, 4, 0.033, 0.6, 0, L, 1.6, rand)
    // Glints on the water. Each grows, drifts a few metres downstream and fades, over and over.
    const glints = Array.from({ length: Math.floor(L / 0.8) }, (_, i) => ({ ...p.at(i * 0.8, (rand() - 0.5) * 9.6), wide: 0.1 + rand() * 0.09, long: 1 + rand() * 2.6, pace: 0.22 + rand() * 0.16, from: rand() }))
    const lines = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshLambertMaterial(), glints.length), across = new Vector3(0, 1, 0)
    lines.frustumCulled = false; lines.receiveShadow = true; lines.instanceMatrix.setUsage(DynamicDrawUsage)
    glints.forEach((_, i) => lines.setColorAt(i, new Color(rand() < 0.4 ? 0xe4f6f4 : 0x9fd6d8)))
    const flow: Moving = (time, focus, reach) => glints.forEach((l, i) => {
      if (Math.abs(l.x - focus.x) > reach + 12 || Math.abs(l.z - focus.z) > reach + 12) return
      const t = (time * l.pace + l.from) % 1, on = (t - 0.5) * 11
      lines.setMatrixAt(i, m4.compose(v3.set(l.x + Math.sin(l.yaw) * on, 0.034, l.z + Math.cos(l.yaw) * on), q.setFromAxisAngle(across, l.yaw), s3.set(l.wide, 1, l.long * Math.sin(Math.PI * t)))); lines.instanceMatrix.needsUpdate = true
    })
    flow(0, river[0], Infinity); this.moving.push(flow); this.root.add(lines)
    for (let d = 0; d < L; d += 1.3) { const q = p.at(d, (rand() < 0.5 ? -1 : 1) * (5 + rand() * 3.4)), s = 0.2 + rand() ** 2 * 0.8, b = solid.at(q.x, q.z); if (terrain.nearest(q.x, q.z).d < 1.6) continue; rand() < 0.45 ? b.blob(shade(t.rock[1], 0.8 + rand() * 0.4), s, { y: s * 0.3, sy: 0.7, ry: rand() * 6 }, 0) : reeds(b, shade(0x7f9a4c, 0.8 + rand() * 0.4), rand) }
    for (const w of parapets) { // posts and rails, on a deck of planks
      const l = Math.hypot(w.x1 - w.x0, w.z1 - w.z0) + 0.3, b = solid.put({ x: (w.x0 + w.x1) / 2, z: (w.z0 + w.z1) / 2 }, Math.atan2(w.x1 - w.x0, w.z1 - w.z0)), n = Math.round(l / 0.5)
      for (let i = 0; i < n; i++) b.box(shade(0x9a7550, 0.8 + rand() * 0.34), 1.5, 0.06, l / n - 0.05, { z: -l / 2 + (i + 0.5) * l / n })
      for (const v of [-0.5, 0]) b.box(0x7a5a3e, 0.34, 1.35, 0.34, { z: v * l }).box(0x9a7550, 0.46, 0.12, 0.46, { y: 1.35, z: v * l })
      b.box(0x8f6c49, 0.2, 0.22, l, { y: 1.05 }).box(0x8f6c49, 0.16, 0.18, l, { y: 0.55 })
    }
  }
  /** Sleepers and rails on a bed of stones. */
  private rails(rail: Point[], { ground: g, solid, rand }: Kit, terrain: Terrain) {
    if (!rail.length) return
    const p = new Path(rail), L = p.length
    p.lay(g, 0x8f8478, 5, 0.013, 0, 0, L, 0.7, rand); p.lay(g, 0x7a7068, 3.6, 0.014, 0, 0, L, 0.5, rand)
    for (let d = 0.5; d < L; d += 1) { const q = p.at(d), on = ['tarmac', 'dirt'].includes(terrain.kindAt(q.x, q.z)); solid.at(q.x, q.z).box(shade(on ? 0x8a6f55 : 0x6b4f3a, 0.8 + rand() * 0.35), 2.7, on ? 0.02 : 0.1, on ? 0.9 : 0.42, { y: on ? 0.05 : 0, ry: q.yaw }) }
    for (const s of [-0.78, 0.78]) { p.lay(g, 0x5d5a5c, 0.26, 0.108, s); p.lay(g, 0xc9ced2, 0.1, 0.112, s) }
  }
  private poles(poles: Point[], { solid }: Kit) {
    poles.forEach((p, i) => {
      const n = poles[i + 1] ?? poles[i - 1], ry = Math.atan2(n.x - p.x, n.z - p.z), b = solid.put(p, ry)
      b.cylinder(0x6b4f3a, 0.2, 7.4, {}, 7, 0.14).box(0x5b4230, 2.6, 0.18, 0.2, { y: 6.7 }).box(0x5b4230, 1.8, 0.16, 0.18, { y: 5.9 })
      for (const x of [-1.15, -0.5, 0.5, 1.15]) b.cylinder(0xb8d4cf, 0.1, 0.24, { x, y: 6.88 }, 6)
      const q = poles[i + 1], l = q ? Math.hypot(q.x - p.x, q.z - p.z) : 99
      if (l < 50) for (const x of [-1.15, 1.15]) for (const [a, c] of [[0, 1], [1, 2], [2, 3]]) { const sag = (k: number) => 7 - (k ? k === 3 ? 0 : 0.8 : 0), za = l * a / 3, zc = l * c / 3, ya = sag(a), yc = sag(c); b.box(0x2f2a28, 0.035, 0.035, Math.hypot(zc - za, yc - ya), { x, y: (ya + yc) / 2, z: (za + zc) / 2, rx: -Math.atan2(yc - ya, zc - za) }) }
    })
  }

  /** The small stuff: thickest beside the tracks, where you will see it. */
  private clutter(terrain: Terrain, { solid, ground: g, rand, pick }: Kit, t: Theme) {
    const { level } = terrain, { def } = level, z0 = level.start.z, snow = def.snow > 0, wide = level.sites.filter(s => s.kind === 'pond' || s.kind === 'lake')
    for (let i = 0; i < 9000; i++) {
      const x = (rand() - 0.5) * 2 * (WORLD.x + 10), z = (rand() - 0.5) * 2 * (WORLD.z + 10), near = terrain.nearest(x, z).d
      if (near < 0.9 || rand() > (near < 40 ? 1 : 0.42) || x < TOWN.east + 1 && Math.abs(z - z0) < TOWN.reach + 1) continue
      if (level.river.length && closest(level.river, x, z).d < 9 || level.rail.length && closest(level.rail, x, z).d < 3 || wide.some(s => Math.hypot(s.x - x, s.z - z) < s.size * 1.1) || level.fields.some(f => inField(f, { x, z }, 1.6)) || level.signs.some(s => Math.hypot(s.x - x, s.z - z) < 3.6) || level.stops.some(s => Math.hypot(s.x - x, s.z - z) < BAY + 1.6 || Math.hypot(s.at.x - x, s.at.z - z) < 14)) continue
      if (terrain.wallsNear(x, z).some(w => closest([{ x: w.x0, z: w.z0 }, { x: w.x1, z: w.z1 }], x, z).d < w.r + 0.8)) continue
      const b = solid.at(x, z), k = rand(), ry = rand() * 6.28, long = 1 + rand() * 2.2
      if (snow) {
        if (k < 0.3) for (let j = 0; j < 4; j++) b.blob(j < 2 ? 0xf4f8ff : shade(pick(t.bush), 0.9), 0.3 + rand() * 0.45, { x: (rand() - 0.5) * 1.2, y: 0.12 + (j < 2 ? 0.25 : 0), z: (rand() - 0.5) * 1.2, sy: 0.7, ry }, 0)
        else if (k < 0.42) dead(b, 0x6b5546, rand)
        else if (k < 0.62) g.at(x, z).poly(shade(0xffffff, 0.94 + rand() * 0.06), blot(1, 12, rand, 0.25).map(([u, v]): XZ => [u * long, v * 0.9]), { y: 0.006, ry })
        else if (k < 0.8) for (let j = 0; j < 3; j++) { const s = 0.15 + rand() * 0.4; b.blob(shade(pick(t.rock), 0.9 + rand() * 0.2), s, { x: (rand() - 0.5) * 1.8, y: s * 0.4, z: (rand() - 0.5) * 1.8, sy: 0.7, ry }, 0) }
        else if (k < 0.9) reeds(b, shade(0xb8a06a, 0.9 + rand() * 0.3), rand)
        else for (let j = 0; j < 7; j++) g.at(x, z).quad(0xb4c0da, 0.14, 0.26, j * 0.5 * Math.sin(ry) + (j % 2 ? 0.14 : 0), j * 0.5 * Math.cos(ry), 0.007, ry) // footprints
        continue
      }
      if (k < 0.14) { // a bush
        const c = pick(t.bush), r = 0.35 + rand() * 0.55
        g.at(x, z).poly(shade(t.hollow, 0.88), blot(r * 1.9, 8, rand, 0.3), { y: 0.0062 })
        for (let j = 0; j < 6; j++) { const a = j * 1.05 + ry, d = j ? r * 0.75 : 0; b.blob(shade(c, 0.78 + rand() * 0.42), r * (j ? 0.55 : 0.8), { x: Math.cos(a) * d, y: r * (j ? 0.35 : 0.6), z: Math.sin(a) * d, sy: 0.8, ry: a, rx: rand() }, 0) }
        if (rand() < 0.4) for (let j = 0; j < 5; j++) b.blob(pick(t.flowers), 0.1, { x: (rand() - 0.5) * r * 1.6, y: r * (0.9 + rand() * 0.3), z: (rand() - 0.5) * r * 1.6 }, 0)
      } else if (k < 0.42) reeds(b, shade(rand() < 0.7 ? t.crest : pick(t.bush), 0.8 + rand() * 0.3), rand)
      else if (k < 0.5) for (let j = 0; j < 9; j++) { const a = j / 9 * 6.28 + ry, c = shade(t.bush[1], 0.8 + (j % 3) * 0.16); b.taper(c, 0.3, 0.05, 1, 0.05, 0.96, { x: Math.sin(a) * 0.5, y: 0.34, z: Math.cos(a) * 0.5, ry: a, rx: 0.12 }) } // a fern
      else if (k < 0.58) for (let j = 0; j < 4; j++) { const s = 0.1 + rand() ** 2 * 0.5; b.blob(shade(pick(t.rock), 0.82 + rand() * 0.36), s, { x: (rand() - 0.5) * 2.4, y: s * 0.35, z: (rand() - 0.5) * 2.4, sy: 0.7, ry: rand() * 6 }, 0) }
      else if (k < 0.62) { // mushrooms
        const c = pick([0xdf3b30, 0xd9a55b, 0xf0e2c4])
        for (let j = 0; j < 5; j++) { const u = (rand() - 0.5) * 1.3, v = (rand() - 0.5) * 1.3, m = 0.16 + rand() * 0.2; b.cylinder(0xf3ead6, m * 0.36, m * 1.4, { x: u, z: v }, 5).cone(c, m, m * 0.9, { x: u, y: m * 1.2, z: v }, 8) }
      } else if (k < 0.65) b.cylinder(0x7a5a40, 0.5, 0.5, { ry }, 9, 0.42).cylinder(0xd9ad6e, 0.36, 0.03, { y: 0.5 }, 9).cylinder(0xb98a57, 0.18, 0.03, { y: 0.515 }, 8).box(0x7a5a40, 0.26, 0.2, 1.3, { ry }) // a stump
      else if (k < 0.67) b.cylinder(0x7a5a40, 0.3, 2.4 + long * 0.4, { x: -Math.cos(ry) * 1.4, y: 0.28, z: Math.sin(ry) * 1.4, ry, rz: -Math.PI / 2 }, 8, 0.24).blob(t.bush[0], 0.3, { y: 0.45, sy: 0.4, ry }, 0) // a log
      else if (k < 0.676) deer(b, ry, rand() < 0.4)
      else if (k < 0.69) rabbit(b, ry, pick([0x9a7a5a, 0xc4a582, 0x7a6a5e]))
      else if (k < 0.8) g.at(x, z).poly(rand() < 0.5 ? shade(t.hollow, 0.93 + rand() * 0.1) : shade(t.crest, 0.92 + rand() * 0.08), blot(1, 12, rand, 0.25).map(([u, v]): XZ => [u * long, v * 0.9]), { y: 0.003 + rand() * 0.002, ry })
      else { const c = pick(t.flowers), f = g.at(x, z); for (let j = 0; j < 11; j++) { const u = (rand() - 0.5) * 3, v = (rand() - 0.5) * 2.4; f.disc(shade(t.hollow, 0.9), 0.24, u, v, 0.0063, 5).disc(c, 0.15, u, v, 0.009 + j * 0.0001, 5) } } // flowers
    }
  }

  /** glow: 0 by day, 1 at night. */
  mood(night: number) {
    for (const m of this.lit) m.visible = true
    this.pools.forEach(p => { p.opacity = night ** 2; p.visible = night > 0 })
    this.glass.color.set(night ? 0x6b5a48 : 0xffffff); this.glass.emissive.set(0xffb04a).multiplyScalar(night)
  }
  update(dt: number, time: number, focus: Point, reach: number) { for (const f of this.moving) f(time, focus, reach); this.trees.update(dt, focus, reach); this.cones.update(dt, focus, reach) }
  /** Flattens the crops under the truck, and says how many plants went down. */
  crush(at: Point, yaw: number) { return this.crops.reduce((n, c) => n + c.crush(at, yaw), 0) }
}

/** A tuft of stiff grass. */
function reeds(b: Batch, c: Colour, rand: () => number) { const n = 7 + Math.floor(rand() * 5), h = 0.5 + rand() * 0.5; for (let j = 0; j < n; j++) { const a = j / n * 6.28 + rand(); b.cone(shade(c, 0.8 + rand() * 0.4), 0.075, h, { x: Math.sin(a) * 0.1, z: Math.cos(a) * 0.1, ry: a, rx: 0.5 + rand() * 0.55 }, 3) } }
/** A bush that has lost its leaves. */
function dead(b: Batch, c: Colour, rand: () => number) { for (let j = 0; j < 6; j++) { const a = j * 1.05 + rand() * 0.6, l = 0.9 + rand() * 0.9, t = 0.6 + rand() * 0.6; b.cylinder(c, 0.07, l, { ry: a, rx: t }, 4, 0.03); b.cylinder(shade(c, 1.12), 0.045, l * 0.6, { x: Math.sin(a) * Math.sin(t) * l * 0.6, y: Math.cos(t) * l * 0.6, z: Math.cos(a) * Math.sin(t) * l * 0.6, ry: a + 0.8, rx: t + 0.2 }, 4, 0.02) } }
function deer(b: Batch, ry: number, stag: boolean) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (u: number, v: number, y: number) => ({ x: u * c + v * s, y, z: -u * s + v * c, ry }), coat = 0xa8703f
  for (const u of [-0.2, 0.2]) for (const v of [-0.5, 0.5]) b.box(0x7a4f2e, 0.11, 0.9, 0.11, at(u, v, 0))
  b.box(coat, 0.56, 0.6, 1.5, at(0, 0, 0.8)).box(0xf3ead6, 0.3, 0.3, 0.12, at(0, -0.8, 1.1)).box(coat, 0.26, 0.8, 0.3, at(0, 0.75, 1.2)).box(coat, 0.3, 0.3, 0.62, at(0, 1, 1.85)); for (let i = 0; i < 4; i++) b.box(0xe4c79a, 0.1, 0.02, 0.1, at((i % 2 - 0.5) * 0.3, -0.5 + i * 0.28, 1.4))
  for (const u of [-1, 1]) { b.box(coat, 0.3, 0.06, 0.14, at(u * 0.26, 0.8, 2.08)); if (stag) for (const [y, l] of [[2.2, 0.5], [2.45, 0.35]]) b.box(0xd9c9a0, l, 0.08, 0.08, { ...at(u * 0.36, 0.76, y), rz: u * 0.7 }) }
}
function rabbit(b: Batch, ry: number, fur: Colour) { const s = Math.sin(ry), c = Math.cos(ry); b.blob(fur, 0.32, { y: 0.24, sz: 1.35, ry }, 0).blob(shade(fur, 1.1), 0.2, { x: s * 0.4, y: 0.44, z: c * 0.4 }, 0).blob(0xfff6e4, 0.13, { x: -s * 0.42, y: 0.26, z: -c * 0.42 }, 0); for (const u of [-1, 1]) b.box(shade(fur, 0.9), 0.09, 0.42, 0.06, { x: s * 0.32 + u * c * 0.09, y: 0.55, z: c * 0.32 - u * s * 0.09, ry, rx: -0.4 }) }
