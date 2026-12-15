import type { ModelTrace } from '../../domain/trace/trace'

export type Vector = readonly [number, number, number]

export function decodeCosines(size: number, packed: number[]) {
  return Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) => {
      const row = Math.max(i, j)
      return i === j ? 1 : packed[row * (row - 1) / 2 + Math.min(i, j)]
    }),
  )
}

export function readCosines(trace: ModelTrace, layer: number) {
  if (trace.source !== 'onnx') return null
  if (layer > 0 && layer !== (trace.entities['head:0']?.layerIndex ?? -1) + 1) return null
  const tensor = trace.tensors[layer === 0 ? 'tensor:token-embedding' : 'tensor:block-output']
  const width = trace.model.hiddenSize
  if (tensor?.sampleMethod !== 'full' || tensor.values.length !== trace.input.tokens.length * width) {
    return null
  }
  const rows = trace.input.tokens.map((_, i) => {
    const values = tensor.values.slice(i * width, (i + 1) * width)
    const length = Math.hypot(...values)
    return values.map(value => value / length)
  })
  if (rows.some(row => row.some(v => !Number.isFinite(v)))) return null
  return rows.map(a => rows.map(b =>
    Math.min(1, Math.max(-1, a.reduce((sum, value, k) => sum + value * b[k], 0))),
  ))
}

// PCA of unit vectors via the centered Gram matrix. A Jacobi eigensolver is
// small here (at most 24 samples) and handles tied and rank-deficient inputs.
export function projectCosines(cosines: number[][]) {
  const n = cosines.length
  const means = cosines.map(row => row.reduce((a, b) => a + b, 0) / n)
  const mean = means.reduce((a, b) => a + b, 0) / n
  const matrix = cosines.map((row, i) => row.map((v, j) => v - means[i] - means[j] + mean))
  const basis = matrix.map((row, i) => row.map((_, j) => Number(i === j)))
  for (let pass = 0; pass < 24; pass++) {
    let changed = false
    for (let i = 0; i < n; ++i) {
      for (let j = i + 1; j < n; ++j) {
        const cross = matrix[i][j]
        if (Math.abs(cross) < 1e-11) continue
        changed = true
        const angle = Math.atan2(2 * cross, matrix[i][i] - matrix[j][j]) / 2
        const c = Math.cos(angle)
        const s = Math.sin(angle)
        for (const rows of [matrix, basis]) {
          for (const row of rows) {
            const x = row[i]
            row[i] = c * x + s * row[j]
            row[j] = c * row[j] - s * x
          }
        }
        for (let k = 0; k < n; ++k) {
          const x = matrix[i][k]
          matrix[i][k] = c * x + s * matrix[j][k]
          matrix[j][k] = c * matrix[j][k] - s * x
        }
      }
    }
    if (!changed) break
  }
  const axes = matrix.map((row, i) => ({ index: i, value: Math.max(0, row[i]) }))
    .sort((a, b) => b.value - a.value)
  const total = axes.reduce((sum, a) => sum + a.value, 0)
  const first = axes.slice(0, 3)
  const points = basis.map(row => {
    const point: [number, number, number] = [0, 0, 0]
    first.forEach(({ index, value }, k) => { point[k] = row[index] * Math.sqrt(value) })
    return point
  })
  return {
    points,
    variance: total > 1e-10 ? first.reduce((sum, a) => sum + a.value, 0) / total : 0,
  }
}

export function nearest(cosines: number[][], index: number) {
  return cosines[index].map((value, i) => ({ index: i, value }))
    .filter(item => item.index !== index)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3)
}
