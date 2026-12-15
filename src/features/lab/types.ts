import type { SamplingParameters } from '../../domain/sampling/sampling'
import type { ModelTrace } from '../../domain/trace/trace'

export type LabTopic = 'space' | 'anatomy' | 'compare' | 'writing' | 'cache' | 'studio'

export interface LabProps {
  trace: ModelTrace
  parameters: SamplingParameters
  infer?: (text: string, layer: number, signal: AbortSignal) => Promise<ModelTrace>
  reducedMotion: boolean
  requestModel: () => void
}

export const topicNames: Record<LabTopic, string> = {
  space: '语义宇宙',
  anatomy: '模型解剖',
  compare: '一词之差',
  writing: '接力写作',
  cache: 'KV 缓存',
  studio: '视频工厂',
}
