import { describe, expect, it } from 'vitest'
import { verticalSliceTrace as trace } from '../../content/traces/vertical-slice-trace'
import { shotSeconds } from './film'
import { createJourney, journeyShots } from './journey'

describe('词块第一人称穿越', () => {
  it('五幕跟随最后一个词块，按选定的头读取整句', () => {
    const journey = createJourney(trace, 1)
    expect(journeyShots.length * shotSeconds).toBe(25)
    expect(journey.captions).toHaveLength(journeyShots.length)
    expect(journey).toMatchObject({
      token: 'blue', tokenId: 11, layer: 1, layers: 1, hidden: 8, expanded: 32, heads: 2, vocab: 16,
    })
    expect(journey.vector).toEqual(trace.tensors['tensor:embedding'].values.slice(-8))
    expect(journey.attention).toMatchObject({ query: 5, head: 1, masked: 0 })
    expect(journey.captions[1]).toContain('「and」，权重为 42%')
    expect(journey.sampled.tokenId).toBe(trace.output.sampledTokenId)
  })

  it('筛选只剩一项时不补入已排除的候选', () => {
    const journey = createJourney(trace, 0, { ...trace.output.defaultSampling, topK: 1 })
    expect(journey.eligibleCount).toBe(1)
    expect(journey.candidates).toEqual([journey.sampled])
    expect(journey.sampled.probability).toBe(1)
    expect(journey.captions[4]).toContain('100%')
  })

  it('按当前种子揭晓前三名以外的结果，概率按筛选后的分布计算', () => {
    const journey = createJourney(trace, 0, { ...trace.output.defaultSampling, seed: 4 })
    expect(journey.candidates.map((candidate) => candidate.tokenId)).toEqual([12, 11, 13])
    expect(journey.sampled.token).toBe(' above')
    expect(journey.captions[4]).toContain('「above」')
    expect(journey.captions[4]).toContain('12.7%')
  })

  it('真实模型使用记录的层和头，只截取末词向量的前八维', () => {
    const journey = createJourney({
      ...trace,
      source: 'onnx',
      model: { ...trace.model, layers: 6, heads: 12, hiddenSize: 768 },
      input: { text: 'Hi there', tokens: ['Hi', ' there'], tokenIds: [1, 2] },
      entities: { 'head:11': { ...trace.entities['head:1'], id: 'head:11', headIndex: 11, layerIndex: 4 } },
      tensors: {
        ...trace.tensors,
        'tensor:embedding': {
          ...trace.tensors['tensor:embedding'], shape: [1, 2, 768],
          values: Array.from({ length: 1536 }, (_, index) => index),
        },
        'tensor:attention-weights': {
          ...trace.tensors['tensor:attention-weights'], shape: [1, 12, 2, 2],
          values: Array.from({ length: 12 }, () => [1, 0, 0.8, 0.2]).flat(),
        },
        'tensor:mlp-expanded': { ...trace.tensors['tensor:mlp-expanded'], shape: [1, 2, 3072] },
      },
    }, 11)
    expect(journey).toMatchObject({ layer: 5, layers: 6, heads: 12, hidden: 768, expanded: 3072 })
    expect(journey.vector).toEqual([768, 769, 770, 771, 772, 773, 774, 775])
    expect(journey.attention.dimensions).toBe(64)
    expect(journey.captions[1]).toContain('第 5 层的第 12 个头')
    expect(journey.captions[3]).toContain('全部 6 层')
  })

  it('缺少候选时不虚构下一个词块', () => {
    expect(() => createJourney({
      ...trace, output: { ...trace.output, candidates: [] },
    }, 0)).toThrow('没有可供抽取的候选词块')
  })
})
