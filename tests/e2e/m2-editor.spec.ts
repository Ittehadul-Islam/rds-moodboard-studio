import { test, expect, launchApp } from './fixtures'
import { boardState, createProjectWithBoard, scene } from './helpers'

test('editor core: add elements, edit, undo/redo, nudge, group, layers, autosave + reopen', async ({ rds }) => {
  const { page } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })
  await createProjectWithBoard(page)
  await page.getByTestId('sec-elements').getByRole('button').first().click()

  await page.getByTestId('text-preset-0').click()
  await page.getByTestId('text-preset-4').click() // Bangla
  await page.getByTestId('shape-rect').click()
  await page.getByTestId('orn-deco-fan').click()
  await page.getByTestId('add-swatch').click()
  expect((await scene(page)).elements.map((e) => e.kind)).toEqual(['text', 'text', 'shape', 'ornament', 'swatch'])

  // properties: change X of selected swatch
  await page.getByTestId('prop-x').fill('12'); await page.getByTestId('prop-x').press('Enter')
  expect((await scene(page)).elements[4]!.x).toBe(12)
  await page.getByTestId('swatch-color').fill('#1f4d3a'); await page.getByTestId('swatch-color').press('Enter')
  expect(((await scene(page)).elements[4] as { color: string }).color).toBe('#1f4d3a')

  // undo / redo via keyboard
  await page.getByTestId('canvas-wrap').click({ position: { x: 5, y: 5 }, force: true })
  await page.keyboard.press('Control+z')
  expect(((await scene(page)).elements[4] as { color: string }).color).toBe('#a8834f')
  await page.keyboard.press('Control+y')
  expect(((await scene(page)).elements[4] as { color: string }).color).toBe('#1f4d3a')

  // select all, nudge, group
  await page.keyboard.press('Control+a')
  expect(await boardState<number>(page, 's.selection.length')).toBe(5)
  const before = (await scene(page)).elements.map((e) => e.x)
  await page.keyboard.press('Shift+ArrowRight')
  expect((await scene(page)).elements.map((e) => e.x)).toEqual(before.map((x) => x + 10))
  await page.getByTestId('group-btn').click()
  expect((await scene(page)).groups).toHaveLength(1)

  // copy / paste / delete
  await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v')
  expect((await scene(page)).elements).toHaveLength(10)
  await page.keyboard.press('Delete')
  expect((await scene(page)).elements).toHaveLength(5)

  // layers panel groups by segment
  await page.getByTestId('tab-layers').click()
  await expect(page.getByTestId('layer-row')).toHaveCount(5)
  await expect(page.getByTestId('layer-group')).toHaveText(['Palette', 'Ornaments', 'Text'])
  await page.getByTestId('layer-row').first().click()
  await page.getByTestId('layer-visibility').first().click()
  expect((await scene(page)).elements[4]!.hidden).toBe(true)

  // drag a text element on canvas → moves
  await page.keyboard.press('Escape')
  await page.getByTestId('tab-props').click()
  const zoom = await page.evaluate(() => (window as unknown as { __rds: { useView: { getState: () => { zoom: number; panX: number; panY: number } } } }).__rds.useView.getState())
  const t0 = (await scene(page)).elements[0]!
  const box = (await page.getByTestId('canvas-wrap').boundingBox())!
  const k = 2 * zoom.zoom
  const sx = box.x + zoom.panX + (t0.x + 10) * k, sy = box.y + zoom.panY + (t0.y + 5) * k
  await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx + 40, sy + 60, { steps: 8 }); await page.mouse.up()
  const t1 = (await scene(page)).elements[0]!
  expect(t1.y).toBeGreaterThan(t0.y + 10)

  // autosave → wait for "Saved", reopen app, scene persists
  await expect(page.getByTestId('save-status')).toHaveText(/Saved/, { timeout: 15_000 })
  await page.keyboard.press('Control+s')
  const { userData, dataDir } = rds
  await rds.app.close()
  const again = await launchApp({ userData, dataDir })
  rds.app = again.app
  await again.page.getByTestId('project-card').click()
  await expect(again.page.getByTestId('board-card').locator('img')).toHaveCount(1) // thumbnail saved
  await again.page.getByTestId('board-card').click()
  await again.page.getByTestId('editor').waitFor()
  expect((await scene(again.page)).elements).toHaveLength(5)
})
