import { describe, expect, it } from 'vitest'
import { verticalSliceTrace as trace } from '../../content/traces/vertical-slice-trace'
import { createFilm, filmSeconds, percent, shotAt, shots } from './film'

describe('注意力短片分镜', () => {
  it('同一个 deep 在两个头中读取不同位置，后面两个词始终不可见', () => {
    const first = createFilm(trace, 3, 0)
    const second = createFilm(trace, 3, 1)
    expect(first.peak).toMatchObject({ column: 3, value: 0.38 })
    expect(second.peak).toMatchObject({ column: 2, value: 0.55 })
    expect(second.captions[2]).toContain('「is」占 55%')
    expect(second.row.filter((cell) => cell.masked).map((cell) => cell.column)).toEqual([4, 5])
    expect(second.dimensions).toBe(4)
  })

  it('首词只看自己，末词可以看完整句子', () => {
    const first = createFilm(trace, 0, 0)
    expect(first.captions[1]).toContain('只能看见自己')
    expect(first.peak.value).toBe(1)
    const last = createFilm(trace, trace.input.tokens.length - 1, 0)
    expect(last.masked).toBe(0)
    expect(last.captions[1]).toContain('最后一个位置')
  })

  it('使用当前模型的层、头维度和空白词块，对很小的非零值保留提示', () => {
    const film = createFilm({
      ...trace,
      source: 'onnx',
      input: { ...trace.input, tokens: [' '] },
      model: { ...trace.model, hiddenSize: 768, heads: 12 },
      entities: { 'head:0': { ...trace.entities['head:0'], layerIndex: 5 } },
    }, 0, 0)
    expect(film.source).toContain('第 6 层')
    expect(film.dimensions).toBe(64)
    expect(film.tokens).toEqual(['空格'])
    expect(percent(0.00001)).toBe('<0.1%')
    expect(percent(0)).toBe('0%')
  })

  it('拖到片尾仍停在最后一个镜头', () => {
    expect([0, 4.9, 5, 10, 15, filmSeconds].map((time) => shotAt(time))).toEqual([0, 0, 1, 2, 3, shots.length - 1])
  })
})
