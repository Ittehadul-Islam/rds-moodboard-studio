import { test } from './fixtures'
import { createProjectWithBoard } from './helpers'
test.skip(!process.env.SHOTS, 'screenshots only on demand')
test('present screens', async ({ rds }) => {
  const { page } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })
  await createProjectWithBoard(page, 'Gulshan Residence', { branding: true })
  await page.getByTestId('sec-theme').getByRole('button').first().click()
  await page.getByTestId('theme-Art Deco').click()
  await page.getByTestId('theme-apply').click()
  await page.waitForTimeout(1200)
  await page.getByTestId('present-open').click()
  await page.waitForTimeout(1500)
  await page.mouse.move(800, 500)
  await page.screenshot({ path: '.tmp/m6-present.png' })
  await page.keyboard.press('Home')
  await page.waitForTimeout(400)
  await page.screenshot({ path: '.tmp/m6-cover.png' })
})
