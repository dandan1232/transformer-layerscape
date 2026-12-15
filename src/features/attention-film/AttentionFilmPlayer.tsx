import { Clapperboard, Download, Pause, Play, RotateCcw, Route, Square, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { SamplingParameters } from '../../domain/sampling/sampling'
import type { ModelTrace } from '../../domain/trace/trace'
import { drawFilm } from './draw-film'
import { drawJourney } from './draw-journey'
import { createFilm, percent, shotAt, shotSeconds, shots as attentionShots } from './film'
import { createJourney, journeyShots } from './journey'
import { filmFormat, recordFilm } from './record-film'
import './AttentionFilmPlayer.css'

export type FilmMode = 'attention' | 'journey'

interface FilmProps {
  mode: FilmMode
  parameters?: SamplingParameters
  trace: ModelTrace
  initialToken: number | null
  initialHead: number | null
  reducedMotion: boolean
  onClose: () => void
}

export function FilmPlayer({ mode, parameters, trace, initialToken, initialHead, reducedMotion, onClose }: FilmProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const position = useRef(0)
  const recorder = useRef<AbortController | null>(null)
  const [query, setQuery] = useState(initialToken ?? Math.floor(trace.input.tokens.length / 2))
  const [head, setHead] = useState(initialHead ?? 0)
  const [playing, setPlaying] = useState(!reducedMotion)
  const [seconds, setSeconds] = useState(0)
  const [recording, setRecording] = useState(false)
  const [video, setVideo] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [format] = useState(filmFormat)
  const journey = useMemo(() => mode === 'journey' ? createJourney(trace, head, parameters) : null,
    [mode, trace, head, parameters])
  const film = useMemo(() => journey?.attention ?? createFilm(trace, query, head), [journey, trace, query, head])
  const shots = journey ? journeyShots : attentionShots
  const filmSeconds = shots.length * shotSeconds
  const shot = shotAt(seconds, shots.length)
  const finished = seconds >= filmSeconds

  const draw = useCallback((time: number) => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    position.current = time
    const frame = reducedMotion ? (shotAt(time, shots.length) + 0.5) * shotSeconds : time
    if (journey) drawJourney(ctx, journey, frame)
    else drawFilm(ctx, film, frame)
    setSeconds(Math.floor(time * 10) / 10)
  }, [film, journey, reducedMotion, shots])

  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => {
      recorder.current?.abort()
      element.close()
    }
  }, [])

  useEffect(() => () => {
    if (video) URL.revokeObjectURL(video)
  }, [video])

  useLayoutEffect(() => {
    if (recording) return
    const start = position.current
    draw(start)
    if (!playing) return
    let frame: number
    const origin = performance.now()
    const play = (now: number) => {
      const time = Math.min(filmSeconds, start + Math.max(0, now - origin) / 1000)
      draw(time)
      if (time === filmSeconds) setPlaying(false)
      else frame = requestAnimationFrame(play)
    }
    frame = requestAnimationFrame(play)
    const pauseWhenHidden = () => {
      if (document.hidden) setPlaying(false)
    }
    document.addEventListener('visibilitychange', pauseWhenHidden)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', pauseWhenHidden)
    }
  }, [draw, playing, recording, filmSeconds])

  function seek(time: number) {
    setPlaying(false)
    draw(time)
  }

  function changeFocus() {
    setPlaying(false)
    setVideo(null)
    setMessage('')
  }

  async function exportVideo() {
    if (!canvas.current || recorder.current) return
    const controller = new AbortController()
    recorder.current = controller
    const previous = position.current
    setPlaying(false)
    setRecording(true)
    setMessage('')
    try {
      const blob = await recordFilm(canvas.current, filmSeconds, draw, controller.signal)
      if (!controller.signal.aborted) setVideo(URL.createObjectURL(blob))
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage(error instanceof Error ? error.message : '导出失败，请重试。')
      }
    } finally {
      position.current = previous
      recorder.current = null
      setRecording(false)
    }
  }

  // On narrow screens the parent 3D panel can become a hidden tab during playback.
  return createPortal(
    <dialog ref={dialog} className="attention-film" aria-labelledby="film-title" onCancel={onClose}>
      <header className="attention-film__header">
        <h2 id="film-title">
          {journey
            ? <><Route size={20} aria-hidden="true" />Token 第一人称穿越</>
            : <><Clapperboard size={20} aria-hidden="true" />3D 注意力短片</>}
        </h2>
        <button type="button" aria-label="关闭短片" onClick={onClose}><X size={20} aria-hidden="true" /></button>
        {journey ? (
          <span className="attention-film__traveller" title={journey.token}>跟随末词 · <b>{journey.token}</b></span>
        ) : <label>
          查询词块
          <select value={query} disabled={recording} onChange={(event) => {
            changeFocus()
            setQuery(Number(event.target.value))
          }}>
            {film.tokens.map((token, i) => <option value={i} key={i}>{i + 1} · {token}</option>)}
          </select>
        </label>}
        <label>
          注意力头
          <select value={head} disabled={recording} onChange={(event) => {
            changeFocus()
            setHead(Number(event.target.value))
          }}>
            {Array.from({ length: trace.model.heads }, (_, i) => <option value={i} key={i}>Head {i + 1}</option>)}
          </select>
        </label>
      </header>
      <canvas ref={canvas} width="1280" height="720" aria-hidden="true" />
      <p className="attention-film__caption" aria-live="polite">{(journey ?? film).captions[shot]}</p>
      <div className="attention-film__controls">
        <button
          type="button"
          className="attention-film__play"
          aria-label={playing ? '暂停短片' : finished ? '重播短片' : '播放短片'}
          disabled={recording}
          onClick={() => {
            if (finished) draw(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause size={18} /> : finished ? <RotateCcw size={18} /> : <Play size={18} />}
        </button>
        <input
          type="range" min="0" max={filmSeconds} step="0.1" value={seconds} disabled={recording}
          aria-label="短片进度" aria-valuetext={`${seconds} 秒，${shots[shot]}`}
          onChange={(event) => seek(Number(event.target.value))}
        />
        <span>0:{String(Math.floor(seconds)).padStart(2, '0')} / 0:{filmSeconds}</span>
      </div>
      <div className="attention-film__footer">
        <div role="group" aria-label="跳到镜头" className="attention-film__shots">
          {shots.map((name, i) => (
            <button type="button" key={name} disabled={recording}
              aria-current={shot === i ? 'step' : undefined} onClick={() => seek((i + 0.5) * shotSeconds)}>
              <span>0{i + 1}</span> {name}
            </button>
          ))}
        </div>
        {format && (video ? (
          <a className="attention-film__export" href={video}
            download={`LayerScape-${journey ? 'Journey-' : ''}T${film.query + 1}-H${head + 1}.${format}`}>
            <Download size={16} aria-hidden="true" />保存 {format.toUpperCase()}
          </a>
        ) : (
          <button type="button" className="attention-film__export"
            onClick={recording ? () => recorder.current?.abort() : exportVideo}>
            {recording ? <Square size={15} /> : <Download size={16} />}
            {recording ? '取消导出' : `导出 ${format.toUpperCase()}`}
          </button>
        ))}
      </div>
      <p className="attention-film__status" role="status">
        {message || (recording ? '正在本机录制完整短片，请保持页面可见。'
          : video ? '短片已生成，点击保存到本机。'
          : !format ? '此浏览器不支持视频导出，仍可播放和逐镜查看。'
          : '视频含画面中的词块和字幕，无声，在本机生成。')}
      </p>
      {journey && shot !== 1 ? (
        <div className="attention-film__values">
          {shot === 3 && journey.candidates.map((item) => (
            <span key={item.tokenId}>{item.token.trim() || '空格'} {percent(item.probability)}</span>
          ))}
        </div>
      ) : <div className="attention-film__values">
        {film.row.map(({ column, masked, value }) => (
          <span key={column}>{film.tokens[column]} {masked ? '被遮住' : percent(value)}</span>
        ))}
      </div>}
    </dialog>,
    document.body,
  )
}
