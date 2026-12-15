// From the repository root with the pinned WP30/WP31 cache and Node 22.20+:
// node src/features/lab/prediction-samples.mjs > src/features/lab/prediction-samples.json
import { DEFAULT_SAMPLING_PARAMETERS, sampleTraceCandidate } from '../../domain/sampling/sampling.ts'
import { DISTILGPT2_RESOURCE_MANIFEST as model } from '../../platform/model-runtime/model-resources.ts'
import { createFeeds, layers, session, tokenizer } from './prediction-onnx.mjs'

const decode = (id) => tokenizer.decode([id], { skip_special_tokens: false, clean_up_tokenization_spaces: false })
const sampling = DEFAULT_SAMPLING_PARAMETERS

async function predict(text, compare, round = 0) {
  const { ids } = tokenizer.encode(text, { add_special_tokens: false })
  const n = ids.length
  if (n >= model.runtime.maxInputTokens) throw new Error('Example too long')
  const feeds = createFeeds(ids)
  const result = await session.run(feeds, compare ? ['logits', ...layers] : ['logits'])
  const logits = result.logits.data.slice(-result.logits.dims.at(-1))
  const maximum = Math.max(...logits)
  const total = logits.reduce((sum, value) => sum + Math.exp(value - maximum), 0)
  // Top-k sampling needs only the leading logits. Raw probabilities still use the full vocabulary.
  const top = Array.from(logits.keys())
    .sort((a, b) => logits[b] - logits[a] || a - b)
    .slice(0, sampling.topK)
    .map((tokenId) => ({
      tokenId, token: decode(tokenId), logit: logits[tokenId],
      probability: Math.exp(logits[tokenId] - maximum) / total,
    }))
  const seed = sampling.seed + round
  const sampled = sampleTraceCandidate(top, { ...sampling, seed })
  const weights = compare ? layers.map((name) =>
    Array.from({ length: 12 }, (_, head) => {
      const end = (head + 1) * n * n
      return Array.from(result[name].data.slice(end - n, end), (weight) => Number(weight.toFixed(6)))
    }),
  ) : undefined
  const probabilities = compare ? (id) => Math.exp(logits[id] - maximum) / total : undefined
  return { text, tokens: ids.map(decode), top, sampled, seed, weights, probabilities }
}

try {
  const pairs = []
  for (const [a, b] of [
    ['The cat likes to', 'The dog likes to'],
    ['The sun rises in the', 'The sun sets in the'],
    ['The color of the sky is', 'The color of the grass is'],
  ]) {
    pairs.push([await predict(a, true), await predict(b, true)])
  }
  // Cross-comparison only looks up each example's two leading candidates.
  const ids = new Set(pairs.flat().flatMap(sentence => sentence.top.slice(0, 2).map(item => item.tokenId)))
  for (const sentence of pairs.flat()) {
    sentence.probabilities = Object.fromEntries([...ids].map(id => [id, sentence.probabilities(id)]))
  }
  const stories = []
  for (const prompt of ['The blue sky', 'The sun was', 'Every morning']) {
    const story = []
    let text = prompt
    for (let round = 0; round < 6; round++) {
      const step = await predict(text, false, round)
      story.push(step)
      text += step.sampled.token
    }
    stories.push(story)
  }
  process.stdout.write(JSON.stringify({ sampling, pairs, stories }) + '\n')
} finally {
  await session.release()
}
