import { useState } from 'react'
import { cacheStats, cacheStep } from './cache'
import { LabStage } from './LabStage'

const amber = '#ffc36e'
const mint = '#65ddca'
const white = '#f2f7fc'
const muted = '#a0bbce'

function drawCache(ctx: CanvasRenderingContext2D, progress: number, prompt: number, steps: number, bits: 16 | 32) {
  const j = cacheStep(progress, steps)
  const { full, cached, bytes, saved, positions } = cacheStats(prompt, j, bits)
  const total = prompt + steps
  const max = cacheStats(prompt, steps, bits).full
  function text(value: string, x: number, y: number, size = 23, color = white, right = false) {
    ctx.font = `${size >= 30 ? 650 : 500} ${size}px "Microsoft YaHei", sans-serif`
    ctx.fillStyle = color
    ctx.textAlign = right ? 'right' : 'left'
    ctx.fillText(value, x, y)
  }
  function rect(x: number, y: number, width: number, height: number, color: string, radius = 6) {
    ctx.beginPath()
    ctx.roundRect(x, y, width, height, radius)
    ctx.fillStyle = color
    ctx.fill()
  }
  const bg = ctx.createLinearGradient(0, 0, 0, 720)
  bg.addColorStop(0, '#102638')
  bg.addColorStop(1, '#07131f')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 1280, 720)
  text('生成下一词，哪些位置需要重算？', 54, 72, 38)
  text('DistilGPT-2   /   教学估算', 1226, 69, 23, muted, true)
  text(j === 0 ? '首轮读入' : `追加第 ${j} 个词块`, 56, 136, 27, white)
  text(`输入 ${prompt}  +  追加 ${j}  =  ${positions} 个位置`, 1224, 136, 25, muted, true)
  const cell = 1168 / total
  const gap = Math.min(7, cell / 4)
  for (let i = 0; i < total; i++) {
    const x = 56 + i * cell
    const active = i === positions - 1
    rect(x, 162, cell - gap, 50, i >= positions ? '#193246' : active ? white : '#395874')
    if (cell > 46 && i < positions) {
      ctx.textAlign = 'center'
      ctx.font = 'bold 21px monospace'
      ctx.fillStyle = active ? '#092032' : white
      ctx.fillText(String(i + 1), x + (cell - gap) / 2, 194)
    }
  }
  function lane(y: number, reuse: boolean, count: number, color: string) {
    const old = reuse && j > 0 ? positions - 1 : 0
    text(reuse ? '开启缓存' : '全部重算', 56, y, 30, color)
    text(`本轮计算 ${positions - old} 个位置${old ? '  ·  复用 ' + old + ' 个' : ''}`, 252, y, 25)
    text(`累计  ${count.toLocaleString('zh-CN')}  次`, 1224, y, 28, color, true)
    for (let i = 0; i < positions; i++) {
      const x = 56 + i * cell
      rect(x, y + 22, cell - gap, 42, i < old ? '#25515a' : color, 4)
      if (i < old) rect(x + (cell - gap) * .24, y + 41, (cell - gap) * .52, 4, mint, 2)
    }
    rect(56, y + 84, 1168, 9, '#243949')
    rect(56, y + 84, 1168 * count / max, 9, color)
  }
  lane(274, false, full, amber)
  lane(437, true, cached, mint)
  rect(40, 573, 1200, 112, '#132c3c', 17)
  text('累计少算', 72, 622, 23, muted)
  text(`${(saved * 100).toFixed(1)}%`, 213, 626, 38, mint)
  text('键值缓存', 688, 622, 23, muted)
  text(`${bytes / 1024} KiB`, 826, 626, 38, white)
  text('只统计键和值的投影次数，不能换算为实际加速比。', 72, 663, 21, muted)
  text(`6 层  ×  768 维  ×  键与值  ×  ${bits} 位`, 688, 663, 21, muted)
}

export function CacheLab() {
  const [prompt, setPrompt] = useState(8)
  const [steps, setSteps] = useState(8)
  const [bits, setBits] = useState<16 | 32>(16)
  const caption = (p: number) => {
    const j = cacheStep(p, steps)
    if (!j) return `首次读入 ${prompt} 个词块，两种方法都要为每个位置计算键和值。`
    const { full, cached, bytes } = cacheStats(prompt, j, bits)
    return `追加 ${j} 个词块后，键值计算从累计 ${full} 次降至 ${cached} 次，需要 ${bytes / 1024} KiB 缓存。新词仍要关注之前的词。`
  }
  return <LabStage topic="cache" caption={caption} initialProgress={.5}
    draw={(ctx, p) => drawCache(ctx, p, prompt, steps, bits)}
    controls={<>
      <h3>把旧计算留给下一轮</h3>
      <p>键用来匹配，值用来传递信息。播放或拖动进度，比较每次追加一个词块时两种做法的差别。</p>
      <label>初始输入 · {prompt} 个词块
        <input type="range" min="1" max="32" value={prompt} onChange={e => setPrompt(+e.target.value)} />
      </label>
      <label>共追加 · {steps} 个词块
        <input type="range" min="1" max="32" value={steps} onChange={e => setSteps(+e.target.value)} />
      </label>
      <fieldset>
        <legend>缓存中每个数的精度</legend>
        {([16, 32] as const).map(n => <button type="button" key={n} aria-pressed={n === bits}
          onClick={() => setBits(n)}>{n} 位</button>)}
      </fieldset>
      <p>亮块要计算，带横线的暗块直接复用。细线表示累计计算次数。内存按一条序列、六层的键和值估算，不含模型本身。</p>
    </>}
  />
}
