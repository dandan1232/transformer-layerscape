export type Context = CanvasRenderingContext2D
export const amber = '#ffcd7c'
export const mint = '#80ded0'
export const blue = '#9bccf5'
export const white = '#f2f6fa'
export const dim = '#a6bace'
export const ink = '#091321'

export function begin(ctx: Context) {
  const gradient = ctx.createRadialGradient(730, 180, 0, 640, 360, 800)
  gradient.addColorStop(0, '#152f43')
  gradient.addColorStop(1, '#070f1c')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 1280, 720)
  ctx.fillStyle = '#a1c8ee17'
  for (let x = 16; x < 1280; x += 32) {
    for (let y = 16; y < 720; y += 32) ctx.fillRect(x, y, 2, 2)
  }
}

export function text(
  ctx: Context, label: string, x: number, y: number, size: number, color: string,
  align: CanvasTextAlign = 'left', width = 1160,
) {
  ctx.font = `600 ${size}px Aptos, "Microsoft YaHei", sans-serif`
  ctx.textBaseline = 'middle'
  ctx.textAlign = align
  ctx.fillStyle = color
  ctx.fillText(label, x, y, width)
}

export function box(
  ctx: Context, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, radius = 7,
) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
  ctx.fillStyle = fill
  ctx.fill()
}

export function ramp(progress: number, start: number, end: number) {
  const t = Math.max(0, Math.min(1, (progress - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

export function word(token: string) {
  return token.trim() || (token.includes('\n') ? '换行' : '空格')
}
