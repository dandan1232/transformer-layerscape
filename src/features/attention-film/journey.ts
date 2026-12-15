import {
  runSamplingExperiment,
  type SamplingCandidate,
  type SamplingParameters,
} from '../../domain/sampling/sampling'
import type { ModelTrace } from '../../domain/trace/trace'
import { createFilm, percent } from './film'

export const journeyShots = ['词块', '注意力', '前馈', '候选', '揭晓'] as const

export function createJourney(
  trace: ModelTrace,
  head: number,
  parameters: SamplingParameters = trace.output.defaultSampling,
) {
  const lastIndex = trace.input.tokens.length - 1
  const attention = createFilm(trace, lastIndex, head)
  const token = attention.tokens[lastIndex]
  const { layers, hiddenSize: hidden, heads, vocabularySize: vocab } = trace.model
  const layer = (trace.entities[`head:${head}`]?.layerIndex ?? 0) + 1
  const expanded = trace.tensors['tensor:mlp-expanded'].shape.at(-1)!
  const offset = lastIndex * hidden
  const vector: readonly number[] = trace.tensors['tensor:embedding'].values.slice(
    offset, offset + Math.min(hidden, 8),
  )

  const experiment = runSamplingExperiment(trace.output.candidates, parameters)
  const { sampledCandidate: sampled, eligibleCount } = experiment
  if (!sampled) throw new Error('没有可供抽取的候选词块。')
  const candidates: readonly SamplingCandidate[] = experiment.candidates
    .slice(0, 3)
    .filter((candidate) => candidate.eligible)

  const { peak, tokens } = attention
  const captions = [
    `跟随最后一个词块「${token}」。加上位置信息后，它用 ${hidden} 个数表示。`,
    `第 ${layer} 层的第 ${head + 1} 个头最关注「${tokens[peak.column]}」，权重为 ${percent(peak.value)}。`,
    `前馈网络先扩到 ${expanded} 维，再压回 ${hidden} 维，把结果加回原来的向量。`,
    `模型算完${layers === 1 ? '这一层' : `全部 ${layers} 层`}后，从词表的 ${vocab} 个词块中筛出 ${eligibleCount} 个候选。`,
    `这次抽中了「${sampled.token.trim() || '空格'}」，它的抽取概率是 ${percent(sampled.probability)}。`,
  ] as const

  return {
    attention, input: trace.input.text, token, tokenId: trace.input.tokenIds[lastIndex], layer, layers, hidden, expanded,
    heads, vector, vocab, candidates, eligibleCount, sampled, captions,
  }
}

export type Journey = ReturnType<typeof createJourney>
