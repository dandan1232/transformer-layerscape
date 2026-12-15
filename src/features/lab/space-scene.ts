import { nearest, projectCosines } from './space-pca'
import {
  backdrop, blue, createProjector, disc, gold, halo, label, mint, path, pickLabel, tau,
  type Camera, type PickTarget, type Point,
} from './space-view'

export function starMap(words: string[], cosines: number[][]) {
  const { points, variance } = projectCosines(cosines)
  const radius = Math.max(1e-8, ...points.map(p => Math.hypot(...p)))
  const scale = 335 / radius
  return {
    words, variance,
    stars: points.map(([x, y, z]) => [x * scale, y * scale, z * scale] as const),
    neighbors: cosines.map((_, i) => nearest(cosines, i)),
  }
}

type StarMap = ReturnType<typeof starMap>

function placeLabel(nodes: Point[], labels: PickTarget[], index: number, w: number) {
  const point = nodes[index]
  const h = 31
  const side = point.x > 465 ? 1 : -1
  for (const distance of [0, 32, 64, 96]) {
    for (const direction of [side, -side]) {
      for (const sign of [1, -1]) {
        const x = point.x + (w / 2 + 19 + distance / 4) * direction
        const y = point.y + sign * distance
        if (x - w / 2 < 10 || x + w / 2 > 905 || y < 65 || y > 660) continue
        if (nodes.some(p => Math.abs(p.x - x) < w / 2 + 13 && Math.abs(p.y - y) < h / 2 + 12)) continue
        if (labels.some(l => Math.abs(l.x - x) < (l.w + w) / 2 + 4 && Math.abs(l.y - y) < h)) continue
        return { x, y, w, h, index }
      }
    }
  }
}

function drawOrbitGrid(ctx: CanvasRenderingContext2D, project: ReturnType<typeof createProjector>) {
  for (const axis of [0, 1, 2]) {
    const ring: Point[] = []
    for (let i = 0; i <= 120; i++) {
      const angle = tau * i / 120
      const a = Math.sin(angle) * 315
      const b = Math.cos(angle) * 315
      ring.push(project(axis === 0 ? [a, 0, b] : axis === 1 ? [0, a, b] : [b, a, 0]))
    }
    path(ctx, ring)
    ctx.strokeStyle = axis === 0 ? mint + '70' : blue + '50'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = blue + '95'
    for (let i = 0; i < 120; i += 5) {
      disc(ctx, ring[i].x, ring[i].y, i % 30 ? 1.6 : 3)
      ctx.fill()
    }
  }
}

function sphere(ctx: CanvasRenderingContext2D, point: Point, color: string, size: number) {
  const { x, y, scale } = point
  const r = size * Math.sqrt(scale)
  halo(ctx, x, y, r * 4, color + '78')
  const body = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, 0, x, y, r)
  body.addColorStop(0, '#ffffff')
  body.addColorStop(0.5, color)
  body.addColorStop(1, color + '60')
  disc(ctx, x, y, r)
  ctx.fillStyle = body
  ctx.fill()
}

export function drawSpace(
  ctx: CanvasRenderingContext2D, map: StarMap, camera: Camera, selected: number,
  layer: string, progress: number, reducedMotion: boolean,
) {
  backdrop(ctx, 456)
  const labels: PickTarget[] = []
  const view = { ...camera, yaw: camera.yaw + (reducedMotion ? 0 : tau * (progress - 0.25)) }
  const focus = createProjector(view, 0, 0, 1300)(map.stars[selected])
  const pan = Math.min(1, Math.max(0, (view.zoom - 1) * 2.3))
  const project = createProjector(view, 455 - focus.x * pan, 360 - focus.y * pan, 1300)
  const nodes = map.stars.map(project)
  const neighbors = map.neighbors[selected]
  const color = (i: number) => i === selected ? gold : neighbors.some(n => n.index === i) ? mint : blue

  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, 910, 720)
  ctx.clip()
  drawOrbitGrid(ctx, project)
  map.neighbors.forEach((edges, i) => {
    for (const { index } of edges.slice(0, 2)) {
      path(ctx, [nodes[i], nodes[index]])
      ctx.strokeStyle = blue + '48'
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
  })
  const focusPoint = nodes[selected]
  halo(ctx, focusPoint.x, focusPoint.y, 125, gold + '38')
  neighbors.forEach(({ index }, rank) => {
    const p = nodes[index]
    path(ctx, [focusPoint, p])
    ctx.strokeStyle = gold
    ctx.lineWidth = rank === 0 ? 3.2 : 1.7
    ctx.stroke()
  })
  const ranked = nodes.map((_, i) => i).sort((a, b) => {
    const rank = (i: number) => (i === selected ? 8 : color(i) === mint ? 4 : 0) + nodes[i].scale
    return rank(b) - rank(a)
  })
  for (const i of ranked.toReversed()) {
    sphere(ctx, nodes[i], color(i), i === selected ? 12 : color(i) === mint ? 9 : 6)
  }
  disc(ctx, focusPoint.x, focusPoint.y, 19)
  ctx.strokeStyle = gold
  ctx.lineWidth = 2
  ctx.stroke()

  for (const i of ranked) {
    const p = nodes[i]
    if (p.x < 4 || p.x > 903 || p.y < 10 || p.y > 706) continue
    const word = map.words[i]
    const important = color(i) !== blue
    const size = i === selected ? 27 : important ? 24 : 22
    ctx.font = '650 ' + size + 'px "Segoe UI", "Microsoft YaHei", sans-serif'
    const box = placeLabel(nodes, labels, i, Math.min(170, ctx.measureText(word).width + 14))
    if (!box) continue
    labels.push(box)
    const left = box.x - box.w / 2
    if (box.y !== p.y) {
      path(ctx, [p, { x: box.x > p.x ? left : left + box.w, y: box.y }])
      ctx.strokeStyle = color(i) + '99'
      ctx.lineWidth = 1.2
      ctx.stroke()
    }
    ctx.shadowColor = '#081524'
    ctx.shadowBlur = 7
    label(ctx, word, left + 7, box.y, size, important ? color(i) : '#e0f2ff', true, box.w - 14)
    ctx.shadowBlur = 0
  }
  ctx.restore()

  label(ctx, 'DistilGPT-2   /   ' + layer, 36, 36, 22, mint, true)
  label(ctx, map.words.length + ' 个词块   ·   PCA 三维投影', 36, 687, 21, '#bed7e9')
  ctx.fillStyle = blue + '45'
  ctx.fillRect(925, 74, 1, 572)
  label(ctx, '选中词块', 962, 96, 23, '#d1e3f3')
  label(ctx, map.words[selected], 960, 160, 62, gold, true, 274)
  label(ctx, '近邻   /   768 维余弦', 962, 247, 22, '#d1e3f3')
  if (!neighbors.length) label(ctx, '还需一个词块', 962, 324, 25, mint)
  neighbors.forEach(({ index, value }, rank) => {
    const y = 310 + rank * 78
    label(ctx, map.words[index], 962, y, 28, mint, true, 153)
    label(ctx, value.toFixed(3), 1144, y, 26, '#f4f9ff', true, 98)
    ctx.fillStyle = blue + '38'
    ctx.fillRect(962, y + 26, 274, 4)
    ctx.fillStyle = mint
    ctx.fillRect(962, y + 26, 274 * Math.abs(value), 4)
    labels.push({ index, x: 1100, y, w: 290, h: 70 })
  })
  label(ctx, '三维图保留的方差', 962, 565, 22, '#c8daeb')
  label(ctx, map.variance ? (map.variance * 100).toFixed(1) + '%' : '无差异', 962, 619, 43, blue, true)
  return (x: number, y: number) => {
    const hit = pickLabel(labels, x, y)
    if (hit !== undefined) return hit
    let distance = 39
    let result: number | undefined
    nodes.forEach((node, i) => {
      const d = Math.hypot(node.x - x, node.y - y)
      if (d < distance && x < 910) { distance = d; result = i }
    })
    return result
  }
}
