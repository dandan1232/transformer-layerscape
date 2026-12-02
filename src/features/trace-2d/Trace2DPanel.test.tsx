import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { verticalSliceTrace } from '../../content/traces/vertical-slice-trace'
import { createExplorerStore } from '../../store/explorer-store'
import { Trace2DPanel } from './Trace2DPanel'

describe('二维计算视图', () => {
  it('真实前馈 LayerNorm 校验只说明形状和数值有效，不误报非零均值输出', () => {
    const store = createExplorerStore()
    const tensor = verticalSliceTrace.tensors['tensor:feed-forward-normalized']
    store.getState().setTrace({
      ...verticalSliceTrace,
      source: 'onnx',
      tensors: { ...verticalSliceTrace.tensors, [tensor.id]: { ...tensor, values: Array(48).fill(3) } },
    })
    store.getState().goToStep(8)
    render(<Trace2DPanel store={store} isActive />)

    const proof = screen.getByRole('region', { name: 'Residual 与 MLP 校验' })
    const label = within(proof).getByText('LayerNorm 输出')
    expect(label.closest('article')).toHaveAttribute('data-valid', 'true')
    expect(within(proof).getByText('形状与数值有效')).toBeInTheDocument()
    expect(within(proof).queryByText('LayerNorm 顺序')).not.toBeInTheDocument()
    expect(within(proof).queryByText('Residual → LN → MLP')).not.toBeInTheDocument()
  })

  it('高维模型图示展示动态维度、前八维预览及所选 Block 的 LayerNorm 输入', () => {
    const store = createExplorerStore()
    const { 'tensor:block-input': blockInput, ...otherTensors } = verticalSliceTrace.tensors
    const trace = {
      ...verticalSliceTrace,
      source: 'onnx' as const,
      model: { ...verticalSliceTrace.model, hiddenSize: 768, heads: 12 },
      input: { ...verticalSliceTrace.input, tokens: ['The', ' sky', ' is', ' blue'], tokenIds: [4, 7, 2, 11] },
      tensors: {
        ...otherTensors,
        'tensor:token-embedding': { ...otherTensors['tensor:token-embedding'], shape: [1, 4, 768], values: Array(4 * 768).fill(1) },
        'tensor:embedding': { ...otherTensors['tensor:embedding'], shape: [1, 4, 768], values: Array(4 * 768).fill(42) },
        'tensor:selected-block-input': { ...blockInput, id: 'tensor:selected-block-input', shape: [1, 4, 768], values: Array(4 * 768).fill(9) },
        'tensor:normalized': { ...otherTensors['tensor:normalized'], shape: [1, 4, 768], values: Array(4 * 768).fill(3) },
      },
    }
    store.getState().setTrace(trace)
    render(<Trace2DPanel store={store} isActive />)
    expect(screen.getByText('输入句子包含 4 个可选择的 Token。每个 Token 显示文本和对应的词表 ID。')).toBeInTheDocument()

    act(() => store.getState().goToStep(1))
    const embedding = screen.getByRole('group', { name: /^Token Embedding 查表图/ })
    expect(within(embedding).getByText('[1, 4, 768]')).toBeInTheDocument()
    expect(within(embedding).getByText(/展示前 8 \/ 768 维/)).toBeInTheDocument()
    expect(within(embedding).getAllByText(/^Token 内容，维度 \d+：/)).toHaveLength(8)

    act(() => store.getState().goToStep(3))
    const normalization = screen.getByRole('group', { name: /^LayerNorm 归一化前后分布图/ })
    expect(within(normalization).getByText('μ 9 · σ 0')).toBeInTheDocument()
    expect(within(normalization).getByText('μ 3 · σ 0')).toBeInTheDocument()
    expect(within(normalization).queryByText('μ 42 · σ 0')).not.toBeInTheDocument()
    expect(within(normalization).getByText(/μ、σ 仅统计这些展示维度/)).toBeInTheDocument()
    expect(screen.getByText(/输出不一定是零均值和单位方差/)).toBeInTheDocument()

    act(() => store.getState().goToStep(4))
    const projections = screen.getByRole('group', { name: /^Q、K、V 投影二维图/ })
    expect(within(projections).getByText('W_Q · [768, 768]')).toBeInTheDocument()
    expect(within(projections).getAllByText('→ [1, 12, 4, 64]')).toHaveLength(3)

    act(() => {
      store.getState().setTrace({ ...trace, tensors: { ...trace.tensors, 'tensor:selected-block-input': { ...trace.tensors['tensor:selected-block-input'], role: 'embedding' } } })
      store.getState().goToStep(3)
    })
    expect(screen.getByText('μ 42 · σ 0')).toBeInTheDocument()
  })

  it('选择真实模型的默认采样候选时联动动态输出实体 ID', async () => {
    const user = userEvent.setup()
    const store = createExplorerStore()
    store.getState().setTrace({
      ...verticalSliceTrace,
      source: 'onnx',
      entities: {
        ...verticalSliceTrace.entities,
        'output-token:77': { id: 'output-token:77', kind: 'output-token', label: '.' },
      },
      output: {
        ...verticalSliceTrace.output,
        sampledTokenId: 77,
        candidates: verticalSliceTrace.output.candidates.map((candidate) => candidate.tokenId === 12
          ? { ...candidate, tokenId: 77 }
          : candidate),
      },
    })
    store.getState().goToStep(12)
    render(<Trace2DPanel store={store} isActive />)

    await user.click(screen.getByRole('button', { name: '.，概率 17.5%，Logit 1.21' }))
    expect(store.getState().selectedEntityId).toBe('output-token:77')
  })

  it('Trace 未就绪时显示安全状态', () => {
    const store = createExplorerStore()
    render(<Trace2DPanel store={store} isActive />)

    expect(screen.getByRole('status')).toHaveTextContent('正在准备二维模型轨迹')
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('使用真实 Token、ID 和 Tensor 渲染输入步骤并支持键盘选择', async () => {
    const user = userEvent.setup()
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    render(<Trace2DPanel store={store} isActive />)

    expect(screen.getByRole('heading', { name: '把句子切成 Token' })).toBeVisible()
    expect(screen.getByRole('group', { name: /^Token 与 Embedding 二维图/ })).toBeVisible()
    expect(screen.getByText('input_ids')).toBeVisible()
    expect(screen.getByText('[1, 6]')).toBeVisible()

    const sky = screen.getByRole('button', { name: '选择 Token 2：sky，ID 7' })
    sky.focus()
    await user.keyboard('{Enter}')
    expect(store.getState()).toMatchObject({
      selectedTokenIndex: 1,
      selectedEntityId: 'token:1',
    })
  })

  it('步骤变化后展示 Q/K/V 投影与三项输出 Tensor', () => {
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    render(<Trace2DPanel store={store} isActive />)

    act(() => store.getState().goToStep(4))

    expect(screen.getByRole('heading', { name: '生成 Q、K、V' })).toBeVisible()
    expect(screen.getByRole('group', { name: /^Q、K、V 投影二维图/ })).toBeVisible()
    expect(
      screen.getByRole('group', { name: '可横向滚动的二维计算图' }),
    ).toHaveAttribute('aria-describedby', 'trace2d-scroll-hint')
    expect(screen.getByText('左右滑动查看完整计算图')).toBeInTheDocument()
    expect(screen.getByText('query')).toBeVisible()
    expect(screen.getByText('key')).toBeVisible()
    expect(screen.getByText('value')).toBeVisible()
    expect(
      within(screen.getByRole('region', { name: '当前步骤张量' })).getAllByText(
        '[1, 2, 6, 4]',
      ),
    ).toHaveLength(3)
  })

  it('对比 LayerNorm 前后的分布并允许切换 Token', async () => {
    const user = userEvent.setup()
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    store.getState().goToStep(3)
    render(<Trace2DPanel store={store} isActive />)

    expect(screen.getByRole('heading', { name: '稳定每个 Token 的数值尺度' })).toBeVisible()
    expect(
      screen.getByRole('group', { name: /^LayerNorm 归一化前后分布图/ }),
    ).toBeVisible()
    const tensors = screen.getByRole('region', { name: '当前步骤张量' })
    expect(within(tensors).getByText('hidden_input')).toBeVisible()
    expect(within(tensors).getByText('normalized_hidden')).toBeVisible()

    await user.click(
      screen.getByRole('button', { name: '选择 Token 4：deep，查看 LayerNorm' }),
    )
    expect(store.getState().selectedTokenIndex).toBe(3)
  })

  it('逐维展示 Token 与 Position Embedding 的相加过程', async () => {
    const user = userEvent.setup()
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    store.getState().goToStep(2)
    render(<Trace2DPanel store={store} isActive />)

    expect(screen.getByRole('heading', { name: '加入 Token 的位置信息' })).toBeVisible()
    expect(
      screen.getByRole('group', {
        name: /^Token Embedding 与 Position Embedding 相加图/,
      }),
    ).toBeVisible()
    const tensors = screen.getByRole('region', { name: '当前步骤张量' })
    expect(within(tensors).getByText('token_embedding')).toBeVisible()
    expect(within(tensors).getByText('position_embedding')).toBeVisible()
    expect(within(tensors).getByText('hidden_input')).toBeVisible()

    await user.click(
      screen.getByRole('button', { name: '选择 Token 4：deep，查看 Embedding' }),
    )
    expect(store.getState().selectedTokenIndex).toBe(3)
  })

  it('注意力矩阵支持局部展开、跨 Head 对比与真实权重切换', async () => {
    const user = userEvent.setup()
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    store.getState().goToStep(5)
    render(<Trace2DPanel store={store} isActive />)

    expect(screen.getByText('局部展开 · blue → and')).toBeVisible()
    expect(screen.getByText('H1 0.22 · H2 0.42')).toBeVisible()
    const proof = screen.getByRole('region', { name: '多头注意力校验' })
    expect(within(proof).getByText('因果掩码')).toBeVisible()
    expect(within(proof).getByText('Softmax · dim = −1')).toBeVisible()
    expect(within(proof).getByText('12 / 12 行 Σ = 1')).toBeVisible()
    expect(within(proof).getByText('Head 拼接')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Head 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await user.click(
      screen.getByRole('button', { name: 'deep 读取 sky：权重 0.23' }),
    )
    expect(screen.getByText('局部展开 · deep → sky')).toBeVisible()
    expect(screen.getByText('H1 0.23 · H2 0.15')).toBeVisible()
    expect(store.getState().selectedTokenIndex).toBe(3)

    await user.click(screen.getByRole('button', { name: 'Head 2' }))
    expect(store.getState().selectedHeadIndex).toBe(1)
    expect(screen.getByRole('group', { name: /^Attention Head 2 权重矩阵/ })).toBeVisible()

    await user.click(
      screen.getByRole('button', { name: 'blue 读取 and：权重 0.42' }),
    )
    expect(store.getState().selectedTokenIndex).toBe(5)
  })

  it('多头加权结果展示每个 Head 的输出与拼接后的隐藏向量', () => {
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    store.getState().goToStep(6)
    render(<Trace2DPanel store={store} isActive />)

    const tensors = screen.getByRole('region', { name: '当前步骤张量' })
    const outputs = within(tensors).getByRole('heading', { name: '输出' }).parentElement!
    expect(within(outputs).getByText('head_output')).toBeVisible()
    expect(within(outputs).getByText('[1, 2, 6, 4]')).toBeVisible()
    expect(within(outputs).getByText('attention_output')).toBeVisible()
    expect(within(outputs).getByText('[1, 6, 8]')).toBeVisible()
    expect(screen.getByText(/2 个 4 维结果拼接回 8 维隐藏向量/)).toBeVisible()
  })

  it('展示两条残差、Pre-Norm 顺序与 MLP 四倍扩维', async () => {
    const user = userEvent.setup()
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    store.getState().goToStep(9)
    render(<Trace2DPanel store={store} isActive />)

    expect(screen.getByRole('heading', { name: '先扩维，再筛选信息' })).toBeVisible()
    expect(
      screen.getByRole('group', { name: /^Residual 与 MLP 计算路径图/ }),
    ).toBeVisible()
    const proof = screen.getByRole('region', { name: 'Residual 与 MLP 校验' })
    expect(within(proof).getByText('Attention 残差')).toBeVisible()
    expect(within(proof).getByText('Residual → LN → MLP')).toBeVisible()
    expect(within(proof).getByText('8D → 32D → 8D')).toBeVisible()
    expect(within(proof).getByText('Block 残差')).toBeVisible()
    const tensors = screen.getByRole('region', { name: '当前步骤张量' })
    expect(within(tensors).getByText('mlp_expanded')).toBeVisible()
    expect(within(tensors).getByText('mlp_gelu')).toBeVisible()
    expect(within(tensors).getByText('mlp_output')).toBeVisible()
    expect(within(tensors).getAllByText('[1, 6, 32]')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'RESIDUAL 02：＋' }))
    expect(store.getState().selectedEntityId).toBe('operation:residual-mlp')
  })

  it('输出视图绘制候选概率并允许选择采样结果', async () => {
    const user = userEvent.setup()
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    store.getState().goToStep(12)
    render(<Trace2DPanel store={store} isActive />)

    expect(screen.getByRole('group', { name: /^输出候选概率图/ })).toBeVisible()
    expect(screen.getAllByText('17.5%').length).toBeGreaterThan(0)
    expect(screen.queryByText('已采样')).not.toBeInTheDocument()

    const temperature = screen.getByRole('slider', { name: /Temperature/ })
    fireEvent.change(temperature, { target: { value: '0.2' } })
    expect(screen.getAllByText('66.7%').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: '恢复默认' }))
    expect(screen.getAllByText('17.5%').length).toBeGreaterThan(0)

    await user.click(
      screen.getByRole('button', { name: 'horizon，概率 13.6%，Logit 0.96' }),
    )
    expect(store.getState().selectedEntityId).toBe('operation:output')

    await user.click(
      screen.getByRole('button', { name: '.，概率 17.5%，Logit 1.21' }),
    )
    expect(store.getState().selectedEntityId).toBe('output-token:12')

    await user.click(screen.getByRole('button', { name: '跳到第 14 步：选出下一个 Token' }))
    expect(store.getState().currentStepIndex).toBe(13)
    expect(screen.getByRole('heading', { name: '选出下一个 Token' })).toBeVisible()
    const samplingLab = screen.getByRole('region', { name: '采样实验' })
    expect(within(samplingLab).getByRole('slider', { name: /Top-k/ })).toBeVisible()
    expect(within(samplingLab).getByRole('slider', { name: /Top-p/ })).toBeVisible()
    expect(within(samplingLab).getByRole('spinbutton', { name: /Seed/ })).toHaveValue(7)
    expect(screen.getByText('已采样')).toBeVisible()

    fireEvent.change(within(samplingLab).getByRole('slider', { name: /Top-k/ }), {
      target: { value: '1' },
    })
    expect(within(samplingLab).getByText('1 / 16')).toBeVisible()
    expect(screen.getAllByText('100.0%').length).toBeGreaterThan(0)
  })

  it('保留同一轨迹的采样基准，恢复默认时锁住 Seed，换轨迹后清除', async () => {
    const user = userEvent.setup()
    const store = createExplorerStore()
    store.getState().setTrace(verticalSliceTrace)
    store.getState().goToStep(13)
    render(<Trace2DPanel store={store} isActive />)

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Seed' }), { target: { value: '9' } })
    fireEvent.change(screen.getByRole('slider', { name: 'Temperature' }), { target: { value: '0.5' } })
    await user.click(screen.getByRole('button', { name: '固定为基准' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Temperature' }), { target: { value: '1.5' } })

    const comparison = within(screen.getByRole('table', { name: '采样结果对比' }))
    const punctuation = within(comparison.getByRole('rowheader', { name: '“.”' }).closest('tr')!)
    expect(punctuation.getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['42.32%', '25.89%'])
    expect(comparison.getByText('未入选')).toBeVisible()

    act(() => store.getState().goToStep(12))
    expect(screen.queryByRole('table', { name: '采样结果对比' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '恢复默认' }))
    act(() => store.getState().goToStep(13))
    expect(screen.getByRole('table', { name: '采样结果对比' })).toBeVisible()
    expect(screen.getByRole('spinbutton', { name: 'Seed' })).toBeDisabled()
    expect(screen.getByRole('spinbutton', { name: 'Seed' })).toHaveValue(9)

    act(() => {
      store.getState().setTrace({ ...verticalSliceTrace, source: 'onnx' })
      store.getState().goToStep(13)
    })
    expect(screen.queryByRole('table', { name: '采样结果对比' })).not.toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'Seed' })).toBeEnabled()
    expect(screen.getByRole('spinbutton', { name: 'Seed' })).toHaveValue(7)
  })
})
