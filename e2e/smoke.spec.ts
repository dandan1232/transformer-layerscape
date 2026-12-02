import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('transformer-layerscape:tour-dismissed', 'true')
  })
})

test('分享链接在首次访问和已有进度时都恢复指定步骤', async ({ page }) => {
  await page.goto('/?step=7&mode=explore&from=share#main-content')
  await expect(page.getByText('步骤 08 / 14')).toBeVisible()
  await expect(page.getByRole('button', { name: '自由探索' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/from=share/)
  await expect(page).toHaveURL(/#main-content$/)

  await page.goto('/?step=4&mode=guided')
  await expect(page.getByText('步骤 05 / 14')).toBeVisible()
  await expect(page.getByRole('button', { name: '引导学习' })).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(page.getByText('步骤 05 / 14')).toBeVisible()
})

test('分享采样实验后，窄屏首次打开可恢复对比', async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    let clipboardText = ''
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => { clipboardText = text },
        readText: async () => clipboardText,
      },
    })
  })
  await page.goto('/?step=13&mode=guided&from=share#main-content')
  await page.getByRole('tab', { name: '二维计算' }).click()
  const samplingLab = page.getByRole('region', { name: '采样实验' })
  const temperature = samplingLab.getByRole('slider', { name: 'Temperature' })
  await temperature.fill('0.5')
  await samplingLab.getByRole('button', { name: '固定为基准' }).click()
  await temperature.fill('1.5')

  const share = page.getByRole('button', { name: '复制当前视图链接' })
  await share.click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).not.toBe('')
  const sharedUrl = new URL(await page.evaluate(() => navigator.clipboard.readText()))
  expect(sharedUrl.searchParams.get('sampling')).toBeTruthy()
  expect(sharedUrl.searchParams.get('from')).toBe('share')
  expect(sharedUrl.hash).toBe('#main-content')

  const recipientContext = await browser.newContext({ viewport: { width: 360, height: 800 } })
  try {
    const recipient = await recipientContext.newPage()
    await recipient.addInitScript(() => {
      localStorage.setItem('transformer-layerscape:tour-dismissed', 'true')
    })
    await recipient.goto(sharedUrl.href)
    await expect(recipient.getByRole('tab', { name: '二维计算' })).toHaveAttribute('aria-selected', 'true')
    const comparison = recipient.getByRole('table', { name: '采样结果对比' })
    const candidateCount = comparison.getByRole('row').filter({
      has: recipient.getByRole('rowheader', { name: '候选数量' }),
    })
    await expect(candidateCount.getByRole('cell')).toHaveText(['4 / 16', '5 / 16'])
    const seed = recipient.getByRole('spinbutton', { name: 'Seed' })
    await expect(seed).toHaveValue('7')
    await expect(seed).toBeDisabled()
  } finally {
    await recipientContext.close()
  }

  await samplingLab.getByRole('button', { name: '清除基准' }).click()
  await share.click()
  await expect.poll(() => page.evaluate(async () => {
    const copiedUrl = new URL(await navigator.clipboard.readText())
    return copiedUrl.searchParams.has('sampling')
  })).toBe(false)
})

test('窄屏章末练习可跳过，错题刷新后可回顾并重答', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/?step=2&mode=guided')
  const quiz = page.getByRole('region', { name: '章末小练习' })
  const review = page.getByRole('region', { name: '错题回顾' })
  await expect(quiz).toBeVisible()
  await expect(quiz.getByRole('radio')).toHaveCount(3)
  await expect(page.getByRole('button', { name: '下一项' })).toBeEnabled()

  await page.getByRole('button', { name: '下一项' }).click()
  await expect(page.getByText('步骤 04 / 14')).toBeVisible()
  await expect(quiz).toHaveCount(0)

  await page.getByRole('button', { name: '上一项' }).click()
  await expect(quiz).toBeVisible()
  await expect(quiz.locator('input:checked')).toHaveCount(0)
  await expect(review).toHaveCount(0)

  await page.goto('/?step=6&mode=guided')
  const question = '使用因果注意力时，当前位置可以读取哪些内容？'
  const wrongOption = quiz.getByRole('radio', { name: '只能读取自己' })
  const reviewButton = review.getByRole('button', { name: `复习：${question}` })
  await wrongOption.check()
  await expect(quiz.getByRole('status')).toContainText('再想一想。')
  await expect(review).toContainText(question)
  await expect(reviewButton).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await page.reload()
  await expect(wrongOption).toBeChecked()
  await expect(quiz.getByRole('status')).toContainText('当前位置也能读取之前已经出现的词块')
  await reviewButton.click()
  await expect(page.getByText('步骤 06 / 14')).toBeVisible()
  await expect(page.getByRole('heading', { name: '不让当前位置偷看未来' })).toBeFocused()

  await page.getByRole('button', { name: '下一项' }).click()
  await expect(wrongOption).toBeChecked()
  await quiz.getByRole('radio', { name: '自己和之前的位置' }).check()
  await expect(quiz.getByRole('status')).toContainText('答对了。')
  await expect(review).toHaveCount(0)

  await page.reload()
  await expect(quiz.getByRole('radio', { name: '自己和之前的位置' })).toBeChecked()
  await expect(review).toHaveCount(0)
})

test('学习快捷键控制步骤和播放且不会抢占表单按键', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByText('步骤 01 / 14')).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText('步骤 02 / 14')).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByText('步骤 01 / 14')).toBeVisible()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: '暂停计算过程' })).toBeVisible()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: '播放计算过程' })).toBeVisible()
  await page.keyboard.press('2')
  await expect(page.getByRole('tab', { name: '二维计算' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('1')
  await expect(page.getByRole('tab', { name: '课程' })).toHaveAttribute('aria-selected', 'true')

  const scrubber = page.getByRole('slider', { name: '定位模型计算步骤' })
  await scrubber.focus()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText('步骤 02 / 14')).toBeVisible()
  await page.keyboard.press('2')
  await expect(page.getByRole('tab', { name: '课程' })).toHaveAttribute('aria-selected', 'true')
})

test('预置课程完成 next-token prediction 主路径', async ({ page }) => {
  await page.goto('/')

  await expect(page).toHaveTitle(/Transformer LayerScape/)
  await expect(
    page.getByRole('heading', { name: '把句子切成模型的词块' }),
  ).toBeVisible()

  await expect(page.getByText('步骤 01 / 14')).toBeVisible()
  const scrubber = page.getByRole('slider', { name: '定位模型计算步骤' })
  await scrubber.focus()
  await page.keyboard.press('End')
  await expect(page.getByText('步骤 14 / 14')).toBeVisible()
  await page.keyboard.press('Home')
  await expect(page.getByText('步骤 01 / 14')).toBeVisible()

  await page.getByRole('button', { name: '下一项' }).click()
  await expect(
    page.getByRole('heading', { name: '把编号换成可以计算的向量' }),
  ).toBeVisible()
  await expect(page.getByText('步骤 02 / 14')).toBeVisible()
  await page.getByRole('button', { name: '上一项' }).click()
  await expect(page.getByText('步骤 01 / 14')).toBeVisible()

  await page.getByRole('button', { name: '下一步' }).click()
  await expect(page.getByText('步骤 02 / 14')).toBeVisible()
  await expect(page.getByRole('heading', { name: '查找 Token 向量' })).toBeVisible()

  await page.getByRole('button', { name: '下一项' }).click()
  await expect(
    page.getByRole('heading', { name: '告诉模型每个 Token 排在第几位' }),
  ).toBeVisible()
  await expect(page.getByText('步骤 03 / 14')).toBeVisible()
  await expect(
    page.getByRole('group', {
      name: /^Token Embedding 与 Position Embedding 相加图/,
    }),
  ).toBeVisible()
  const positionEmbedding = page.getByRole('button', {
    name: '三维实体：Position Embedding',
  })
  await positionEmbedding.click()
  await expect(positionEmbedding).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: '播放计算过程' }).click()
  await expect(page.getByRole('button', { name: '暂停计算过程' })).toBeVisible()
  await page.getByRole('button', { name: '重置' }).click()
  await expect(page.getByText('步骤 01 / 14')).toBeVisible()

  await page.getByRole('button', { name: '跳到Attention章节' }).click()
  await expect(page.getByRole('heading', { name: '先把每个 Token 调到稳定尺度' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '稳定每个 Token 的数值尺度' })).toBeVisible()
  await expect(page.getByRole('group', { name: /^LayerNorm 归一化前后分布图/ })).toBeVisible()
  const layerNorm = page.getByRole('button', { name: '三维实体：LayerNorm' })
  await layerNorm.click()
  await expect(layerNorm).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '下一项' }).click()
  await expect(page.getByRole('heading', { name: '为信息准备三种角色' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '生成 Q、K、V' })).toBeVisible()
  await expect(page.getByRole('group', { name: /^Q、K、V 投影二维图/ })).toBeVisible()

  await page.getByRole('button', { name: '跳到第 6 步：遮住未来 Token' }).click()
  await expect(page.getByRole('group', { name: /^Attention Head 1 权重矩阵/ })).toBeVisible()
  const attentionProof = page.getByRole('region', { name: '多头注意力校验' })
  await expect(attentionProof).toContainText('12 / 12 行 Σ = 1')
  await expect(attentionProof).toContainText('2 × 4D → 8D')
  await expect(page.getByText('局部展开 · blue → and')).toBeVisible()
  await page.getByRole('button', { name: 'deep 读取 sky：权重 0.23' }).click()
  await expect(page.getByText('H1 0.23 · H2 0.15')).toBeVisible()
  await page.getByRole('button', { name: 'Head 2', exact: true }).click()
  await expect(page.getByRole('group', { name: /^Attention Head 2 权重矩阵/ })).toBeVisible()
  const concatButton = page.getByRole('button', { name: '三维实体：Multi-Head Concat' })
  await concatButton.click()
  await expect(concatButton).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '重置' }).click()
  await expect(page.getByText('步骤 04 / 14')).toBeVisible()

  await page.getByRole('button', { name: '跳到第 10 步：先扩维，再筛选信息' }).click()
  await expect(page.getByRole('group', { name: /^Residual 与 MLP 计算路径图/ })).toBeVisible()
  const blockProof = page.getByRole('region', { name: 'Residual 与 MLP 校验' })
  await expect(blockProof).toContainText('Residual → LN → MLP')
  await expect(blockProof).toContainText('8D → 32D → 8D')
  const mlpButton = page.getByRole('button', { name: '三维实体：Feed-Forward MLP' })
  await mlpButton.click()
  await expect(mlpButton).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: '跳到第 13 步：把分数变成概率' }).click()
  await expect(page.getByRole('group', { name: /^输出候选概率图/ })).toBeVisible()
  await expect(page.getByText('17.5%').first()).toBeVisible()
  await page.getByRole('slider', { name: 'Temperature' }).fill('0.2')
  await expect(page.getByText('66.7%').first()).toBeVisible()
  await page.getByRole('button', { name: '恢复默认' }).click()

  await page.getByRole('button', { name: '跳到第 14 步：选出下一个 Token' }).click()
  const samplingLab = page.getByRole('region', { name: '采样实验' })
  const temperature = samplingLab.getByRole('slider', { name: 'Temperature' })
  const seed = samplingLab.getByRole('spinbutton', { name: 'Seed' })
  await expect(samplingLab.getByRole('slider', { name: 'Top-k' })).toBeVisible()
  await expect(samplingLab.getByRole('slider', { name: 'Top-p' })).toBeVisible()
  await expect(seed).toHaveValue('7')

  await temperature.fill('0.5')
  await samplingLab.getByRole('button', { name: '固定为基准' }).click()
  await expect(seed).toBeDisabled()

  const comparison = samplingLab.getByRole('table', { name: '采样结果对比' })
  await expect(comparison.getByRole('columnheader', { name: '基准' })).toBeVisible()
  await expect(comparison.getByRole('columnheader', { name: '当前' })).toBeVisible()
  await expect(comparison.getByRole('rowheader', { name: '抽中词块' })).toBeVisible()
  const candidateCount = comparison.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: '候选数量' }),
  })
  await expect(candidateCount.getByRole('cell')).toHaveText(['4 / 16', '4 / 16'])
  await temperature.fill('1.5')
  await expect(candidateCount.getByRole('cell')).toHaveText(['4 / 16', '5 / 16'])
  await expect(seed).toHaveValue('7')

  await samplingLab.getByRole('button', { name: '清除基准' }).click()
  await expect(comparison).toHaveCount(0)
  await expect(seed).toBeEnabled()
  await samplingLab.getByRole('slider', { name: 'Top-k' }).fill('1')
  await expect(samplingLab).toContainText('候选池 1 / 16')
  await expect(page.getByText('100.0%').first()).toBeVisible()

  await page.getByRole('button', { name: '跳到Attention章节' }).click()
  await page.getByRole('button', { name: '下一项' }).click()
  await page.getByText('深入理解：线性投影').click()
  await expect(page.getByText('Q = X̂W_Q，K = X̂W_K，V = X̂W_V')).toBeVisible()
})

test('自由探索跨步骤联动实体并能返回课程锚点', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('步骤 01 / 14')).toBeVisible()
  await page.getByRole('button', { name: '跳到Attention章节' }).click()
  await expect(page.getByText('步骤 04 / 14')).toBeVisible()

  await page.getByRole('button', { name: '自由探索' }).click()
  const dock = page.getByRole('complementary', { name: '自由探索台' })
  await expect(dock).toContainText('课程锚点 04')

  await dock.getByRole('combobox', { name: '选择算子' }).selectOption('12')
  await expect(page.getByText('步骤 13 / 14')).toBeVisible()

  await dock.getByRole('button', { name: '探索 Attention Head 2' }).click()
  await expect(page.getByText('步骤 06 / 14')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Head 2', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await dock.getByRole('combobox', { name: '选择 Token' }).selectOption('2')
  await expect(page.getByText('步骤 01 / 14')).toBeVisible()
  await expect(page.getByRole('button', { name: '选择 Token 3：is，ID 2' })).toBeVisible()

  await dock.getByRole('button', { name: '回到课程当前位置' }).click()
  await expect(page.getByText('步骤 04 / 14')).toBeVisible()
  await expect(dock).not.toBeVisible()
})

test('真实三维场景可以旋转、复位并与二维 Head 选择联动', async ({ page }) => {
  await page.goto('/')

  const scene = page.getByRole('img', {
    name: '可旋转的 Transformer 三维模型空间',
  })
  await expect(scene).toBeVisible()
  await page.getByRole('button', { name: '跳到第 6 步：遮住未来 Token' }).click()
  await expect(page.getByRole('group', { name: /^Attention Head 1 权重矩阵/ })).toBeVisible()

  const head2 = page.getByRole('button', {
    name: '三维实体：Attention Head 2',
  })
  await head2.click()
  await expect(head2).toHaveAttribute('aria-pressed', 'true')
  await expect(
    page.getByRole('button', { name: 'Head 2', exact: true }),
  ).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'blue 读取 and：权重 0.42' }).click()
  await expect(
    page.getByRole('button', { name: '三维实体：Token 6 blue' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('complementary', { name: '当前联动焦点' })).toContainText(
    'blue',
  )

  const bounds = await scene.boundingBox()
  expect(bounds).not.toBeNull()
  if (bounds) {
    await page.mouse.move(bounds.x + bounds.width * 0.5, bounds.y + bounds.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(bounds.x + bounds.width * 0.62, bounds.y + bounds.height * 0.42)
    await page.mouse.up()
  }

  const resetCamera = page.getByRole('button', { name: '返回讲解视角' })
  await expect(resetCamera).toBeEnabled()
  await expect(page.locator('.scene3d-readout')).toContainText('手动观察')
  await resetCamera.click()
  await expect(resetCamera).toBeDisabled()
  await expect(page.locator('.scene3d-readout')).toContainText('讲解视角')
})

test('WebGL Context 丢失后保留进度并支持重建或切换二维', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '跳到第 6 步：遮住未来 Token' }).click()

  const loseReadyContext = async () => {
    const scene = page.getByRole('img', { name: '可旋转的 Transformer 三维模型空间' })
    await expect(scene).toHaveAttribute('data-scene-ready', 'true')
    await expect(scene).toHaveAttribute('aria-busy', 'false')
    const canvas = page.locator('canvas[data-context-listener="ready"]')
    await expect(canvas).toBeVisible()
    await canvas.dispatchEvent('webglcontextlost', { cancelable: true })
  }

  await loseReadyContext()

  await expect(page.getByRole('alert')).toContainText('三维渲染环境已丢失')
  await expect(page.getByText('步骤 06 / 14')).toBeVisible()
  await expect(page.getByRole('img', { name: '三维场景安全预览' })).toBeVisible()

  await page.getByRole('button', { name: '尝试恢复三维' }).click()
  await expect(
    page.getByRole('img', { name: '可旋转的 Transformer 三维模型空间' }),
  ).toHaveAttribute('data-scene-ready', 'true')
  await expect(page.getByText('步骤 06 / 14')).toBeVisible()

  await loseReadyContext()
  await expect(page.getByRole('alert')).toContainText('三维渲染环境已丢失')
  await page.getByRole('button', { name: '切换到二维安全模式' }).click()
  await expect(page.locator('#mobile-view-2d')).toHaveAttribute(
    'aria-selected',
    'true',
  )
})

test('无 WebGL 与减少动态效果环境自动进入安全模式', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    Object.defineProperty(window, 'WebGLRenderingContext', {
      configurable: true,
      value: undefined,
    })
    Object.defineProperty(window, 'WebGL2RenderingContext', {
      configurable: true,
      value: undefined,
    })
  })
  await page.goto('/')

  const capability = page.locator('.capability-badge')
  await expect(capability).toContainText('2D 安全模式')
  await expect(capability).toHaveAttribute('data-reduced-motion', 'true')
  await expect(page.getByRole('img', { name: '三维场景安全预览' })).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
})

test('版本化进度可以恢复，损坏 LocalStorage 会被安全清理', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    localStorage.setItem(
      'transformer-layerscape:explorer:v1',
      JSON.stringify({
        version: 1,
        mode: 'explore',
        view: '2d',
        currentStepIndex: 5,
        playbackRate: 2,
        selectedEntityId: 'head:1',
      }),
    )
  })
  await page.goto('/')

  await expect(page.getByText('步骤 06 / 14')).toBeVisible()
  await expect(page.getByRole('button', { name: '自由探索' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.locator('#mobile-view-2d')).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(page.getByRole('button', { name: 'Head 2', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await page.evaluate(() => {
    localStorage.setItem('transformer-layerscape:explorer:v1', '{broken')
  })
  await page.goto('/')
  await expect(page.getByText('步骤 01 / 14')).toBeVisible()
  expect(
    await page.evaluate(() =>
      localStorage.getItem('transformer-layerscape:explorer:v1'),
    ),
  ).not.toContain('{broken')
})

test('移动端可以切换到二维计算且没有页面横向溢出', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')

  await page.getByRole('tab', { name: '二维计算' }).click()

  await expect(page.getByRole('heading', { name: '把句子切成 Token' })).toBeVisible()

  await page.getByRole('tab', { name: '课程' }).click()
  await page.getByRole('button', { name: '跳到Attention章节' }).click()
  await page.getByRole('button', { name: '下一项' }).click()
  await page.getByText('深入理解：线性投影').click()
  await expect(page.getByText('Q = X̂W_Q，K = X̂W_K，V = X̂W_V')).toBeVisible()
  await page.getByRole('tab', { name: '二维计算' }).click()
  await expect(page.getByRole('group', { name: /^Q、K、V 投影二维图/ })).toBeVisible()

  await page.getByRole('tab', { name: '三维空间' }).click()
  await expect(
    page.getByRole('img', { name: '可旋转的 Transformer 三维模型空间' }),
  ).toBeVisible()
  await page.getByRole('button', { name: '三维实体：Token 4 deep' }).click()
  await expect(
    page.getByRole('button', { name: '三维实体：Token 4 deep' }),
  ).toHaveAttribute('aria-pressed', 'true')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})

test('移动端旋转方向后恢复当前二维课程与共享选择', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')

  const shell = page.locator('.app-shell')
  await expect(shell).toHaveAttribute('data-compact-viewport', 'true')
  await expect(shell).toHaveAttribute('data-three-d-mode', 'reduced')

  await expect(page.getByText('步骤 01 / 14')).toBeVisible()
  await page.getByRole('button', { name: '跳到Attention章节' }).click()
  await page.getByRole('button', { name: '下一项' }).click()
  await page.getByRole('button', { name: '下一项' }).click()
  await page.getByRole('tab', { name: '二维计算' }).click()
  await page.getByRole('button', { name: 'Head 2', exact: true }).click()
  await expect(page.getByRole('group', { name: /^Attention Head 2 权重矩阵/ })).toBeVisible()

  await page.setViewportSize({ width: 844, height: 390 })

  await expect(page.getByRole('tab', { name: '二维计算' })).toBeVisible()
  await expect(page.getByRole('tab', { name: '二维计算' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(page.getByText('步骤 06 / 14')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Head 2', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(await page.locator('[role="tabpanel"]:visible').count()).toBe(1)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(shell).toHaveAttribute('data-compact-viewport', 'true')
  await expect(page.getByRole('tab', { name: '二维计算' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(page.getByRole('group', { name: /^Attention Head 2 权重矩阵/ })).toBeVisible()
})
