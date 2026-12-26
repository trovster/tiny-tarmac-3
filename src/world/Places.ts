import { Group, Mesh, Vector3 } from 'three'
import type { Material } from 'three'
import type { End, Mark, Place } from './Levels'
import { Batch, flat, shade, turf } from './Shapes'
import { BALES, RING, TOADS } from './Terrain'
import type { Colour } from './Shapes'
import { place as turned } from './Terrain'
import type { Point, Sign } from './Terrain'
import { car, flatRoof, onRoof, words, YELLOW } from './Town'
import type { Kit } from './Town'

const RED = 0xdf3b30, CREAM = 0xf3ead6, WOOD = 0x8a6547, DARKWOOD = 0x5f4531, STEEL = 0x8f949c, DARK = 0x26272d, RUST = 0x9a5633, STRAW = 0xe0bd62, STONE = 0xa9a79c, CUT = 0xd9ad6e, EARTH = 0x9c7a55
const lawn = (by = 1) => shade(turf.colour, by)
/** The colours of a hillside, from the bottom to the top, and of the trees on it. */
export interface Slope { layers: readonly Colour[]; trees: readonly Colour[]; snow: boolean }
/** Things that move: called every frame with the time in seconds, and what the camera is looking at. */
export type Moving = (time: number, focus: Point, reach: number) => void
interface Spot { kit: Kit; b: Batch; g: Batch; l: Batch; /** Paint on the ground. */ f: Batch; at: Point; ry: number; slope: Slope; paint: Material; moving: Moving[]; root: Group; size: number }
type Draw = (s: Spot) => void

/** Lettering on a roof or the ground at a local (x, z), turned whichever way round can be read from the south. */
const sign = ({ kit, at, ry }: Spot, text: string, colour: string, width: number, x: number, z: number, y: number, turn = 0) => { const p = turned(at, ry, x, z), a = ry + turn; words(kit, text, colour, width, p.x, p.z, Math.cos(a) < -0.01 ? a + Math.PI : a, y) }
const light = ({ kit, at, ry }: Spot, x: number, z: number, r = 7, colour?: number) => { const p = turned(at, ry, x, z); kit.lamps.push({ ...p, r, colour }) }
/** A loose ring of corners, for rocks, pools and patches. */
export const blot = (r: number, n: number, rand: () => number, rough = 0.25): [number, number][] => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, d = r * (1 - rough / 2 + rand() * rough); return [Math.cos(a) * d, Math.sin(a) * d] })

/** A steep hill in soft steps, wooded on top, with fallen rock round its feet. */
export function hill(b: Batch, r: number, h: number, rand: () => number, { layers, trees, snow }: Slope, x = 0, z = 0) {
  const n = Math.max(11, Math.round(r * 0.6)), shape = blot(1, n, rand, 0.2), steps = 6
  let y = -0.2, k = 1
  const spots: [number, number, number][] = []
  for (let i = 0; i < steps; i++) {
    const t = h * (0.8 + rand() * 0.4) / steps, ring = shape.map(([u, v], j): [number, number] => { const w = r * k * (1 + Math.sin(j * 2.1 + i * 1.3) * 0.03); return [u * w, v * w] })
    b.prism(shade(layers[i % layers.length], 0.94 + rand() * 0.1), ring, t, { x, y, z }, 0.9, shade(layers[(i + 1) % layers.length], 1.05))
    y += t; k *= 0.86
    for (let j = 0; j < r * k * 0.55; j++) { const a = rand() * 6.3, d = r * k * (i === steps - 1 ? Math.sqrt(rand()) * 0.8 : 0.9 + rand() * 0.12); spots.push([Math.cos(a) * d, y, Math.sin(a) * d]) }
  }
  for (const [u, v, w] of spots) conifer(b, trees[Math.floor(rand() * trees.length)], 0.8 + rand() * 0.6, x + u, v - 0.2, z + w, snow)
  for (let i = 0; i < r * 0.8; i++) { const a = rand() * 6.3, d = r * (0.99 + rand() * 0.12), s = 0.4 + rand() ** 2 * 1.5; b.blob(shade(STONE, 0.75 + rand() * 0.3), s, { x: x + Math.cos(a) * d, y: s * 0.2, z: z + Math.sin(a) * d, sy: 0.75, ry: rand() * 6, rx: rand() }, 0) }
}
/** A fir tree, about 4.5 m high. */
export function conifer(b: Batch, green: Colour, k: number, x = 0, y = 0, z = 0, snow = false) {
  b.cylinder(0x5a3b2a, 0.24 * k, 1 * k, { x, y, z }, 6)
  for (let i = 0; i < 4; i++) { const r = (2 - i * 0.44) * k, v = y + (0.7 + i * 1.02) * k; b.cone(shade(green, 0.76 + i * 0.13), r, 1.9 * k, { x, y: v, z, ry: i * 0.5 }, 9); if (snow) b.cone(0xeef3ff, r * 0.82, 1.5 * k, { x, y: v + 0.42 * k, z, ry: i * 0.5 }, 9) }
}
/** A round-headed tree with clumps of leaves, lighter towards the top, about 5 m high. */
export function leafy(b: Batch, green: Colour, r: number, rand: () => number, x = 0, z = 0, bark: Colour = 0x6b5140) {
  b.cylinder(bark, 0.13 * r, r * 1.4, { x, z }, 6).blob(shade(green, 0.62), r, { x, y: r * 1.5, z, sy: 0.75, ry: rand() * 6 })
  for (let i = 0, a = rand() * 6; i < 7; i++, a += 0.9 + rand() * 0.2) { const q = r * (0.36 + rand() * 0.16), high = rand(); b.blob(shade(green, 0.78 + high * 0.24), q, { x: x + Math.cos(a) * r * 0.68, y: r * (1.65 + high * 0.35), z: z + Math.sin(a) * r * 0.68, sy: 0.85, ry: rand() * 6, rx: rand() }, 0) }
  b.blob(shade(green, 1.08), r * 0.56, { x: x - r * 0.12, y: r * 2.1, z: z - r * 0.12, sy: 0.75, ry: rand() * 6 }).blob(shade(green, 1.2), r * 0.3, { x: x + r * 0.2, y: r * 2.45, z: z + r * 0.05, sy: 0.7 }, 0)
}
const logs = (b: Batch, x: number, z: number, long: number, across: number, high: number, r: number, rand: () => number, ry = 0) => { // a stack, lying along x before it is turned
  const c = Math.cos(ry), s = Math.sin(ry)
  for (let j = 0; j < high; j++) for (let i = 0; i < across - j; i++) {
    const v = (i - (across - j - 1) / 2) * r * 2, o = (rand() - 0.5) * 0.5 - long / 2, l = long, bark = shade(pickOf([0x7a5a40, 0x8a6547, 0x6b4f3a], rand), 0.9 + rand() * 0.25), y = r + j * r * 1.75, at = (u: number) => ({ x: x + u * c + v * s, y, z: z - u * s + v * c, ry, rz: -Math.PI / 2 })
    b.cylinder(bark, r, l, at(o), 9).cylinder(CUT, r * 0.86, l + 0.06, at(o - 0.03), 9)
  }
}
const pickOf = <T>(list: readonly T[], rand: () => number) => list[Math.floor(rand() * list.length)]
/** A small animal on four legs, facing its yaw. */
function beast(b: Batch, x: number, z: number, ry: number, k: number, coat: Colour, mane: Colour, neck = 0.6) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (u: number, v: number, y: number) => ({ x: x + (u * c + v * s) * k, z: z + (-u * s + v * c) * k, y: y * k, ry })
  for (const u of [-0.26, 0.26]) for (const v of [-0.6, 0.6]) b.box(shade(coat, 0.7), 0.18 * k, 0.9 * k, 0.18 * k, at(u, v, 0))
  b.box(coat, 0.75 * k, 0.75 * k, 1.7 * k, at(0, 0, 0.75)).box(coat, 0.4 * k, neck * k, 0.45 * k, at(0, 0.85, 1.25)).box(coat, 0.42 * k, 0.42 * k, 0.85 * k, at(0, 1.15, 1.2 + neck * 0.8)).box(mane, 0.14 * k, (neck + 0.1) * k, 0.5 * k, at(0, 0.62, 1.4)).box(mane, 0.14 * k, 0.6 * k, 0.16 * k, at(0, -0.92, 0.75))
}
/** A tractor, nose towards +z. */
export function tractor(b: Batch, x: number, z: number, ry: number, colour: Colour) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (u: number, v: number, y = 0) => ({ x: x + u * c + v * s, y, z: z - u * s + v * c, ry })
  for (const u of [-0.95, 0.95]) b.cylinder(DARK, 0.95, 0.45, { ...at(u - 0.22, -1.1, 0.95), rz: -Math.PI / 2 }, 14).cylinder(YELLOW, 0.45, 0.5, { ...at(u - 0.25, -1.1, 0.95), rz: -Math.PI / 2 }, 10).cylinder(DARK, 0.5, 0.35, { ...at(u * 0.86 - 0.17, 1.5, 0.5), rz: -Math.PI / 2 }, 12)
  b.box(shade(colour, 0.6), 1, 0.5, 3.8, at(0, 0.1, 0.6)).box(colour, 1.05, 0.85, 1.9, at(0, 1.15, 1)).box(shade(colour, 1.15), 0.7, 0.06, 1.6, at(0, 1.15, 1.85)).cylinder(DARK, 0.09, 0.9, at(0.3, 1.5, 1.85), 6)
  b.box(0x9fd0d8, 1.4, 1.1, 1.4, at(0, -0.6, 1.4)).box(colour, 1.6, 0.14, 1.6, at(0, -0.6, 2.5)); for (const u of [-1, 1]) b.box(colour, 0.5, 0.12, 1.5, at(u * 0.95, -1.05, 1.92))
}

/** A pitched-roof building with its ridge along x, courses on the roof, and a chimney. */
function house({ b, g, kit: { rand } }: Spot, w: number, d: number, h: number, rise: number, wall: Colour, roof: Colour, x = 0, z = 0, { chimney = true, courses = 5, logs = false } = {}) {
  b.box(wall, w, h, d, { x, z })
  if (logs) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.box(shade(wall, i % 2 ? 0.8 : 1.12), w + 0.5, h / 5 - 0.06, 0.16, { x, y: i * h / 5, z: z + s * (d / 2 + 0.05) })
  b.gable(roof, wall, w + 1, rise, d + 1.4, { x, y: h, z })
  for (const s of [-1, 1]) {
    for (let i = 1; i <= courses; i++) onRoof(b, shade(roof, 0.8), w + 1, 0.08, x, i / (courses + 0.6), s, h, rise, d + 1.4, 0.04, z)
    for (let i = 0; i < 7; i++) onRoof(b, shade(roof, 0.84 + rand() * 0.34), 0.7 + rand() * 1.4, 0.5, x + (rand() - 0.5) * (w - 1), 0.15 + rand() * 0.7, s, h, rise, d + 1.4, 0.05, z) // odd tiles
    for (let u = -w / 2 + 1.4; u < w / 2 - 0.6; u += 2.9) g.box(0x54707f, 1.1, 1.1, 0.12, { x: x + u, y: 1.1, z: z + s * (d / 2 + 0.03) })
  }
  b.box(shade(roof, 0.68), w + 1.1, 0.16, 0.34, { x, y: h + rise - 0.05, z })
  if (chimney) b.box(0x9b7b66, 0.95, rise + 0.9, 0.95, { x: x + w * 0.3, y: h, z: z - d * 0.16 }).box(0x7b5f4e, 1.2, 0.18, 1.2, { x: x + w * 0.3, y: h + rise + 0.9, z: z - d * 0.16 }).box(DARK, 0.5, 0.05, 0.5, { x: x + w * 0.3, y: h + rise + 1.08, z: z - d * 0.16 })
}
/** A lean-to roof on posts along the front of a building. */
function porch({ b }: Spot, w: number, z: number, colour: Colour, x = 0) {
  b.box(WOOD, w, 0.22, 2.2, { x, z: z + 1 })
  for (let i = 0; i < w; i += 0.7) b.box(shade(WOOD, 0.8), 0.05, 0.23, 2.2, { x: x - w / 2 + i, z: z + 1 })
  b.box(colour, w + 0.4, 0.1, 2.5, { x, y: 2.5, z: z + 1.05, rx: 0.2 })
  for (let i = 0; i < w / 0.8; i++) b.box(shade(colour, 0.82), 0.06, 0.13, 2.5, { x: x - w / 2 + i * 0.8, y: 2.51, z: z + 1.05, rx: 0.2 })
  for (const u of [-w / 2 + 0.2, 0, w / 2 - 0.2]) b.box(DARKWOOD, 0.16, 2.3, 0.16, { x: x + u, z: z + 2 })
}
const barrel = (b: Batch, x: number, z: number, colour: Colour = WOOD, y = 0) => b.cylinder(colour, 0.42, 1, { x, y, z }, 9).cylinder(shade(colour, 0.7), 0.45, 0.1, { x, y: y + 0.7, z }, 9).cylinder(shade(colour, 1.2), 0.34, 0.03, { x, y: y + 1, z }, 9)
const crate = (b: Batch, x: number, z: number, s = 0.9, ry = 0.2, y = 0) => b.box(0xb98a57, s, s * 0.8, s, { x, y, z, ry }).box(0x8d6238, s * 1.03, 0.08, s * 0.16, { x, y: y + s * 0.77, z, ry }).box(0x8d6238, s * 0.16, 0.08, s * 1.03, { x, y: y + s * 0.77, z, ry })
const fence = (b: Batch, x0: number, z0: number, x1: number, z1: number, colour: Colour = WOOD) => {
  const l = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), n = Math.round(l / 2.2)
  for (let i = 0; i <= n; i++) b.box(shade(colour, 0.8), 0.2, 1.15, 0.2, { x: x0 + (x1 - x0) * i / n, z: z0 + (z1 - z0) * i / n })
  for (const y of [0.45, 0.85]) b.box(colour, l, 0.12, 0.08, { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2, ry })
}
const bale = (b: Batch, x: number, z: number, ry = 0) => b.cylinder(STRAW, 0.75, 1.3, { x: x - Math.cos(ry) * 0.65, y: 0.75, z: z + Math.sin(ry) * 0.65, ry, rz: -Math.PI / 2 }, 10).cylinder(shade(STRAW, 0.8), 0.77, 0.12, { x: x - Math.cos(ry) * 0.06, y: 0.75, z: z + Math.sin(ry) * 0.06, ry, rz: -Math.PI / 2 }, 10)
/** Corrugated iron: strips of slightly different rust. */
function tin({ b, kit: { rand, pick } }: Spot, w: number, d: number, h: number, rise: number, wall: Colour, x = 0, z = 0) {
  b.box(wall, w, h, d, { x, z })
  for (let u = -w / 2; u < w / 2; u += 0.8) b.box(shade(wall, 0.8), 0.07, h, d + 0.08, { x: x + u, z })
  b.gable(0x8b8076, shade(wall, 0.9), w + 0.8, rise, d + 1.2, { x, y: h, z })
  for (const s of [-1, 1]) for (let u = -w / 2; u < w / 2; u += 1) onRoof(b, shade(pick([0x9a8f84, 0x8b8076, RUST, 0xa8745a, 0x7d7872]), 0.9 + rand() * 0.2), 0.94, (d / 2 + 0.6) * 1.05, x + u + 0.5, 0.5, s, h, rise, d + 1.2, 0.05, z)
}

export const PLACES: Record<Place, Draw> = {
  farm(s) {
    const { b, f, kit } = s
    house(s, 14, 7, 3.2, 2.5, 0xefe6d2, 0xa2503c, 0, -2); porch(s, 14, 1.5, 0x5f7f58)
    tin(s, 4.6, 4.6, 2.6, 1.2, 0xb0563f, -12, -1)
    fence(b, -17, 5, -6, 5); fence(b, 9, 3, 17, 3); fence(b, 17, 3, 17, -8); fence(b, -17, 5, -17, -8); fence(b, -17, -8, 17, -8)
    f.poly(lawn(0.95), blot(4, 9, kit.rand, 0.3), { x: 12.4, y: 0.035, z: -3 })
    for (const [x, z] of [[11, -4], [14, -2], [12.4, -6]]) { b.box(kit.pick([0xf0e8d8, 0x6b4632, 0x3b3330]), 0.9, 0.8, 1.7, { x, y: 0.6, z, ry: x }).box(0xf0e8d8, 0.92, 0.3, 0.6, { x, y: 1.12, z, ry: x }).box(0x6b4632, 0.5, 0.5, 0.6, { x: x + Math.sin(x) * 1.1, y: 1, z: z + Math.cos(x) * 1.1, ry: x }) } // cattle
    b.box(0x8f949c, 2.4, 0.5, 0.9, { x: -7.5, z: 3.4 }).box(0x7fc0cc, 2.1, 0.04, 0.6, { x: -7.5, y: 0.47, z: 3.4 }) // trough
    light(s, 0, 3)
  },
  fuel(s) {
    const { b, g, l, f, kit } = s
    f.quad(0x8d8a86, 25, 15, 0, 0.5, 0.034); for (let i = 0; i < 9; i++) f.quad(shade(0x747170, 0.8 + kit.rand() * 0.3), 1 + kit.rand() * 2.5, 0.8 + kit.rand() * 2, (kit.rand() - 0.5) * 21, (kit.rand() - 0.5) * 11, 0.037)
    b.box(CREAM, 11, 3.6, 6, { z: -4 }); flatRoof(b, g, kit, 11, 6, 3.6, CREAM, 0, -4, 0x7b766f)
    g.box(0x7fa9b4, 8, 1.8, 0.1, { y: 0.7, z: -0.98 }); b.box(RED, 11.1, 0.5, 0.2, { y: 3, z: -0.96 })
    b.box(CREAM, 13, 0.45, 6.6, { y: 4.7, z: 2.8 }).box(RED, 13.2, 0.3, 0.5, { y: 4.95, z: 5.9 }).box(RED, 13.2, 0.3, 0.5, { y: 4.95, z: -0.3 }).box(RED, 0.5, 0.3, 6.7, { x: 6.4, y: 4.95, z: 2.8 }).box(RED, 0.5, 0.3, 6.7, { x: -6.4, y: 4.95, z: 2.8 })
    for (const x of [-4, 4]) { b.box(STEEL, 0.3, 4.7, 0.3, { x, z: 3 }).box(0xc4bbae, 1.3, 0.2, 3.2, { x, z: 3 }); for (const z of [2, 4]) b.box(RED, 0.8, 1.5, 0.5, { x, y: 0.2, z }) }
    sign(s, 'FUEL', '#df3b30', 5.6, 0, 2.8, 5.18)
    b.cylinder(0xd9d4c8, 1.1, 4.4, { x: 8.4, y: 1.2, z: -6, rz: -Math.PI / 2 }, 12); l.box(0xffe3a6, 9, 0.08, 0.3, { y: 4.62, z: 2.8 })
    for (let i = 0; i < 4; i++) b.cylinder(DARK, 0.5, 0.25, { x: -7.6, y: i * 0.25, z: -3 }, 12)
    light(s, 0, 4, 11)
  },
  barn(s) {
    const { b, kit: { rand } } = s, red = 0xa8372c, roof = 0x6d6670
    b.box(red, 13, 4, 10, { x: -2, z: -1 })
    for (const z of [-1, 1]) { onRoof(b, roof, 13.8, 3.4, -2, 0.78, z, 4, 3.6, 11.4, 0.16, -1) }
    b.gable(roof, red, 13.8, 3.6, 11.4, { x: -2, y: 4, z: -1 })
    for (const v of [-1, 1]) { for (let i = 0; i < 9; i++) onRoof(b, shade(roof, 0.8 + rand() * 0.4), 1.4, 6.1, -8.1 + i * 1.53, 0.5, v, 4.05, 3.6, 11.4, 0.05, -1); b.box(CREAM, 13.1, 0.25, 0.1, { x: -2, y: 3.6, z: -1 + v * 5.02 }) }
    b.box(shade(roof, 0.7), 13.9, 0.2, 0.4, { x: -2, y: 7.58, z: -1 }); for (const x of [-6, -2, 2]) b.box(STEEL, 0.9, 0.7, 0.9, { x, y: 7.5, z: -1 }).cone(shade(STEEL, 0.7), 0.8, 0.5, { x, y: 8.2, z: -1 }, 6)
    b.cylinder(0xc9c4b8, 2.7, 8.4, { x: 9, z: -2 }, 16); for (let i = 1; i < 6; i++) b.cylinder(shade(0xc9c4b8, 0.82), 2.75, 0.14, { x: 9, y: i * 1.5, z: -2 }, 16)
    b.blob(0xb4b6ba, 2.7, { x: 9, y: 8.4, z: -2, sy: 0.55 }, 2).cylinder(shade(STEEL, 0.8), 0.35, 0.5, { x: 9, y: 9.6, z: -2 }, 8)
    b.box(shade(red, 0.7), 3.4, 3.2, 0.12, { x: -2, z: 4.05 }); for (const a of [-0.75, 0.75]) b.box(CREAM, 4.2, 0.2, 0.06, { x: -2, y: 1.5, z: 4.13, rz: a })
    for (const [x, z, a] of [[-10.5, 2, 0.3], [-10.8, 0, 1.4], [-10.4, -2.4, 0.2], [4.4, 5.2, 0.9]]) bale(b, x, z, a)
    fence(b, -14, 5.6, -8.6, 5.6); light(s, -2, 5)
  },
  stables(s) {
    const { b, f, kit } = s, wall = 0xa87a52, roof = 0x6b4a3c
    f.poly(0xc4a878, blot(13, 14, kit.rand, 0.14).map(([u, v]): [number, number] => [u * 1.15, v * 0.7]), { y: 0.033, z: 2 })
    b.box(wall, 18, 3, 5.6, { z: -2.6 }); b.gable(roof, wall, 19, 2.1, 7.2, { y: 3, z: -2.6 })
    for (const v of [-1, 1]) { for (let i = 0; i < 12; i++) onRoof(b, shade(roof, 0.84 + kit.rand() * 0.36), 1.54, 4.1, -8.7 + i * 1.58, 0.5, v, 3.04, 2.1, 7.2, 0.05, -2.6) }
    b.box(shade(roof, 0.7), 19.1, 0.2, 0.4, { y: 5.06, z: -2.6 }).box(CREAM, 2.2, 1.3, 2.2, { y: 4.7, z: -2.6 }).taper(roof, 2.8, 1.1, 2.8, 0.2, 0.2, { y: 6, z: -2.6 }).box(DARK, 1, 0.08, 0.1, { y: 7.3, z: -2.6 })
    for (let i = 0; i < 6; i++) { const x = -7.4 + i * 2.95; b.box(DARK, 1.7, 1.1, 0.1, { x, y: 1.5, z: 0.24 }).box(0x7f5a3c, 1.7, 1.4, 0.12, { x, z: 0.26 }); if (i % 2) beast(b, x, -0.35, 0, 0.95, [0x7a4a2c, 0x3b2a22, 0xd8c3a0][i >> 1], 0x2b2018, 0.7) }
    fence(b, -14, 4.8, -6.4, 4.8, CREAM); fence(b, 6.4, 4.8, 14, 4.8, CREAM); fence(b, -14, 4.8, -14, -6, CREAM); fence(b, 14, 4.8, 14, -6, CREAM)
    beast(b, -11.6, 0.6, 0.7, 1.05, 0x8a5a34, 0x3b2a22, 0.7); beast(b, 11.6, -1.6, -0.5, 1.05, 0xe4ddd0, 0xc9b79a, 0.7); beast(b, 12.2, 2.4, 2.5, 0.7, 0xa9794c, 0xf0e2c4, 0.6)
    for (const [x, z] of [[-9.6, 3], [-10.9, 3.4], [9.4, 3.4]]) bale(b, x, z, x); light(s, 0, 3)
  },
  windmill(s) {
    const { b, f, kit: { rand }, root, at, ry, moving, paint } = s
    f.poly(0xc4a878, blot(9, 14, rand, 0.2), { y: 0.033, z: 2 })
    b.cylinder(STONE, 3.4, 1.2, { z: -1 }, 12, 3.2).cylinder(0xf0e6d2, 3.1, 6.4, { y: 1.2, z: -1 }, 12, 2.2); for (const y of [2.8, 4.6, 6.2]) b.cylinder(shade(0xf0e6d2, 0.82), 3.1 - (y - 1.2) * 0.14 + 0.05, 0.12, { y, z: -1 }, 12)
    b.cylinder(0x7a3f34, 2.7, 0.4, { y: 7.6, z: -1 }, 12).cone(0xa2503c, 2.6, 2.2, { y: 8, z: -1 }, 12); b.box(0x5f7f58, 1.3, 2.2, 0.3, { y: 1, z: 2.02 }).box(STONE, 2.2, 0.5, 1, { z: 2.6 })
    house(s, 6, 4.6, 2.4, 1.7, 0xefe6d2, 0x8a5a44, 9, -2, { chimney: false, courses: 3 }); for (let i = 0; i < 7; i++) b.blob(shade(0xe9dcc0, 0.86 + rand() * 0.2), 0.5, { x: 6.2 + (i % 4) * 1.1, y: 0.3 + (i > 3 ? 0.5 : 0), z: 1.7 + rand() * 0.4, sy: 0.75, sx: 1.2 }, 1) // sacks of flour
    cart(b, -6, 3, 0.5, WOOD)
    const sails = new Batch().cylinder(DARK, 0.45, 0.8, { z: -0.4, rx: Math.PI / 2 }, 9)
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, u = -Math.sin(a), v = Math.cos(a); sails.box(DARKWOOD, 0.22, 7, 0.14, { x: 0, y: 0, rz: a }).box(CREAM, 1.5, 5.2, 0.06, { x: u * 1.5 + v * 0.85, y: v * 1.5 - u * 0.85, rz: a }); for (let k = 0; k < 6; k++) sails.box(DARKWOOD, 1.6, 0.1, 0.12, { x: u * (1.6 + k) + v * 0.85, y: v * (1.6 + k) - u * 0.85, rz: a }) }
    const rotor = sails.mesh(paint), head = new Group(), p = turned(at, ry, 0, 2.2)
    head.add(rotor); head.position.set(p.x, 8.4, p.z); head.rotation.set(-0.5, ry, 0, 'YXZ'); root.add(head); moving.push(t => { rotor.rotation.z = t * 0.7 }); light(s, 0, 4)
  },
  inn(s) {
    const { b, l, f, kit } = s, beam = 0x4a382c
    f.poly(0xb9a88c, blot(13, 16, kit.rand, 0.12).map(([u, v]): [number, number] => [u * 1.2, v * 0.75]), { y: 0.033, z: 3 })
    house(s, 14, 7, 3.8, 3, 0xf0e6d2, 0x7a4a3a, 0, -2, { courses: 7 }); for (let x = -7; x <= 7; x += 2) b.box(beam, 0.22, 3.8, 7.2, { x, z: -2 }); b.box(beam, 14.1, 0.22, 7.2, { y: 1.9, z: -2 })
    b.box(0xf0e6d2, 4, 3.4, 2.4, { x: -3, z: 2 }).gable(0x7a4a3a, 0xf0e6d2, 3.6, 1.8, 4.8, { x: -3, y: 3.4, z: 2, ry: Math.PI / 2 }).box(0x3f5f4a, 1.4, 2.3, 0.1, { x: -3, z: 3.24 })
    b.cylinder(DARKWOOD, 0.16, 4.4, { x: 8.6, z: 4 }, 7).box(DARKWOOD, 1.8, 0.14, 0.14, { x: 9.3, y: 4.3, z: 4 }).box(0x3f5f4a, 1.5, 0.14, 1.4, { x: 9.5, y: 3.6, z: 4, rx: 0.5 }).blob(0xe5772e, 0.36, { x: 9.5, y: 3.85, z: 4, sy: 0.5 }).cone(CREAM, 0.16, 0.4, { x: 9.5, y: 3.85, z: 4.2, rx: 1.6 }, 5)
    sign(s, 'THE FOX', '#fff6e4', 6.4, 3, -3.6, 5.5)
    for (const [x, z, c] of [[2, 4.6, RED], [5.4, 3.8, 0x3f8f86], [-7.6, 4.2, YELLOW]] as const) { b.box(WOOD, 1.7, 0.12, 0.9, { x, y: 0.8, z }).box(WOOD, 1.7, 0.1, 0.35, { x, y: 0.45, z: z - 0.8 }).box(WOOD, 1.7, 0.1, 0.35, { x, y: 0.45, z: z + 0.8 }).cylinder(CREAM, 0.06, 2.3, { x, z }, 5); for (let i = 0; i < 2; i++) b.cone(i ? CREAM : c, 1.5 - i * 0.55, 0.6 - i * 0.2, { x, y: 2.1 + i * 0.24, z }, 8) }
    barrel(b, -9.4, 0); barrel(b, -9.4, 1.2); car(b, 0x4b6fa5, 11.4, 0, 0.1); l.box(0xffd27a, 0.3, 0.4, 0.3, { x: -1.6, y: 2.2, z: 3.4 }); light(s, -2, 5, 9)
  },
  honey(s) {
    const { b, f, kit: { rand, pick } } = s, straw = 0xc9a45c
    f.poly(lawn(1.06), blot(12, 14, rand, 0.2), { y: 0.033, z: 1 })
    b.box(0xf0e6d2, 7, 2.7, 5, { x: -4, z: -2 }).gable(straw, 0xf0e6d2, 8.2, 2.9, 7, { x: -4, y: 2.6, z: -2 }); for (const v of [-1, 1]) for (let i = 0; i < 16; i++) onRoof(b, shade(straw, 0.8 + rand() * 0.36), 0.5, 1.4 + rand() * 1.6, -7.8 + i * 0.51, 0.2 + rand() * 0.6, v, 2.6, 2.9, 7, 0.06, -2)
    b.box(shade(straw, 0.72), 8.3, 0.24, 0.7, { x: -4, y: 5.4, z: -2 }).box(YELLOW, 1.2, 2, 0.12, { x: -5, z: 0.54 }).box(0x54707f, 1.1, 1, 0.12, { x: -2.6, y: 1, z: 0.54 })
    b.box(WOOD, 3.4, 1, 1.2, { x: -4, z: 3.4 }); for (let i = 0; i < 7; i++) b.box(i % 2 ? CREAM : YELLOW, 0.52, 0.08, 2, { x: -5.56 + i * 0.52, y: 2.4, z: 3.5, rx: 0.15 }); for (const x of [-5.5, -2.5]) b.box(WOOD, 0.1, 2.4, 0.1, { x, z: 4.2 }); for (let i = 0; i < 6; i++) b.cylinder(0xe8a12c, 0.16, 0.3, { x: -5.2 + i * 0.48, y: 1, z: 3.7 }, 7)
    sign(s, 'HONEY', '#a2503c', 4, -4, 5.6, 0.07)
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { const x = 2.4 + i * 1.9, z = -3.2 + r * 2.1, c = pick([CREAM, YELLOW, 0x7fc0cc, 0xe8a0a8]); b.box(DARKWOOD, 0.9, 0.3, 0.9, { x, z }).box(c, 0.95, 0.5, 0.95, { x, y: 0.3, z }).box(shade(c, 0.88), 0.95, 0.4, 0.95, { x, y: 0.82, z }).box(0xb9bcbe, 1.15, 0.12, 1.15, { x, y: 1.22, z }) }
    flowers(f, 5, 4.6, 5, rand); flowers(f, 9.6, 0, 3, rand); light(s, -4, 4)
  },
  chapel(s) {
    const { b, g, l, f, kit: { rand } } = s, wall = 0xc4bfae, tile = 0x5d6472
    f.poly(lawn(1.04), blot(11, 14, rand, 0.15), { x: 0, y: 0.033, z: 2 })
    house(s, 12, 6.4, 4, 2.6, wall, tile, 2, -1, { chimney: false, courses: 7 })
    b.box(shade(wall, 1.03), 4.6, 7.4, 4.6, { x: -6.5, z: -1 }).box(shade(wall, 0.85), 5.1, 0.35, 5.1, { x: -6.5, y: 7.4, z: -1 })
    for (const u of [-1, 1]) for (const v of [-1, 1]) b.box(wall, 0.9, 1.9, 0.9, { x: -6.5 + u * 1.6, y: 7.7, z: -1 + v * 1.6 })
    b.cylinder(0xc9a24a, 0.8, 1, { x: -6.5, y: 8.1, z: -1 }, 10, 0.45).taper(tile, 5, 2, 5, 0.3, 0.3, { x: -6.5, y: 9.6, z: -1 }).box(DARK, 0.16, 1.6, 0.16, { x: -6.5, y: 11.5, z: -1 }).box(DARK, 0.9, 0.16, 0.16, { x: -6.5, y: 12.4, z: -1 })
    b.box(DARKWOOD, 1.7, 2.8, 0.14, { x: -6.5, z: 1.36 }); l.box(0xffd27a, 0.5, 1.6, 0.1, { x: 1, y: 1.2, z: 2.24 }).box(0x7fd4ff, 0.5, 1.6, 0.1, { x: 4, y: 1.2, z: 2.24 }); g.box(0x9a7fa6, 0.5, 1.6, 0.1, { x: 6.6, y: 1.2, z: 2.24 })
    for (let i = 0; i < 8; i++) b.box(shade(0xa9a194, 0.85 + rand() * 0.25), 0.7, 0.8, 0.2, { x: 10 + (i % 3) * 1.6, z: -3.6 + Math.floor(i / 3) * 2.2, rx: (rand() - 0.5) * 0.3, ry: (rand() - 0.5) * 0.4 })
    b.box(shade(wall, 0.9), 0.4, 1, 10, { x: 15, z: -1 }).box(shade(wall, 0.9), 6.4, 1, 0.4, { x: 12, z: -6 }); light(s, -6, 4)
  },
  camp(s) {
    const { b, l, f, kit: { rand } } = s
    f.poly(EARTH, blot(12, 13, rand, 0.2), { x: 0, y: 0.033, z: 2 })
    for (const [x, z, c] of [[-7, -2, 0xe6d8b4], [0, -3, 0x6f8f5a], [7, -2, 0xd98f4a]] as const) {
      b.gable(c, shade(c, 0.7), 6, 3, 5, { x, z, ry: Math.PI / 2 }).box(shade(c, 0.8), 0.14, 0.14, 6.2, { x, y: 2.94, z }).box(DARK, 1.4, 1.7, 0.05, { x, z: z + 3.02 })
      for (const q of [-1, 1]) for (const v of [-2, 0, 2]) b.box(shade(c, 1.12), 3.7, 0.05, 0.12, { x: x + q * 1.25, y: 1.5, z: z + v, rz: -q * 0.876 })
    }
    for (let i = 0; i < 9; i++) b.blob(0x7d7872, 0.28, { x: Math.cos(i * 0.7) * 1.1, y: 0.1, z: 3.4 + Math.sin(i * 0.7) * 1.1 }, 0)
    b.cylinder(DARKWOOD, 0.12, 1.3, { x: -0.5, y: 0.2, z: 3.4, rz: -1.3 }, 6).cylinder(DARKWOOD, 0.12, 1.3, { x: 0.3, y: 0.2, z: 2.9, rx: 1.3 }, 6); l.cone(0xff9d2e, 0.45, 1, { y: 0.15, z: 3.4 }, 6).cone(0xffe08a, 0.25, 0.7, { y: 0.2, z: 3.4 }, 6)
    for (const [x, a] of [[-2.8, 1.3], [2.8, -1.3]]) b.cylinder(WOOD, 0.3, 2.2, { x, y: 0.3, z: 2.4, rx: Math.PI / 2, ry: a * 0.2 }, 8)
    for (const [x, z, c] of [[-11, 4, RED], [-12.4, 3.4, 0x3f8f86]] as const) b.taper(c, 0.8, 0.5, 4.6, 1.1, 5, { x, z, ry: 0.3 }).taper(shade(c, 0.6), 0.6, 0.06, 3.8, 0.7, 4, { x, y: 0.5, z, ry: 0.3 }) // canoes
    crate(b, 4, 4.4); crate(b, 5, 4.6, 0.8, 0.8); barrel(b, 10.8, 2); light(s, 0, 3.4, 8, 0xff9d4a)
  },
  sawmill(s) {
    const { b, f, kit: { rand } } = s
    f.poly(0xc9a878, blot(14, 15, rand, 0.2), { y: 0.033, z: 1 }); for (let i = 0; i < 12; i++) f.poly(shade(CUT, 0.9 + rand() * 0.2), blot(0.5 + rand() * 1.4, 8, rand, 0.4), { x: (rand() - 0.5) * 22, y: 0.036 + i * 0.0003, z: 2 + (rand() - 0.5) * 9 })
    tin(s, 11, 6.4, 3.8, 1.9, 0x9a6f48, -4.4, -2.6)
    b.box(DARK, 5, 2.8, 0.1, { x: -5.4, z: 0.64 }).box(WOOD, 6.4, 0.9, 1.3, { x: -5, z: 2.2 }).cylinder(0xc9ced2, 1.1, 0.08, { x: -4.6, y: 1, z: 2.24, rx: Math.PI / 2 }, 18).cylinder(0x7a5a40, 0.42, 3, { x: -8.4, y: 1.3, z: 2.2, rz: -Math.PI / 2 }, 9).box(CUT, 2.6, 0.2, 0.7, { x: -2.6, y: 0.95, z: 2.2 })
    logs(b, 8.8, -2.6, 6, 5, 4, 0.5, rand, 0.06); logs(b, 8.6, 2.6, 5, 4, 2, 0.45, rand, -0.1)
    for (const [x, z, n] of [[1.6, 3.4, 6], [3.4, 1.4, 4]]) for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) b.box(shade(CUT, 0.86 + rand() * 0.24), 0.34, 0.14, 3, { x: x + k * 0.4, y: i * 0.24, z, ry: 0.05 })
    b.cone(0xe3bd83, 2.2, 1.9, { x: -11.4, z: 0.6 }, 12).cone(0xd9ad6e, 1.4, 1.2, { x: -11.6, z: 3 }, 10).cylinder(0x4a4d55, 0.26, 4, { x: -8.4, y: 3.6, z: -4 }, 8); light(s, -4, 4)
  },
  ranger(s) {
    const { b, l, f, kit: { rand } } = s, green = 0x4a6b4a
    f.poly(EARTH, blot(12, 14, rand, 0.2), { y: 0.033, z: 2 })
    house(s, 10.4, 6.4, 3, 2.5, 0x8a5f3e, green, -2, -1.6, { logs: true, courses: 6 }); porch(s, 9, 1.6, green, -2); sign(s, 'RANGER', '#fff6e4', 6, -2, -3.4, 4.9)
    for (const u of [-1, 1]) for (const v of [-1, 1]) b.box(DARKWOOD, 0.24, 5, 0.24, { x: 8 + u * 1.2, z: -2 + v * 1.2 }); b.box(WOOD, 3.4, 0.24, 3.4, { x: 8, y: 5, z: -2 }).box(0x8a5f3e, 2.4, 1.7, 2.4, { x: 8, y: 5.2, z: -2 }).taper(green, 3.6, 1.2, 3.6, 0.3, 0.3, { x: 8, y: 6.9, z: -2 })
    b.cylinder(CREAM, 0.1, 6.4, { x: 4.8, z: 2.6 }, 6).box(RED, 1.7, 0.9, 0.08, { x: 5.7, y: 5.3, z: 2.6, rx: -0.6 }).box(CREAM, 1.7, 0.3, 0.09, { x: 5.7, y: 5.6, z: 2.6, rx: -0.6 })
    b.box(0x5f7f58, 2.2, 1, 4, { x: -9.8, y: 0.4, z: 2 }).taper(0x2c3f4d, 2, 0.7, 2.2, 1.7, 1.7, { x: -9.8, y: 1.4, z: 1.6 }).box(CREAM, 1.7, 0.1, 1.7, { x: -9.8, y: 2.1, z: 1.6 }).box(0xff9d2e, 1, 0.16, 0.3, { x: -9.8, y: 2.2, z: 1.6 }); for (const u of [-1, 1]) for (const v of [-1.2, 1.3]) b.cylinder(DARK, 0.45, 0.3, { x: -9.8 + u - 0.15, y: 0.45, z: 2 + v, rz: -Math.PI / 2 }, 10)
    l.blob(0xffd27a, 0.18, { x: -2, y: 2.2, z: 3.4 }); light(s, -2, 4)
  },
  treehouse(s) {
    const { b, l, f, kit: { rand }, slope } = s, leaf = slope.trees[0]
    f.poly(shade(EARTH, 0.95), blot(9, 14, rand, 0.25), { y: 0.033, z: 1 })
    b.cylinder(0x6b4f3a, 2, 5, { z: -1 }, 10, 1.4); for (let i = 0; i < 6; i++) b.box(0x5f4531, 0.7, 0.6, 2.4, { x: Math.sin(i * 1.05) * 1.8, z: -1 + Math.cos(i * 1.05) * 1.8, ry: i * 1.05, rx: 0.2 })
    b.box(WOOD, 7.4, 0.3, 6.6, { x: 0.6, y: 4.4 }); for (let i = 0; i < 10; i++) b.box(shade(WOOD, 0.84 + rand() * 0.34), 0.66, 0.05, 6.5, { x: -2.7 + i * 0.73, y: 4.7 })
    fence2(b, -3, 3.2, 4.2, 3.2, 4.7); fence2(b, 4.2, 3.2, 4.2, -3.2, 4.7)
    b.box(0x9a7550, 4, 2.3, 3.4, { x: 1.6, y: 4.7, z: -0.4 }).gable(RED, 0x9a7550, 4.8, 1.6, 4.4, { x: 1.6, y: 7, z: -0.4 }); for (const v of [-1, 1]) for (let i = 0; i < 7; i++) onRoof(b, shade(RED, 0.8 + rand() * 0.3), 0.64, 2.6, -0.5 + i * 0.69, 0.5, v, 7, 1.6, 4.4, 0.05, -0.4)
    b.box(DARK, 0.9, 1.5, 0.1, { x: 0.8, y: 4.7, z: 1.34 }); l.box(0xffd27a, 0.8, 0.8, 0.1, { x: 2.5, y: 5.4, z: 1.34 })
    for (const u of [-1.6, -0.8]) b.box(WOOD, 0.12, 5, 0.12, { x: u, z: 4, rx: -0.16 }); for (let i = 0; i < 8; i++) b.box(CUT, 0.9, 0.1, 0.14, { x: -1.2, y: 0.4 + i * 0.58, z: 3.94 - i * 0.092 })
    b.box(YELLOW, 1.1, 0.12, 6.4, { x: 6.4, y: 2.3, z: 2.4, rx: 0.72, ry: 0.5 }) // a slide
    for (const [x, y, z, r] of [[-4.4, 6.4, -2.4, 2.6], [-1.6, 8, -4, 2.8], [2.4, 7, -4.8, 2.4], [-4.6, 5.8, 1, 1.9], [5, 6.2, -3.6, 1.8], [-2.4, 9, -2, 1.7]]) { b.blob(shade(leaf, 0.8 + rand() * 0.2), r, { x, y, z, sy: 0.7, ry: rand() * 6 }); for (let i = 0; i < 4; i++) b.blob(shade(leaf, 0.95 + rand() * 0.3), r * 0.42, { x: x + Math.cos(i * 1.6) * r * 0.6, y: y + r * 0.45, z: z + Math.sin(i * 1.6) * r * 0.6, sy: 0.8, ry: rand() * 6 }, 0) }
    b.cylinder(DARK, 0.5, 0.2, { x: -4.6, y: 1, z: 3.4, rx: Math.PI / 2 }, 12).box(0xd9c9a0, 0.06, 4, 0.06, { x: -4.6, y: 1.4, z: 3.4 }); light(s, 1, 4, 8) // a tyre swing
  },
  cabin(s) {
    const { b, l, kit: { rand } } = s
    house(s, 10.4, 6.6, 2.9, 3, 0x8a5f3e, 0x5b4636, 0, -1.4, { logs: true, courses: 6 }); porch(s, 9, 1.9, 0x5b4636)
    for (let i = 0; i < 14; i++) b.cylinder(shade(WOOD, 0.85 + rand() * 0.4), 0.24, 1.4, { x: 6.6 + (i % 5) * 0.5, y: 0.24 + Math.floor(i / 5) * 0.42, z: -2, rx: Math.PI / 2 }, 7)
    b.box(RED, 0.7, 0.12, 2.6, { x: -6.6, y: 0.24, z: 2.4, ry: 0.4 }).box(DARKWOOD, 0.08, 0.2, 2.8, { x: -6.9, z: 2.3, ry: 0.4 }).box(DARKWOOD, 0.08, 0.2, 2.8, { x: -6.3, z: 2.5, ry: 0.4 }) // sledge
    for (let i = 0; i < 12; i++) l.blob([0xffd27a, 0xff6a5a, 0x7fd4ff, 0x9fe08a][i % 4], 0.13, { x: -4.5 + i * 0.82, y: 2.45, z: 4.2 }, 0); light(s, 0, 4)
  },
  lodge(s) {
    const { b, g, l } = s
    house(s, 19, 8, 3.6, 3.8, 0x9a6a44, 0x7a3a30, 0, -2, { logs: true, courses: 8 }); porch(s, 12, 2, 0x7a3a30)
    for (const x of [-5.5, 0, 5.5]) { b.box(0x9a6a44, 2.2, 2.2, 2.4, { x, y: 4, z: 0.6 }).gable(shade(0x7a3a30, 1.1), 0x9a6a44, 3, 1.3, 2.8, { x, y: 6.2, z: 0.5, ry: Math.PI / 2 }); g.box(0x54707f, 1.2, 1.1, 0.1, { x, y: 4.8, z: 1.84 }) }
    for (let i = 0; i < 24; i++) l.blob([0xffd27a, 0xff6a5a, 0x7fd4ff, 0x9fe08a][i % 4], 0.14, { x: -10 + i * 0.87, y: 3.75, z: 2.9 }, 0)
    b.box(RED, 1.7, 0.7, 3, { x: 13, y: 0.4, z: 2, ry: 0.5 }).box(0x7a1d1a, 1.2, 0.3, 2.2, { x: 13, y: 0.95, z: 2, ry: 0.5 }).box(YELLOW, 0.12, 0.16, 4, { x: 12.2, y: 0.05, z: 2.4, ry: 0.5 }).box(YELLOW, 0.12, 0.16, 4, { x: 13.8, y: 0.05, z: 1.6, ry: 0.5 }) // sleigh
    light(s, 0, 4, 10); light(s, 11, 2, 5)
  },
  workshop(s) {
    const { b, g, l, f, kit: { rand, pick } } = s
    f.poly(0xdfe5f4, blot(13, 14, rand, 0.12), { x: 1, y: 0.033, z: 2 })
    house(s, 15, 8, 3.8, 3.4, 0xb8332a, 0x2f6b45, 0, -2, { courses: 7 }); b.box(CREAM, 15.1, 0.4, 8.1, { y: 3.3, z: -2 })
    b.box(0xb8332a, 3.8, 7, 3.8, { x: 11 }).taper(0x2f6b45, 4.8, 3, 4.8, 0.2, 0.2, { x: 11, y: 7 }).blob(YELLOW, 0.4, { x: 11, y: 10.2 }); g.box(0xf4ecd8, 1.8, 1.8, 0.1, { x: 11, y: 4.6, z: 1.94 })
    sign(s, 'WORKSHOP', '#fff6e4', 9, -0.5, 3.6, 0.07)
    for (const x of [-6, 6]) for (let i = 0; i < 9; i++) b.cylinder(i % 2 ? RED : 0xffffff, 0.24, 0.35, { x, y: i * 0.35, z: 4.6 }, 8) // candy canes
    for (let i = 0; i < 9; i++) { const c = pick([0x14713c, RED, 0x4b6fa5, YELLOW]), z = 0.7 + rand() * 0.6, x = -11 + (i % 3) * 1.3, v = -2 + Math.floor(i / 3) * 1.5; b.box(c, z, z * 0.8, z, { x, z: v, ry: rand() }).box(CREAM, z * 0.2, z * 0.83, z * 1.03, { x, z: v, ry: 0 }) }
    for (let i = 0; i < 18; i++) l.blob([0xffd27a, 0xff6a5a, 0x7fd4ff, 0x9fe08a][i % 4], 0.14, { x: -7.6 + i * 0.9, y: 3.95, z: 2.9 }, 0); light(s, 0, 4, 10); light(s, 11, 3, 5)
  },
}

/** A rail round a platform `y` metres up. */
const fence2 = (b: Batch, x0: number, z0: number, x1: number, z1: number, y: number) => { const l = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), n = Math.round(l / 1.2); for (let i = 0; i <= n; i++) b.box(DARKWOOD, 0.12, 0.9, 0.12, { x: x0 + (x1 - x0) * i / n, y, z: z0 + (z1 - z0) * i / n }); b.box(WOOD, l, 0.12, 0.14, { x: (x0 + x1) / 2, y: y + 0.85, z: (z0 + z1) / 2, ry }) }
const flowers = (f: Batch, x: number, z: number, r: number, rand: () => number) => { for (let i = 0; i < r * 9; i++) { const a = rand() * 6.3, d = r * Math.sqrt(rand()); f.disc(pickOf([0xf2c14e, 0xe8728f, 0xf4ead6, 0x9a7ad0], rand), 0.15, x + Math.cos(a) * d, z + Math.sin(a) * d * 0.5, 0.04, 5) } }
function cart(b: Batch, x: number, z: number, ry: number, colour: Colour) { b.taper(colour, 0.9, 0.7, 1.3, 1.25, 1.7, { x, y: 0.4, z, ry }).blob(0x8a6a50, 0.6, { x, y: 1.05, z, sy: 0.5, ry }, 0); for (const u of [-0.5, 0.5]) b.cylinder(DARK, 0.25, 0.1, { x: x + u * Math.cos(ry), y: 0.3, z: z - u * Math.sin(ry), ry, rz: Math.PI / 2 }, 8) }
/** A propeller plane, nose towards +z. */
function plane(b: Batch, x: number, z: number, ry: number, k: number, body: Colour, trim: Colour, broken = false) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (u: number, v: number, y: number, more = {}) => ({ x: x + (u * c + v * s) * k, z: z + (-u * s + v * c) * k, y: y * k, ry, sx: k, sy: k, sz: k, ...more })
  const box = (colour: Colour, w: number, h: number, d: number, u: number, v: number, y: number, rz = 0) => { const p = at(u, v, y); b.box(colour, w * k, h * k, d * k, { ...p, sx: 1, sy: 1, sz: 1, rz }) }
  box(body, 2.4, 2.2, 13, 0, -1, 0.7); b.taper(shade(body, 0.92), 2.4 * k, 2.2 * k, 3 * k, 1.4 * k, 1.2 * k, { ...at(0, 5.5, 0.7), sx: 1, sy: 1, sz: 1 }); box(trim, 0.5, 0.06, 12.6, 0, -1, 2.92); box(0x2c3f4d, 1.9, 0.7, 1.6, 0, 3.6, 2.6)
  box(body, broken ? 9 : 11.4, 0.26, 3, broken ? -5.6 : -6.6, 1.6, broken ? 0.7 : 1.5, broken ? 0.09 : 0); box(body, 11.4, 0.26, 3, 6.6, 1.6, 1.5, broken ? -0.05 : 0)
  for (const u of [-1, 1]) { box(trim, 1.5, 0.28, 3.04, u * (broken && u < 0 ? 9.2 : 11), 1.6, broken && u < 0 ? 0.3 : 1.52); box(shade(body, 0.8), 1, 0.9, 2.6, u * 4.6, 2.4, 1.3); box(DARK, broken ? 0.2 : 3.4, 0.24, 0.1, u * 4.6, 3.8, 1.7) }
  box(body, 7.4, 0.2, 1.8, 0, -7.2, 2.2); box(trim, 0.24, 2.4, 1.9, 0, -7.3, 2.8)
  if (broken) { box(0x3a302a, 2.45, 2.25, 0.5, 0, -3.4, 0.68); box(0x6b6058, 1.4, 0.05, 1.2, 0.3, 0.6, 2.95) }
}

export const MARKS: Record<Mark, Draw> = {
  hill(s) { hill(s.b, s.size, 4 + s.size * 0.34, s.kit.rand, s.slope) },
  lake({ b, f, size: r, kit: { rand }, moving, root, at, paint }) {
    f.poly(0xb9a878, blot(r * 1.06, 26, rand, 0.1), { y: 0.024 }).poly(0x6fb3b4, blot(r * 0.93, 26, rand, 0.06), { y: 0.028 }).poly(0x4b98a4, blot(r * 0.78, 24, rand, 0.14), { y: 0.032 }).poly(0x3a8294, blot(r * 0.5, 18, rand, 0.24), { y: 0.036 })
    for (let i = 0; i < r * 1.2; i++) { const a = rand() * 6.3, d = r * 0.8 * Math.sqrt(rand()); f.quad(0xbfe6e6, 0.8 + rand() * 2.4, 0.1, Math.cos(a) * d, Math.sin(a) * d, 0.042) }
    for (let i = 0; i < r * 2.2; i++) { const a = rand() * 6.28, d = r * (0.88 + rand() * 0.14), h = 0.8 + rand(); for (let k = 0; k < 4; k++) b.cone(shade(0x7f9a4c, 0.8 + rand() * 0.4), 0.1, h, { x: Math.cos(a) * d + k * 0.18, z: Math.sin(a) * d, ry: k * 1.6, rx: 0.2 }, 3); if (i % 3 === 0) b.cylinder(0x7a4a2c, 0.09, 0.4, { x: Math.cos(a) * d, y: h, z: Math.sin(a) * d }, 5) }
    for (let i = 0; i < 22; i++) { const a = 0.6 + rand() * 1.4, d = r * (0.6 + rand() * 0.2); f.disc(shade(0x5f9a50, 0.85 + rand() * 0.3), 0.3 + rand() * 0.35, Math.cos(a) * d, Math.sin(a) * d, 0.044 + i * 0.0003, 9); if (i % 4 === 0) f.disc(0xf4c6d8, 0.17, Math.cos(a) * d, Math.sin(a) * d, 0.054, 6) }
    for (let i = 0; i < 9; i++) b.box(shade(WOOD, 0.85 + rand() * 0.3), 0.7, 0.14, 1.8, { x: -r * 0.92 + i * 0.76, y: 0.2 }); b.taper(0x9a5a3a, 1.1, 0.5, 3.4, 1.5, 3.8, { x: -r * 0.92 + 5, y: 0.05, z: 2 }).box(0x5f3a26, 1.1, 0.06, 3.2, { x: -r * 0.92 + 5, y: 0.56, z: 2 }).box(CUT, 1.2, 0.1, 0.3, { x: -r * 0.92 + 5, y: 0.6, z: 2 })
    for (let i = 0; i < 4; i++) { // ducks, going round and round
      const duck = new Batch().blob(i ? 0x8a6b4c : 0xf4f1e6, 0.42, { y: 0.2, sy: 0.6, sz: 1.5 }, 1).blob(i ? 0x2f6b45 : 0xf4f1e6, 0.24, { y: 0.6, z: 0.5 }, 1).box(0xe8a12c, 0.16, 0.07, 0.28, { y: 0.55, z: 0.8 }).mesh(paint), d = r * (0.3 + i * 0.09)
      root.add(duck); moving.push(t => { const a = t * 0.09 + i * 0.5; duck.position.set(at.x + Math.cos(a) * d, 0, at.z + Math.sin(a) * d); duck.rotation.y = -a + (d > 0 ? 0 : Math.PI) })
    }
  },
  lookout(s) {
    const { b, l, f } = s; f.poly(EARTH, blot(5, 10, s.kit.rand, 0.3), { y: 0.03 })
    for (const u of [-1, 1]) for (const v of [-1, 1]) b.box(DARKWOOD, 0.34, 9, 0.34, { x: u * 1.9, z: v * 1.9, rx: -v * 0.04, rz: u * 0.04 }).box(DARKWOOD, 4.6, 0.16, 0.16, { y: v > 0 ? 2.4 : 5.6, z: v * 1.9, rz: u * 0.8 }).box(DARKWOOD, 0.16, 0.16, 4.6, { x: u * 1.8, y: v > 0 ? 2.4 : 5.6, rx: v * 0.8 })
    b.box(WOOD, 5.6, 0.3, 5.6, { y: 9 }); for (const [x0, z0, x1, z1] of [[-2.7, -2.7, 2.7, -2.7], [2.7, -2.7, 2.7, 2.7], [2.7, 2.7, -2.7, 2.7], [-2.7, 2.7, -2.7, -2.7]]) fence2(b, x0, z0, x1, z1, 9.3)
    b.box(0x9a6a44, 3.6, 2, 3.6, { y: 9.3 }).box(0x54707f, 3.64, 0.8, 3.64, { y: 10.1 }).taper(0x5f7f58, 4.8, 1.6, 4.8, 0.4, 0.4, { y: 11.3 }).box(DARK, 0.1, 1.4, 0.1, { y: 12.8 }); for (let i = 0; i < 14; i++) b.box(CUT, 1, 0.1, 0.16, { x: 0, y: 0.5 + i * 0.62, z: 2.6 - i * 0.03 })
    l.blob(0xffb04a, 0.24, { y: 14.3 }); light(s, 0, 3, 7)
  },
  watertower({ b, f }) {
    f.poly(lawn(0.95), [[-3, 2], [2, 3], [4, 1], [2, -3], [-2, -3]], { y: 0.03 })
    for (const u of [-1, 1]) for (const v of [-1, 1]) b.box(DARKWOOD, 0.3, 6.4, 0.3, { x: u * 1.9, z: v * 1.9 }).box(DARKWOOD, 4, 0.14, 0.14, { y: 3, z: v * 1.9, rz: u * 0.7 }).box(DARKWOOD, 0.14, 0.14, 4, { x: u * 1.9, y: 3, rx: v * 0.7 })
    b.cylinder(WOOD, 2.8, 0.3, { y: 6.3 }, 14).cylinder(0xa87a52, 2.5, 3.6, { y: 6.6 }, 14); for (const y of [7.2, 8.4, 9.6]) b.cylinder(DARK, 2.55, 0.12, { y }, 14)
    b.cone(0x7a4c3a, 2.9, 1.6, { y: 10.2 }, 14); for (let i = 0; i < 7; i++) b.box(0x5f3a2c, 0.08, 0.05, 3, { x: Math.cos(i * 0.9) * 1.4, y: 11, z: Math.sin(i * 0.9) * 1.4, ry: Math.PI / 2 - i * 0.9, rx: 0.5 }); b.blob(DARK, 0.25, { y: 11.9 })
  },
  windpump({ b, root, at, ry, moving, paint, f }) {
    f.poly(lawn(0.92), [[-4, 2], [1, 4], [5, 2], [4, -3], [-2, -3]], { y: 0.03 })
    for (const u of [-1, 1]) for (const v of [-1, 1]) b.box(STEEL, 0.16, 7.4, 0.16, { x: u * 0.75, z: v * 0.75, rx: -v * 0.09, rz: u * 0.09 }); for (const y of [2, 4, 6]) b.box(STEEL, 2 - y * 0.2, 0.1, 2 - y * 0.2, { y })
    b.cylinder(0x8f949c, 2, 0.8, { x: 4.2 }, 14).cylinder(0x6fb0b8, 1.8, 0.03, { x: 4.2, y: 0.76 }, 14)
    const r = new Batch(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; r.box(i % 3 ? 0xd9d4c8 : RED, 0.7, 2.1, 0.08, { x: -Math.sin(a) * 0.8, y: Math.cos(a) * 0.8, rz: a, ry: 0.3 }) } r.cylinder(DARK, 0.4, 0.5, { rx: Math.PI / 2 }, 9)
    const rotor = r.mesh(paint), head = new Group(), tail = new Mesh(new Batch().box(STEEL, 0.14, 0.14, 3.4, { z: -1.8 }).box(RED, 0.08, 1.5, 1.8, { y: -0.7, z: -3.6 }).geometry(), paint); tail.castShadow = true
    rotor.position.z = 0.7; head.add(rotor, tail); head.position.set(at.x, 7.7, at.z); head.rotation.set(-0.35, ry, 0, 'YXZ'); root.add(head)
    moving.push(t => { rotor.rotation.z = t * 1.7 + at.x; head.rotation.y = ry + Math.sin(t * 0.23 + at.z) * 0.5 })
  },
  mast(s) {
    const { b, l } = s
    for (let i = 0; i < 9; i++) for (const u of [-1, 1]) for (const v of [-1, 1]) b.box(i % 2 ? CREAM : RED, 0.16, 2, 0.16, { x: u * (1 - i * 0.09), y: i * 2, z: v * (1 - i * 0.09) })
    for (let i = 1; i < 9; i++) b.box(STEEL, 2 - i * 0.18, 0.1, 2 - i * 0.18, { y: i * 2 })
    for (const a of [0.8, 2.9, 5]) b.box(0xb9b3a8, 0.05, 0.05, 20, { x: Math.sin(a) * 7, y: 8.4, z: Math.cos(a) * 7, ry: a, rx: 0.9 }).box(0x77757a, 1.2, 0.5, 1.2, { x: Math.sin(a) * 13.5, z: Math.cos(a) * 13.5 })
    l.blob(0xff4a3a, 0.5, { y: 18.4 }); light(s, 0, 0, 7, 0xff4a3a)
  },
  plane(s) { const { b, f, kit: { rand } } = s; f.poly(0x7d6f4e, blot(9, 11, rand, 0.4), { y: 0.03 }); plane(b, 0, 0, 0, 1, 0xd9d4c8, 0x4b6fa5, true); for (let i = 0; i < 8; i++) b.box(shade(0xb9b3a8, 0.8 + rand() * 0.3), 0.4 + rand(), 0.1, 0.3 + rand(), { x: (rand() - 0.5) * 18, z: (rand() - 0.5) * 18, ry: rand() * 3, rx: 0.2 }) },
  bus({ b, f, kit: { rand } }) { f.poly(lawn(0.9), blot(6, 10, rand, 0.4), { y: 0.03 }); wreckedBus(b, 0, 0, 0) },
  wagons({ b, kit: { rand } }) {
    ([[RUST, true], [0x3f6f58, false], [0x5d6472, true]] as const).forEach(([c, open], i) => {
      const z = -9.6 + i * 9.6
      b.box(DARK, 2.2, 0.5, 8.6, { y: 0.5, z }).box(c, 2.9, open ? 1.9 : 2.9, 8.4, { y: 1, z }); for (let k = 0; k < 7; k++) b.box(shade(c, 0.75), 3, open ? 1.9 : 2.9, 0.16, { y: 1, z: z - 3.9 + k * 1.3 })
      if (open) { b.box(DARK, 2.5, 0.04, 8, { y: 2.9, z }); logs(b, 0, z, 7.6, 3, 2, 0.42, rand, Math.PI / 2); for (const k of [-3, 3]) b.box(DARK, 2.9, 2.9, 0.16, { y: 1, z: z + k }) }
      else { b.gable(shade(c, 1.1), c, 8.5, 0.5, 3.1, { y: 3.9, z, ry: Math.PI / 2 }); for (let k = 0; k < 5; k++) b.box(shade(c, 0.8), 2.6, 0.1, 0.1, { y: 4.3, z: z - 3.4 + k * 1.7 }) }
      for (const v of [-2.8, 2.8]) for (const u of [-1, 1]) b.cylinder(0x3b4048, 0.5, 0.2, { x: u * 0.95 - 0.1, y: 0.5, z: z + v, rz: -Math.PI / 2 }, 9)
    })
  },
  ruins({ b, f, kit: { rand } }) {
    f.poly(lawn(0.9), blot(12, 12, rand, 0.2), { x: -1, y: 0.03, z: 1 })
    const wall = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.1); for (let i = 0; i < n; i++) { const h = 0.8 + Math.abs(Math.sin(i * 1.3 + x0)) * 2.4; for (let y = 0; y < h; y += 0.6) b.box(shade(rand() < 0.2 ? 0x7f9a5a : STONE, 0.82 + rand() * 0.28), 1.06, 0.56, 1.06, { x: x0 + (x1 - x0) * i / n + 0.5, y, z: z0 + (z1 - z0) * i / n, ry: (rand() - 0.5) * 0.12 }) } }
    wall(-10, -4, 0, -4); wall(-10.5, -3.5, -10.5, 6); wall(0.5, 3, 7.5, 3); for (let i = 0; i < 16; i++) b.box(shade(STONE, 0.8 + rand() * 0.3), 0.7 + rand() * 0.5, 0.5, 0.7, { x: (rand() - 0.5) * 22, z: (rand() - 0.5) * 14 + 1, ry: rand() * 3 })
    for (const [x, z] of [[-6, 1], [-2, 1]]) b.cylinder(shade(STONE, 1.1), 0.6, 2 + rand() * 1.6, { x, z }, 9).cylinder(shade(STONE, 0.85), 0.85, 0.35, { x, z }, 9)
  },
  stones({ b, f, kit: { rand } }) { // older than the road
    f.poly(lawn(1.08), blot(9.6, 18, rand, 0.08), { y: 0.024 }).poly(lawn(0.94), blot(6, 14, rand, 0.2), { y: 0.028 })
    RING.forEach(([x, z], i) => { const ry = Math.atan2(-z, x) + Math.PI / 2, h = 2.6 + rand() * 1; b.taper(shade(STONE, 0.86 + rand() * 0.2), 1.9, h, 1.2, 1.5, 0.9, { x, z, ry }).blob(0x7f9a5a, 0.5, { x, y: h, z, sy: 0.2, ry }, 0); if (i % 3 === 0) { const [u, v] = RING[(i + 1) % RING.length], l = Math.hypot(u - x, v - z); b.box(shade(STONE, 1.08), l + 1.6, 0.8, 1.2, { x: (x + u) / 2, y: 3.4, z: (z + v) / 2, ry: Math.atan2(-(v - z), u - x) }) } })
    b.box(shade(STONE, 0.9), 2.6, 0.7, 1.4, { ry: 0.4 })
  },
  toadstools({ b, f, l, kit: { rand } }) {
    f.poly(lawn(0.8), blot(6, 13, rand, 0.2), { y: 0.024 })
    TOADS.forEach(([x, z, k]) => { b.cylinder(CREAM, 0.42 * k, 1.5 * k, { x, z }, 9, 0.34 * k).cylinder(0xe4d8bc, 0.8 * k, 0.12 * k, { x, y: 1.45 * k, z }, 12, 1.2 * k).blob(RED, 1.35 * k, { x, y: 1.55 * k, z, sy: 0.62 }, 2); for (let i = 0; i < 8; i++) { const a = i * 2.4, e = 0.35 + (i % 3) * 0.36; b.blob(0xfff6e4, 0.19 * k, { x: x + Math.cos(a) * Math.cos(e) * 1.33 * k, y: 1.55 * k + Math.sin(e) * 0.83 * k, z: z + Math.sin(a) * Math.cos(e) * 1.33 * k, sy: 0.6 }, 0) } })
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28, d = 4.6 + rand() * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d; b.cylinder(CREAM, 0.07, 0.3, { x, z }, 5); (i % 3 ? b : l).blob(i % 3 ? 0xd9a55b : 0x9affd0, 0.2, { x, y: 0.32, z, sy: 0.6 }, 0) }
  },
  picnic({ b, f, kit: { rand } }) { // today is their day
    f.poly(lawn(1.05), blot(6, 13, rand, 0.2), { y: 0.024 })
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) f.quad((i + j) % 2 ? 0xffffff : RED, 0.9, 0.9, -2.25 + i * 0.9, -1.8 + j * 0.9, 0.04)
    const bear = (x: number, z: number, ry: number, k: number, fur: Colour, bow: Colour) => {
      const c = Math.cos(ry), s = Math.sin(ry), at = (u: number, v: number, y: number) => ({ x: x + (u * c + v * s) * k, y: y * k, z: z + (-u * s + v * c) * k, ry })
      b.blob(fur, 0.62 * k, at(0, 0, 0.55)).blob(shade(fur, 1.25), 0.4 * k, at(0, 0.3, 0.55)).blob(fur, 0.48 * k, at(0, 0.08, 1.45)).blob(shade(fur, 1.3), 0.22 * k, at(0, 0.46, 1.38), 0).blob(DARK, 0.08 * k, at(0, 0.66, 1.42), 0).box(bow, 0.5 * k, 0.2 * k, 0.16 * k, at(0, 0.45, 1.02))
      for (const u of [-1, 1]) b.blob(fur, 0.19 * k, at(u * 0.36, 0, 1.86), 0).blob(fur, 0.24 * k, at(u * 0.4, 0.62, 0.22), 0).blob(fur, 0.22 * k, at(u * 0.62, 0.22, 0.85), 0).blob(DARK, 0.06 * k, at(u * 0.17, 0.5, 1.56), 0)
    }
    bear(0, -2.6, 0, 1.15, 0xa9703c, RED); bear(-3.4, 0, Math.PI / 2, 1, 0x7a4a2c, YELLOW); bear(3.4, 0.2, -Math.PI / 2, 1, 0xd8b27a, 0x4b6fa5); bear(0.5, 2.9, Math.PI, 0.75, 0xe6d3ae, 0x3f8f86)
    b.box(0xb98a57, 1.1, 0.6, 0.8, { x: 0.8, z: -0.4, ry: 0.4 }).cylinder(0x8a4a30, 0.45, 0.35, { x: -0.8, z: 0.3 }, 12).cylinder(0xf6e4c0, 0.46, 0.08, { x: -0.8, y: 0.35, z: 0.3 }, 12).blob(RED, 0.1, { x: -0.8, y: 0.5, z: 0.3 }, 0)
    for (const [i, c] of [RED, YELLOW, 0x4b6fa5].entries()) b.blob(c, 0.4, { x: -4.4 + i * 0.6, y: 3 + (i % 2) * 0.6, z: -1.4, sy: 1.2 }).box(0xe4ddd0, 0.03, 2.6 + (i % 2) * 0.6, 0.03, { x: -4.4 + i * 0.6, z: -1.4 })
  },
  tractor({ b }) { tractor(b, 0, 0, 0, 0x3f8f4a); for (const u of [-0.5, 0.5]) b.box(RUST, 0.12, 0.12, 1.4, { x: u, y: 0.6, z: -2.4 }) },
  bales({ b }) { BALES.forEach(([x, z, a]) => bale(b, x, z, a)) },
  logs({ b, kit: { rand }, f }) { f.poly(EARTH, blot(5.4, 11, rand, 0.3), { y: 0.03 }); logs(b, 0, 0, 6.8, 5, 4, 0.42, rand); b.cylinder(WOOD, 0.62, 0.7, { x: 4.8, z: 2 }, 9, 0.52).cylinder(CUT, 0.46, 0.03, { x: 4.8, y: 0.7, z: 2 }, 9).box(STEEL, 0.4, 0.1, 0.5, { x: 4.8, y: 0.95, z: 2, rz: 0.7 }).box(WOOD, 0.1, 1.2, 0.1, { x: 5.1, y: 0.75, z: 2, rz: -0.7 }) },
  xmastree(s) {
    const { b, l, f, kit: { rand } } = s, ring = (n: number, r: number, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + i / n * Math.PI * 2; return { x: Math.cos(a) * r, z: Math.sin(a) * r } })
    f.poly(0xc9b7a8, blot(9, 20, rand, 0.03), { y: 0.03 }).poly(0xb7a394, blot(6.4, 20, rand, 0.03), { y: 0.034 })
    b.cylinder(0x7d5d43, 2.2, 1.3, {}, 12).cylinder(0x5b4636, 0.6, 2, {}, 8)
    for (let i = 0; i < 6; i++) { const r = 5.4 - i * 0.85, y = 1.4 + i * 1.9; b.cone(shade(0x2f6b45, 0.85 + i * 0.07), r, 3.4, { y, ry: i * 0.4 }, 13).cone(0xeaf0ff, r * 0.84, 2.9, { y: y + 0.55, ry: i * 0.4 }, 13); ring(18 - i * 2, r * 0.94, i * 0.5).forEach((p, k) => l.blob([0xffd27a, 0x7fd4ff, 0xff6a7a, 0xfff6e4][k % 4], 0.24, { ...p, y: y + 0.24 }, 0)) }
    l.poly(0xffe08a, ring(10, 1).map(({ x, z }, i): [number, number] => i % 2 ? [x * 0.7, z * 0.7] : [x * 1.6, z * 1.6]), { y: 14.6 })
    ring(12, 7.6).forEach((p, i) => { const c = [RED, 0x14713c, YELLOW, 0x4b6fa5][i % 4], z = 0.8 + rand() * 0.6; b.box(c, z, z * 0.8, z, { ...p, ry: i }).box(CREAM, z * 0.2, z * 0.84, z * 1.04, { ...p, ry: i }) }); light(s, 0, 0, 15)
  },
  igloo({ b, size: r, kit: { rand } }) { b.blob(0xf2f6ff, r, { sy: 0.8 }, 2).box(0xe2eaf8, r * 0.8, r * 0.42, r * 0.9, { z: r * 1.1 }).box(DARK, r * 0.45, r * 0.3, 0.06, { z: r * 1.56 }); for (let i = 0; i < 14; i++) { const a = rand() * 6.28, e = 0.4 + rand() * 0.9; b.box(0xd3ddf0, 0.9, 0.05, 0.5, { x: Math.cos(a) * Math.cos(e) * r, y: Math.sin(e) * r * 0.8, z: Math.sin(a) * Math.cos(e) * r, ry: -a + Math.PI / 2, rx: Math.PI / 2 - e }) } },
  snowmen({ b }) { ([[-2.4, 1.1, RED], [0, 1.4, 0x3f8f86], [2.4, 0.9, YELLOW]] as const).forEach(([x, k, c]) => { b.blob(0xf6f9ff, k, { x, y: k * 0.7 }, 2).blob(0xf6f9ff, k * 0.72, { x, y: k * 1.9 }, 2).cylinder(c, k * 0.62, k * 0.24, { x, y: k * 2.35 }, 10).blob(0xffffff, k * 0.5, { x, y: k * 2.9 }, 2).cylinder(DARK, k * 0.6, 0.08, { x, y: k * 3.2 }, 12).cylinder(DARK, k * 0.38, k * 0.5, { x, y: k * 3.2 }, 12).cone(0xff8a2a, k * 0.1, k * 0.6, { x, y: k * 2.9, z: k * 0.4, rx: Math.PI / 2 }, 6); for (const s of [-1, 1]) b.box(DARKWOOD, k * 1.3, 0.08, 0.08, { x: x + s * k * 1.1, y: k * 2, rz: s * 0.4 }) }) },
  pond({ f, size: r, kit: { rand } }) {
    const n = 26; f.poly(0xffffff, blot(r * 1.08, n, rand, 0.14), { y: 0.024 }).poly(0xa9cfe4, blot(r, n, rand, 0.1), { y: 0.028 }).poly(0xc2e0f0, blot(r * 0.8, n, rand, 0.14), { y: 0.032 }).poly(0xb4d7ea, blot(r * 0.5, 16, rand, 0.3), { y: 0.036 })
    for (let i = 0; i < r; i++) { const a = rand() * 6.3, d = r * 0.8 * Math.sqrt(rand()), l = 1 + rand() * 5; f.quad(0xecf7ff, l, 0.09, Math.cos(a) * d, Math.sin(a) * d, 0.042, rand() * 3).quad(0x8dbad2, l * 0.6, 0.07, Math.cos(a) * d + 0.4, Math.sin(a) * d + 0.5, 0.041, rand() * 3) }
    for (let i = 0; i < r / 5; i++) { const a = rand() * 6.3, d = r * 0.7 * Math.sqrt(rand()); f.poly(0xf4f8ff, blot(1.5 + rand() * 3, 9, rand, 0.4), { x: Math.cos(a) * d, y: 0.046, z: Math.sin(a) * d }) }
  },
  cars({ b, f, kit: { rand } }) { f.poly(lawn(0.9), blot(6, 10, rand, 0.4), { y: 0.03 }); car(b, 0xa8623f, -3, 0, 0, true); car(b, 0x6f8f8a, 2.5, 1, Math.PI, true); for (let i = 0; i < 4; i++) b.cylinder(DARK, 0.5, 0.26, { x: 0.2 + rand() * 1.4, y: i * 0.02, z: -3 + rand() * 1.6 }, 11) },
  graves({ b, kit: { rand } }) { for (let i = 0; i < 6; i++) { const x = -3.4 + (i % 3) * 3.4, z = -1.4 + Math.floor(i / 3) * 3; b.box(0x8f6f50, 1.2, 0.2, 2, { x, z: z + 0.9 }).box(DARKWOOD, 0.18, 1.5, 0.14, { x, z, rz: (rand() - 0.5) * 0.3 }).box(DARKWOOD, 0.9, 0.18, 0.14, { x, y: 0.95, z, rz: (rand() - 0.5) * 0.3 }) } fence(b, -5.4, 3.4, 5.4, 3.4); fence(b, -5.4, -2.6, 5.4, -2.6); fence(b, -5.4, -2.6, -5.4, 3.4); fence(b, 5.4, -2.6, 5.4, 3.4) },
  tents(s) { const { b, l } = s; for (const [x, z, c] of [[-4, 0, 0xd98f4a], [4, 1, 0x4f8f8a]] as const) b.taper(c, 4.6, 2.4, 4.6, 0.3, 0.3, { x, z, ry: 0.3 }).box(shade(c, 0.7), 1.3, 1.3, 0.1, { x: x + 0.6, z: z + 2.1, ry: 0.3, rx: -0.6 }); for (let i = 0; i < 7; i++) b.blob(0x7d7872, 0.25, { x: Math.cos(i * 0.9) * 0.9, y: 0.1, z: 4 + Math.sin(i * 0.9) * 0.9 }, 0); l.cone(0xff9d2e, 0.4, 0.9, { y: 0.1, z: 4 }, 6); barrel(b, 0, -1.6); light(s, 0, 4, 7, 0xff9d4a) },
}

function wreckedBus(b: Batch, x: number, z: number, ry: number) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (u: number, v: number, y = 0) => ({ x: x + u * c + v * s, y, z: z - u * s + v * c, ry })
  b.box(0xc98a3c, 2.6, 1.3, 8.6, at(0, 0, 0.2)).box(0xd8c3a0, 2.6, 1.6, 8.5, at(0, 0, 1.5)).taper(0xc9b490, 2.6, 0.2, 8.5, 2.2, 8, at(0, 0, 3.1))
  for (let i = 0; i < 6; i++) b.box(DARK, 2.64, 0.8, 0.8, at(0, -3.2 + i * 1.25, 1.8))
  for (const [u, v, w, d] of [[-0.5, -2.4, 1, 1.6], [0.6, 0.6, 0.8, 1.2], [-0.3, 2.4, 1.2, 0.9]]) b.box(RUST, w, 0.03, d, at(u, v, 3.3))
  b.box(DARK, 1.1, 0.05, 1.1, at(0.2, -0.8, 3.31))
}

/** What shuts a dead end. The track arrives from -z. */
export const ENDS: Record<End, (s: Spot) => void> = {
  roadblock({ b, l }) {
    for (const z of [0, 0.02]) for (let k = -3; k <= 2; k++) b.box((k + (z ? 1 : 0)) % 2 ? 0xffffff : RED, 2.1, z ? 0.05 : 0.6, z ? 0.7 : 0.4, { x: (k + 0.5) * 2.1, y: z ? 1.5 : 0.9 })
    for (const x of [-6.4, -2.1, 2.1, 6.4]) b.box(0x4a4b52, 0.3, 1.5, 0.3, { x }).box(0x77757a, 0.8, 0.25, 1.7, { x })
    for (const x of [-5, 0, 5]) { b.cylinder(DARK, 0.2, 0.3, { x, y: 1.5 }, 8); l.blob(0xff9d2e, 0.26, { x, y: 1.95 }, 0) }
  },
  rockfall({ b, kit: { rand } }) { for (let i = 0; i < 26; i++) { const s = 0.25 + rand() * 0.8; b.blob(shade(STONE, 0.7 + rand() * 0.4), s, { x: (rand() - 0.5) * 12, y: s * 0.3, z: -7 + rand() * 6, sy: 0.8, ry: rand() * 6, rx: rand() * 3 }, 0) } },
  logs({ b, f, kit: { rand } }) { f.poly(EARTH, blot(6.6, 12, rand, 0.3), { y: 0.036 }); logs(b, 0, 0, 13, 3, 3, 0.55, rand); for (const x of [-5.4, 5.4]) b.box(DARKWOOD, 0.4, 2.4, 0.4, { x, z: -1.9 }).box(DARKWOOD, 0.4, 2.4, 0.4, { x, z: 1.9 }) },
  fallen({ b, f, kit: { rand }, slope }) { // a great tree, right across the way
    const leaf = slope.trees[0]
    f.poly(shade(EARTH, 0.8), blot(3.4, 11, rand, 0.4), { x: -6, y: 0.036 })
    b.cylinder(0x6b4f3a, 1.05, 10.6, { x: -5.6, y: 1, rz: -Math.PI / 2 }, 10, 0.75); for (let i = 0; i < 9; i++) b.box(0x5a4030, 9.6 - rand() * 3, 0.1, 0.12, { x: -0.6 + rand(), y: 1 + Math.cos(i * 0.5 - 2) * 0.96 + 0.2, z: Math.sin(i * 0.5 - 2) * 0.96 })
    b.cylinder(0x5f4531, 1.9, 0.9, { x: -6.5, y: 1.2, rz: -Math.PI / 2 }, 9); for (let i = 0; i < 9; i++) { const a = i * 0.7; b.box(0x5f4531, 0.4, 1.7, 0.3, { x: -6.3, y: 1.2 + Math.cos(a) * 1.4, z: Math.sin(a) * 1.4, rx: a }) }
    for (let i = 0; i < 16; i++) b.blob(shade(leaf, 0.72 + rand() * 0.5), 0.8 + rand() * 0.9, { x: 3.4 + rand() * 4, y: 0.7 + rand() * 1.7, z: (rand() - 0.5) * 5, sy: 0.8, ry: rand() * 6 }, i % 3 ? 0 : 1)
  },
}

/** A fingerpost to a delivery, its board tipped up to be read from above. It goes over when the truck hits it. */
export function signpost(s: Sign, root: Group): Moving {
  const text = s.place.toUpperCase(), w = text.length * 0.63 + 0.2, a = s.yaw - Math.PI / 2, back = Math.cos(a) < -0.01 // so the name is never upside down
  const sign = new Group(), board = new Group(), pole = new Batch().cylinder(DARKWOOD, 0.13, 2.5, {}, 7).blob(shade(DARKWOOD, 1.2), 0.32, { sy: 0.4 }, 0).mesh(flat()), ry = back ? Math.PI : 0, yaw = a + ry, fall = new Vector3()
  const arrow = (g: number): [number, number][] => [[w / 2 + 1 + g * 1.5, 0], [w / 2 + 0.15 + g * 0.6, 0.68 + g], [-w / 2 - 0.15 - g, 0.68 + g], [-w / 2 - 0.15 - g, -0.68 - g], [w / 2 + 0.15 + g * 0.6, -0.68 - g]]
  board.add(new Batch().prism(0x24262c, arrow(0.14), 0.12, { ry }).prism(0xfff6e4, arrow(0), 0.06, { y: 0.12, ry }).mesh(flat()))
  words({ signs: [board] }, text, '#24262c', w, back ? 0.1 : -0.1, 0, 0, 0.2)
  board.position.y = 2.3; board.rotation.set(0.45, yaw, 0, 'YXZ')
  sign.position.set(s.x, 0, s.z); sign.add(pole, board); root.add(sign)
  let fell = 0
  return time => {
    if (!s.down) return
    fell ||= time
    const t = Math.min(1, (time - fell) ** 2 * 5), tilt = t * 1.5 // the post goes right over, and the board lands flat, a little askew
    pole.quaternion.setFromAxisAngle(fall.set(s.dz, 0, -s.dx), tilt)
    board.position.set(s.dx * Math.sin(tilt), Math.cos(tilt), s.dz * Math.sin(tilt)).multiplyScalar(2.3); board.rotation.set(0.45 * (1 - t), yaw + 0.4 * t, 0)
  }
}
