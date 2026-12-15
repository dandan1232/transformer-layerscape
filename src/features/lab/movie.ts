import { narrationLine } from './narration'
import { topicNames, type LabTopic } from './types'

const chapters: Record<LabTopic, string[]> = {
  space: ['词块向量', '逐层观察', '投影到三维', '余弦相似度', '谁离得近'],
  anatomy: ['走进一层', '注意力', '残差连接', '前馈网络', '传给下一层'],
  compare: ['两句输入', '对齐位置', '逐层比较', '候选概率', '理解差异'],
  writing: ['读上下文', '候选概率', '抽取词块', '接到句尾', '再次预测'],
  cache: ['逐词生成', '全部重算', '保存键和值', '复用旧值', '内存代价'],
  studio: ['末尾词块', '注意力', '前馈与残差', '筛选候选', '抽取结果'],
}

function wrap(ctx: CanvasRenderingContext2D, text: string, y: number, gap: number, maxLines: number) {
  let row = ''
  let line = 1
  for (const char of text) {
    if (ctx.measureText(row + char).width > 588) {
      if (line === maxLines) {
        ctx.fillText(row + '…', 360, y, 630)
        return
      }
      ctx.fillText(row, 360, y)
      y += gap
      row = ''
      line++
    }
    row += char
  }
  ctx.fillText(row, 360, y)
}

// Keep every data label in view. Vertical clips use the extra space for the
// current observation and narration rather than cropping a horizontal scene.
export function drawMovie(
  ctx: CanvasRenderingContext2D, scene: HTMLCanvasElement, topic: LabTopic,
  progress: number, duration: number, observation: string,
) {
  const { width, height } = ctx.canvas
  const portrait = height > width
  const shot = Math.min(4, Math.floor(progress * 5))
  const title = topic === 'studio' ? 'Token 第一人称穿越' : topicNames[topic]
  const subtitle = narrationLine(topic, duration * progress, duration)
  const font = '"Microsoft YaHei", "PingFang SC", sans-serif'
  const backdrop = ctx.createLinearGradient(0, 0, 0, height)
  backdrop.addColorStop(0, '#102639')
  backdrop.addColorStop(0.55, '#07121e')
  backdrop.addColorStop(1, '#0d1c2c')
  ctx.fillStyle = backdrop
  ctx.fillRect(0, 0, width, height)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffc66d'
  ctx.font = `bold ${portrait ? 25 : 20}px ${font}`
  ctx.fillText('LayerScape   /   层境', portrait ? 48 : 36, portrait ? 84 : 39)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#bcd0e1'
  ctx.fillText(`0${shot + 1}    /    05`, width - (portrait ? 48 : 36), portrait ? 84 : 39)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#edf7ff'
  if (portrait) {
    ctx.font = `bold 52px ${font}`
    ctx.fillText(title, 360, 185, 620)
    ctx.font = `bold 31px ${font}`
    ctx.fillStyle = '#ffc66d'
    ctx.fillText(chapters[topic][shot], 360, 252)
    // The existing journey includes a lower-third, repeated as large text below.
    if (topic === 'studio') ctx.drawImage(scene, 0, 0, 1280, 620, 0, 333, 720, 349)
    else ctx.drawImage(scene, 0, 305, 720, 405)
    ctx.fillStyle = '#c4d6e5'
    ctx.font = `27px ${font}`
    wrap(ctx, observation, 782, 42, 4)
    ctx.fillStyle = '#f8fbff'
    ctx.font = `bold 38px ${font}`
    wrap(ctx, subtitle, 1032, 58, 3)
  } else {
    ctx.font = `bold 25px ${font}`
    ctx.fillText(`${title}    ·    ${chapters[topic][shot]}`, 640, 40)
    ctx.drawImage(scene, 128, 62, 1024, 576)
    ctx.font = `bold 32px ${font}`
    ctx.fillText(subtitle, 640, 689, 1180)
  }
  for (let i = 0; i < 5; i++) {
    const length = (width - 100) / 5
    const x = 34 + i * (length + 8)
    const y = height - (portrait ? 62 : 11)
    ctx.fillStyle = '#344a5d'
    ctx.fillRect(x, y, length, 5)
    ctx.fillStyle = '#ffbc61'
    ctx.fillRect(x, y, length * Math.max(0, Math.min(1, progress * 5 - i)), 5)
  }
}
