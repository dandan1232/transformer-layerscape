import { percent } from '../attention-film/film'
import { amber, begin, blue, box, dim, ink, mint, ramp, text, white, word, type Context } from './prediction-canvas'
import type { Comparison } from './prediction-data'

export function drawComparison(
  ctx: Context, progress: number, pair: readonly Comparison[], layer: number, head: number,
  gaps: readonly number[],
) {
  begin(ctx)
  const n = Math.max(...pair.map((item) => item.tokens.length))
  const step = 550 / n
  const phase = Math.min(4, Math.floor(progress * 5))
  text(ctx, `末位注意力    /    第 ${layer + 1} 层    ·    头 ${head + 1}`, 52, 55, 28, white)
  text(ctx, '按位置对齐     /     琥珀色标出不同词块', 1228, 55, 23, amber, 'right')
  box(ctx, 52, 95, 1176, 2, '#456079')
  box(ctx, 636, 124, 2, 553, '#314a62')
  box(ctx, 52, 414, 1176, 2, '#456079')

  pair.forEach((sample, side) => {
    const color = side ? mint : blue
    const left = side ? 676 : 52
    const row = sample.weights[layer][head]
    const peak = Math.max(...row, ...pair[1 - side].weights[layer][head])
    box(ctx, left, 121, 48, 48, color)
    text(ctx, side ? 'B' : 'A', left + 24, 147, 30, ink, 'center')
    text(ctx, sample.text, left + 68, 147, 36, white, 'left', 480)
    for (let i = 0; i < n; i++) {
      const x = left + (i + 0.5) * step
      const changed = sample.tokens[i] !== pair[1 - side].tokens[i]
      const fill = changed ? amber : color
      const width = Math.min(90, step * 0.65)
      const weight = row[i] ?? 0
      const h = 103 * weight / peak * (0.52 + 0.48 * ramp(progress, 0.08, 0.24))
      const gradient = ctx.createLinearGradient(x, 315 - h, x, 315)
      gradient.addColorStop(0, fill)
      gradient.addColorStop(1, fill + '30')
      box(ctx, x - width / 2, 315 - h, width, h, gradient)
      if (row[i] !== undefined) text(ctx, percent(weight), x, 295 - h, 23, fill, 'center', step - 5)
      const active = phase === 1 && i === Math.floor((progress * 5 - 1) * n)
      box(ctx, x - step / 2 + 3, 329, step - 6, 54, active ? fill : fill + '21')
      text(ctx, row[i] === undefined ? '—' : word(sample.tokens[i]), x, 357, 27, active ? ink : fill, 'center', step - 12)
    }
  })

  text(ctx, '逐层差异', 52, 460, 28, phase === 2 ? amber : white)
  text(ctx, `当前层   ${percent(gaps[layer])}`, 602, 460, 24, amber, 'right')
  const gapStep = 550 / gaps.length
  const maxGap = Math.max(...gaps, 0.01)
  gaps.forEach((gap, i) => {
    const x = 52 + (i + 0.5) * gapStep
    const h = 96 * gap / maxGap
    const active = phase === 2 && Math.floor((progress * 5 - 2) * gaps.length) === i
    const fill = i === layer ? amber : active ? white : blue
    box(ctx, x - 23, 623 - h, 46, Math.max(2, h), fill, 4)
    text(ctx, percent(gap), x, 601 - h, 22, fill, 'center', gapStep - 4)
    text(ctx, `L${i + 1}`, x, 660, 24, fill, 'center')
  })

  text(ctx, '同一候选的词表概率', 676, 460, 27, phase === 3 ? amber : white)
  text(ctx, '同种子抽中', 1228, 460, 24, phase === 4 ? amber : dim, 'right')
  const [a, b] = pair
  const candidates = [a.top[0], b.top.find(item => item.tokenId !== a.top[0].tokenId)]
  pair.forEach((sample, side) => {
    const y = 528 + side * 100
    const fill = side ? mint : blue
    text(ctx, side ? 'B' : 'A', 676, y + 10, 28, fill)
    candidates.forEach((candidate, i) => {
      if (!candidate) return
      const x = 800 + 164 * i
      text(ctx, word(candidate.token), x, y - 10, 32, white, 'center', 148)
      text(ctx, percent(sample.probabilities[candidate.tokenId]), x, y + 28, 24, fill, 'center')
    })
    text(ctx, '→', 1055, y + 8, 30, dim)
    box(ctx, 1102, y - 22, 126, 65, phase === 4 ? amber : '#35434b')
    text(ctx, word(sample.sampled.token), 1165, y + 12, 29, phase === 4 ? ink : amber, 'center', 112)
  })
}
