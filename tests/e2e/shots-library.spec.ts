import { test } from './fixtures'
import { createProjectWithBoard } from './helpers'
test.skip(!process.env.SHOTS, 'screenshots only on demand')
test('library screens', async ({ rds }) => {
  const { page } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })
  await createProjectWithBoard(page)
  await page.getByTestId('cat-materials-marble').click()
  for (let i = 0; i < 4; i++) await page.getByTestId('asset-tile').nth(i).click()
  await page.getByTestId('sec-furniture').getByRole('button').first().click()
  await page.getByTestId('cat-furniture-sofa').click()
  await page.getByTestId('asset-tile').nth(1).click()
  await page.waitForTimeout(800)
  await page.screenshot({ path: '.tmp/picker.png' })
  await page.keyboard.press('Escape')
  await page.getByTestId('editor-back').click()
  await page.getByTestId('nav-library').click()
  await page.getByTestId('lib-tile').nth(3).click()
  await page.waitForTimeout(800)
  await page.screenshot({ path: '.tmp/library.png' })
})
