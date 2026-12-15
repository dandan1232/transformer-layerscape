import { describe, expect, it } from 'vitest'
import { cacheStats, cacheStep } from './cache'

describe('KV 缓存教学估算', () => {
  it('首轮都要计算完整输入，键和值各占一份内存', () => {
    expect(cacheStats(8, 0, 16)).toEqual({
      positions: 8, full: 8, cached: 8, saved: 0, bytes: 2 * 6 * 768 * 8 * 2,
    })
  })

  it('每轮只为新增位置计算键和值，精度只改变内存', () => {
    const result = cacheStats(3, 2, 32)
    expect(result.full).toBe(3 + 4 + 5)
    expect(result.cached).toBe(5)
    expect(result.saved).toBeCloseTo(7 / 12)
    expect(result.bytes).toBe(2 * cacheStats(3, 2, 16).bytes)
  })

  it('时间轴两端分别为首轮和最后一轮', () => {
    expect([0, 0.25, 0.5, 0.75, 1].map(p => cacheStep(p, 3))).toEqual([0, 1, 2, 3, 3])
  })
})
