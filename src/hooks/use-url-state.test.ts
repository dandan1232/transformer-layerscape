import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { verticalSliceTrace } from '../content/traces/vertical-slice-trace'
import { decodeSamplingShare, encodeSamplingShare } from '../features/share/sampling-share'
import { createExplorerStore } from '../store/explorer-store'
import { createLabShareUrl, createShareUrl, readInitialUrlState, useUrlStateSync } from './use-url-state'

const settings = {
  baseline: { temperature: 0.5, topK: 5, topP: 0.9, seed: 0 },
  current: { temperature: 1.5, topK: 5, topP: 0.9, seed: 0 },
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('URL 状态同步', () => {
  it('实验分享只带路径和当前主题，不复制输入、输出、设置或锚点', () => {
    const url = createLabShareUrl('https://example.org/lesson/?prompt=PRIVATE&response=TEXT&sampling=secret&lab=space#user', 'cache')
    expect(url).toBe('https://example.org/lesson/?lab=cache')
    window.history.replaceState(null, '', '/?lab=cache')
    expect(readInitialUrlState()).toEqual({ lab: 'cache' })
  })

  it.each(['unknown', '__proto__', 'constructor', 'cache&lab=space'])('跳过非法或重复实验名 %s', (value) => {
    window.history.replaceState(null, '', '/?lab=' + value)
    expect(readInitialUrlState()).toEqual({})
  })

  it('没有分享参数时不生成默认步骤', () => {
    window.history.replaceState(null, '', '/?from=lesson#attention')
    expect(readInitialUrlState()).toEqual({})
  })

  it.each(['', ' ', '-1', '1.5', '1e2', '+2', 'Infinity', 'NaN', '9007199254740992'])(
    '忽略非法步骤 %j',
    (step) => {
      window.history.replaceState(null, '', `/?step=${encodeURIComponent(step)}&mode=other`)
      expect(readInitialUrlState()).toEqual({})
    },
  )

  it.each(['guided', 'explore'])('读取有效步骤和 %s 模式', (mode) => {
    window.history.replaceState(null, '', `/?step=0&mode=${mode}`)
    expect(readInitialUrlState()).toEqual({ step: 0, mode })
  })

  it('等待轨迹就绪后才写回 URL，保留额外参数、锚点和历史状态', () => {
    const store = createExplorerStore()
    const initialUrl = '/?step=7&mode=explore&from=lesson#attention'
    window.history.replaceState({ visit: 1 }, '', initialUrl)
    renderHook(() => useUrlStateSync(store))
    expect(window.location.search + window.location.hash).toBe(initialUrl.slice(1))

    act(() => { store.getState().beginTraceLoad() })
    expect(window.location.search + window.location.hash).toBe(initialUrl.slice(1))

    act(() => {
      store.getState().setTrace(verticalSliceTrace)
      store.getState().setMode('explore')
      store.getState().goToStep(7)
    })
    expect(window.location.search + window.location.hash).toBe(initialUrl.slice(1))

    act(() => { store.getState().goToStep(8) })
    expect(new URLSearchParams(window.location.search).get('step')).toBe('8')
    expect(new URLSearchParams(window.location.search).get('from')).toBe('lesson')
    expect(window.location.hash).toBe('#attention')
    expect(window.history.state).toEqual({ visit: 1 })
  })

  it('引导学习链接显式保存 guided 模式', () => {
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    renderHook(() => useUrlStateSync(store))
    expect(readInitialUrlState()).toEqual({ step: 0, mode: 'guided' })
  })

  it('复制时用实际步骤和当前基准生成预置采样链接，保留其他查询参数和锚点', () => {
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    store.getState().goToStep(13)
    store.getState().setSamplingSettings(settings)
    const url = new URL(createShareUrl(`${window.location.origin}/?step=1&mode=explore&from=lesson#main-content`, store.getState()))

    expect(url.searchParams.get('step')).toBe('13')
    expect(url.searchParams.get('mode')).toBe('guided')
    expect(url.searchParams.get('from')).toBe('lesson')
    expect(url.hash).toBe('#main-content')
    expect(decodeSamplingShare(url.searchParams.get('sampling')!, verticalSliceTrace)).toEqual(settings)
  })

  it.each([
    'v2~preset:blue-sky-v1~0.5,5,0.9,0~1.5,5,0.9,0',
    'v1~preset:other~0.5,5,0.9,0~1.5,5,0.9,0',
    'v1~preset:blue-sky-v1~0.5,17,0.9,0~1.5,5,0.9,0',
    'v1~preset:blue-sky-v1~0.5,5,0.9,0~1.5,5,0.9,1',
    'v1~preset:blue-sky-v1~0.5,5,0.9,0~Infinity,5,0.9,0',
    'v1~preset:blue-sky-v1~0.5,5,0.9,0~1.5,5,0.9,0~extra',
  ])('忽略无效采样对比 %s', (value) => {
    expect(decodeSamplingShare(value, verticalSliceTrace)).toBeNull()
  })

  it('打开分享链接后保留原快照，修改实验后移除过期的采样参数', () => {
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    store.getState().goToStep(13)
    store.getState().setSamplingSettings(settings)
    const sharedUrl = createShareUrl(window.location.href, store.getState())
    window.history.replaceState(null, '', sharedUrl)
    renderHook(() => useUrlStateSync(store))
    expect(window.location.href).toBe(sharedUrl)

    act(() => store.getState().setSamplingSettings({ ...settings, current: { ...settings.current, topK: 4 } }))
    expect(readInitialUrlState()).toEqual({ step: 13, mode: 'guided' })
  })

  it('真实模型的分享链接丢弃旧对比，不编入用户输入或模型输出', () => {
    const store = createExplorerStore()
    const input = '私有输入'
    const realTrace = { ...verticalSliceTrace, source: 'onnx' as const, input: { ...verticalSliceTrace.input, text: input } }
    store.getState().setTrace(realTrace)
    store.getState().goToStep(13)
    store.getState().setSamplingSettings(settings)
    const existing = new URL(window.location.href)
    existing.searchParams.set('sampling', encodeSamplingShare(verticalSliceTrace, settings)!)
    const url = new URL(createShareUrl(existing.href, store.getState()))

    expect([...url.searchParams]).toEqual([['step', '13'], ['mode', 'guided']])
    expect(decodeSamplingShare(existing.searchParams.get('sampling')!, realTrace)).toBeNull()
  })
})
