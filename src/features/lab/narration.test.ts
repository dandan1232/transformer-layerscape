import { afterEach, describe, expect, it, vi } from 'vitest'
import { narrationLine, prepareVoice } from './narration'
import { topicNames, type LabTopic } from './types'

afterEach(() => vi.unstubAllGlobals())

function voiceContext() {
  const start = vi.fn()
  const connect = vi.fn()
  const close = vi.fn()
  const track = { stop: vi.fn() }
  const destination = { stream: { getAudioTracks: () => [track] } }
  vi.stubGlobal('AudioContext', class {
    currentTime = 2
    resume = vi.fn()
    close = close
    decodeAudioData = vi.fn()
    createMediaStreamDestination = () => destination
    createBufferSource = () => ({ start, connect })
  })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: vi.fn() }))
  return { start, connect, close, track, destination }
}

describe('中文视频讲解', () => {
  it.each(Object.keys(topicNames) as LabTopic[])('%s 的三种时长按镜头使用同一份字幕', (topic) => {
    const lines = Array.from({ length: 15 }, (_, i) => narrationLine(topic, i * 6, 90))
    expect(new Set(lines).size).toBe(15)
    for (const duration of [30, 60, 90]) {
      for (let scene = 0; scene < 5; scene++) {
        const from = scene * duration / 5
        for (let i = 0; i < duration / 30; i++) {
          expect(narrationLine(topic, from + i * 6, duration)).toBe(lines[scene * 3 + i])
        }
      }
      expect(narrationLine(topic, duration, duration)).toBe(lines[11 + duration / 30])
    }
  })

  it('只在录制开始后输出到音轨，按所选时长截取每一镜', async () => {
    const { start, connect, close, track, destination } = voiceContext()
    const signal = new AbortController().signal
    const voice = await prepareVoice('studio', 60, signal)
    expect(fetch).toHaveBeenCalledWith('/lab-voice/studio.mp3', { signal })
    expect(voice.track).toBe(track)
    expect(start).not.toHaveBeenCalled()
    voice.start()
    expect(start.mock.calls).toEqual([
      [2, 0, 12], [14, 18, 12], [26, 36, 12], [38, 54, 12], [50, 72, 12],
    ])
    expect(connect.mock.calls.every(([target]) => target === destination)).toBe(true)
    voice.dispose()
    expect(track.stop).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
  })

  it('取消配音时释放资源，已取消时不再加载音频', async () => {
    const { close, track } = voiceContext()
    const controller = new AbortController()
    await prepareVoice('writing', 30, controller.signal)
    controller.abort()
    await expect(prepareVoice('writing', 30, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetch).toHaveBeenCalledOnce()
    expect(track.stop).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
  })

  it('语音加载失败时提示可使用无声导出', async () => {
    const { close } = voiceContext()
    vi.mocked(fetch).mockRejectedValue(new Error('offline'))
    await expect(prepareVoice('compare', 30, new AbortController().signal)).rejects.toThrow('无声导出')
    expect(close).toHaveBeenCalledOnce()
  })
})
