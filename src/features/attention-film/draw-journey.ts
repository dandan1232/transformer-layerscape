import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { drawTitles, label } from './draw-film'
import { percent, shotAt, shotSeconds } from './film'
import { journeyShots, type Journey } from './journey'

type Context = CanvasRenderingContext2D
type Point = [number, number]
const tau = Math.PI * 2
const gold = '#ffd27b'
const sea = '#72d7cc'
const ice = '#98cafa'
const paper = '#fff6dc'
const muted = '#aec5d7'
const font = 'Aptos, "Microsoft YaHei", "PingFang SC", sans-serif'
const colors = [gold, sea, ice, sea, gold]
const spacing = 34
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const curveX = (s: number) => 4.2 * Math.sin(s / 12)
const curveY = (s: number) => 1.45 * Math.sin(s / 9)

function text(ctx: Context, value: string, x: number, y: number, size: number, color = paper, width = 560) {
  label(ctx, value, x, y, `bold ${size}px ${font}`, color, 'center', width)
}

function stroke(ctx: Context, points: Point[], color: string, width = 1) {
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function dot(ctx: Context, [x, y]: Point, size: number, color: string) {
  ctx.beginPath()
  ctx.arc(x, y, size, 0, tau)
  ctx.fillStyle = color
  ctx.fill()
}

// The lens travels in world space. The same projected coordinates drive the
// browser preview and the exported frame, including on devices without WebGL.
function lens(distance: number) {
  const camera = new PerspectiveCamera(53, 1280 / 720, 0.1, 120)
  camera.position.set(curveX(distance), curveY(distance), -distance)
  const ahead = distance + 16
  camera.lookAt(curveX(ahead), curveY(ahead), -ahead)
  camera.rotateZ(0.042 * Math.sin(distance / 11))
  camera.updateMatrixWorld()
  const projection = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const point = new Vector3()
  return (x: number, y: number, s: number): Point => {
    point.set(curveX(s) + x, curveY(s) + y, -s).applyMatrix4(projection)
    return [640 + point.x * 640, 348 - point.y * 360]
  }
}

type Project = ReturnType<typeof lens>

function track(ctx: Context, project: Project, distance: number, color: string) {
  const floor = (x: number, s: number) => project(x, -3.8, s)
  for (let s = Math.ceil((distance + 5) / 2) * 2; s < distance + 55; s += 2) {
    stroke(ctx, [floor(-10, s), floor(10, s)], '#4980a043')
  }
  for (const lane of [-8, -6, -4, -2, -1.8, 0, 1.8, 2, 4, 6, 8]) {
    const rail = Array.from({ length: 52 }, (_, i) => floor(lane, distance + 4 + i))
    stroke(ctx, rail, Math.abs(lane) === 2 ? color : '#547d9d62', Math.abs(lane) === 2 ? 2 : 1)
  }
  for (let s = Math.floor(distance) + 5; s <= distance + 50; s++) {
    for (let i = 0; i < 8; i++) {
      const angle = (i * 37 + s * 13) * 0.76
      const r = 6 + (s * 31 + i * 5) % 16
      const point = project(Math.cos(angle) * r, Math.sin(angle) * r, s)
      dot(ctx, point, Math.min(2.7, 23 / (s - distance)), i % 3 ? '#95c9df87' : '#ffd68f9a')
    }
  }
}

function gate(ctx: Context, project: Project, s: number, tint: string, time: number) {
  const rim = (angle: number, r: number, offset = 0) =>
    project(Math.cos(angle) * r, Math.sin(angle) * r, s + offset)
  // Separate front and back rims give each passing arch a visible thickness.
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * tau
    const b = (i + 0.93) / 48 * tau
    const near = rim(a, 5.25)
    const far = rim(a, 5.25, 1.2)
    ctx.beginPath()
    for (const p of [near, rim(b, 5.25), rim(b, 5.25, 1.2), far]) ctx.lineTo(...p)
    ctx.fillStyle = i % 2 ? '#163445' : '#264659'
    ctx.fill()
    stroke(ctx, [far, rim(b, 5.25, 1.2)], '#75a3bb', 1.2)
    stroke(ctx, [near, rim(b, 5.25)], tint, 2.6)
    stroke(ctx, [rim(a, 5.48), rim(b, 5.48)], '#5b879c', 3)
    stroke(ctx, [rim(a, 5.72), rim(a, i % 4 === 0 ? 6.2 : 5.86)], i % 4 === 0 ? tint : '#76a3ba', 2)
  }
  for (let i = 0; i < 3; i++) {
    const angle = time * 0.23 + i * tau / 3
    const arc = Array.from({ length: 12 }, (_, j) => rim(angle + j * 0.036, 6.35))
    stroke(ctx, arc, tint, 4)
    dot(ctx, arc.at(-1)!, 5, paper)
  }
}

function embedding(ctx: Context, journey: Journey) {
  text(ctx, journey.input, 0, -170, 26, paper, 476)
  text(ctx, `TOKEN  ${journey.tokenId}    /    位置 ${journey.attention.query + 1}`, 0, -127, 21, gold)
  text(ctx, journey.token, 0, -66, 88, paper, 370)
  const { vector } = journey
  const max = Math.max(0.01, ...vector.map(Math.abs))
  stroke(ctx, [[-175, 49], [175, 49]], '#9ebcca95')
  vector.forEach((v, i) => {
    const x = (i - (vector.length - 1) / 2) * 42
    ctx.fillStyle = v >= 0 ? gold : ice
    ctx.fillRect(x - 14, 49, 28, -52 * v / max)
  })
  text(ctx, journey.hidden > vector.length ? `向量前 ${vector.length} 维` : `${journey.hidden} 维向量`, 0, 138, 23, muted)
}

function attention(ctx: Context, { attention: film, heads }: Journey, time: number) {
  const n = film.row.length
  const span = Math.min(914, (n - 1) * 148)
  film.row.forEach(({ column: i, value }) => {
    const x = (i / Math.max(1, n - 1) - 0.5) * span
    const y = -82 - Math.cos(x / 300) * 55
    const strongest = value === film.peak.value
    const tint = strongest ? gold : sea
    const at = (p: number): Point => [x * (1 - p * p), y + (78 - y) * p]
    if (value > 0) {
      stroke(ctx, Array.from({ length: 25 }, (_, j) => at(j / 24)), tint + 'ba', 1 + value * 10)
      dot(ctx, at((time * 0.64 + i * 0.3) % 1), 3 + value * 9, paper)
    }
    dot(ctx, [x, y], 4 + Math.sqrt(value) * 13, tint)
    text(ctx, film.tokens[i], x, y - 63, n > 8 ? 23 : 31, paper, span / Math.max(1, n - 1) * 0.86 || 190)
    text(ctx, percent(value), x, y - 32, n > 8 ? 20 : 24, tint)
  })
  dot(ctx, [0, 78], 57, '#0c2e39')
  stroke(ctx, Array.from({ length: 73 }, (_, i) => [56 * Math.cos(tau * i / 72), 78 + 56 * Math.sin(tau * i / 72)]), sea, 2)
  text(ctx, `H${film.head + 1}`, 0, 78, 40, sea)
  text(ctx, `${heads} 个头并行读取`, 0, 170, 25, paper)
}

function feedForward(ctx: Context, { hidden, expanded }: Journey, time: number) {
  const widths = [hidden, expanded, hidden]
  const steps = [-256, 0, 256]
  const count = (i: number) => Math.min(widths[i], i === 1 ? 32 : 8)
  const unit = (i: number, j: number): Point =>
    [steps[i], ((j + 0.5) / count(i) - 0.5) * (i === 1 ? 252 : 156) - 26]
  for (let side = 0; side < 2; side++) {
    for (let j = 0; j < count(side); j++) {
      for (let k = 0; k < count(side + 1); k++) {
        const a = unit(side, j)
        const b = unit(side + 1, k)
        stroke(ctx, [a, b], '#93bcec24')
        const progress = (time * 1.2 + (j % 4) / 2) % 2 - side
        if ((j + k) % 13 === 0 && progress >= 0 && progress < 1) {
          dot(ctx, [a[0] + (b[0] - a[0]) * progress, a[1] + (b[1] - a[1]) * progress], 3, paper)
        }
      }
    }
  }
  steps.forEach((x, i) => {
    text(ctx, `${widths[i]} 维`, x, i === 1 ? -186 : -140, 30, i === 1 ? sea : paper)
    for (let j = 0; j < count(i); j++) {
      dot(ctx, unit(i, j), i === 1 ? 2.9 : 7, i === 1 ? sea : ice)
    }
  })
  stroke(ctx, [[-256, 66], [-256, 134], [-230, 160], [230, 160], [256, 134], [256, 65]], gold, 3)
  dot(ctx, [((time * 0.6) % 1 - 0.5) * 454, 160], 6, paper)
  text(ctx, '＋', 256, 82, 30, gold)
  text(ctx, hidden > count(0) ? '残差连接  ·  节点示意' : '残差连接', 0, 190, 22, gold)
}

function tokenName(value: string) {
  const token = value.trim()
  if (token === '.') return '句号 .'
  if (token === ',') return '逗号 ,'
  return token || '空格'
}

function candidates(ctx: Context, journey: Journey) {
  text(ctx, `筛选后概率  ·  前 ${journey.candidates.length} 项`, 0, -146, 26, sea)
  journey.candidates.forEach((candidate, i) => {
    const y = (i - (journey.candidates.length - 1) / 2) * 76 + 2
    text(ctx, tokenName(candidate.token), -158, y, 31, paper, 151)
    ctx.fillStyle = '#265062'
    ctx.fillRect(-60, y - 9, 180, 18)
    ctx.fillStyle = sea
    ctx.fillRect(-60, y - 9, 180 * candidate.probability, 18)
    text(ctx, percent(candidate.probability), 191, y, 30, paper)
  })
  text(ctx, `共 ${journey.eligibleCount} 项参与抽取`, 0, 143, 23, muted)
}

function reveal(ctx: Context, journey: Journey) {
  const sampled = journey.sampled
  text(ctx, '下一个词块', 0, -134, 27, gold)
  text(ctx, tokenName(sampled.token), 0, -36, 88, paper, 380)
  text(ctx, `抽取概率  ${percent(sampled.probability)}`, 0, 70, 28, gold)
  text(ctx, journey.input + sampled.token, 0, 132, 26, paper, 410)
}

const scenes = [embedding, attention, feedForward, candidates, reveal]

export function drawJourney(ctx: Context, journey: Journey, seconds: number) {
  const shot = shotAt(seconds, journeyShots.length)
  const elapsed = seconds / shotSeconds
  // Slow down to read each station, accelerate between them, then stop at the result.
  const progress = Math.min(elapsed, journeyShots.length - 0.42)
  const distance = spacing * (progress + 0.122 * Math.sin(tau * progress))
  const project = lens(distance)
  const tint = colors[shot]
  ctx.fillStyle = '#07121e'
  ctx.fillRect(0, 0, 1280, 720)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 88, 1280, 532)
  ctx.clip()
  const sky = ctx.createRadialGradient(640, 356, 12, 640, 356, 750)
  sky.addColorStop(0, '#244960')
  sky.addColorStop(0.68, '#0a2234')
  sky.addColorStop(1, '#040e19')
  ctx.fillStyle = sky
  ctx.fillRect(0, 88, 1280, 532)
  track(ctx, project, distance, tint)
  for (let i = scenes.length - 1; i >= 0; i--) {
    const s = spacing * (i + 1)
    const depth = s - distance
    if (depth < 4 || depth > 86) continue
    ctx.save()
    ctx.globalAlpha = clamp((86 - depth) / 54) * clamp((depth - 4) / 3)
    gate(ctx, project, s, colors[i], seconds)
    ctx.restore()
  }
  const [x, y] = project(0, 0, (shot + 1) * spacing)
  const depth = (shot + 1) * spacing - distance
  ctx.save()
  ctx.globalAlpha = clamp((depth - 7) / 6) * (shot === 0 ? 1 : clamp((34 - depth) / 8))
  const scale = Math.min(1.08, 0.57 + 7.4 / Math.max(1, depth))
  ctx.translate(x, Math.max(88 + 225 * scale, Math.min(y, 620 - 220 * scale)))
  ctx.scale(scale, scale)
  const shade = ctx.createRadialGradient(0, 0, 120, 0, 0, 310)
  shade.addColorStop(0, '#061321')
  shade.addColorStop(1, '#06132100')
  ctx.fillStyle = shade
  ctx.fillRect(-315, -315, 630, 630)
  ctx.shadowColor = '#06121e'
  ctx.shadowBlur = 5
  scenes[shot](ctx, journey, seconds)
  ctx.restore()
  ctx.restore()
  const titles = ['词块与位置', '多头注意力', '前馈网络', '筛选候选', '抽取结果']
  drawTitles(ctx, `Token 穿越    /    ${titles[shot]}`,
    `${journey.attention.source}    /    T${journey.attention.query + 1}  ${journey.token}`, journey.captions, shot)
}
