import { percent } from '../attention-film/film'
import { amber, begin, blue, box, dim, ink, mint, ramp, text, white, word, type Context } from './prediction-canvas'
import type { Prediction } from './prediction-data'

export function drawWriting(
  ctx: Context, progress: number, step: Prediction | undefined, round: number, prompt: string,
) {
  begin(ctx)
  if (!step) {
    text(ctx, prompt || '输入英文开头', 640, 304, 58, white, 'center', 1080)
    text(ctx, '点击「生成一个词块」开始预测', 640, 415, 32, mint, 'center')
    return
  }
  const { tokens, top, sampled, seed } = step
  const chosen = progress >= 0.4
  const appended = progress >= 0.72
  text(ctx, `第 ${round + 1} 轮   /   ${appended ? '新上下文' : '当前上下文'}`, 54, 55, 28, white)
  text(ctx, `${tokens.length + Number(appended)} 个词块     ·     种子 ${seed}`, 1226, 55, 25, blue, 'right')

  const width = Math.min(205, 1172 / (tokens.length + 1))
  const x0 = 640 - width * (tokens.length + 1) / 2
  const destX = x0 + width * (tokens.length + 0.5)
  tokens.forEach((token, i) => {
    const x = x0 + width * i
    const focus = progress < 0.2 && i === Math.floor(progress * 5 * tokens.length)
    box(ctx, x + 4, 103, width - 8, 82, focus ? mint : '#223e54')
    text(ctx, word(token), x + width / 2, 145, 35, focus ? ink : white, 'center', width - 22)
  })
  box(ctx, destX - width / 2 + 4, 103, width - 8, 82, appended ? amber : '#514432')
  if (!appended) text(ctx, '?', destX, 146, 42, amber, 'center')
  text(ctx, step.text + (appended ? sampled.token : ''), 640, 237, 38, appended ? amber : white, 'center')
  box(ctx, 54, 285, 1172, 2, '#456079')
  text(ctx, '完整词表概率  /  前五名', 54, 331, 25, blue)
  const peak = top[0].probability
  top.forEach((candidate, index) => {
    const y = 397 + index * 64
    const selected = chosen && candidate.tokenId === sampled.tokenId
    const color = selected ? amber : mint
    text(ctx, word(candidate.token), 54, y, 29, selected ? amber : white, 'left', 178)
    box(ctx, 248, y - 12, 294, 24, '#21394c')
    const w = 294 * candidate.probability / peak
    box(ctx, 248, y - 12, w * (0.65 + 0.35 * ramp(progress, 0.15, 0.3)), 24, color)
    text(ctx, percent(candidate.probability), 650, y, 26, color, 'right')
    ctx.beginPath()
    ctx.moveTo(674, y)
    ctx.bezierCurveTo(765, y, 770, 502, 886, 502)
    ctx.strokeStyle = selected ? amber : '#365268'
    ctx.lineWidth = selected ? 5 : 2
    ctx.stroke()
  })

  const cx = 1024
  const cy = 502
  const color = chosen ? amber : blue
  const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 195)
  glow.addColorStop(0, color + '46')
  glow.addColorStop(1, color + '00')
  ctx.fillStyle = glow
  ctx.fillRect(cx - 195, cy - 195, 390, 390)
  for (let i = 0; i < 3; i++) {
    const angle = Math.PI * (progress * 2 + i * 2 / 3)
    ctx.beginPath()
    ctx.arc(cx, cy, 136, angle, angle + 1.9)
    ctx.strokeStyle = color
    ctx.lineWidth = 3
    ctx.stroke()
  }
  text(ctx, chosen ? '抽中' : '等待抽取', cx, cy - 57, 24, color, 'center')
  text(ctx, chosen ? word(sampled.token) : '?', cx, cy + 1, 55, white, 'center', 228)
  text(ctx, chosen ? `ID ${sampled.tokenId}` : `种子 ${seed}`, cx, cy + 62, 23, dim, 'center')
  if (chosen && !top.some(candidate => candidate.tokenId === sampled.tokenId)) {
    text(ctx, '抽中项在前五名之外', cx, 678, 22, amber, 'center')
  }
  if (progress > 0.6) {
    const t = ramp(progress, 0.6, 0.72)
    const x = cx + (destX - cx) * t
    const y = cy + (144 - cy) * t
    box(ctx, x - width / 2 + 4, y - 41, width - 8, 82, amber)
    text(ctx, word(sampled.token), x, y + 1, 35, ink, 'center', width - 22)
  }
}
