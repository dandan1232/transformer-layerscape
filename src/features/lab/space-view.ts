import type { Vector } from './space-pca'

export interface Camera {
  yaw: number
  pitch: number
  zoom: number
}

export interface Point {
  x: number
  y: number
  scale: number
}

export const mint = '#80ded0'
export const gold = '#ffcd7c'
export const blue = '#9bccf5'
export const tau = Math.PI * 2

// Rotate around the world Y axis and then the camera X axis before projecting.
// A point nearer the viewer has a larger scale. All units are canvas pixels.
export function createProjector({ yaw, pitch, zoom }: Camera, cx: number, cy: number, focal: number) {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const u = Math.cos(pitch)
  const v = Math.sin(pitch)
  return ([x, y, z]: Vector): Point => {
    const depth = z * c - x * s
    const scale = zoom * focal / (focal - depth * u - y * v)
    return { x: cx + scale * (x * c + z * s), y: cy - scale * (y * u - depth * v), scale }
  }
}

export function label(
  ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number,
  color: string, bold = false, maxWidth = 1280,
) {
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  ctx.font = (bold ? '650 ' : '450 ') + size + 'px "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.fillText(value, x, y, maxWidth)
}

export function path(ctx: CanvasRenderingContext2D, points: { x: number, y: number }[]) {
  ctx.beginPath()
  points.forEach(({ x, y }, index) => {
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
}

export function disc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, tau)
}

export function halo(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
  glow.addColorStop(0, color)
  glow.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = glow
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
}

// Fixed stars are only decoration. Data positions are never jittered.
export function backdrop(ctx: CanvasRenderingContext2D, center: number) {
  ctx.fillStyle = '#07111d'
  ctx.fillRect(0, 0, 1280, 720)
  halo(ctx, center, 310, 660, '#1c426acc')
  halo(ctx, 90, 700, 520, '#0e555960')
  halo(ctx, 1210, 30, 460, '#45355766')
  for (let i = 0; i < 710; ++i) {
    const x = (i * 754.877666 % 1) * 1280
    const y = (i * 569.840296 % 1) * 720
    const r = i % 23 === 0 ? 2.2 : 1.5
    ctx.fillStyle = i % 23 === 0 ? '#d1ebff95' : '#c6eaff44'
    ctx.fillRect(x, y, r, r)
  }
}

export interface PickTarget {
  index: number
  x: number
  y: number
  w: number
  h: number
}

export function pickLabel(labels: PickTarget[], x: number, y: number) {
  return labels.find(target => Math.abs(target.x - x) <= target.w / 2 &&
    Math.abs(target.y - y) <= target.h / 2)?.index
}
