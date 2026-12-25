/** Pell's handwriting: capitals made of straight strokes, because that is what a drill bit on hull scrap can do. */

/** Strokes on a grid 4 wide and 6 high, `|` between strokes. A leading number and colon gives another width. */
const GLYPHS: Record<string, string> = {
  A: '0,6 2,0 4,6|1,4 3,4', B: '0,0 0,6 3,6 4,5 4,4 3,3 0,3|0,0 3,0 3.6,1 3.6,2 3,3', C: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5', D: '0,0 0,6 2.5,6 4,4.500 4,1.5 2.5,0 0,0',
  E: '3.6,0 0,0 0,6 3.6,6|0,3 3,3', F: '3.6,0 0,0 0,6|0,3 3,3', G: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3.2 2.4,3.2', H: '0,0 0,6|4,0 4,6|0,3 4,3', I: '1:0.5,0 0.5,6',
  J: '3:3,0 3,5 2,6 1,6 0,5', K: '0,0 0,6|4,0 0,3.5|1.4,2.500 4,6', L: '3.4:0,0 0,6 3.4,6', M: '4.6:0,6 0,0 2.3,3.4 4.6,0 4.6,6', N: '0,6 0,0 4,6 4,0', O: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0',
  P: '0,6 0,0 3,0 4,1 4,2.4 3,3.4 0,3.4', Q: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0|2.6,4.4 4.4,6.6', R: '0,6 0,0 3,0 4,1 4,2.4 3,3.2 0,3.2|2,3.2 4,6', S: '4,1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,5',
  T: '0,0 4,0|2,0 2,6', U: '0,0 0,5 1,6 3,6 4,5 4,0', V: '0,0 2,6 4,0', W: '5:0,0 1.2,6 2.5,2 3.8,6 5,0', X: '0,0 4,6|4,0 0,6', Y: '0,0 2,3 4,0|2,3 2,6', Z: '0,0 4,0 0,6 4,6',
  0: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0|1,4.6 3,1.4', 1: '2:0,1.2 1.4,0 1.4,6', 2: '0,1 1,0 3,0 4,1 4,2 0,6 4,6', 3: '0,0 4,0 2,2.5 3.4,2.600 4,3.6 4,5 3,6 1,6 0,5', 4: '3,6 3,0 0,4 4,4', 5: '4,0 0.4,0 0,2.6 3,2.6 4,3.6 4,5 3,6 0,6',
  6: '3.6,0 1.4,0.8 0,3 0,5 1,6 3,6 4,5 4,3.8 3,2.900 0.4,2.9', 7: '0,0 4,0 1.4,6', 8: '1,0 3,0 3.8,1 3.8,2 3,2.9 1,2.9 0.2,2 0.2,1 1,0|1,2.9 0,4 0,5 1,6 3,6 4,5 4,4 3,2.9', 9: '4,3 1,3 0,2.2 0,1 1,0 3,0 4,1 4,3 2.6,6',
  '.': '0.8:0.3,5.7 0.5,6', ',': '1:0.7,5.4 0.2,6.900', '?': '0,1 1,0 3,0 4,1 4,2 2,3.4 2,4.4|2,5.7 2.1,6', '’': '1:0.7,-0.2 0.3,1.300', '“': '2:0.3,0 0.1,1.4|1.6,0 1.4,1.4', '”': '2:0.6,0 0.3,1.4|1.9,0 1.6,1.4', ':': '1:0.4,2 0.5,2.3|0.4,5.7 0.5,6', ' ': '2.6:',
}
const GAP = 1.5
const LINE = 10.4

const glyph = (c: string) => {
  const [first, rest] = (GLYPHS[c] ?? GLYPHS[' ']!).split(':') as [string, string | undefined]
  return { width: rest === undefined ? 4 : Number(first), strokes: (rest ?? first).split('|').filter(Boolean) }
}
const widthOf = (word: string) => [...word].reduce((w, c) => w + glyph(c).width + GAP, 0)

/**
 * Sets a text in Pell's hand, broken into lines `width` letter units wide. Returns one SVG path per line and how high it all is.
 * The wobble comes from the place in the text, so a plate always looks the same.
 */
export function scratch(text: string, width: number, x0: number, y0: number, size: number) {
  const lines: string[][] = [[]]
  let room = width
  for (const word of text.toUpperCase().split(' ')) {
    const w = widthOf(word)
    if (w > room && lines.at(-1)!.length) {
      lines.push([])
      room = width
    }
    lines.at(-1)!.push(word)
    room -= w + widthOf(' ')
  }
  let n = 0
  const wobble = (amount: number) => (Math.abs(Math.sin(++n * 127.1) * 43758.5) % 1 - 0.5) * amount
  const paths = lines.map((words, row) => {
    let x = 0
    let d = ''
    for (const c of words.join(' ')) {
      const { width: w, strokes } = glyph(c)
      const drop = wobble(0.5)
      for (const stroke of strokes) {
        const points = stroke.split(' ').map(p => p.split(',').map(Number) as [number, number])
        d += 'M' + points.map(([px, py]) => `${(x0 + (x + px + wobble(0.28)) * size).toFixed(1)} ${(y0 + (row * LINE + py + drop + wobble(0.28)) * size).toFixed(1)}`).join('L')
      }
      x += w + GAP
    }
    return d
  })
  return { paths, height: lines.length * LINE * size }
}
