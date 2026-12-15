import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { drawJourney } from '../attention-film/draw-journey'
import { shotAt, shotSeconds } from '../attention-film/film'
import { createJourney, journeyShots } from '../attention-film/journey'
import { REAL_MODEL_INPUT_LIMITS } from '../real-model/real-model-experiment'
import { LabStage } from './LabStage'
import type { LabProps } from './types'

const duration = journeyShots.length * shotSeconds

export function StudioLab({ trace, parameters, infer, requestModel }: LabProps) {
  const [source, setSource] = useState(trace)
  const [text, setText] = useState(trace.input.text)
  const [layer, setLayer] = useState(trace.entities['head:0']?.layerIndex ?? 0)
  const [head, setHead] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  const journey = useMemo(() => createJourney(source, head, parameters), [source, head, parameters])
  useEffect(() => () => controller.current?.abort(), [])

  async function generate(event: FormEvent) {
    event.preventDefault()
    if (!infer || busy || !text.trim()) return
    const current = new AbortController()
    controller.current = current
    setBusy(true)
    setError('')
    try {
      const result = await infer(text, layer, current.signal)
      if (!current.signal.aborted) setSource(result)
    } catch (reason) {
      if (!current.signal.aborted) setError(reason instanceof Error ? reason.message : '推理失败，请重试。')
    } finally {
      controller.current = null
      setBusy(false)
    }
  }

  return <LabStage topic="studio" busy={busy} duration={duration} initialProgress={.1}
    draw={(ctx, p) => drawJourney(ctx, journey, p * duration)}
    caption={p => journey.captions[shotAt(p * duration, journeyShots.length)]}
    controls={<>
      <h3>Token 第一人称穿越</h3>
      <p>跟着最后一个词块穿过五个镜头。也可以切换到上方任意实验，点「制作视频」给它配音、加字幕。</p>
      <strong>{source.source === 'onnx' ? '真实推理' : '教学预设'} · 第 {journey.layer} 层</strong>
      <p lang="en">{source.input.text}</p>
      <label>观察哪个注意力头
        <select value={head} onChange={e => setHead(Number(e.target.value))}>
          {Array.from({ length: source.model.heads }, (_, i) => <option key={i} value={i}>第 {i + 1} 个头</option>)}
        </select>
      </label>
      {infer ? <form className="lab-source" onSubmit={generate}>
        <label>自定义英文输入 · 最多 {REAL_MODEL_INPUT_LIMITS.maxTokens} 个词块
          <input type="text" maxLength={150} required value={text} disabled={busy} onChange={e => setText(e.target.value)} />
        </label>
        <label>观察模型层
          <select value={layer} onChange={e => setLayer(Number(e.target.value))} disabled={busy}>
            {Array.from({ length: REAL_MODEL_INPUT_LIMITS.layers }, (_, i) => <option key={i} value={i}>第 {i + 1} 层</option>)}
          </select>
        </label>
        {busy ? <button type="button" onClick={() => controller.current?.abort()}>取消推理</button>
          : <button type="submit" disabled={!text.trim()}>用新输入生成镜头</button>}
        {error && <p role="alert">{error}</p>}
      </form> : <button type="button" onClick={requestModel}>加载真实模型以自定义输入</button>}
    </>}
  />
}
