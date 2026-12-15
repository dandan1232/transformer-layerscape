// Count one position once for its pair of K/V projections, including prefill.
// DistilGPT-2 uses full multi-head K and V, 6 layers, 768 values each per token.
export function cacheStats(prompt: number, appended: number, bits: 16 | 32) {
  const positions = prompt + appended
  const full = (appended + 1) * (prompt + positions) / 2
  const cached = positions
  const bytes = 2 * 6 * 768 * positions * (bits / 8)
  return { positions, full, cached, bytes, saved: 1 - cached / full }
}

export function cacheStep(progress: number, steps: number) {
  return Math.min(steps, Math.floor(progress * (steps + 1)))
}
