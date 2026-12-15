import { useEffect, useMemo, useRef, useState } from 'react'
import { LabStage } from './LabStage'
import type { LabProps } from './types'
import { decodeCosines, readCosines } from './space-pca'
import { exampleCosines, exampleWords, presetCosines, presetSentence, presetWords } from './space-samples.ts'
import { drawSpace, starMap } from './space-scene'

const home = { yaw: 0.82, pitch: 0.19, zoom: 1 }
const layerName = (layer: number) => layer ? `第 ${layer} 层输出` : '词嵌入'

export function SpaceLab({ trace, infer, reducedMotion, requestModel }: LabProps) {
  const [example, setExample] = useState(true)
  const [layer, setLayer] = useState(0)
  const [extra, setExtra] = useState<{ text: string, layer: number, matrix: number[][] }>()
  const [selected, setSelected] = useState(0)
  const [camera, setCamera] = useState(home)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  const pick = useRef<(x: number, y: number) => number | undefined>(null)
  useEffect(() => () => active.current?.abort(), [])

  const real = trace.source === 'onnx'
  const current = (trace.entities['head:0']?.layerIndex ?? 0) + 1
  const map = useMemo(() => {
    if (example) return starMap(exampleWords, decodeCosines(exampleWords.length, exampleCosines[layer]))
    if (!real && trace.input.text === presetSentence) {
      return starMap(presetWords, decodeCosines(presetWords.length, presetCosines[layer]))
    }
    const matrix = extra?.text === trace.input.text && extra.layer === layer
      ? extra.matrix : readCosines(trace, layer)
    if (!matrix) return null
    const words = trace.input.tokens.map((token, i) => (token.trim() || '空白') + ' · ' + (i + 1))
    return starMap(words, matrix)
  }, [example, extra, layer, real, trace])

  async function chooseLayer(next: number) {
    setStatus('')
    if (example || !real || !next || next === current || !infer) {
      setLayer(next)
      return
    }
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    try {
      const result = await infer(trace.input.text, next - 1, controller.signal)
      if (controller.signal.aborted) return
      const matrix = readCosines(result, next)
      if (!matrix) throw new Error()
      setExtra({ text: trace.input.text, layer: next, matrix })
      setLayer(next)
    } catch {
      if (!controller.signal.aborted) setStatus('无法读取这一层，已保留原图。请重试。')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  if (!map) return <>
    <p>这份记录缺少完整词向量。</p>
    <aside className="lab-controls">
      <button type="button" onClick={() => { setExample(true); setSelected(0) }}>查看示例词库</button>
      <button type="button" onClick={requestModel}>使用真实模型</button>
    </aside>
  </>
  const index = Math.min(map.words.length - 1, selected)
  const neighbors = map.neighbors[index]
  const comparison = neighbors.length
    ? `与 ${map.words[index]} 最接近的是 ${map.words[neighbors[0].index]}，余弦相似度为 ${neighbors[0].value.toFixed(3)}。三维投影会丢失信息，连线和排名按原始向量计算。`
    : '当前句子只有一个词块。试试更长的句子，或切换到示例词库。'

  function orbit(dx: number, dy: number) {
    setCamera(c => ({ ...c, yaw: c.yaw + dx / 170, pitch: Math.max(-1.5, Math.min(1.5, c.pitch + dy / 170)) }))
  }

  return <LabStage topic="space" busy={busy}
    draw={(ctx, progress, preview) => {
      pick.current = drawSpace(ctx, map, preview ? home : camera, index, layerName(layer), progress, reducedMotion && !preview)
    }}
    caption={comparison}
    onPoint={(x, y) => setSelected(pick.current?.(x, y) ?? index)}
    onOrbit={orbit}
    onZoom={scale => setCamera(c => ({ ...c, zoom: Math.max(0.6, Math.min(3, c.zoom * scale)) }))}
    controls={<>
      <label>词块来源
        <select value={example ? 'example' : 'workbench'} disabled={busy}
          onChange={e => {
            const showExample = e.target.value === 'example'
            setExample(showExample)
            setSelected(0)
            setLayer(!showExample && real ? current : 0)
            setCamera(home)
            setStatus('')
          }}>
          <option value="example">示例词库 · 24 个词</option>
          <option value="workbench">工作台句子</option>
        </select>
      </label>
      <small>{example ? 'DistilGPT-2 实测样本。每个词前都加上 The，比较同一位置上的词块。'
        : `“${trace.input.text}” · ${real ? '工作台实测' : '用 DistilGPT-2 预先计算'}`}</small>
      <label>观察层
        <select value={layer} disabled={busy} onChange={e => void chooseLayer(Number(e.target.value))}>
          {Array.from({ length: 7 }, (_, i) => (
            <option key={i} value={i} disabled={!example && real && !infer && i > 0 && i !== current}>
              {layerName(i)}
            </option>
          ))}
        </select>
      </label>
      {busy && <p role="status">正在计算这一层…</p>}
      {status && <p role="alert">{status}</p>}
      <label>选中词块
        <select value={index} onChange={e => setSelected(Number(e.target.value))}>
          {map.words.map((word, i) => <option value={i} key={i}>{word}</option>)}
        </select>
      </label>
      {neighbors.length > 0 && <fieldset>
        <legend>近邻 · 余弦相似度</legend>
        {neighbors.map(n => <button type="button" key={n.index} onClick={() => setSelected(n.index)}>
          {map.words[n.index]}　{n.value.toFixed(3)}
        </button>)}
      </fieldset>}
      <label>缩放 · {Math.round(camera.zoom * 100)}%
        <input type="range" min="0.6" max="3" step="0.05" value={camera.zoom}
          onChange={e => setCamera({ ...camera, zoom: Number(e.target.value) })} />
      </label>
      <fieldset>
        <legend>拖动画面旋转，点选词块</legend>
        <button type="button" onClick={() => orbit(-50, 0)}>左转</button>
        <button type="button" onClick={() => orbit(50, 0)}>右转</button>
        <button type="button" onClick={() => setCamera(home)}>复位</button>
      </fieldset>
    </>}
  />
}
