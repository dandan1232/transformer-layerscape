import { afterEach, describe, expect, it, vi } from 'vitest'
import { filmFormat, recordFilm } from './record-film'

function setup() {
  const canvas = document.createElement('canvas')
  const stopTrack = vi.fn()
  const captureStream = vi.fn(() => ({ getTracks: () => [{ stop: stopTrack }] }))
  Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
    value: captureStream, configurable: true,
  })
  const supported = vi.fn((_type: string) => true)
  const encoders: Recorder[] = []
  class Recorder {
    static isTypeSupported = supported
    state = 'inactive'
    ondataavailable?: (event: { data: Blob }) => void
    onstop?: () => void
    onerror?: () => void
    constructor() { encoders.push(this) }
    start() { this.state = 'recording' }
    stop() {
      this.state = 'inactive'
      this.onstop?.()
    }
  }
  vi.stubGlobal('MediaRecorder', Recorder)
  vi.spyOn(performance, 'now').mockReturnValue(100)
  let tick: FrameRequestCallback
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    tick = callback
    return 42
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  const controller = new AbortController()
  const draw = vi.fn()
  return {
    supported, stopTrack, captureStream, controller, draw,
    record: () => recordFilm(canvas, 2, draw, controller.signal),
    encoder: () => encoders.at(-1)!,
    advance: (seconds: number) => tick(100 + seconds * 1000),
  }
}

const originalCapture = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'captureStream')
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  if (originalCapture) Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', originalCapture)
  else Reflect.deleteProperty(HTMLCanvasElement.prototype, 'captureStream')
})

describe('导出注意力短片', () => {
  it('优先选择 H.264，回退到 WebM，不支持时不创建流', async () => {
    const film = setup()
    expect(filmFormat()).toBe('mp4')
    expect(film.supported).toHaveBeenCalledWith(expect.stringContaining('avc1'))
    film.supported.mockImplementation((type) => type.startsWith('video/webm'))
    expect(filmFormat()).toBe('webm')
    vi.stubGlobal('MediaRecorder', undefined)
    expect(filmFormat()).toBeNull()
    await expect(film.record()).rejects.toThrow('不支持')
    expect(film.captureStream).not.toHaveBeenCalled()
  })

  it('按真实时间绘制首尾帧并合并视频片段', async () => {
    const film = setup()
    const result = film.record()
    expect(film.captureStream).toHaveBeenCalledWith(30)
    film.advance(1.25)
    film.encoder().ondataavailable?.({ data: new Blob(['abc']) })
    film.encoder().ondataavailable?.({ data: new Blob(['de']) })
    film.advance(2.1)
    await expect(result).resolves.toMatchObject({ type: 'video/mp4', size: 5 })
    expect(film.draw.mock.calls).toEqual([[0], [1.25], [2]])
    expect(film.stopTrack).toHaveBeenCalledOnce()
  })

  it('无法使用 H.264 时按 WebM 格式导出', async () => {
    const film = setup()
    film.supported.mockImplementation((type) => type === 'video/webm;codecs=vp8')
    const result = film.record()
    film.encoder().ondataavailable?.({ data: new Blob(['video']) })
    film.advance(2)
    await expect(result).resolves.toMatchObject({ type: 'video/webm', size: 5 })
  })

  it('取消后停止绘制和编码，再次调用不会创建新流', async () => {
    const film = setup()
    const result = film.record()
    film.controller.abort()
    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    await expect(film.record()).rejects.toMatchObject({ name: 'AbortError' })
    expect(film.captureStream).toHaveBeenCalledOnce()
    expect(cancelAnimationFrame).toHaveBeenCalledWith(42)
    expect(film.encoder().state).toBe('inactive')
    expect(film.stopTrack).toHaveBeenCalledOnce()
  })

  it('页面切到后台时中止录制', async () => {
    const film = setup()
    const result = film.record()
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    await expect(result).rejects.toThrow('切到后台')
    expect(film.stopTrack).toHaveBeenCalledOnce()
  })

  it('拒绝空文件和编码中断的文件', async () => {
    const film = setup()
    const empty = film.record()
    film.encoder().ondataavailable?.({ data: new Blob() })
    film.advance(2)
    await expect(empty).rejects.toThrow('完整视频')
    const failed = film.record()
    film.encoder().onerror?.()
    await expect(failed).rejects.toThrow('编码失败')
    expect(film.stopTrack).toHaveBeenCalledTimes(2)
  })

  it('绘制中途失败也会停止录制并释放画布流', async () => {
    const film = setup()
    const result = film.record()
    film.draw.mockImplementationOnce(() => { throw new Error('绘制失败') })
    film.advance(1)
    await expect(result).rejects.toThrow('绘制失败')
    expect(film.encoder().state).toBe('inactive')
    expect(film.stopTrack).toHaveBeenCalledOnce()
  })
})
