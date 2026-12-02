import {
  normalizeSamplingParameters,
  type SamplingParameters,
  type SamplingSettings,
} from '../../domain/sampling/sampling'
import type { ModelTrace } from '../../domain/trace/trace'

export const SAMPLING_SHARE_PARAM = 'sampling'

function encodeParameters({ temperature, topK, topP, seed }: SamplingParameters) {
  return [temperature, topK, topP, seed].join(',')
}

function decodeParameters(value: string, candidateCount: number): SamplingParameters | null {
  const fields = value.split(',')
  if (fields.length !== 4 || fields.some((field) => !/^\d+(?:\.\d+)?$/.test(field))) return null

  const [temperature, topK, topP, seed] = fields.map(Number)
  const parameters = { temperature, topK, topP, seed }
  const normalized = normalizeSamplingParameters(parameters, candidateCount)
  return encodeParameters(normalized) === value ? parameters : null
}

export function encodeSamplingShare(trace: ModelTrace, settings: SamplingSettings | null) {
  if (trace.source !== 'preset' || !settings?.baseline) return null
  return ['v1', trace.metadata.id, encodeParameters(settings.baseline), encodeParameters(settings.current)].join('~')
}

export function decodeSamplingShare(value: string, trace: ModelTrace): SamplingSettings | null {
  if (trace.source !== 'preset' || value.length > 200) return null
  const [version, caseId, baselineValue, currentValue, extra] = value.split('~')
  if (version !== 'v1' || caseId !== trace.metadata.id || !baselineValue || !currentValue || extra !== undefined) return null

  const candidateCount = trace.output.candidates.length
  const baseline = decodeParameters(baselineValue, candidateCount)
  const current = decodeParameters(currentValue, candidateCount)
  if (!baseline || !current || baseline.seed !== current.seed) return null
  return { baseline, current }
}
