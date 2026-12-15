import { sampleTraceCandidate, type SamplingParameters } from '../../domain/sampling/sampling'
import type { ModelTrace, TraceCandidate } from '../../domain/trace/trace'
import { REAL_MODEL_INPUT_LIMITS } from '../real-model/real-model-experiment'
import samples from './prediction-samples.json'
import type { LabProps } from './types'

export interface Prediction {
  readonly text: string
  readonly tokens: readonly string[]
  readonly top: readonly TraceCandidate[]
  readonly sampled: TraceCandidate
  readonly seed: number
}

export interface Comparison extends Prediction {
  readonly probabilities: Readonly<Record<number, number>>
  // [layer][head][key position], always for the last query.
  readonly weights: readonly (readonly (readonly number[])[])[]
}

export const pairs: readonly (readonly Comparison[])[] = samples.pairs
export const stories: readonly (readonly Prediction[])[] = samples.stories
export const sampleSettings = samples.sampling
export const maxTokens = REAL_MODEL_INPUT_LIMITS.maxTokens

type Infer = NonNullable<LabProps['infer']>

function summarize(trace: ModelTrace, parameters: SamplingParameters): Prediction {
  const sampled = sampleTraceCandidate(trace.output.candidates, parameters)
  if (!sampled) throw new Error('模型没有返回候选词块，请更换输入。')
  const top = [...trace.output.candidates]
    .sort((a, b) => b.logit - a.logit || a.tokenId - b.tokenId)
    .slice(0, 5)
  return { text: trace.input.text, tokens: trace.input.tokens, top, sampled, seed: parameters.seed }
}

export async function compareSentence(
  infer: Infer, text: string, parameters: SamplingParameters, signal: AbortSignal,
  onLayer: (layer: number, count: number) => void,
): Promise<Comparison> {
  // The worker returns one layer per call. Keep only the last row, never six full traces.
  const weights: number[][][] = []
  let result: Comparison | undefined
  let count: number = REAL_MODEL_INPUT_LIMITS.layers
  for (let layer = 0; layer < count; layer++) {
    signal.throwIfAborted()
    onLayer(layer, count)
    const trace = await infer(text, layer, signal)
    signal.throwIfAborted()
    count = trace.model.layers
    result ??= {
      ...summarize(trace, parameters),
      probabilities: trace.tensors[trace.output.probabilitiesTensorId].values,
      weights,
    }
    const n = trace.input.tokens.length
    const tensor = trace.tensors['tensor:attention-weights']
    if (!tensor || tensor.values.length !== n * n * trace.model.heads) {
      throw new Error('这次没有取得完整的注意力权重，请重试。')
    }
    weights.push(Array.from({ length: trace.model.heads }, (_, head) => {
      const end = (head + 1) * n * n
      return tensor.values.slice(end - n, end)
    }))
  }
  return result!
}

// Total variation distance, aligned by position from the start of each sentence.
export function weightGap(a: readonly number[], b: readonly number[]) {
  let sum = 0
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    sum += Math.abs((a[i] ?? 0) - (b[i] ?? 0))
  }
  return Math.min(1, sum / 2)
}

export function largestGap([a, b]: readonly Comparison[]) {
  let best = { layer: 0, head: 0, gap: -1 }
  a.weights.forEach((rows, layer) => rows.forEach((row, head) => {
    const gap = weightGap(row, b.weights[layer][head])
    if (gap > best.gap) best = { layer, head, gap }
  }))
  return best
}

export async function writeNext(
  infer: Infer, text: string, parameters: SamplingParameters, round: number, signal: AbortSignal,
): Promise<Prediction> {
  signal.throwIfAborted()
  const trace = await infer(text, 0, signal)
  signal.throwIfAborted()
  if (trace.input.tokens.length >= maxTokens) {
    throw new Error(`输入已达 ${maxTokens} 个词块，请缩短开头。`)
  }
  const seed = (parameters.seed + round) % (REAL_MODEL_INPUT_LIMITS.seed.max + 1)
  const step = summarize(trace, { ...parameters, seed })
  let token = step.sampled.token
  // The worker provides a human-readable placeholder for whitespace. Never feed that label back.
  if (/^\[Whitespace (U\+[A-F0-9]{4,6} ?)+\]$/.test(token)) {
    token = token.slice(12, -1).split(' ').map((code) => String.fromCodePoint(parseInt(code.slice(2), 16))).join('')
  }
  if (step.sampled.tokenId === 50256 || token === '<|endoftext|>') {
    throw new Error('模型给出了结束标记，续写到这里。')
  }
  if (!token || token.includes('�') || /^\[Token \d+\]$/.test(token)) {
    throw new Error('下一个词块无法单独还原成文字，已保留前面的结果。')
  }
  return { ...step, sampled: { ...step.sampled, token } }
}
