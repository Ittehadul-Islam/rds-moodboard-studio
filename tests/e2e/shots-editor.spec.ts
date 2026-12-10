import { test } from './fixtures'
import { createProjectWithBoard } from './helpers'
test.skip(!process.env.SHOTS, 'screenshots only on demand')
test('editor screen', async ({ rds }) => {
  const { page } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })
  await createProjectWithBoard(page)
  await page.getByTestId('sec-elements').getByRole('button').first().click()
  for (const t of ['text-preset-0', 'text-preset-1', 'text-preset-3', 'orn-deco-border', 'shape-rect', 'add-swatch']) await page.getByTestId(t).click()
  await page.waitForTimeout(400)
  await page.screenshot({ path: '.tmp/editor.png' })
  await page.getByTestId('tab-layers').click()
  await page.screenshot({ path: '.tmp/editor-layers.png' })
})
