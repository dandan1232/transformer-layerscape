import { ArrowLeft, Clapperboard, Download, Pause, Play, RotateCcw, Square } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { filmFormat, recordFilm } from '../attention-film/record-film'
import { drawMovie } from './movie'
import { narrationLine, prepareVoice } from './narration'
import { topicNames, type LabTopic } from './types'

interface StageProps {
  topic: LabTopic
  draw: (ctx: CanvasRenderingContext2D, progress: number, preview?: boolean) => void
  caption: string | ((progress: number, preview?: boolean) => string)
  controls: ReactNode
  onPoint?: (x: number, y: number) => void
  onOrbit?: (dx: number, dy: number) => void
  onZoom?: (factor: number) => void
  duration?: number
  initialProgress?: number
  busy?: boolean
}

export function LabStage({
  topic, draw, caption, controls, onPoint, onOrbit, onZoom,
  duration = 20, initialProgress = 0.25, busy = false,
}: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<HTMLCanvasElement | null>(null)
  const pointer = useRef<{ x: number, y: number, moved: boolean } | null>(null)
  const recorder = useRef<AbortController | null>(null)
  const experimentPosition = useRef(initialProgress)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(initialProgress)
  const [preview, setPreview] = useState(false)
  const [portrait, setPortrait] = useState(false)
  const [length, setLength] = useState(30)
  const [voiced, setVoiced] = useState(true)
  const [recording, setRecording] = useState(false)
  const [video, setVideo] = useState<string>()
  const [error, setError] = useState('')
  const format = preview ? filmFormat(voiced) : null
  const seconds = preview ? length : duration
  const vertical = preview && portrait
  const observation = (p: number) => typeof caption === 'function' ? caption(p, preview) : caption

  useLayoutEffect(() => {
    setPlaying(false)
    setProgress(initialProgress)
  }, [initialProgress])

  function paint(p: number) {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    if (preview && !scene.current) {
      scene.current = document.createElement('canvas')
      scene.current.width = 1280
      scene.current.height = 720
    }
    const target = preview ? scene.current!.getContext('2d')! : ctx
    target.save()
    draw(target, p, preview)
    target.restore()
    if (preview) drawMovie(ctx, scene.current!, topic, p, length, observation(p))
  }

  useLayoutEffect(() => {
    if (!recording && !video) paint(progress)
  })

  useEffect(() => {
    if (!playing) return
    let previous = performance.now()
    let frame: number
    const tick = (now: number) => {
      const dt = now - previous
      if (dt >= 1000 / 32) {
        setProgress(p => Math.min(1, p + dt / (seconds * 1000)))
        previous = now
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    const stop = () => { if (document.hidden) setPlaying(false) }
    document.addEventListener('visibilitychange', stop)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [playing, seconds])

  useEffect(() => { if (progress >= 1) setPlaying(false) }, [progress])
  useEffect(() => () => { recorder.current?.abort() }, [])
  useEffect(() => () => { if (video) URL.revokeObjectURL(video) }, [video])

  useEffect(() => {
    const node = canvas.current
    if (preview || !onZoom || !node) return
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      onZoom(event.deltaY < 0 ? 1.12 : 1 / 1.12)
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [onZoom, preview])

  function reset() {
    setPlaying(false)
    setVideo(undefined)
    setProgress(0)
    setError('')
  }

  function changeMode(next: boolean) {
    if (next) experimentPosition.current = progress
    reset()
    if (!next) setProgress(experimentPosition.current)
    setPreview(next)
    canvas.current?.closest('dialog')?.scrollTo(0, 0)
  }

  async function exportVideo() {
    if (!canvas.current || recorder.current) return
    const controller = new AbortController()
    const { signal } = controller
    recorder.current = controller
    reset()
    setRecording(true)
    let voice: Awaited<ReturnType<typeof prepareVoice>> | undefined
    try {
      if (voiced) voice = await prepareVoice(topic, length, signal)
      if (signal.aborted) return
      const blob = await recordFilm(canvas.current, length, time => {
        const p = time / length
        paint(p)
        setProgress(Math.floor(p * 100) / 100)
      }, signal, voice)
      if (!signal.aborted) setVideo(URL.createObjectURL(blob))
    } catch (reason) {
      if (!signal.aborted) setError(reason instanceof Error ? reason.message : '生成失败，请重试。')
    } finally {
      voice?.dispose()
      recorder.current = null
      setRecording(false)
    }
  }

  return (
    <div className="lab-body" data-topic={topic}>
      <section className="lab-screen" aria-label={topicNames[topic]}>
        <div className={`lab-picture${vertical ? ' is-vertical' : ''}`}>
          {video ? <video controls src={video} playsInline aria-label="成片回放" /> : (
            <canvas ref={canvas} width={vertical ? 720 : 1280} height={vertical ? 1280 : 720}
              aria-label={observation(progress)} role="img"
              className={!preview && onOrbit ? 'is-orbit' : ''}
              onPointerDown={event => {
                if (preview || (!onOrbit && !onPoint) || !event.isPrimary) return
                setPlaying(false)
                event.currentTarget.setPointerCapture(event.pointerId)
                pointer.current = { x: event.clientX, y: event.clientY, moved: false }
              }}
              onPointerMove={event => {
                const start = pointer.current
                if (!start || !event.isPrimary) return
                const dx = event.clientX - start.x
                const dy = event.clientY - start.y
                if (!start.moved && Math.hypot(dx, dy) < 4) return
                pointer.current = { x: event.clientX, y: event.clientY, moved: true }
                onOrbit?.(dx, dy)
              }}
              onPointerCancel={() => { pointer.current = null }}
              onPointerUp={event => {
                if (!event.isPrimary || !pointer.current) return
                if (!pointer.current.moved) {
                  const rect = event.currentTarget.getBoundingClientRect()
                  onPoint?.((event.clientX - rect.left) * 1280 / rect.width, (event.clientY - rect.top) * 720 / rect.height)
                }
                pointer.current = null
              }}
            />
          )}
        </div>
        {!video && (
          <div className="lab-playback">
            <button type="button" disabled={recording} aria-label={playing ? '暂停演示' : '播放演示'}
              onClick={() => { if (progress === 1) setProgress(0); setPlaying(!playing) }}>
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <button type="button" disabled={recording} aria-label="回到开头" onClick={reset}><RotateCcw size={16} /></button>
            <input type="range" aria-label="演示进度" min="0" max="1000" step="1"
              value={Math.round(progress * 1000)} disabled={recording}
              aria-valuetext={`${(progress * seconds).toFixed(1)} 秒，共 ${seconds} 秒`}
              onChange={e => { setPlaying(false); setProgress(Number(e.target.value) / 1000) }} />
            <span>{Math.floor(progress * seconds)} / {seconds} 秒</span>
          </div>
        )}
        <p className="lab-observation">{video ? '成片已生成，可在这里回放。离开前请保存视频。'
          : preview ? narrationLine(topic, progress * length, length) : observation(progress)}</p>
      </section>
      <aside className="lab-controls" aria-label={preview ? '视频设置' : '实验设置'}>
        {!preview ? <>
          {controls}
          <button type="button" className="lab-primary" disabled={busy} onClick={() => changeMode(true)}>
            <Clapperboard size={18} />制作视频
          </button>
        </> : <>
          <button type="button" disabled={recording} onClick={() => changeMode(false)}>
            <ArrowLeft size={16} /> 返回实验
          </button>
          <h3>{topic === 'studio' ? 'Token 穿越' : topicNames[topic]} · 成片设置</h3>
          <fieldset disabled={recording}>
            <legend>画幅</legend>
            <button type="button" aria-pressed={!portrait} onClick={() => { reset(); setPortrait(false) }}>横屏 16:9</button>
            <button type="button" aria-pressed={portrait} onClick={() => { reset(); setPortrait(true) }}>竖屏 9:16</button>
          </fieldset>
          <fieldset disabled={recording}>
            <legend>时长</legend>
            {[30, 60, 90].map(n => (
              <button type="button" key={n} aria-pressed={length === n} onClick={() => { reset(); setLength(n) }}>{n} 秒</button>
            ))}
          </fieldset>
          <label className="lab-voice">
            <input type="checkbox" checked={voiced} disabled={recording}
              onChange={e => { reset(); setVoiced(e.target.checked) }} />中文配音
          </label>
          <p>五个镜头，自动加字幕。预览静音，{voiced ? '合成配音将写入成片。' : '成片也会静音。'}在本机实时录制，请保持页面可见。</p>
          {error && <p role="alert">{error}</p>}
          {!format ? <p role="status">当前浏览器不支持{voiced ? '带配音的导出，请尝试关闭配音' : '视频导出，请使用新版 Chrome'}。</p>
            : recording ? <>
              <p role="status">{progress === 0 ? '正在准备素材…' : `录制中 ${Math.floor(progress * 100)}% · 切换实验会中止`}</p>
              <button type="button" onClick={() => recorder.current?.abort()}><Square size={16} />取消录制</button>
            </> : video ? (
              <a className="lab-primary" href={video}
                download={`LayerScape-${topic}-${vertical ? '9x16' : '16x9'}-${length}s.${format}`}>
                <Download size={18} />保存 {format.toUpperCase()}
              </a>
            ) : (
              <button type="button" className="lab-primary" onClick={exportVideo}>
                <Clapperboard size={18} />生成 {format.toUpperCase()} · {length} 秒
              </button>
            )}
        </>}
      </aside>
    </div>
  )
}
