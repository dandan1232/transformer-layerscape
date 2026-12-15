import {
  backdrop, blue, createProjector, disc, gold, halo, label, mint, path, pickLabel, tau,
  type Camera, type PickTarget, type Point,
} from './space-view'

export const parts = [
  { name: '输入向量', shape: '每个词块  ·  768 维', note: '第 1 层把词嵌入和位置向量相加。后续层接收上一层传来的结果。' },
  { name: '多头注意力', shape: '12 个头  ×  64 维', note: '先归一化，再由 12 个头分别读取当前和前面的词块。各头的结果拼接后，再投影回 768 维。' },
  { name: '第一次残差相加', shape: '两路相加  →  768 维', note: '把注意力的结果逐项加到输入向量上。左侧弧线表示绕过注意力、直接送到这里的原输入。' },
  { name: '前馈网络', shape: '768  →  3072  →  768', note: '每个位置独立计算。先归一化，再扩展到 3072 维，经过 GELU 激活后压回 768 维。' },
  { name: '第二次残差相加', shape: '每个词块  ·  768 维', note: '把前馈结果和第一次相加后的向量相加。输出传给下一层。第 6 层之后，模型再做归一化和词表投影。' },
]

export function activePart(progress: number, pinned: number | null) {
  return pinned ?? Math.min(parts.length - 1, Math.floor(progress * parts.length))
}

export function layerOutput(layer: number) {
  return layer < 6 ? '传入第 ' + (layer + 1) + ' 层' : '投影到 50,257 个词块'
}

type Project = ReturnType<typeof createProjector>

function inside(points: Point[], x: number, y: number) {
  return points.every((a, i) => {
    const b = points[(i + 1) % points.length]
    return (b.x - a.x) * (y - a.y) >= (b.y - a.y) * (x - a.x)
  })
}

function drawPlate(ctx: CanvasRenderingContext2D, project: Project, y: number, i: number, active: boolean) {
  const color = active ? gold : i === 1 || i === 3 ? mint : blue
  const point = (x: number, z: number, h = 0) => project([x, y + h, z])
  const corners = (height: number) => [
    point(-218, -102, height), point(218, -102, height),
    point(218, 102, height), point(-218, 102, height),
  ]
  const top = corners(0)
  const bottom = corners(-16)
  const polygon = (points: Point[], fill: string, edge: string) => {
    path(ctx, points)
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
    ctx.lineWidth = active ? 2.1 : 1.3
    ctx.strokeStyle = edge
    ctx.stroke()
  }
  const center = point(0, 0)
  if (active) halo(ctx, center.x, center.y, 239, color + '30')
  polygon(bottom, '#07101b99', color + '88')
  top.forEach((a, j) => {
    const k = (j + 1) % 4
    if (a.x > top[k].x) polygon([a, top[k], bottom[k], bottom[j]], color + '48', color + 'bb')
  })
  polygon(top, active ? '#614525df' : i % 2 ? '#0e474ddd' : '#17385be8', color)
  for (const z of [-91, 91]) {
    path(ctx, [point(-205, z), point(205, z)])
    ctx.strokeStyle = color + '99'
    ctx.lineWidth = 1
    ctx.stroke()
  }

  function pads(count: number, z: number, size: number, depth: number) {
    for (let j = 0; j < count; j++) {
      const x = ((j + 0.5) / count - 0.5) * 382
      const h = i === 1 ? 14 : 3
      const pad = (height: number) => [
        point(x - size, z - depth, height), point(x + size, z - depth, height),
        point(x + size, z + depth, height), point(x - size, z + depth, height),
      ]
      const cap = pad(h)
      const base = pad(0)
      polygon([cap[2], cap[3], base[3], base[2]], color + '95', color + '99')
      polygon(cap, color + (i === 1 ? '8a' : '66'), color + 'cc')
      if (i === 1) {
        const p = point(x, z, h)
        disc(ctx, p.x, p.y, 4 * p.scale)
        ctx.fillStyle = '#fff7e4'
        ctx.fill()
      }
    }
  }
  if (i === 1) {
    pads(6, -44, 25, 32)
    pads(6, 44, 25, 32)
  } else if (i === 2 || i === 4) {
    for (const direction of [-1, 1]) {
      path(ctx, [point(182 * direction, 0), point(35 * direction, 0)])
      ctx.lineWidth = 4
      ctx.strokeStyle = color
      ctx.stroke()
    }
    disc(ctx, center.x, center.y, 19 * center.scale)
    ctx.fillStyle = '#0b1d30'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = color
    ctx.stroke()
    ctx.textAlign = 'center'
    label(ctx, '+', center.x, center.y - 2, 36 * center.scale, color, true)
    ctx.textAlign = 'left'
  } else if (i === 3) {
    pads(6, -61, 20, 11)
    pads(24, 0, 4, 16)
    pads(6, 61, 20, 11)
  } else {
    pads(12, 0, 10, 62)
  }
  return { top, bottom, center }
}

export function drawAnatomy(
  ctx: CanvasRenderingContext2D, camera: Camera, layer: number, pinned: number | null,
  spread: number, progress: number, reducedMotion: boolean,
) {
  const selected = activePart(progress, pinned)
  const turn = reducedMotion ? 0 : Math.sin((progress - 0.25) * tau) * 0.37
  const project = createProjector({ ...camera, yaw: camera.yaw + turn }, 485, 360, 1900)
  const intro = reducedMotion ? 1 : 0.5 - 0.5 * Math.cos(Math.min(1, progress / 0.18) * Math.PI)
  const gap = 32 + 88 * spread * (0.2 + 0.8 * intro)
  const labels: PickTarget[] = []
  backdrop(ctx, 475)
  label(ctx, 'DistilGPT-2', 35, 41, 26, mint, true)
  label(ctx, '第 ' + layer + ' 层', 35, 92, 32, gold, true)
  label(ctx, '层级', 48, 183, 21, blue)
  for (let k = 1; k <= 6; ++k) {
    const y = 190 + k * 51
    const color = layer === k ? gold : blue
    ctx.fillStyle = color + (layer === k ? '40' : '14')
    ctx.fillRect(38, y - 20, 73, 40)
    ctx.fillStyle = color
    ctx.fillRect(38, y - 20, 3, 40)
    label(ctx, '0' + k, 59, y, 22, color, true)
    labels.push({ index: parts.length + k - 1, x: 74, y, w: 95, h: 49 })
  }

  const levels = parts.map((_, i) => (2 - i) * gap)
  ctx.save()
  ctx.beginPath()
  ctx.rect(122, 0, 772, 720)
  ctx.clip()
  const anchors = levels.map(y => project([0, y, 0]))
  const side = Math.min(...levels.flatMap(y => [-1, 1].flatMap(dx =>
    [-1, 1].map(dz => project([218 * dx, y, 102 * dz]).x)))) - 35
  for (const start of [0, 2]) {
    ctx.beginPath()
    ctx.moveTo(anchors[start].x, anchors[start].y)
    ctx.bezierCurveTo(side - 120, anchors[start].y, side - 120, anchors[start + 2].y,
      anchors[start + 2].x, anchors[start + 2].y)
    ctx.lineWidth = 3
    ctx.setLineDash([8, 7])
    ctx.strokeStyle = selected === start + 2 ? gold : mint + 'c0'
    ctx.stroke()
    ctx.setLineDash([])
  }
  for (const x of [-155, 155]) {
    path(ctx, levels.map(y => project([x, y, 0])))
    ctx.lineWidth = 3
    ctx.strokeStyle = mint + '85'
    ctx.stroke()
  }
  const plates = levels.map((_, i) => levels.length - i - 1)
    .map(i => drawPlate(ctx, project, levels[i], i, i === selected)).reverse()
  const t = Math.min(4, progress * 5)
  if (!reducedMotion && pinned === null && t < 4) {
    const p = project([155, (2 - t) * gap, 0])
    halo(ctx, p.x, p.y, 30, gold + 'a0')
    disc(ctx, p.x, p.y, 6)
    ctx.fillStyle = '#fff3c6'
    ctx.fill()
  }

  ctx.restore()
  plates.forEach(({ top }, i) => {
    const y = 114 + 120 * i
    const color = i === selected ? gold : i % 2 ? mint : blue
    const anchor = top.reduce((a, b) => a.x > b.x ? a : b)
    const elbow = Math.max(anchor.x + 12, 788)
    path(ctx, [anchor, { x: elbow, y: anchor.y }, { x: 863, y }, { x: 895, y }])
    ctx.strokeStyle = i === selected ? gold : color + '8c'
    ctx.lineWidth = i === selected ? 2.8 : 1.5
    ctx.stroke()
    disc(ctx, anchor.x, anchor.y, 4)
    ctx.fillStyle = color
    ctx.fill()
    label(ctx, '0' + (i + 1), 910, y, 24, color, true)
    label(ctx, parts[i].name, 960, y, 31, color, true)
    label(ctx, i === 4 ? layerOutput(layer) : parts[i].shape, 960, y + 39, 23, '#c9ddee')
    labels.push({ index: i, x: 1070, y: y + 15, w: 350, h: 94 })
  })
  label(ctx, '标注为真实维度，图形为示意', 888, 688, 20, '#bdcfe0')
  return (x: number, y: number) => {
    const hit = pickLabel(labels, x, y)
    if (hit !== undefined) return hit
    return plates.findIndex(({ top, bottom }) => inside(top, x, y) || inside(bottom, x, y))
  }
}
