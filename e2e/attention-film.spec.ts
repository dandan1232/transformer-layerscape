import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('transformer-layerscape:tour-dismissed', 'true')
  })
})

test('3D 注意力短片可停在同一章节比较两个头，退出后保留课程和焦点', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/?step=5&mode=guided')
  const openFilm = page.getByRole('button', { name: '3D 注意力短片' })
  await openFilm.focus()
  await openFilm.click()

  const film = page.getByRole('dialog', { name: '3D 注意力短片' })
  const head = film.getByRole('combobox', { name: '注意力头' })
  await expect(film.getByRole('combobox', { name: '查询词块' })).toHaveValue('3')
  await expect(head).toHaveValue('0')
  await film.getByRole('button', { name: /分配权重/ }).click()
  await expect(film.getByRole('button', { name: '播放短片' })).toBeVisible()
  await expect(film).toContainText('38%')
  await head.selectOption('1')
  await expect(film).toContainText('55%')

  await page.keyboard.press('Escape')
  await expect(film).toBeHidden()
  await expect(openFilm).toBeFocused()
  await expect(page.getByText('步骤 06 / 14')).toBeVisible()
  await expect(page.getByRole('button', { name: '引导学习' })).toHaveAttribute('aria-pressed', 'true')
  await openFilm.click()
  await page.setViewportSize({ width: 360, height: 800 })
  await expect(film).toBeVisible()
  await film.getByRole('button', { name: '关闭短片' }).click()
  await page.getByRole('tab', { name: '三维空间' }).click()
  await expect(openFilm).toBeInViewport()
})

test('窄屏减少动态效果时短片默认暂停，可逐章查看最后一个词块', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?step=5&mode=guided')
  await page.getByRole('tab', { name: '三维空间' }).click()
  await page.getByRole('button', { name: '3D 注意力短片' }).click()

  const film = page.getByRole('dialog', { name: '3D 注意力短片' })
  await expect(film.getByRole('button', { name: '播放短片' })).toBeVisible()
  await film.getByRole('button', { name: /遮住未来/ }).click()
  await film.getByRole('combobox', { name: '查询词块' }).selectOption('5')
  await expect(film).toContainText(/最后一个位置/)
  expect(await film.evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('无 WebGL 和录制支持时仍能从工作台选中的词块播放和重播', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'WebGL2RenderingContext', { value: undefined })
    Object.defineProperty(window, 'MediaRecorder', { value: undefined })
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByRole('button', { name: '三维实体：Token 2 sky' }).click()
  await page.getByRole('button', { name: '3D 注意力短片' }).click()
  const film = page.getByRole('dialog', { name: '3D 注意力短片' })
  await expect(film.getByRole('combobox', { name: '查询词块' })).toHaveValue('1')
  await expect(film.getByRole('status')).toContainText('不支持视频导出')
  await film.getByRole('slider', { name: '短片进度' }).fill('20')
  await film.getByRole('button', { name: '重播短片' }).click()
  await expect(film.getByRole('button', { name: /选词块/ })).toHaveAttribute('aria-current', 'step')
  await film.getByRole('button', { name: '暂停短片' }).click()
  await expect(film.getByRole('button', { name: '播放短片' })).toBeEnabled()
})
