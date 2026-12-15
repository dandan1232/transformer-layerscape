import type { ModelTrace } from '../../domain/trace/trace'
import { getAttentionCells } from '../trace-2d/trace-2d-utils'

export const shotSeconds = 5
export const shots = ['选词块', '遮住未来', '分配权重', '汇总信息'] as const
export const filmSeconds = shots.length * shotSeconds

export function shotAt(seconds: number, count: number = shots.length) {
  return Math.min(count - 1, Math.floor(seconds / shotSeconds))
}

export function percent(value: number) {
  return value > 0 && value < 0.0005 ? '<0.1%' : `${Number((value * 100).toFixed(1))}%`
}

export function createFilm(trace: ModelTrace, query: number, head: number) {
  const tokens = trace.input.tokens.map((token) => token.trim() || '空格')
  const cells = getAttentionCells(trace, head)
  const row = cells.filter((cell) => cell.row === query)
  const visible = row.filter((cell) => !cell.masked)
  const peak = visible.reduce((best, cell) => cell.value > best.value ? cell : best)
  const masked = tokens.length - visible.length
  const dimensions = trace.model.hiddenSize / trace.model.heads
  const layer = trace.entities[`head:${head}`]?.layerIndex ?? 0
  const shortName = (index: number) => tokens[index].length > 12 ? `T${index + 1}` : tokens[index]
  const captions = [
    `看「${shortName(query)}」所在的第 ${query + 1} 行。它能从哪些位置读取信息？`,
    masked
      ? `${query === 0 ? '它只能看见自己' : '它能看见自己和前面的词块'}。后面 ${masked} 个位置被遮住，权重为 0。`
      : '这是最后一个位置，可以看见整句，包括它自己。',
    `柱子越高，权重越大。「${shortName(peak.column)}」占 ${percent(peak.value)}，这一行合计 100%。`,
    `把各位置的内容（V）按权重相加，得到这个注意力头的 ${dimensions} 维输出。`,
  ]
  return {
    tokens, cells, query, head, row, peak, masked, dimensions, captions,
    source: trace.source === 'preset' ? '教学示例' : `${trace.model.displayName} · 第 ${layer + 1} 层`,
  }
}

export type AttentionFilm = ReturnType<typeof createFilm>
