import { ORES, type OreId, type PartId, type StoreId } from '../sim/content.ts'
import type { RelicId } from '../sim/relics.ts'
import { TUNE } from '../sim/script.ts'

/**
 * Every picture in the interface, as SVG text. Colours come from where a picture is used, through three CSS variables:
 * `--line` draws, `--fill` fills, `--glow` picks out what matters.
 */
const svg = (kind: string, w: number, h: number, inside: string) =>
  `<svg class="art ${kind}" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">${inside}</svg>`

const circle = (x: number, y: number, r: number, cls = '') => `<circle cx="${x}" cy="${y}" r="${r}" class="${cls}"/>`
const path = (d: string, cls = '') => `<path d="${d}" class="${cls}"/>`
const pearl = (x: number, y: number, r: number) => path(`M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`)

/** Ores are told apart by outline first and colour second. */
const ORE_SHAPES: Record<OreId, string> = {
  tinshell: path('M12 20 3 11Q4 4 12 4T21 11Z') + path('M12 19V5M12 19 7 6M12 19 17 6M12 19 4 10M12 19 20 10', 'cut'),
  verdigris: path('M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z') + path('M9 9h6v6H9Z', 'cut'),
  amberwrack: path('M8 3Q14 11 13 15A5 5 0 0 1 3 15Q3 11 8 3Z') + path('M17 9Q21 15 20.500 17.500A3.500 3.500 0 0 1 13.500 17.500Q14 14 17 9Z'),
  pearlstone: pearl(8, 9, 5.5) + pearl(17, 11, 4.5) + pearl(11, 17.5, 4.5) + path('M6 7.500A3 3 0 0 1 8 6', 'cut'),
  stormglass: path('M14 2 4 13h6L8 22 20 10h-7Z'),
  abyssite: path('M12 2 21 7v10l-9 5-9-5V7Z') + path('M12 7 16.500 9.500v5L12 17l-4.500-2.500v-5Z', 'cut'),
  heartsalt: path('M12 1 14.500 9.500 23 12 14.500 14.500 12 23 9.500 14.500 1 12 9.500 9.500Z') + circle(12, 12, 2, 'cut'),
}
export const oreColor = (id: OreId) => `#${ORES.find(o => o.id === id)!.color.toString(16).padStart(6, '0')}`
export const oreArt = (id: OreId) => `<svg class="art ore" viewBox="0 0 24 24" style="--fill:${oreColor(id)}" aria-hidden="true">${ORE_SHAPES[id]}</svg>`
/** The same outlines for a canvas, on a 24 by 24 grid. */
export const orePath = (id: OreId) => [...ORE_SHAPES[id].matchAll(/ d="([^"]+)" class=""/g)].map(m => m[1]).join('')

const STORE_SHAPES: Record<StoreId, string> = {
  flare: path('M10 11h5v10h-5Z') + path('M12.500 11C8 8 10 5 12.500 1.500 15 5 17 8 12.500 11Z', 'glow') + path('M10 15h5'),
  charge: path('M5 10h11v10H5Z') + path('M5 13h11M5 17h11') + path('M16 12q4 0 3-5', 'thin') + path('M17 5l2-3 2 3-2 2Z', 'glow'),
  prop: path('M2 6h20v4H2Z') + path('M6 10v11M18 10v11', 'thick') + path('M6 16 12 10l6 6', 'thin'),
  patch: path('M4 9 12 5l8 4v7l-8 4-8-4Z') + path('M8 9v0M16 9v0M8 16v0M16 16v0', 'dots') + path('M12 9v7M8.500 12.500h7', 'glow line'),
  flask: path('M9 2h6v4l3 3v12H6V9l3-3Z') + path('M7.500 14h9v5.500h-9Z', 'glow') + path('M9 4h6', 'thin'),
}
export const storeArt = (id: StoreId) => svg('store', 24, 24, STORE_SHAPES[id])

/** On a 48 by 48 grid, hanging from the middle of the top edge. */
const RELIC_SHAPES: Record<RelicId, string> = {
  anvil: path('M4 16h30q7 0 10-4-1 11-13 13l2 9 6 5v4H11v-4l6-5 2-9Q7 24 4 16Z') + path('M24 16V4M10 20h22', 'thin') + path('M14 39h20', 'thin'),
  chorus: path('M14 8q10-6 20 0 4 12-2 22-4 12-8 14-4-2-8-14-6-10-2-22Z') + path('M18 14q6 4 12 0M18 20q6 4 12 0M20 26q4 3 8 0', 'glow line') + path('M40 14q4 6 0 12M8 14q-4 6 0 12', 'thin'),
  fork: path('M13 4h5v17q0 5 6 5t6-5V4h5v18q0 8-8 9.500V45h-6V31.500Q13 30 13 22Z') + path('M41 6q4 6 0 13M7 6q-4 6 0 13', 'glow line thin'),
  stove: path('M9 18h30v22H9Z') + path('M12 40v5M36 40v5M20 18V5h8v13M18 5h12', 'thick') + path('M15 24h18v11H15Z', 'glow') + path('M21 24v11M27 24v11'),
  thread: path('M12 8h24v5H12ZM12 36h24v5H12Z') + path('M15 13h18v23H15Z') + path('M15 18l18 3M15 23l18 3M15 28l18 3', 'glow line') + path('M33 31q12 2 8 10-3 5-7 3', 'thin'),
  skin: path('M17 6q7 5 14 0l12 9-4 8-5-2 1 21q-11 5-22 0l1-21-5 2-4-8Z') + path('M18 25h0M24 22h0M30 25h0M20 33h0M28 33h0', 'dots') + path('M4 23l5 7 4-3M44 23l-5 7-4-3', 'thin'),
  lung: path('M22 14v14q-2 14-12 14-6 0-5-10Q7 18 16 14q6-2 6 0Z') + path('M26 14v14q2 14 12 14 6 0 5-10Q41 18 32 14q-6-2-6 0Z') + path('M24 3v16M12 26q4 2 7-3M36 26q-4 2-7-3', 'glow line'),
  turbine: circle(24, 25, 18) + path('M24 25Q18 14 24 9q7 4 0 16ZM24 25q11-6 16 0-4 7-16 0ZM24 25q6 11 0 16-7-4 0-16ZM24 25q-11 6-16 0 4-7 16 0Z', 'glow') + circle(24, 25, 3) + path('M24 7V2', 'thin'),
  latch: path('M8 10h12v30H8Z') + path('M20 18h16q6 0 6 7t-6 7h-6v-6h5v-2H20Z', 'glow') + path('M14 15h0M14 35h0', 'dots') + path('M14 10V3', 'thin'),
  knife: path('M20 24V7q2-5 4-5 5 9 4 22Z') + path('M20 24h9v4h-9Z', 'glow') + path('M21 28h7l1 15q-4 4-9 0Z') + path('M24.500 33h0M24.500 39h0', 'dots'),
  ballast: path('M12 16q12-7 24 0 9 11 5 21-17 9-34 0-4-10 5-21Z') + path('M24 13V4M19 4h10', 'thick') + path('M16 27h16M19 33h10', 'glow line'),
  rag: path('M19 8h10l3 12q5 8 7 22-7-4-9 1-4-5-7 0-4-5-7 0-3-4-8 0 2-14 8-23Z') + path('M17 20q7 4 14 0', 'glow line thick') + path('M20 27l-2 10M27 26l2 11', 'thin'),
}
export const relicArt = (id: RelicId) => svg('relic', 48, 48, RELIC_SHAPES[id])

/**
 * The marks on the back of the plates are written music, though nothing says so: the ring sits as high as its note,
 * the first five hang under an arch and the last five over one, and the strokes at the foot count the place in the row.
 */
const markShapes = (n: number) => {
  const y = 38 - TUNE[n]! * 2.6
  const strokes = (n % 5) + 1
  const arch = n < 5 ? 'M10 16Q24 2 38 16' : 'M10 46Q24 60 38 46'
  const foot = Array.from({ length: strokes }, (_, i) => `M${24 + (i - (strokes - 1) / 2) * 6} ${n < 5 ? 49 : 5}v7`).join('')
  return path(`M24 ${n < 5 ? 9 : 14}V${n < 5 ? 47 : 53}`) + path(arch) + circle(24, y, 5) + path(`M12 ${y}H19M29 ${y}h7`) + path(foot)
}
export const markArt = (n: number) => svg('mark', 48, 62, markShapes(n))
/** Everything a mark is made of, scratched at (x, y), for the back of a plate. */
export const markAt = (n: number, x: number, y: number, size: number) => `<g transform="translate(${x} ${y}) scale(${size})">${markShapes(n)}</g>`

/** The tidewrights' wheel, with the ten marks where its teeth are. */
export function wheelArt(lit: (n: number) => boolean) {
  const spokes = Array.from({ length: 10 }, (_, n) => {
    const a = n * 36
    return `<g transform="rotate(${a} 200 200)"><path d="M192 88h16l6 80h-28Z" class="iron"/><path d="M166 12h68l-7 72h-54Z" class="tooth${lit(n) ? ' lit' : ''}"/>
      <g transform="translate(179 25) scale(.88 .8)" class="${lit(n) ? 'lit' : 'blank'}">${lit(n) ? markShapes(n) : ''}</g></g>`
  }).join('')
  return svg('wheel', 400, 400, `${circle(200, 200, 176, 'iron')}${circle(200, 200, 168, 'groove')}${circle(200, 200, 116, 'groove')}${circle(200, 200, 108, 'hole')}${spokes}${circle(200, 200, 40, 'iron')}${circle(200, 200, 26, 'groove')}${circle(200, 200, 9, 'hole')}`)
}

/** The Trust's seal: a tap, politely shut. */
export const sealArt = (id: string) => svg('seal', 120, 120, `<defs><path id="${id}" d="M60 60m-43 0a43 43 0 1 1 86 0a43 43 0 1 1-86 0"/></defs>
  ${circle(60, 60, 57)}${circle(60, 60, 53)}${circle(60, 60, 33)}
  <text textLength="262"><textPath href="#${id}">TIDEWATER TRUST · SEABEDS LET ·</textPath></text>
  <path d="M42 55h24q9 0 9 9v7H64v-6H42Z" class="solid"/><path d="M52 55v-9M44 45h16" class="heavy"/><path d="M46 80h28M50 85h20M55 90h10"/>`)

/** Fine crossing waves, as on a banknote, to make a letterhead hard to forge and slightly hard to look at. */
export function guilloche(waves = 7) {
  const w = 600
  const strand = (k: number) => {
    const at = (x: number) => 14 + Math.sin(x / 26 + k * 0.9) * (5 + 5 * Math.sin(x / 61 + k * 0.45))
    return 'M' + Array.from({ length: 151 }, (_, i) => `${i * 4} ${at(i * 4).toFixed(1)}`).join('L')
  }
  return `<svg class="guilloche" viewBox="0 0 ${w} 28" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: waves }, (_, k) => path(strand(k))).join('')}</svg>`
}

/** Nobody's name in particular. `stroke-dashoffset` draws it. */
export const SIGNATURE = 'M14 52C24 20 40 8 42 18 44 30 22 64 26 66 32 68 46 40 52 40 58 40 48 60 55 60 63 60 68 38 74 40 80 42 70 60 78 60 88 60 98 10 106 10 114 12 92 62 100 62 110 62 112 42 120 42 128 42 116 62 126 61 136 60 138 46 146 46 154 46 148 60 156 60 172 60 190 36 214 44 236 52 170 74 120 74 80 74 40 80 30 84'

/** The six parts of the Bell at each level, on a 320 by 270 drawing sheet. */
const PART_ART: Record<PartId, readonly [string, string, string, string, string]> = {
  hull: [
    path('M100 176V126a60 60 0 0 1 120 0v50l10 12H90Z') + path('M96 176h128'),
    path('M100 176V126a60 60 0 0 1 120 0v50l10 12H90Z') + path('M96 176h128M100 126h36M184 126h36') + path('M100 182h0M116 182h0M132 182h0M148 182h0M164 182h0M180 182h0M196 182h0M212 182h0', 'dots'),
    path('M98 176V126a62 62 0 0 1 124 0v50l12 14H86Z') + path('M92 176h136M98 126h36M186 126h36M160 64v28') + path('M98 183h0M112 183h0M126 183h0M140 183h0M154 183h0M168 183h0M182 183h0M196 183h0M210 183h0M222 183h0M104 170h0M118 170h0M132 170h0M188 170h0M202 170h0M216 170h0M106 132h0M118 132h0M202 132h0M214 132h0', 'dots'),
    path('M96 174V126a64 64 0 0 1 128 0v48l14 18H82Z') + path('M96 126h34M190 126h34') + path('M151 63h18v30h-18ZM86 170h148v12H86Z', 'heavy') + path('M108 126v44M212 126v44') + path('M96 176h0M116 176h0M136 176h0M160 176h0M184 176h0M204 176h0M224 176h0M160 70h0M160 82h0', 'dots'),
    path('M94 174V126a66 66 0 0 1 132 0v48l16 18H78Z') + path('M94 126q11-14 22 0 7-9 14 0M190 126q7-9 14 0 11-14 22 0M94 148q11-14 22 0 9-12 18 0M186 148q9-12 18 0 11-14 22 0M94 170q11-14 22 0t22 0 22 0 22 0 22 0 22 0M132 78q9-14 18-4 10-14 20 0 9-10 18 4') + path('M160 60v14M78 192q10-9 20 0t20 0 21 0 21 0 21 0 21 0 20 0 20 0', 'heavy'),
  ],
  sight: [
    circle(160, 126, 25, 'heavy') + circle(160, 126, 17) + path('M150 120q4-7 11-7'),
    circle(160, 126, 25, 'heavy') + circle(160, 126, 17) + path('M150 120q4-7 11-7') + path('M152 66v-9h16v9M148 57h24l5-17h-34Z') + path('M136 34l-9-6M160 32V20M184 34l9-6', 'thin'),
    circle(160, 126, 25, 'heavy') + circle(160, 126, 17) + path('M150 120q4-7 11-7') + path('M152 66v-9h16v9M148 57h24l5-17h-34Z') + path('M196 76l10-14M194 52q-2 14 20 20M214 72l5-20') + path('M222 48q9 3 9 14', 'thin'),
    circle(160, 126, 25, 'heavy') + circle(160, 126, 17) + path('M150 120q4-7 11-7') + path('M146 66V54h28v12M142 54h36l8-24h-52Z') + path('M196 78l12-18M190 44q0 24 32 30M222 74l8-30') + path('M232 38q12 4 13 19M240 28q15 6 17 26', 'thin'),
    circle(160, 126, 25, 'heavy') + circle(160, 126, 17) + path('M150 120q4-7 11-7') + path('M152 64V30h16v34M138 30h44V12h-44ZM138 21h44') + path('M130 21h-14M190 21h14M160 6V0M132 8l-7-6M188 8l7-6', 'thin') + path('M196 78l12-18M190 44q0 24 32 30M222 74l8-30'),
  ],
  drill: [
    path('M228 140h12v22h-12Z') + path('M240 142l30 9-30 9Z'),
    path('M228 138h12v26h-12Z') + path('M240 139l44 12-44 12Z') + path('M250 142l-2 19M262 145l-2 13'),
    path('M228 136h13v30h-13Z') + path('M241 151h54', 'thin') + path('M241 137q9 14 0 28M241 137l14 4q8 10 0 20l-14 4M255 141l13 3q6 7 0 14l-13 3M268 144l13 3q3 4 0 8l-13 3M281 147l14 4-14 4'),
    path('M228 134h13v34h-13Z') + path('M241 135l30-1 28 17-28 17-30-1Z') + path('M241 151h58M241 135l18 16-18 16M271 134l-12 17 12 17'),
    path('M228 132h14v38h-14Z', 'heavy') + path('M242 128q14 0 22 9 14 6 22 14-8 8-22 14-8 9-22 9') + path('M242 134q12 17 0 34M254 131q14 20 0 40M267 138q9 13 0 26M286 151h16') + path('M296 143q6 8 0 16', 'thin'),
  ],
  tank: [
    path('M62 112q0-8 8-8t8 8v40H62Z') + path('M66 104v-6h8v6M78 120h20M78 142h20'),
    path('M62 112q0-8 8-8t8 8v40H62ZM42 112q0-8 8-8t8 8v40H42Z') + path('M66 104v-6h8v6M46 104v-6h8v6M78 120h20M78 142h20M58 130h4'),
    path('M34 102q0-10 10-10h26q10 0 10 10v42q0 10-10 10H44q-10 0-10-10Z') + path('M34 110h46M34 136h46M52 92v-8h10v8M80 122h16'),
    path('M42 88q0-8 8-8h26q8 0 8 8v24q0 8-8 8H50q-8 0-8-8ZM34 130q0-8 8-8h36q8 0 8 8v24q0 8-8 8H42q-8 0-8-8Z') + path('M52 80v40M72 80v40M46 122v40M72 122v40M84 100h16M86 142h10'),
    path('M22 88q0-16 16-16h32q16 0 16 16v64q0 14-16 14H38q-16 0-16-14Z') + path('M22 96h64M22 142h64M22 119h64M44 72v-10h20v10M86 119h12') + circle(54, 107, 7) + path('M54 107l4-4', 'heavy'),
  ],
  hold: [
    path('M52 196h30l-5 28H57Z') + path('M54 196q13-20 26 0M82 200h12'),
    path('M46 194h38l-5 32H51Z') + path('M46 202h37M48 210h34M50 218h31M56 194v32M65 194v32M74 194v32M48 194q17-20 34 0M84 200h10'),
    path('M40 184h46v44H40Z') + path('M40 192h46M63 192v36M58 208h0M68 208h0M50 184v-6h26v6M86 204h8') + path('M46 198h0M80 198h0M46 222h0M80 222h0', 'dots'),
    path('M34 180h52v50H34Z', 'heavy') + path('M40 186h40v38H40Z') + circle(60, 205, 10) + path('M60 195v20M50 205h20M86 204h8') + path('M36 230v5M84 230v5', 'heavy'),
    path('M16 198h74l-8 34H28Z', 'heavy') + path('M30 198v-14h44v14M42 184v-20h12v20M42 170h12M20 210h66M40 191h0M50 191h0M60 191h0') + path('M48 160q-8-8 0-14t2-12', 'thin') + path('M34 220h0M46 220h0M58 220h0M70 220h0', 'dots'),
  ],
  jets: [
    path('M154 192h12v10h-12ZM152 202h16l3 12h-22Z') + path('M156 220v8M164 220v8', 'thin'),
    path('M152 192h16v8h-16ZM150 200h20l6 18h-32Z') + path('M147 210h26') + path('M154 224v10M166 224v10', 'thin'),
    path('M140 192h14v8h-14ZM138 200h18l4 18h-26ZM166 192h14v8h-14ZM164 200h18l4 18h-26Z') + path('M147 224v12M173 224v12', 'thin'),
    path('M138 192h17v7h-17ZM136 199h21l6 21h-33ZM165 192h17v7h-17ZM163 199h21l6 21h-33Z') + path('M134 206h25M132 213h29M161 206h25M159 213h29') + path('M141 226v13M152 226v13M168 226v13M179 226v13', 'thin'),
    path('M147 190h26v9h-26ZM144 199h32l8 23h-48ZM122 194h14v8h-14ZM120 202h17l3 16h-23ZM184 194h14v8h-14ZM183 202h17l3 16h-23Z') + path('M141 207h38M138 215h44') + path('M148 228v16M160 228v20M172 228v16M127 224v11M193 224v11', 'thin'),
  ],
}
const TREADS = path('M92 214q0-14 14-14h12q14 0 14 14t-14 14h-12q-14 0-14-14ZM188 214q0-14 14-14h12q14 0 14 14t-14 14h-12q-14 0-14-14Z') + circle(106, 214, 7) + circle(118, 214, 7) + circle(202, 214, 7) + circle(214, 214, 7) + path('M112 200v-10M208 200v-10')

/** The Bell as the workshop drew it. `next` names the part whose following level is pencilled in. */
export function bellArt(levels: Record<PartId, number>, next?: PartId) {
  const order = ['jets', 'hold', 'tank', 'hull', 'sight', 'drill'] as const
  const pencil = next && PART_ART[next][levels[next] + 1]
  const shown = order.map(id => `<g class="part ${id}${pencil && id === next ? ' old' : ''}">${PART_ART[id][levels[id]] ?? ''}</g>`).join('')
  return svg('bell', 330, 290, `<g transform="translate(-34.600 -12) scale(1.240)"><g class="part">${TREADS}</g>${shown}${pencil ? `<g class="pencil">${pencil}</g>` : ''}</g>`)
}

/** A printer's hand, for the margin beside whatever the cursor is on. */
export const HAND = svg('hand', 34, 20, path('M1 5h6v12H1Z', 'solid') + path('M7 6q5-4 10-3h13q3 0 3 2.500T30 8H19M19 8q4 0 4 2t-3 2q3 .500 2 2.500t-4 1.500q1 2-2 2.500H12q-3 0-5-2'))

/** The rose on the chart. Quill's advice, in the four winds. */
export const roseArt = svg('rose', 80, 96, circle(40, 48, 22, 'thin') + circle(40, 48, 25.5, 'thin') + path('M40 20 45 43 68 48 45 53 40 76 35 53 12 48 35 43Z') + path('M40 20V48L35 43ZM68 48H40L45 43ZM40 76V48L45 53ZM12 48H40L35 53Z', 'solid') + '<text x="40" y="13">dear</text><text x="40" y="91">cheap</text>')
