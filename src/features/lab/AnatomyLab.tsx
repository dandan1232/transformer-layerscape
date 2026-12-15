import { useRef, useState } from 'react'
import { activePart, drawAnatomy, layerOutput, parts } from './anatomy-scene'
import { LabStage } from './LabStage'
import type { LabProps } from './types'

const home = { yaw: 0.52, pitch: 0.31, zoom: 1 }

export function AnatomyLab({ trace, reducedMotion }: LabProps) {
  const [layer, setLayer] = useState((trace.entities['head:0']?.layerIndex ?? 0) + 1)
  const [camera, setCamera] = useState(home)
  const [spread, setSpread] = useState(1)
  const [pinned, setPinned] = useState<number | null>(null)
  const pick = useRef<(x: number, y: number) => number | undefined>(null)

  function orbit(dx: number, dy: number) {
    setCamera(c => ({ ...c, yaw: c.yaw + dx / 185, pitch: Math.max(0.18, Math.min(0.84, c.pitch + dy / 265)) }))
  }

  return <LabStage topic="anatomy"
    draw={(ctx, progress, preview) => {
      pick.current = drawAnatomy(ctx, preview ? home : camera, layer, preview ? null : pinned,
        preview ? 1 : spread, progress, reducedMotion && !preview)
    }}
    caption={(progress, preview) => {
      const part = parts[activePart(progress, preview ? null : pinned)]
      return part.name + ' · ' + part.note
    }}
    onPoint={(x, y) => {
      const id = pick.current?.(x, y)
      if (id === undefined || id < 0) return
      if (id < parts.length) setPinned(id)
      else setLayer(id - parts.length + 1)
    }}
    onOrbit={orbit}
    onZoom={factor => setCamera(c => ({ ...c, zoom: Math.max(0.65, Math.min(1.35, c.zoom * factor)) }))}
    controls={<>
      <h3>DistilGPT-2 的 6 层结构</h3>
      <label>观察层
        <select value={layer} onChange={event => setLayer(Number(event.target.value))}>
          {Array.from({ length: 6 }, (_, i) => <option key={i} value={i + 1}>第 {i + 1} 层</option>)}
        </select>
      </label>
      <small>{layer === 1 ? '词嵌入 + 位置向量' : `来自第 ${layer - 1} 层`} → 本层 → {layerOutput(layer)}</small>
      <label>聚焦部件
        <select value={pinned ?? -1} onChange={event => {
          const n = Number(event.target.value)
          setPinned(n < 0 ? null : n)
        }}>
          <option value={-1}>跟随演示</option>
          {parts.map((part, i) => <option key={i} value={i}>{i + 1} · {part.name}</option>)}
        </select>
      </label>
      <label>展开程度 · {Math.round(spread * 100)}%
        <input type="range" min="0" max="1" step="0.01" value={spread}
          onChange={event => setSpread(Number(event.target.value))} />
      </label>
      <label>缩放 · {Math.round(camera.zoom * 100)}%
        <input type="range" min="0.65" max="1.35" step="0.05" value={camera.zoom}
          onChange={event => setCamera({ ...camera, zoom: Number(event.target.value) })} />
      </label>
      <fieldset>
        <legend>拖动画面旋转，点选部件</legend>
        <button type="button" onClick={() => orbit(-65, 0)}>左转</button>
        <button type="button" onClick={() => orbit(65, 0)}>右转</button>
        <button type="button" onClick={() => { setCamera(home); setSpread(1); setPinned(null) }}>复位</button>
      </fieldset>
      <small>六层结构相同，各自使用不同参数。虚线标出两条跨过中间计算的残差路径。</small>
    </>}
  />
}
