import { percent, shotAt, type AttentionFilm } from './film'

type Context = CanvasRenderingContext2D
type Point = [number, number]
const gold = '#ffcc72'
const paper = '#f5f1df'
const muted = '#aac1cf'
const body = 'Aptos, "Microsoft YaHei", "PingFang SC", sans-serif'
const mono = 'Consolas, monospace'
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const pad = (v: number) => String(v).padStart(2, '0')

function ease(t: number, from: number, to: number) {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)))
  return x * x * (3 - 2 * x)
}

function line(ctx: Context, a: Point, b: Point, color: string, width = 1) {
  ctx.beginPath()
  ctx.moveTo(...a)
  ctx.lineTo(...b)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

export function label(ctx: Context, text: string, x: number, y: number, font: string,
  color: string, align: CanvasTextAlign = 'left', width = 1200) {
  ctx.fillStyle = color
  ctx.font = font
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y, width)
}

function orbit(ctx: Context, x: number, y: number, r: number, angle: number, color: string) {
  for (let i = 0; i < 3; i++) {
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * 0.43, angle + i * Math.PI / 3, 0, Math.PI * 2)
    ctx.strokeStyle = color
    ctx.lineWidth = 1.6
    ctx.stroke()
  }
  ctx.fillStyle = gold
  ctx.beginPath()
  ctx.arc(x, y, r * 0.18, 0, Math.PI * 2)
  ctx.fill()
}

function face(ctx: Context, points: Point[], fill: string | CanvasGradient, edge: string) {
  ctx.beginPath()
  for (const p of points) ctx.lineTo(...p)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = edge
  ctx.lineWidth = 1.3
  ctx.stroke()
}

const materials = {
  focus: ['#ffe5a5', '#e8a441', '#a46124', '#593214', '#ffe7b0'],
  active: ['#a6ded8', '#4ca99f', '#2b7276', '#123f4b', '#b2f5e8'],
  context: ['#6f97ae', '#33546e', '#223e59', '#142838', '#93bdd15c'],
  mask: ['#192838', '#142232', '#0e1d2d', '#0a1421', '#52647a'],
}

// Orthographic camera over the key (x), weight (y) and query (z) axes.
// Drawing the projected faces directly keeps labels and geometry in one video track.
function camera(yaw: number, pitch: number) {
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return (x: number, y: number, z: number): Point => [
    x * cos - z * sin,
    (x * sin + z * cos) * Math.sin(pitch) - y * Math.cos(pitch),
  ]
}

function column(ctx: Context, project: ReturnType<typeof camera>, center: Point,
  radius: number, height: number, material: keyof typeof materials) {
  const [light, main, side, shade, edge] = materials[material]
  const vertex = (x: number, y: number, z: number): Point => {
    const [dx, dy] = project(x * radius, y, z * radius)
    return [center[0] + dx, center[1] + dy]
  }
  const a = vertex(-1, height, -1)
  const b = vertex(1, height, -1)
  const c = vertex(1, height, 1)
  const d = vertex(-1, height, 1)
  const base = vertex(1, 0, 1)
  const front = ctx.createLinearGradient(...d, ...base)
  front.addColorStop(0, main)
  front.addColorStop(1, shade)
  face(ctx, [d, c, base, vertex(-1, 0, 1)], front, edge)
  face(ctx, [c, b, vertex(1, 0, -1), base], side, edge)
  const top = ctx.createLinearGradient(...a, ...c)
  top.addColorStop(0, light)
  top.addColorStop(1, main)
  face(ctx, [a, b, c, d], top, edge)
  if (material === 'mask') {
    const mark = (x: number, z: number) => vertex(x * 0.37, height, z * 0.37)
    line(ctx, mark(-1, 1), mark(1, -1), '#92a3b5', 2)
    line(ctx, mark(1, 1), mark(-1, -1), '#92a3b5', 2)
  }
}

function drawFlow(ctx: Context, start: Point, amount: number, t: number, color: string) {
  const [x, y] = start
  const path = (p: number): Point => [
    mix(x, 640, p * p * (3 - 2 * p)), mix(y, 188, p),
  ]
  ctx.beginPath()
  for (let i = 0; i <= 48; i++) ctx.lineTo(...path(i / 48))
  ctx.strokeStyle = color
  ctx.lineWidth = 1.5 + 6 * amount
  ctx.stroke()
  const progress = (t - 15) / 1.55
  for (let i = 0; i < 3; i++) {
    const p = progress - i * 0.9
    if (p <= 0 || p >= 1) continue
    ctx.beginPath()
    ctx.arc(...path(p), 4 + 7 * amount, 0, Math.PI * 2)
    ctx.fillStyle = paper
    ctx.fill()
  }
}

function drawMatrix(ctx: Context, film: AttentionFilm, t: number) {
  const { tokens, query, peak } = film
  const n = tokens.length
  const middle = (n - 1) / 2
  const mask = ease(t, 4, 7)
  const pull = ease(t, 8.8, 11.5)
  const flow = ease(t, 14.3, 16)
  const yaw = mix(0.67 - 0.32 * ease(t, 0, 9), 0.12, pull)
  const pitch = mix(0.54 + mask * 0.19, 0.36, pull)
  const project = camera(yaw, pitch)
  const size = Math.min(146, 464 / n)
  const step = Math.min(216, 1090 / n)
  const position = (col: number, row: number): Point => {
    const [x, y] = project((col - middle) * size, 0, (row - middle) * size)
    return [830 + x, 360 + y]
  }

  ctx.save()
  ctx.globalAlpha = 1 - ease(t, 8.8, 10.3)
  const maskedShot = shotAt(t) === 1
  label(ctx, maskedShot ? '02   /   因果掩码' : '01   /   查询位置', 68, 211, `bold 25px ${body}`, gold)
  label(ctx, tokens[query], 64, 302, 'italic bold 108px Georgia, serif', paper, 'left', 345)
  line(ctx, [68, 373], [360, 373], '#405367', 2)
  label(ctx, maskedShot ? `可见 ${query + 1} 个   /   遮住 ${film.masked} 个` : `第 ${query + 1} 个词块，共 ${n} 个`,
    68, 418, `600 27px ${body}`, paper)
  label(ctx, maskedShot ? '×  表示不能读取的位置' : '每一行对应一个查询位置', 68, 468, `24px ${body}`, muted)
  const sentenceFont = `600 24px ${body}`
  ctx.font = sentenceFont
  const widths = tokens.map((token) => ctx.measureText(token).width)
  if (widths.reduce((total, w) => total + w + 8, 0) < 364) {
    let x = 68
    tokens.forEach((token, i) => {
      label(ctx, token, x, 530, sentenceFont, i === query ? gold : i > query && maskedShot ? muted : paper)
      if (i === query) line(ctx, [x, 550], [x + widths[i], 550], gold, 2)
      if (i > query && maskedShot) line(ctx, [x, 530], [x + widths[i], 530], muted, 2)
      x += widths[i] + 8
    })
  }
  for (let i = 0; i <= n; i++) {
    line(ctx, position(i - 0.5, -0.76), position(i - 0.5, n - 0.24), '#7398af40')
    line(ctx, position(-0.76, i - 0.5), position(n - 0.24, i - 0.5), '#7398af40')
  }
  tokens.forEach((token, i) => {
    const [x, y] = position(-0.9, i)
    const [u, v] = position(i, n + 0.04)
    const font = `bold ${n > 8 ? 16 : 23}px ${body}`
    const axis = n > 8 || token.length > 7 ? `T${i + 1}` : token
    label(ctx, axis, x - 34, y, font, i === query ? gold : muted, 'right', 84)
    label(ctx, axis, u, v, font, muted, 'center', size * 0.78)
  })
  ctx.restore()

  // The camera stays in the positive x/z quadrant, so row-major order paints back to front.
  for (const cell of film.cells) {
    const { row, column: col, value, masked } = cell
    const selected = row === query
    if (!selected && pull === 1) continue
    const from = position(col, row)
    const center: Point = selected
      ? [mix(from[0], 640 + step * (col - middle), pull), mix(from[1], 508, pull)]
      : from
    const raised = 8 + value * size * 0.62
    const height = masked ? 5 : selected
      ? mix(raised + 14, 8 + value / peak.value * mix(250, 95, flow), pull)
      : raised * (1 - mask * 0.75)
    const isPeak = value === peak.value
    ctx.globalAlpha = selected ? 1 : (1 - mask * 0.48) * (1 - ease(t, 8.8, 9.8))
    const radius = mix(size * 0.425, step * 0.308, pull)
    const material = masked ? 'mask' : !selected ? 'context' : isPeak || pull < 0.4 ? 'focus' : 'active'
    column(ctx, project, center, radius, height, material)
    if (!selected || pull === 0) continue
    const x = center[0]
    const y = center[1] - height * Math.cos(pitch) - radius * 0.42 - 25
    ctx.globalAlpha = ease(t, 10.4, 11.5)
    label(ctx, tokens[col], x, 573, `600 ${n > 8 ? 22 : 30}px ${body}`,
      col === query ? gold : paper, 'center', step * 0.88)
    label(ctx, masked ? '遮住' : percent(value), x, y, `bold ${n > 8 ? 22 : 32}px ${body}`,
      masked ? muted : isPeak ? gold : paper, 'center', step * 0.89)
    if (flow > 0 && !masked && value > 0) {
      ctx.globalAlpha = flow
      drawFlow(ctx, [x, y - 29], value, t, isPeak ? '#f6bf65' : '#70b7b3')
    }
  }
  ctx.globalAlpha = ease(t, 10.5, 11.5) * (1 - flow)
  label(ctx, `「${tokens[query]}」把注意力分给了谁？`, 640, 144, `bold 42px ${body}`, paper, 'center', 1080)
  if (flow > 0) {
    ctx.globalAlpha = flow
    label(ctx, `「${tokens[query]}」 ·  ${film.dimensions} 维输出`, 640, 112, `bold 32px ${body}`, paper, 'center', 1080)
    ctx.fillStyle = '#0c202e'
    ctx.beginPath()
    ctx.arc(640, 188, 46, 0, Math.PI * 2)
    ctx.fill()
    orbit(ctx, 640, 188, 37 + 6 * ease(t, 16, 17), flow + (t - 16) * 0.42, gold)
  }
  ctx.globalAlpha = 1
}

export function drawFilm(ctx: Context, film: AttentionFilm, seconds: number) {
  const shot = shotAt(seconds)
  const bg = ctx.createRadialGradient(799, 330, 10, 799, 330, 880)
  bg.addColorStop(0, '#193346')
  bg.addColorStop(1, '#070f1b')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 1280, 720)
  ctx.fillStyle = '#8bb7d22b'
  for (let x = 48; x < 1260; x += 40) {
    for (let y = 103; y < 608; y += 40) ctx.fillRect(x, y, 2, 2)
  }
  drawMatrix(ctx, film, seconds)
  drawTitles(ctx, '注意力', `${film.source}    /    HEAD ${pad(film.head + 1)}`, film.captions, shot)
}

export function drawTitles(ctx: Context, title: string, source: string, captions: readonly string[], shot: number) {
  orbit(ctx, 68, 49, 21, 0, muted)
  label(ctx, `LayerScape   /   ${title}`, 106, 49, `600 25px ${body}`, paper)
  label(ctx, source, 1226, 49, `bold 22px ${body}`, muted, 'right', 680)
  line(ctx, [52, 620], [1228, 620], '#3d5366', 1.5)
  line(ctx, [52, 620], [52 + 1176 * (shot + 1) / captions.length, 620], gold, 3)
  label(ctx, pad(shot + 1), 54, 667, `bold 31px ${mono}`, gold)
  label(ctx, captions[shot], 120, 667, `600 30px ${body}`, paper, 'left', 1108)
}
