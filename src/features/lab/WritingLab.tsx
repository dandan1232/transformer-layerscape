import { useEffect, useRef, useState } from 'react'
import { percent } from '../attention-film/film'
import { LabStage } from './LabStage'
import { word } from './prediction-canvas'
import { maxTokens, sampleSettings, stories, writeNext, type Prediction } from './prediction-data'
import type { LabProps } from './types'
import { drawWriting } from './writing-view'
import './prediction-lab.css'

function pauseBetweenSteps(signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const timer = window.setTimeout(resolve, 1350)
    signal.addEventListener('abort', () => {
      window.clearTimeout(timer)
      resolve()
    }, { once: true })
  })
}

export function WritingLab({ infer, parameters, requestModel, trace }: LabProps) {
  const [example, setExample] = useState(0)
  const [prompt, setPrompt] = useState(stories[0][0].text)
  const [history, setHistory] = useState<Prediction[]>([])
  const [round, setRound] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const task = useRef<AbortController | null>(null)
  useEffect(() => () => task.current?.abort(), [])

  const story = stories[example]
  const step = history[round] ?? story?.[0]
  const last = history.at(-1)
  const finished = story ? history.length === story.length
    : Boolean(last && (last.tokens.length + 1 >= maxTokens || history.length >= maxTokens - 1))
  const settings = story ? sampleSettings : parameters
  const captions = step ? [
    `第 ${round + 1} 轮从 ${step.tokens.length} 个词块开始，最后一个位置可以读取整段上文。`,
    `词表中「${word(step.top[0].token)}」的概率最高，为 ${percent(step.top[0].probability)}。图中列出筛选前的前五名。`,
    `按当前设置筛选后，用种子 ${step.seed} 抽中「${word(step.sampled.token)}」。`,
    `把「${word(step.sampled.token)}」接到末尾，得到 ${step.tokens.length + 1} 个词块。`,
    step.tokens.length + 1 >= maxTokens ? '已到 12 个词块的演示上限。' :
      '把新句子送回模型，再计算下一轮的概率。每轮的输入都多了刚抽中的词块。',
  ] : []

  function reset(index: number, text: string) {
    setExample(index)
    setPrompt(text)
    setHistory([])
    setRound(0)
    setError('')
  }

  async function generate(continuous: boolean) {
    if (task.current || finished || !prompt.trim() || (!story && !infer)) return
    const controller = new AbortController()
    const { signal } = controller
    task.current = controller
    setBusy(true)
    setError('')
    let text = last ? last.text + last.sampled.token : prompt
    const entries = [...history]
    try {
      while (!signal.aborted) {
        const entry = story ? story[entries.length] :
          await writeNext(infer!, text, parameters, entries.length, signal)
        signal.throwIfAborted()
        entries.push(entry)
        setHistory([...entries])
        setRound(entries.length - 1)
        text = entry.text + entry.sampled.token
        if (!continuous || entries.length === story?.length ||
          entry.tokens.length + 1 >= maxTokens || entries.length >= maxTokens - 1) break
        await pauseBetweenSteps(signal)
      }
    } catch (reason) {
      if (!signal.aborted) setError(reason instanceof Error ? reason.message : '生成失败，请重试。')
    } finally {
      task.current = null
      setBusy(false)
    }
  }

  return (
    <LabStage topic="writing" busy={busy || !step} initialProgress={history.length ? 0.72 : 0.25}
      draw={(ctx, progress) => drawWriting(ctx, progress, step, round, prompt)}
      caption={p => captions[Math.min(4, Math.floor(p * 5))] ?? '输入英文开头，开始逐词生成。'}
      controls={<>
        <h3>亲眼看 AI 写作</h3>
        <label>选择开头
          <select value={example} disabled={busy} onChange={event => {
            const index = Number(event.target.value)
            reset(index, stories[index]?.[0].text ?? (trace.source === 'onnx' ? trace.input.text : prompt))
          }}>
            {stories.map(([start], index) => <option key={start.text} value={index}>{start.text}</option>)}
            {infer && <option value={-1}>自定义英文开头</option>}
          </select>
        </label>
        {!story && <label>英文开头
          <input value={prompt} disabled={busy} maxLength={160}
            onChange={event => reset(-1, event.target.value)} />
        </label>}
        <small>{story ? 'DistilGPT-2 预先算好 6 轮，每轮都把新句子送回模型。' :
          'DistilGPT-2 在本机逐轮推理，连同开头最多 12 个词块。'}</small>
        <p className="prediction-text" aria-live="polite">
          {prompt}<strong>{history.map(entry => entry.sampled.token).join('')}</strong>
        </p>
        {busy ? <button type="button" onClick={() => task.current?.abort()}>停止生成</button> :
          !finished && <div className="prediction-row">
            <button type="button" disabled={!prompt.trim()} onClick={() => generate(false)}>生成一个词块</button>
            <button type="button" disabled={!prompt.trim()} onClick={() => generate(true)}>连续生成</button>
          </div>}
        {error && <p role="alert">{error}</p>}
        {history.length > 0 ? <>
          <p role="status">{finished ? (story ? '示例已完成' : '已到生成上限') : busy ? '生成中' : '可从末尾继续'}
            {' · '}回看第 {round + 1} / {history.length} 轮</p>
          <div className="prediction-row" role="group" aria-label="逐轮回看">
            {history.map((entry, index) => (
              <button key={index} type="button" disabled={busy} aria-pressed={index === round}
                onClick={() => setRound(index)}>{index + 1} · {word(entry.sampled.token)}</button>
            ))}
          </div>
          <p>这一轮从「{step.text}」抽中「{word(step.sampled.token)}」。</p>
          <button type="button" disabled={busy} onClick={() => reset(example, prompt)}>从头开始</button>
        </> : <p role="status">{busy ? '正在计算第一轮…' : story ? '画面预览第一轮，点击生成后可以逐轮回看。' : '请给下一词留出位置。'}</p>}
        <small>温度 {settings.temperature} · Top-k {settings.topK} · Top-p {settings.topP} · 初始种子 {settings.seed}，每轮加 1。</small>
        {!infer && <button type="button" disabled={busy} onClick={requestModel}>加载模型，自写开头</button>}
      </>}
    />
  )
}
