import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { verticalSliceTrace as trace } from '../../content/traces/vertical-slice-trace'
import { sampleTraceCandidate } from '../../domain/sampling/sampling'
import { CompareLab } from './CompareLab'
import { WritingLab } from './WritingLab'
import { compareSentence, largestGap, pairs, sampleSettings, stories, weightGap, writeNext } from './prediction-data'

vi.mock('./LabStage', () => ({
  LabStage: ({ controls }: { controls: ReactNode }) => <div>{controls}</div>,
}))

const props = { trace, parameters: sampleSettings, reducedMotion: false, requestModel: vi.fn() }

describe('一词之差', () => {
  it('样本保留六层十二个头的末行，以及两边同一词块的完整词表概率', () => {
    for (const sample of pairs.flat()) {
      expect(sample.weights).toHaveLength(6)
      for (const layer of sample.weights) {
        expect(layer).toHaveLength(12)
        for (const row of layer) {
          expect(row).toHaveLength(sample.tokens.length)
          expect(row.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 5)
        }
      }
      for (const other of pairs.flat()) {
        for (const item of other.top.slice(0, 2)) expect(sample.probabilities[item.tokenId]).toBeGreaterThan(0)
      }
    }
    expect(largestGap(pairs[0])).toMatchObject({ layer: 4, head: 0 })
    expect(weightGap([1], [0.6, 0.4])).toBeCloseTo(0.4)
    expect(weightGap([0.1, 0.9], [0.1, 0.9])).toBe(0)
  })

  it('可以选择相同的句子作为对照，再切换预置例句', () => {
    render(<CompareLab {...props} />)
    fireEvent.change(screen.getByLabelText('句子 B'), { target: { value: 'The cat likes to' } })
    expect(screen.getByText('0%')).toBeVisible()
    fireEvent.click(screen.getByText('日出日落'))
    expect(screen.getByLabelText('观察层')).toHaveValue('5')
    expect(screen.getByLabelText('注意力头')).toHaveValue('11')
  })

  it('自定义输入逐层读取末行，取消后不再读取其余层', async () => {
    const controller = new AbortController()
    const infer = vi.fn(async () => ({ ...trace, model: { ...trace.model, layers: 2 } }))
    const result = await compareSentence(infer, 'sentence', sampleSettings, controller.signal, vi.fn())
    expect(result.weights[1][1]).toEqual([0.04, 0.08, 0.12, 0.16, 0.42, 0.18])
    expect(infer).toHaveBeenCalledTimes(2)
    const interrupted = compareSentence(infer, 'sentence', sampleSettings, controller.signal, vi.fn())
    controller.abort()
    await expect(interrupted).rejects.toMatchObject({ name: 'AbortError' })
    expect(infer).toHaveBeenCalledTimes(3)
  })
})

describe('接力写作', () => {
  it('每轮样本都能按其种子重现，并将新词块原样追加到下一轮输入', () => {
    for (const story of stories) {
      let text = story[0].text
      story.forEach((step, round) => {
        expect(step.text).toBe(text)
        expect(step.tokens.join('')).toBe(text)
        expect(step.seed).toBe(sampleSettings.seed + round)
        expect(sampleTraceCandidate(step.top, { ...sampleSettings, seed: step.seed })).toEqual(step.sampled)
        text += step.sampled.token
      })
    }
  })

  it('停止后保留已生成的词块，支持单步继续和回看', () => {
    render(<WritingLab {...props} />)
    fireEvent.click(screen.getByText('连续生成'))
    fireEvent.click(screen.getByText('停止生成'))
    return waitFor(() => screen.getByText('生成一个词块')).then(button => {
      fireEvent.click(button)
      fireEvent.click(screen.getByText('1 · is'))
      expect(screen.getByRole('status')).toHaveTextContent('第 1 / 2 轮')
      expect(screen.getByText('这一轮从「The blue sky」抽中「is」。')).toBeVisible()
    })
  })

  it('实时推理始终从末尾续写，保留词块里的空格', async () => {
    const infer = vi.fn(async (text: string) => ({ ...trace, input: { ...trace.input, text } }))
    render(<WritingLab {...props} infer={infer} />)
    fireEvent.change(screen.getByLabelText('选择开头'), { target: { value: '-1' } })
    fireEvent.change(screen.getByLabelText('英文开头'), { target: { value: 'Hello' } })
    fireEvent.click(screen.getByText('生成一个词块'))
    fireEvent.click(await screen.findByText('生成一个词块'))
    await screen.findByText('2 · .')
    expect(infer.mock.calls.map(([text]) => text)).toEqual(['Hello', 'Hello.'])
  })

  it('还原空白词块，并在第 12 个位置停止追加', async () => {
    const signal = new AbortController().signal
    const whitespace = { ...trace.output.candidates[0], token: '[Whitespace U+000A]' }
    const infer = async () => ({ ...trace, output: { ...trace.output, candidates: [whitespace] } })
    expect((await writeNext(infer, 'Hi', sampleSettings, 0, signal)).sampled.token).toBe('\n')
    await expect(writeNext(async () => ({
      ...trace, input: { ...trace.input, tokens: Array(12).fill('A') },
    }), 'Hi', sampleSettings, 2, signal)).rejects.toThrow('12 个词块')
  })
})
