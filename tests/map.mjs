// Draws every level as an SVG, for moving things about: node tests/map.mjs [folder]
import { writeFileSync } from 'node:fs'
import { modules } from './harness.mjs'
const { server, result: [T] } = await modules(['world/Terrain'])
const out = process.argv[2] ?? '.', { x: X, z: Z } = T.WORLD
const line = (pts, colour, width, more = '') => `<polyline points="${pts.map(p => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(' ')}" fill="none" stroke="${colour}" stroke-width="${width}" ${more}/>`
const text = (x, z, s, colour = '#000', size = 9) => `<text x="${x}" y="${z}" font-size="${size}" font-family="sans-serif" fill="${colour}" text-anchor="middle">${s}</text>`
for (const def of T.LEVELS) {
  const t0 = performance.now(), l = T.buildLevel(def), ms = performance.now() - t0, total = T.length(l.road)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-X} ${-Z} ${X * 2} ${Z * 2}" width="1480" height="1000"><rect x="${-X}" y="${-Z}" width="100%" height="100%" fill="#b9c98a"/>
    ${l.fields.map(f => `<g transform="translate(${f.x} ${f.z}) rotate(${-f.yaw * 180 / Math.PI})"><rect x="${-f.wide / 2}" y="${-f.deep / 2}" width="${f.wide}" height="${f.deep}" fill="#e3c45a"/>${text(0, 3, f.crop, '#7a5a10')}</g>`).join('')}
    ${l.trees.map(t => `<circle cx="${t.x.toFixed(1)}" cy="${t.z.toFixed(1)}" r="2" fill="#4f7a3a"/>`).join('')}
    ${l.sites.map(s => `<circle cx="${s.x}" cy="${s.z}" r="${Math.max(4, s.size)}" fill="${s.kind === 'lake' || s.kind === 'pond' ? '#5aa9c9' : '#8a7f70'}"/>${text(s.x, s.z + 3, s.kind)}`).join('')}
    ${l.river.length ? line(l.river, '#5aa9c9', 11) : ''}${l.rail.length ? line(l.rail, '#444', 2, 'stroke-dasharray="3 2"') : ''}
    ${l.tracks.map(t => line(t.pts, t.role === 'road' ? '#444' : t.role === 'loop' ? '#fff' : t.role === 'cut' ? '#a33' : '#a63', t.width)).reverse().join('')}
    ${l.walls.map(w => `<line x1="${w.x0}" y1="${w.z0}" x2="${w.x1}" y2="${w.z1}" stroke="#0006" stroke-width="${w.r * 2}" stroke-linecap="round"/>`).join('')}
    ${l.stops.map((s, i) => text(s.at.x, s.at.z, `${i + 1} ${s.place}`, '#00c', 12)).join('')}
    ${Array.from({ length: 19 }, (_, i) => { const p = T.along(l.road, (i + 1) / 20 * total); return text(p.x, p.z + 3, ((i + 1) * 5) + '', '#ff0', 9) }).join('')}
    ${Array.from({ length: 13 }, (_, i) => text(-300 + i * 50, -Z + 9, -300 + i * 50, '#000', 8) + (i < 9 ? text(-X + 12, -200 + i * 50, -200 + i * 50, '#000', 8) : '')).join('')}</svg>`
  writeFileSync(`${out}/${def.id}.svg`, svg)
  console.log(def.id.padEnd(10), `${total.toFixed(0)} m of road, ${l.trees.length} trees, built in ${ms.toFixed(0)} ms`)
}
await server.close()
