const formats = [
  { type: 'video/mp4;codecs=avc1.42E028', extension: 'mp4' },
  { type: 'video/mp4;codecs=avc1', extension: 'mp4' },
  { type: 'video/webm;codecs=vp9', extension: 'webm' },
  { type: 'video/webm;codecs=vp8', extension: 'webm' },
  { type: 'video/webm', extension: 'webm' },
] as const

function supportedFormat() {
  if (
    typeof HTMLCanvasElement === 'undefined' ||
    typeof HTMLCanvasElement.prototype.captureStream !== 'function' ||
    typeof MediaRecorder === 'undefined' ||
    typeof MediaRecorder.isTypeSupported !== 'function'
  ) return null
  return formats.find(({ type }) => MediaRecorder.isTypeSupported(type))
}

export function filmFormat(): 'mp4' | 'webm' | null {
  return supportedFormat()?.extension ?? null
}

export async function recordFilm(
  canvas: HTMLCanvasElement,
  durationSeconds: number,
  draw: (seconds: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const cancelled = () => new DOMException('已取消视频导出。', 'AbortError')
  const hidden = () => new Error('页面已切到后台，导出中止。请保持页面可见并重新导出。')
  if (signal.aborted) throw cancelled()
  if (document.hidden) throw hidden()
  const format = supportedFormat()
  if (!format) throw new Error('当前浏览器不支持导出视频。')
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) throw new Error('视频时长无效。')

  const stream = canvas.captureStream(30)
  const listeners = new AbortController()
  let frame = 0
  try {
    const recorder = new MediaRecorder(stream, { mimeType: format.type, videoBitsPerSecond: 6_000_000 })
    const chunks: Blob[] = []
    let complete = false
    return await new Promise<Blob>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(cancelled()), { signal: listeners.signal })
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) reject(hidden())
      }, { signal: listeners.signal })

      recorder.onerror = () => reject(new Error('视频编码失败，请重试或更换浏览器。'))
      recorder.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data)
      }
      recorder.onstop = () => {
        if (!complete || !chunks.length) reject(new Error('未能生成完整视频，请重试。'))
        else resolve(new Blob(chunks, { type: `video/${format.extension}` }))
      }

      recorder.start()
      const start = performance.now()
      draw(0)
      const tick = (now: number) => {
        try {
          const seconds = Math.min(durationSeconds, Math.max(0, (now - start) / 1000))
          draw(seconds)
          if (seconds === durationSeconds) {
            complete = true
            recorder.stop()
          } else frame = requestAnimationFrame(tick)
        } catch (error) {
          reject(error)
        }
      }
      frame = requestAnimationFrame(tick)
    }).finally(() => {
      if (recorder.state !== 'inactive') recorder.stop()
    })
  } finally {
    cancelAnimationFrame(frame)
    listeners.abort()
    for (const track of stream.getTracks()) track.stop()
  }
}
