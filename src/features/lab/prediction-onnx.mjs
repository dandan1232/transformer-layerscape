import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Tokenizer } from '@huggingface/tokenizers'
import * as ort from 'onnxruntime-node'
import { DISTILGPT2_RESOURCE_MANIFEST as model } from '../../platform/model-runtime/model-resources.ts'

function verified(path, resource) {
  const bytes = readFileSync(path)
  if (createHash('sha256').update(bytes).digest('hex') !== resource.sha256) {
    throw new Error(`Unexpected model file: ${path}`)
  }
  return bytes
}

function tokenizerFile(name) {
  return JSON.parse(verified(`.cache/wp30/${name}`, model.files.find((file) => file.path === name)))
}

export const tokenizer = new Tokenizer(tokenizerFile('tokenizer.json'), tokenizerFile('tokenizer_config.json'))
export const session = await ort.InferenceSession.create(
  verified('.cache/wp31/decoder_model_merged_quantized_instrumented.onnx', model.teachingTrace.artifact),
  { executionProviders: ['cpu'], intraOpNumThreads: 2 },
)
export const layers = Array.from({ length: 6 }, (_, i) => `trace.layer.${i}.attentionWeights`)

export function createFeeds(ids) {
  const n = ids.length
  const feeds = {
    input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, n]),
    attention_mask: new ort.Tensor('int64', BigInt64Array.from(ids, () => 1n), [1, n]),
    use_cache_branch: new ort.Tensor('bool', Uint8Array.of(0), [1]),
  }
  for (const layer of layers.keys()) {
    for (const key of ['key', 'value']) {
      feeds[`past_key_values.${layer}.${key}`] = new ort.Tensor('float32', new Float32Array(0), [1, 12, 0, 64])
    }
  }
  return feeds
}
