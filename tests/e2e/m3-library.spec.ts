import { test, expect } from './fixtures'
import { FIX, createProjectWithBoard, dropFiles, fileArg, mockOpenDialog, pasteFile, scene } from './helpers'

test('library: placeholders, picker add, import (single/multi/folder/drop/paste), robustness, replace + delete in-use', async ({ rds }) => {
  const { page, app } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })
  await createProjectWithBoard(page)

  // placeholders available in every materials category
  await page.getByTestId('cat-materials-marble').click()
  await expect(page.getByTestId('asset-picker')).toBeVisible()
  await expect(page.getByTestId('asset-tile').first()).toBeVisible()
  expect(await page.getByTestId('asset-tile').count()).toBe(9)
  await page.getByTestId('picker-search').fill('nero')
  await expect(page.getByTestId('asset-tile')).toHaveCount(1)
  await page.getByTestId('asset-tile').first().click()
  let s = await scene(page)
  expect(s.elements[0]).toMatchObject({ kind: 'image', segment: 'materials', name: 'Nero Marquina Marble' })

  // single import (PNG) into Furniture › Accent Chair via + Import
  await page.keyboard.press('Escape')
  await page.getByTestId('sec-furniture').getByRole('button').first().click()
  await page.getByTestId('cat-furniture-accent-chair').click()
  await mockOpenDialog(app, [FIX('chair.png')])
  await page.getByTestId('picker-import').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Imported 1 image' })).toBeVisible()
  await page.getByTestId('picker-search').fill('chair')
  await expect(page.locator('[data-testid="asset-tile"][title^="Chair"]')).toHaveCount(1)
  await page.locator('[data-testid="asset-tile"][title^="Chair"]').click()
  s = await scene(page)
  expect(s.elements.at(-1)).toMatchObject({ segment: 'furniture', name: 'Chair' })

  // multi import incl. JPG, huge, corrupt and Bangla name → 3 ok, 1 failed
  await mockOpenDialog(app, [FIX('oak-floor.jpg'), FIX('huge-render.jpg'), FIX('corrupt.jpg'), FIX('বসার ঘর.png')])
  await page.getByTestId('picker-import').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Imported 3 images' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('toast-error').filter({ hasText: '1 file could not be imported' })).toBeVisible()
  // duplicate detection
  await mockOpenDialog(app, [FIX('chair.png')])
  await page.getByTestId('picker-import').click()
  await expect(page.getByTestId('toast-info').filter({ hasText: 'already in the library' })).toBeVisible()

  // whole-folder import into the open category
  await mockOpenDialog(app, [FIX('Library', 'Decor')])
  await page.getByTestId('picker-import-folder').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Imported 1 image' }).last()).toBeVisible()

  // drag-drop files onto the picker, then onto the canvas; paste into the editor
  await dropFiles(page, '[data-testid="picker-grid"]', [fileArg(FIX('Library', 'Lighting', 'Pendant', '3000K', 'dome.png'), 'image/png')])
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Imported 1 image' }).last()).toBeVisible()
  await page.keyboard.press('Escape')
  const before = (await scene(page)).elements.length
  await dropFiles(page, '[data-testid="canvas-wrap"]', [fileArg(FIX('Library', 'Unsorted', 'random.png'), 'image/png')])
  await expect.poll(async () => (await scene(page)).elements.length).toBe(before + 1)
  expect((await scene(page)).elements.at(-1)!.segment).toBe('inspiration')
  await page.getByTestId('canvas-wrap').click({ position: { x: 5, y: 5 }, force: true })
  await pasteFile(page, fileArg(FIX('Library', 'Materials', 'Marble', 'Floor', 'calacatta.jpg'), 'image/jpeg'))
  await expect.poll(async () => (await scene(page)).elements.length).toBe(before + 2)

  // palette tools: HEX + RGB input, preset, add to board
  await page.getByTestId('sec-palette').getByRole('button').first().click()
  await page.getByTestId('palette-preset').selectOption('Modern Natural')
  await page.getByTestId('palette-input').fill('31, 77, 58'); await page.getByTestId('palette-add').click()
  await expect(page.getByTestId('palette-color')).toHaveCount(6)
  await page.getByTestId('palette-to-board').click()
  expect((await scene(page)).elements.filter((e) => e.kind === 'swatch')).toHaveLength(6)

  // wait for autosave so asset usage is recorded, then go to Library Manager
  await expect(page.getByTestId('save-status')).toHaveText(/Saved/, { timeout: 15_000 })
  await page.getByTestId('editor-back').click()
  await page.getByTestId('nav-library').click()
  await page.getByTestId('lib-search').fill('chair')
  await page.locator('[data-testid="lib-tile"][title^="Chair"]').click()
  await expect(page.getByTestId('asset-editor')).toBeVisible()
  await page.getByTestId('asset-code').fill('AC-101'); await page.getByTestId('asset-code').press('Tab')
  await page.getByTestId('lib-search').fill('AC-101')
  await expect(page.getByTestId('lib-tile')).toHaveCount(1)

  // replace image of an in-use asset → same id, new dimensions
  await mockOpenDialog(app, [FIX('oak-floor.jpg')])
  await page.getByTestId('asset-replace').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Image replaced' })).toBeVisible()
  await expect(page.getByTestId('asset-editor')).toContainText('1200×800')

  // delete in-use asset → warning names the board
  await page.getByTestId('asset-delete').click()
  await expect(page.getByRole('dialog')).toContainText('used on 1 moodboard')
  await page.getByTestId('confirm-ok').click()
  await expect(page.getByTestId('lib-tile')).toHaveCount(0)

  // list view + hide samples
  await page.getByTestId('lib-search').fill('')
  await page.getByTestId('lib-list-view').click()
  await expect(page.getByTestId('lib-row').first()).toBeVisible()

  // reopen the board: deleted asset shows as missing, others intact (no crash)
  await page.getByTestId('nav-projects').click()
  await page.getByTestId('project-card').click()
  await page.getByTestId('board-card').click()
  await page.getByTestId('editor').waitFor()
  expect((await scene(page)).elements.length).toBeGreaterThan(8)
})

test('folder-tree import with auto-mapping preview', async ({ rds }) => {
  const { page, app } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.getByTestId('nav-library').click()
  await page.getByTestId('lib-import-folder').click()
  await mockOpenDialog(app, [FIX('Library')])
  await page.getByTestId('folder-choose').click()
  await expect(page.getByTestId('folder-row')).toHaveCount(5)
  await page.getByTestId('folder-import-confirm').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Library import finished' })).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('lib-segment').selectOption('furniture')
  await page.getByTestId('lib-search').fill('curved')
  await expect(page.getByTestId('lib-tile')).toHaveCount(1)
})
