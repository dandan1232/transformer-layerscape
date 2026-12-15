import { useEffect, useRef, useState } from 'react'
import { percent } from '../attention-film/film'
import { LabStage } from './LabStage'
import { drawComparison } from './compare-view'
import { word } from './prediction-canvas'
import { compareSentence, largestGap, pairs, sampleSettings, weightGap, type Comparison } from './prediction-data'
import type { LabProps } from './types'
import './prediction-lab.css'

const examples = pairs.flat()

export function CompareLab({ infer, parameters, requestModel }: LabProps) {
  const [pair, setPair] = useState(pairs[0])
  const [{ layer, head }, setFocus] = useState<{layer: number, head: number}>(() => largestGap(pair))
  const [draft, setDraft] = useState(pair.map((sample) => sample.text))
  const [live, setLive] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const task = useRef<AbortController | null>(null)
  useEffect(() => () => task.current?.abort(), [])

  const [a, b] = pair
  const busy = Boolean(status)
  const gaps = a.weights.map((rows, index) => weightGap(rows[head], b.weights[index][head]))
  const slots = Array.from({ length: Math.max(a.tokens.length, b.tokens.length) }, (_, i) => i)
  const changed = slots.filter((i) => a.tokens[i] !== b.tokens[i])
  const same = a.sampled.tokenId === b.sampled.tokenId
  const settings = live ? parameters : sampleSettings
  const captions = [
    `A 有 ${a.tokens.length} 个词块，B 有 ${b.tokens.length} 个。看两句最后的位置分别关注谁。`,
    `从左对齐，${changed.length} 个位置不同。第 ${layer + 1} 层第 ${head + 1} 个头的权重差为 ${percent(gaps[layer])}。`,
    `固定第 ${head + 1} 个头，逐层比较。${gaps.every(gap => gap === 0)
      ? '每一层的权重分布都相同。'
      : `第 ${gaps.indexOf(Math.max(...gaps)) + 1} 层的差异最大，为 ${percent(Math.max(...gaps))}。`}`,
    `完整词表里，A 最可能接「${word(a.top[0].token)}」${percent(a.top[0].probability)}，B 最可能接「${word(b.top[0].token)}」${percent(b.top[0].probability)}。`,
    `相同的抽样设置下，${same ? `两句都抽中「${word(a.sampled.token)}」` : `A 抽中「${word(a.sampled.token)}」，B 抽中「${word(b.sampled.token)}」`}。单个头不能决定答案。`,
  ]

  function show(next: readonly Comparison[], custom = false) {
    setPair(next)
    setDraft(next.map((sample) => sample.text))
    setFocus(largestGap(next))
    setLive(custom)
    setError('')
  }

  async function compare() {
    if (!infer || task.current) return
    const controller = new AbortController()
    task.current = controller
    setError('')
    try {
      const next: Comparison[] = []
      for (const value of draft) {
        const result = await compareSentence(infer, value, parameters, controller.signal, (index, count) => {
          setStatus(`正在计算 ${next.length ? 'B' : 'A'} 的第 ${index + 1} / ${count} 层`)
        })
        controller.signal.throwIfAborted()
        next.push(result)
      }
      show(next, true)
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '对比失败，请重试。')
    } finally {
      task.current = null
      setStatus('')
    }
  }

  return (
    <LabStage topic="compare" busy={busy}
      draw={(ctx, progress) => drawComparison(ctx, progress, pair, layer, head, gaps)}
      caption={(progress) => captions[Math.min(4, Math.floor(progress * 5))]}
      onPoint={(x, y) => {
        if (y < 498 || y > 685 || x < 52 || x >= 602) return
        setFocus({ layer: Math.floor((x - 52) * gaps.length / 550), head })
      }}
      controls={<>
        <h3>换个词，看预测怎么变</h3>
        <div className="prediction-row">
          {['猫与狗', '日出日落', '天空草地'].map((name, index) => (
            <button type="button" key={name} disabled={busy} onClick={() => show(pairs[index])}
              aria-pressed={pair === pairs[index]}>{name}</button>
          ))}
        </div>
        {draft.map((value, i) => (
          <label key={i}>句子 {i ? 'B' : 'A'}
            {infer ? (
              <input value={value} disabled={busy} maxLength={160} onChange={event => {
                setDraft(draft.map((text, index) => index === i ? event.target.value : text))
              }} />
            ) : (
              <select value={value} onChange={event => {
                const selected = examples[event.target.selectedIndex]
                show(pair.map((sample, index) => index === i ? selected : sample))
              }}>
                {examples.map(sample => <option key={sample.text}>{sample.text}</option>)}
              </select>
            )}
          </label>
        ))}
        {busy ? <>
          <p role="status">{status}</p>
          <button type="button" onClick={() => task.current?.abort()}>取消对比</button>
        </> : infer ? <>
          <button type="button" disabled={draft.some(text => !text.trim())} onClick={compare}>计算两句的全部层</button>
          <small>每句最多 12 个词块。{draft.some((text, i) => text !== pair[i].text) && '修改后请重新计算，图中保留上次结果。'}</small>
        </> : <button type="button" onClick={requestModel}>加载模型，自写两句话</button>}
        {error && <p role="alert">{error}</p>}
        <div className="prediction-row">
          <label>观察层
            <select value={layer} onChange={event => setFocus({ layer: Number(event.target.value), head })}>
              {gaps.map((_, i) => <option value={i} key={i}>第 {i + 1} 层</option>)}
            </select>
          </label>
          <label>注意力头
            <select value={head} onChange={event => setFocus({ layer, head: Number(event.target.value) })}>
              {a.weights[layer].map((_, i) => <option value={i} key={i}>头 {i + 1}</option>)}
            </select>
          </label>
        </div>
        <p>权重差 <strong>{percent(gaps[layer])}</strong>。各位置权重差的绝对值相加，再除以 2。空位按 0 算。</p>
        <details className="prediction-details">
          <summary>按位置查看权重</summary>
          <table><thead><tr><th>位置</th><th>A</th><th>B</th></tr></thead>
            <tbody>{slots.map(i => <tr key={i}><th>{i + 1}</th>{pair.map((sample, side) => (
              <td key={side}>{sample.tokens[i] == null ? '—' :
                `${word(sample.tokens[i])} ${percent(sample.weights[layer][head][i])}`}</td>
            ))}</tr>)}</tbody>
          </table>
        </details>
        <p>「{word(a.top[0].token)}」的词表概率从 {percent(a.top[0].probability)} 变为 {percent(b.probabilities[a.top[0].tokenId])}。
          抽中 A「{word(a.sampled.token)}」 · B「{word(b.sampled.token)}」</p>
        <small>DistilGPT-2 · {live ? '本机推理' : '预先计算'} · 温度 {settings.temperature} · Top-k {settings.topK} · Top-p {settings.topP} · 种子 {settings.seed}</small>
      </>}
    />
  )
}
