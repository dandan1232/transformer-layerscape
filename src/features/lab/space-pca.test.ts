import { describe, expect, it } from 'vitest'
import { verticalSliceTrace } from '../../content/traces/vertical-slice-trace'
import type { ModelTrace } from '../../domain/trace/trace'
import { activePart, layerOutput } from './anatomy-scene'
import { decodeCosines, nearest, projectCosines, readCosines } from './space-pca'
import { exampleCosines, exampleWords, presetCosines, presetSentence, presetWords } from './space-samples.ts'
import { createProjector } from './space-view'

describe('768 维余弦和三维投影', () => {
  it('在三维能完整表达的样本中保留原距离，并把坐标中心放在原点', () => {
    const matrix = decodeCosines(4, [0, 0, 0, -1, 0, 0])
    const { points, variance } = projectCosines(matrix)
    expect(variance).toBeCloseTo(1, 9)
    for (let k = 0; k < 3; ++k) expect(points.reduce((a, b) => a + b[k], 0)).toBeCloseTo(0, 9)
    for (const [i, p] of points.entries()) {
      for (const [j, q] of points.entries()) {
        const squaredDistance = p.reduce((s, x, k) => s + (x - q[k]) ** 2, 0)
        expect(squaredDistance).toBeCloseTo(2 - 2 * matrix[i][j], 8)
      }
    }
  })

  it('单个词块或完全重复的向量不会产生虚构距离或 NaN', () => {
    expect(projectCosines([[1]])).toEqual({ points: [[0, 0, 0]], variance: 0 })
    expect(projectCosines([[1, 1], [1, 1]]).variance).toBe(0)
    expect(nearest([[1]], 0)).toEqual([])
  })

  it('每层均有完整的词库和原句，近邻使用投影前的余弦', () => {
    expect(presetSentence).toBe(verticalSliceTrace.input.text)
    for (const [words, layers] of [[exampleWords, exampleCosines], [presetWords, presetCosines]] as const) {
      expect(layers).toHaveLength(7)
      for (const values of layers) {
        expect(values).toHaveLength(words.length * (words.length - 1) / 2)
        const { variance } = projectCosines(decodeCosines(words.length, values))
        expect(variance).toBeGreaterThan(0)
        expect(variance).toBeLessThanOrEqual(1)
      }
    }
    const [top] = nearest(decodeCosines(exampleWords.length, exampleCosines[0]), exampleWords.indexOf('cat'))
    expect(exampleWords[top.index]).toBe('dog')
    expect(top.value).toBeCloseTo(0.5669191, 6)
  })

  it('拒绝教学随机向量和错层结果，按完整向量计算实际余弦', () => {
    expect(readCosines(verticalSliceTrace, 0)).toBeNull()
    const trace: ModelTrace = {
      ...verticalSliceTrace, source: 'onnx',
      input: { text: 'a b', tokens: ['a', ' b'], tokenIds: [1, 2] },
      model: { ...verticalSliceTrace.model, hiddenSize: 2 },
      entities: { 'head:0': { id: 'head:0', kind: 'attention-head', label: '', layerIndex: 4 } },
      tensors: { 'tensor:block-output': {
        ...verticalSliceTrace.tensors['tensor:block-output'], shape: [1, 2, 2], values: [3, 4, 0, -6],
      } },
    }
    expect(readCosines(trace, 1)).toBeNull()
    expect(readCosines(trace, 5)?.[0][1]).toBeCloseTo(-0.8, 8)
  })
})

describe('透视相机与模型解剖', () => {
  it('近大远小，旋转后前后关系改变', () => {
    const project = createProjector({ yaw: 0, pitch: 0, zoom: 1 }, 0, 0, 100)
    expect(project([10, 0, 25]).x).toBeGreaterThan(project([10, 0, -25]).x)
    const rotated = createProjector({ yaw: Math.PI / 2, pitch: 0, zoom: 1 }, 0, 0, 100)
    expect(rotated([0, 0, 25]).x).toBeCloseTo(25)
  })

  it('讲解自动按顺序切换部件，点选后锁定，最终层输出到完整词表', () => {
    expect([0, 0.25, 0.5, 0.7, 1].map(p => activePart(p, null))).toEqual([0, 1, 2, 3, 4])
    expect(activePart(0.85, 2)).toBe(2)
    expect(layerOutput(5)).toContain('第 6 层')
    expect(layerOutput(6)).toContain('50,257')
  })
})
