import { CanvasTexture, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import type { Object3D } from 'three'
import { seeded, shade } from './Shapes'
import type { Batch, Colour, Grid } from './Shapes'
import { DEPOT_X, TOWN } from './Terrain'
import type { Point } from './Terrain'

// The edge of the town from the first game, wrapped round the depot. The houses come from tiny-tarmac/src/town/Scenery.ts.
export const YELLOW = 0xffbe3d, INK = 0x24262c
const TARMAC = 0x4b4c57, PAVING = 0xa39a90, KERBSTONE = 0xc4bbae, PAINT = 0xd8d2c4, GRASS = 0x87964f, HEDGE = 0x5f7440
const ROOFS = [0x8a6d60, 0x7a6158, 0x6d6670, 0x5d6472, 0x8f7c68, 0x6b6064], WALLS = [0xe6d9c0, 0xd8c3a0, 0xcdbfb2, 0xb9886a, 0xdccfc4]
const FELT = [0x6b6d75, 0x7b766f, 0x8c8478, 0x5f6670], AWNINGS = [0x3f8f86, 0x4b6fa5, 0xc98a3c, 0x7a6aa8, 0x5b8f52]
/** Height of the depot's loading dock (m). */
export const DOCK = 0.9

type Pick = <T>(list: readonly T[]) => T
/** solid casts shadows, ground doesn't, glass lights up at night, lit always glows. lamps are where light pools on the ground at night. */
export interface Kit { ground: Grid; solid: Grid; glass: Grid; lit: Grid; rand: () => number; pick: Pick; signs: Object3D[]; lamps: { x: number; z: number; r: number; colour?: number }[] }

/** Worn painted lettering that lies flat, on the ground or on a roof. Drawn once the font has loaded. */
export function words(kit: { signs: Object3D[] }, text: string, colour: string, width: number, x: number, z: number, ry: number, y = 0.07) {
  void document.fonts.load('italic 900 100px Barlow').then(() => {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 150px Barlow, sans-serif'
    ctx.font = font
    canvas.width = Math.ceil(ctx.measureText(text).width) + 30; canvas.height = 150
    ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.fillText(text, 15, 80)
    ctx.globalCompositeOperation = 'destination-out'
    const rand = seeded(text.length * 97 + 5)
    for (let i = 0; i < canvas.width / 5; i++) ctx.fillRect(rand() * canvas.width, rand() * 150, 3 + rand() * 16, 2 + rand() * 4)
    const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4
    const m = new Mesh(new PlaneGeometry(width, width * canvas.height / canvas.width).rotateX(-Math.PI / 2), new MeshLambertMaterial({ map, transparent: true, depthWrite: false, opacity: 0.88 }))
    m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true
    kit.signs[0].add(m)
  })
}

/** Lays something flat on one side of a pitched roof. `down` runs from 0 at the ridge to 1 at the gutter. */
export const onRoof = (b: Batch, colour: Colour, w: number, l: number, x: number, down: number, side: number, y: number, h: number, d: number, thick = 0.05, z = 0) => {
  const pitch = Math.atan2(h, d / 2)
  b.box(colour, w, thick, l, { x, y: y + h * (1 - down), z: z + side * down * d / 2, rx: side * pitch })
}
export function tree({ solid, rand }: Kit, x: number, z: number, r = 1.6 + rand() * 0.9, green = 0x7f9a48) {
  const b = solid.at(x, z), light = 0.8 + rand() * 0.16
  b.cylinder(0x6b5140, 0.18, r * 1.3, {}, 6).blob(shade(green, light * 0.66), r, { y: r * 1.5, sy: 0.75, ry: rand() * 6 })
  for (let i = 0, a = rand() * 6; i < 5; i++, a += 1.26 + rand() * 0.3) { // clumps round the crown, lighter towards the top
    const q = r * (0.42 + rand() * 0.16), high = rand()
    b.blob(shade(green, light * (0.8 + high * 0.24)), q, { x: Math.cos(a) * r * 0.62, y: r * (1.75 + high * 0.35), z: Math.sin(a) * r * 0.62, sy: 0.85, ry: rand() * 6, rx: rand() })
  }
  b.blob(shade(green, light * 1.12), r * 0.5, { x: -r * 0.1, y: r * 2.2, z: -r * 0.1, sy: 0.8, ry: rand() * 6 })
}
const hedge = ({ solid, rand }: Kit, x: number, z: number, w: number, d: number, h = 1) => solid.at(x, z).box(shade(HEDGE, 0.86 + rand() * 0.28), w, h * (0.9 + rand() * 0.2), d)
/** A small car: parked in town, or left to rust in the grass. */
export function car(b: Batch, colour: Colour, x = 0, z = 0, ry = 0, wreck = false) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (u: number, v: number, y = 0) => ({ x: x + u * c + v * s, z: z - u * s + v * c, y, ry })
  if (!wreck) for (const u of [-0.85, 0.85]) for (const v of [-1.2, 1.2]) b.box(0x26272d, 0.32, 0.7, 0.7, at(u, v))
  b.taper(colour, 2.1, 0.75, 3.9, 1.98, 3.7, at(0, 0, wreck ? 0.08 : 0.35)).taper(wreck ? 0x2b2725 : 0x2c3f4d, 1.86, 0.55, 2.3, 1.45, 1.45, at(0, -0.25, wreck ? 0.83 : 1.1)).taper(colour, 1.5, 0.14, 1.5, 1.25, 1.2, at(0, -0.25, wreck ? 1.37 : 1.64))
  for (const u of [-0.45, 0.45]) b.box(shade(colour, 0.82), 0.05, 0.03, 0.9, at(u, 1.35, wreck ? 0.83 : 1.1))
  if (wreck) b.box(0x3a302a, 1.3, 0.03, 0.8, at(0.1, 1.4, 0.83)).box(shade(colour, 1.3), 0.7, 0.04, 0.6, at(-0.4, -1.5, 0.82))
}

function terrace(b: Batch, glass: Batch, { rand, pick }: Kit, length: number) {
  const n = Math.max(1, Math.round(length / 5.2)), w = length / n, d = 8, wall = pick(WALLS), tile = pick(ROOFS)
  for (let i = 0; i < n; i++) {
    const x = -length / 2 + w * (i + 0.5), top = 4.3 + (i % 2) * 0.18 + rand() * 0.15, h = 2.3, roof = shade(tile, 0.86 + rand() * 0.3), deep = d + 0.7
    b.box(rand() < 0.3 ? pick(WALLS) : shade(wall, 0.95 + rand() * 0.1), w, top, d, { x })
    b.gable(roof, wall, w, h, deep, { x, y: top })
    for (const s of [-1, 1]) {
      for (const v of [0.24, 0.46, 0.68, 0.9]) onRoof(b, shade(roof, 0.8), w, 0.07, x, v, s, top, h, deep, 0.03)
      if (rand() < 0.45) { const v = 0.35 + rand() * 0.25, u = x + (rand() - 0.5) * w * 0.4; onRoof(b, 0xd9d4c8, 1.1, 1.4, u, v, s, top, h, deep, 0.09); onRoof(glass, 0x5f8a9c, 0.86, 1.16, u, v, s, top, h, deep, 0.13) }
      else if (rand() < 0.25) for (let k = 0; k < 3; k++) onRoof(b, 0x2f3c55, 0.95, 1.5, x - 1.05 + k * 1.05, 0.5, s, top, h, deep, 0.1) // solar panels
      b.box(pick([0x4f6f7a, 0x8a5f7a, 0x5d7d56, 0xc6a353]), 0.95, 2.1, 0.1, { x: x - w * 0.24, z: s * (d / 2 + 0.03) })
      for (const [u, v] of [[0.2, 0.9], [0.2, 2.7], [-0.24, 2.7]]) glass.box(0x54707f, 1.1, 1.1, 0.1, { x: x + w * u, y: v, z: s * (d / 2 + 0.02) })
      b.box(shade(HEDGE, 0.85 + rand() * 0.3), w * 0.5, 0.7, 0.45, { x: x + w * 0.2, z: s * (d / 2 + 0.45) })
      if (rand() < 0.5) b.box(pick([0x4d6b4f, 0x4a5a78, 0x5b5b5b]), 0.5, 0.95, 0.5, { x: x - w * 0.44, z: s * (d / 2 + 0.4) }) // wheelie bin
    }
    b.box(shade(roof, 0.7), w, 0.16, 0.3, { x, y: top + h - 0.06 })
    b.box(shade(wall, 0.72), 0.75, 1.5, 1.3, { x: x + w / 2 - 0.4, y: top + h - 0.75 }).box(shade(wall, 0.55), 0.9, 0.14, 1.45, { x: x + w / 2 - 0.4, y: top + h + 0.72 })
    for (const z of [-0.36, 0.05, 0.42]) b.cylinder(0xa86f50, 0.13, 0.42, { x: x + w / 2 - 0.4, y: top + h + 0.85, z }, 7)
    if (rand() < 0.4) b.cylinder(0xd5d2ca, 0.38, 0.08, { x: x - w * 0.3, y: top + h * 0.75, z: 1.2, rx: 1.1 }, 9) // satellite dish
  }
}
/** The clutter of a flat roof: felt, a parapet, patches, and a few things to cast shadows. */
export function flatRoof(b: Batch, glass: Batch, { rand, pick }: Kit, w: number, d: number, top: number, wall: Colour, x = 0, z = 0, felt: Colour = pick(FELT)) {
  b.box(felt, w - 0.5, 0.05, d - 0.5, { x, y: top, z })
  for (const s of [-1, 1]) b.box(shade(wall, 0.88), w, 0.5, 0.3, { x, y: top, z: z + s * (d / 2 - 0.15) }).box(shade(wall, 0.88), 0.3, 0.5, d, { x: x + s * (w / 2 - 0.15), y: top, z })
  for (let k = 0; k < 4; k++) { const pw = 0.8 + rand() * w * 0.3, pd = 0.8 + rand() * d * 0.3; b.box(shade(felt, 0.84 + rand() * 0.3), pw, 0.02, pd, { x: x + (rand() - 0.5) * (w - 1.2 - pw), y: top + 0.05 + k * 0.004, z: z + (rand() - 0.5) * (d - 1.2 - pd) }) }
  for (const sx of w > 6 ? [-1, 1] : [0]) for (const sz of d > 6 ? [-1, 1] : [0]) {
    const u = x + sx * w * 0.25, v = z + sz * d * 0.23, y = top + 0.05, what = rand()
    if (what < 0.28) { b.box(0xb9bcbe, 1.5, 0.9, 1.5, { x: u, y, z: v }).cylinder(0x4a4d55, 0.55, 0.06, { x: u, y: y + 0.9, z: v }, 12); for (const a of [0, 1.57]) b.box(0x8d9196, 1, 0.03, 0.14, { x: u, y: y + 0.97, z: v, ry: a + 0.4 }) } // air conditioning
    else if (what < 0.5) { b.box(0xd9d4c8, 2.1, 0.3, 1.5, { x: u, y, z: v }); glass.box(0x6b97a6, 1.8, 0.1, 1.2, { x: u, y: y + 0.28, z: v }) } // skylight
    else if (what < 0.64) b.cylinder(0x8a6b4c, 0.95, 1.5, { x: u, y: y + 0.4, z: v }, 10).cone(0x5d6067, 1.1, 0.6, { x: u, y: y + 1.9, z: v }, 10) // water tank
    else if (what < 0.76) b.cylinder(0x8d9196, 0.24, 0.8, { x: u, y, z: v }, 8).cylinder(0x6b6e75, 0.34, 0.12, { x: u, y: y + 0.8, z: v }, 8) // flue
    else if (what < 0.88) { b.box(0x7b6048, 1.7, 0.35, 1.1, { x: u, y, z: v }); for (let k = 0; k < 6; k++) b.blob(k % 2 ? 0x7d9050 : 0x93a35c, 0.26, { x: u - 0.6 + (k % 3) * 0.6, y: y + 0.45, z: v - 0.25 + Math.floor(k / 3) * 0.5 }) } // planter
  }
}
function shops(b: Batch, glass: Batch, kit: Kit, length: number) {
  const { rand, pick } = kit, n = Math.max(1, Math.round(length / 9)), w = length / n, d = 8.3
  for (let i = 0; i < n; i++) {
    const x = -length / 2 + w * (i + 0.5), top = 4.2 + rand() * 2.2, wall = pick(WALLS), stripe = pick(AWNINGS)
    b.box(wall, w - 0.1, top, d, { x })
    flatRoof(b, glass, kit, w - 0.1, d, top, wall, x)
    for (const s of [-1, 1]) {
      const z = s * d / 2, strips = Math.round((w - 1.2) / 0.55), a = (w - 1.2) / strips
      for (let k = 0; k < strips; k++) b.box(k % 2 ? 0xf1e8d6 : stripe, a, 0.07, 1.25, { x: x - (w - 1.2) / 2 + a * (k + 0.5), y: 2.6, z: z + s * 0.55, rx: s * 0.36 })
      b.box(shade(stripe, 0.7), w - 1, 0.65, 0.14, { x, y: 3, z: z + s * 0.02 })
      glass.box(0x7fa9b4, w - 1.6, 1.7, 0.08, { x, y: 0.6, z: z + s * 0.02 })
    }
  }
}
/** A house in its own garden. */
function cottage(kit: Kit, x: number, z: number) {
  const { solid, glass, rand, pick } = kit, turn = Math.floor(rand() * 4) * Math.PI / 2, b = solid.put({ x, z }, turn, 0.1)
  b.box(shade(GRASS, 0.92 + rand() * 0.14), 9.4, 0.04, 9.4)
  for (let i = 0; i < 4; i++) b.box(shade(GRASS, 1.06), 1.1, 0.045, 9.2, { x: -3.6 + i * 2.35 }) // mown stripes
  for (const [hx, hz, w, d] of [[0, -4.6, 9.6, 0.6], [-4.6, 0, 0.6, 9.6], [4.6, 0, 0.6, 9.6], [-3, 4.6, 3.6, 0.6], [3, 4.6, 3.6, 0.6]]) b.box(shade(HEDGE, 0.85 + rand() * 0.3), w, 1 + rand() * 0.2, d, { x: hx, z: hz })
  b.box(0xc9b795, 1.3, 0.06, 4, { z: 3 })
  const wall = pick(WALLS), roof = pick(ROOFS)
  b.box(wall, 5.2, 3.2, 4.6, { x: -0.8, z: -0.8 }).taper(roof, 6, 2.1, 5.4, 2.2, 0.25, { x: -0.8, y: 3.2, z: -0.8 }).box(shade(roof, 0.7), 2.3, 0.14, 0.34, { x: -0.8, y: 5.24, z: -0.8 })
  for (let i = 1; i < 4; i++) { const k = i / 4, w = 6 - 3.8 * k, d = 5.4 - 5.15 * k; for (const s of [-1, 1]) b.box(shade(roof, 0.78), w, 0.05, 0.08, { x: -0.8, y: 3.2 + 2.1 * k, z: -0.8 + s * d / 2 }).box(shade(roof, 0.78), 0.08, 0.05, d, { x: -0.8 + s * w / 2, y: 3.2 + 2.1 * k, z: -0.8 }) }
  b.box(shade(wall, 0.7), 0.8, 1.6, 0.8, { x: 0.9, y: 4.2, z: -1.5 }).cylinder(0xa86f50, 0.16, 0.4, { x: 0.9, y: 5.8, z: -1.5 }, 7)
  b.box(pick([0x4f6f7a, 0x8a5f7a, 0x5d7d56]), 1, 2.1, 0.1, { x: 0, z: 1.53 })
  const g = glass.put({ x, z }, turn, 0.1)
  for (const u of [-2.5, 1.2]) g.box(0x54707f, 1.1, 1.1, 0.1, { x: u, y: 1, z: 1.52 })
  const [cx, cz] = [2.9, 1.8], fun = rand()
  if (fun < 0.35) b.cylinder(0x4a78a8, 1.35, 0.5, { x: cx, z: cz }, 14).cylinder(0x25272d, 1.1, 0.04, { x: cx, y: 0.5, z: cz }, 14) // trampoline
  else if (fun < 0.7) b.cylinder(0xe3d6b8, 1.25, 0.4, { x: cx, z: cz }, 14).cylinder(0x7fc0cc, 1.05, 0.04, { x: cx, y: 0.38, z: cz }, 14) // paddling pool
  else b.box(0x8a6b4c, 1.9, 1.9, 1.5, { x: cx, z: cz }).gable(0x6b5a4c, 0x8a6b4c, 2.2, 0.8, 1.9, { x: cx, y: 1.9, z: cz }) // shed
  const tx = -3.1, tz = 3
  tree(kit, x + tx * Math.cos(turn) + tz * Math.sin(turn), z - tx * Math.sin(turn) + tz * Math.cos(turn), 1.2 + rand() * 0.4)
}
export function lamp(kit: Kit, x: number, z: number, ry: number) {
  const b = kit.solid.put({ x, z }, ry), l = kit.lit.put({ x, z }, ry)
  b.cylinder(0x3b4048, 0.24, 0.5, {}, 8).cylinder(0x4a515c, 0.12, 4.9, { y: 0.4 }, 8, 0.09).box(0x4a515c, 0.12, 0.12, 1.5, { y: 5.2, z: 0.62 }).taper(0x3b4048, 0.62, 0.24, 1.05, 0.4, 0.8, { y: 5.22, z: 1.5 })
  l.box(0xffe3a6, 0.5, 0.1, 0.9, { y: 5.12, z: 1.5 })
  kit.lamps.push({ x: x + Math.sin(ry) * 1.5, z: z + Math.cos(ry) * 1.5, r: 8.5 })
}

/** The depot yard with houses behind it and to both sides, so the only way to go is out into the fields. */
export function town(kit: Kit, z0: number, road: Point[]) {
  const { ground, solid, glass, rand } = kit, { east, reach, back } = TOWN, west = -470
  // Paving, then streets.
  for (let x = west; x < east; x += 10) for (let z = -reach; z < reach; z += 8) { const w = Math.min(10, east - x); ground.at(x + w / 2, z0 + z + 4).quad(shade(PAVING, 0.86 + rand() * 0.08), w, 8, 0, 0, 0.03) }
  const street = (x: number, z: number, w: number, d: number) => {
    const ew = w > d, n = Math.ceil(Math.max(w, d) / 10), l = Math.max(w, d) / n
    for (let i = 0; i < n; i++) {
      const o = -Math.max(w, d) / 2 + l * (i + 0.5), b = ground.at(x + (ew ? o : 0), z0 + z + (ew ? 0 : o)), wide = Math.min(w, d)
      b.quad(KERBSTONE, ew ? l : wide + 0.5, ew ? wide + 0.5 : l, 0, 0, 0.034).quad(shade(TARMAC, 0.97 + rand() * 0.06), ew ? l : wide, ew ? wide : l, 0, 0, 0.038)
      for (let k = 0; k < 5; k++) { const a = 1 + rand() * 4, c = 0.4 + rand() * 1.4; b.quad(shade(TARMAC, 0.82 + rand() * 0.34), ew ? a : c, ew ? c : a, (rand() - 0.5) * (ew ? l - a : wide - c), (rand() - 0.5) * (ew ? wide - c : l - a), 0.041 + k * 0.0008) }
      b.quad(PAINT, ew ? 2.4 : 0.16, ew ? 0.16 : 2.4, 0, 0, 0.05)
    }
  }
  street(-354, 0, 7, reach * 2); street(-396, 0, 7, reach * 2); street((-350.5 + east) / 2, -27, east + 350.5, 7); street((-350.5 + east) / 2, 28.5, east + 350.5, 7)
  const colours = [0x4b6fa5, 0xc98a3c, 0x5b8f52, 0xb9bcbe, 0x8a5f7a, 0xd8c3a0]
  for (let i = 0; i < 9; i++) { const z = -52 + i * 13; if (Math.abs(Math.abs(z) - 28) > 6) car(solid.at(-351.7, z0 + z), colours[i % 6], 0, 0, rand() < 0.5 ? 0 : Math.PI) }
  for (const [x, z] of [[-334, -29.2], [-316, -24.8], [-304, -29.2], [-326, 26.3], [-310, 30.7]]) car(solid.at(x, z0 + z), colours[Math.floor(rand() * 6)], 0, 0, Math.PI / 2)
  // Terraces close behind the yard, then rows further back, so there is town as far as you can see to the west.
  const row = (kind: typeof terrace, x: number, z: number, length: number, turned: boolean) => { const p = { x, z: z0 + z }, ry = turned ? Math.PI / 2 : 0; kind(solid.put(p, ry), glass.put(p, ry), kit, length) }
  row(terrace, -339, 0, 46, true); row(terrace, -312, -15.8, 42, false)
  for (const z of [-12, -6, 0, 6, 12]) tree(kit, -346.6, z0 + z * 1.6, 1.5)
  row(shops, -372, -36, 50, true); row(terrace, -372, 28, 52, true); row(terrace, -386, -30, 58, true); row(shops, -386, 30, 48, true)
  row(terrace, -407, -34, 54, true); row(shops, -407, 28, 54, true); row(shops, -424, 0, 100, true); row(terrace, -442, 0, 110, true)
  row(shops, -314, 41, 44, false)
  for (let i = 0; i < 6; i++) for (const z of [-42, -55, 54]) cottage(kit, -346 + i * 10.4, z0 + z)
  // Garden walls and trees along the edge of town, and brick pillars at the gate.
  for (const s of [-1, 1]) {
    for (let z = 13; z < reach; z += 3) if (Math.abs(z - 28) > 5) hedge(kit, east - 0.4, z0 + s * z, 0.9, 3, 1.3)
    for (let x = east - 1.5; x > back; x -= 3) if (s < 0 || z0 + reach < 300) hedge(kit, x, z0 + s * reach, 3, 0.9, 1.3)
    for (const z of [20, 40, 58]) tree(kit, east - 2.6, z0 + s * z, 1.7)
    solid.at(east - 0.4, z0 + s * 7.2).box(0xa8654c, 1.3, 2.4, 1.3).box(0xd8c3a0, 1.6, 0.25, 1.6, { y: 2.4 }).blob(0xd8c3a0, 0.45, { y: 2.95 })
    solid.at(east - 0.4, z0 + s * 9.6).box(0xa8654c, 0.6, 1.5, 4).box(0xd8c3a0, 0.8, 0.14, 4.1, { y: 1.5 })
    lamp(kit, east - 3, z0 + s * 8, s < 0 ? 0 : Math.PI); lamp(kit, back + 2, z0 + s * 8.8, s < 0 ? 0 : Math.PI)
  }
  // The yard: concrete slabs, the bay, hatching at both ends.
  for (let x = back; x < east; x += 10) for (const z of [-6.4, 0, 6.4]) { const w = Math.min(10, east - x), d = 6.4; ground.at(x + w / 2, z0 + z).quad(shade(0x85827d, 0.95 + rand() * 0.08), w, d, 0, 0, 0.0385).quad(0x747170, 0.08, d, w / 2, 0, 0.0395).quad(0x747170, w, 0.08, 0, d / 2, 0.0395) }
  for (let i = 0; i < 9; i++) ground.at(back + 3 + rand() * (east - back - 6), z0 + (rand() - 0.5) * 16).quad(shade(0x85827d, 0.9 + rand() * 0.16), 1 + rand() * 4, 0.6 + rand() * 1.4, 0, 0, 0.0398)
  for (const o of [-1.25, 1.25]) for (let i = 0; i < 4; i++) ground.at(DEPOT_X, z0).quad(0x6b6866, 5 + rand() * 6, 0.36, -4 + i * 8 + rand() * 3, o, 0.0402) // tyre marks through the yard
  const b = ground.at(DEPOT_X, z0)
  for (const s of [-1, 1]) {
    b.quad(YELLOW, 11.4, 0.28, 0, s * 2.7, 0.055).quad(YELLOW, 0.28, 5.4, s * 5.6, 0, 0.055)
    for (let i = 0; i < 8; i++) b.quad(PAINT, 0.35, 1.5, s * 12.6 - 2, -3.6 + i, 0.055, s * 0.8)
  }
  words(kit, 'DEPOT', '#ffbe3d', 6.4, DEPOT_X, z0 + 3.85, 0)
  // Painted on the left-hand lane, turned to follow the road.
  const roadZ = (x: number) => { const i = road.findIndex(p => p.x > x), a = road[i - 1], b = road[i]; return a.z + (b.z - a.z) * (x - a.x) / (b.x - a.x) }
  const x = east + 14, turn = Math.atan2(roadZ(x + 4.8) - roadZ(x - 4.8), 9.6)
  words(kit, 'MIND THE TREES', '#d8d2c4', 9.6, x + 1.9 * Math.sin(turn), roadZ(x) - 1.9 * Math.cos(turn), -turn)
  // The warehouse stands back from the yard, so the boxes on its dock can be seen from above.
  const p = { x: DEPOT_X + 1, z: z0 + 14.4 }, w = solid.put(p), g = glass.put(p)
  w.box(0x8d8f98, 28.6, 3.9, 6.6, { z: 1.4 })
  for (let i = 0; i < 7; i++) { // saw-tooth roof with glass on the steep side
    const x = -12.2 + i * 4.07
    w.gable(i % 2 ? 0x767b88 : 0x6c7180, 0x8d8f98, 6.6, 1.5, 4.07, { x, y: 3.9, z: 1.4, ry: Math.PI / 2 })
    g.box(0x9fc2cf, 1.9, 0.06, 5.4, { x: x - 1.04, y: 4.67, z: 1.4, rz: 0.636 })
  }
  w.box(0x77757a, 13, DOCK, 2.9, { z: -3.4 })
  for (let i = 0; i < 8; i++) w.box(i % 2 ? INK : YELLOW, 13 / 8, 0.3, 0.12, { x: -13 / 2 + (i + 0.5) * 13 / 8, y: DOCK - 0.28, z: -4.88 })
  for (let i = 0; i < 5; i++) w.box(shade(0xb98a57, 0.85 + rand() * 0.3), 1.1, 0.7, 1.1, { x: -5 + i * 2.3, y: DOCK, z: -2.9, ry: rand() }).box(YELLOW, 0.2, 0.72, 1.12, { x: -5 + i * 2.3, y: DOCK, z: -2.9 })
  for (const x of [-9, 9]) kit.solid.at(p.x + x * 1.5, z0 + 8.6).box(0xb98a57, 1.2, 0.9, 1.2, { ry: x }).box(YELLOW, 0.22, 0.92, 1.22, { ry: x })
  for (const x of [-10.4, 10.4]) { w.box(0x5b6f86, 4.6, 0.12, 2.6, { x, y: 2.9, z: -3.1, rx: 0.12 }); for (const o of [-2.1, 2.1]) w.box(0x4d5f74, 0.14, 2.9, 0.14, { x: x + o, z: -4.2 }) } // canopies
}
