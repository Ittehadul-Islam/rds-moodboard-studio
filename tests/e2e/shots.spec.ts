import { test } from './fixtures'
// Visual check helper (not part of CI gate): run with SHOTS=1
test.skip(!process.env.SHOTS, 'screenshots only on demand')
test('screens', async ({ rds }) => {
  const { page } = rds
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const [n, c] of [['Gulshan Residence', 'Mr. Rahman'], ['Banani Penthouse', 'Ms. Akter'], ['Dhanmondi Duplex', 'Dr. Karim']]) {
    await page.getByTestId('new-project').click()
    await page.getByTestId('project-name').fill(n!); await page.getByTestId('project-client').fill(c!)
    await page.getByTestId('project-save').click()
    await page.getByTestId('add-space').click(); await page.getByTestId('space-save').click()
    await page.getByTestId('nav-projects').click()
  }
  await page.getByTestId('project-card').nth(2).waitFor()
  await page.screenshot({ path: '.tmp/dashboard.png' })
  await page.getByTestId('project-card').first().click()
  await page.getByTestId('space-item').first().waitFor()
  await page.getByTestId('new-board').click(); await page.getByRole('button', { name: 'Back' }).click()
  await page.getByTestId('board-card').waitFor()
  await page.screenshot({ path: '.tmp/project.png' })
})
