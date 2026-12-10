import { test, expect, launchApp } from './fixtures'

test('create project → add space → board → versions → trash → restore; persists across restart', async ({ rds }) => {
  const { page } = rds
  await page.getByTestId('new-project').click()
  await page.getByTestId('project-name').fill('Gulshan Residence — গুলশান')
  await page.getByTestId('project-client').fill('Mr. Rahman')
  await page.getByTestId('project-save').click()
  await expect(page.getByTestId('project-title')).toHaveText('Gulshan Residence — গুলশান')

  await page.getByTestId('add-space').click()
  await page.getByTestId('room-Master Bed').click()
  await page.getByTestId('space-save').click()
  await expect(page.getByTestId('space-item')).toHaveCount(1)

  await page.getByTestId('new-board').click()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByTestId('board-card')).toHaveCount(1)
  await page.getByTestId('board-status').selectOption('Presented')
  await expect(page.getByTestId('board-card').getByText('Presented').last()).toBeVisible()

  // dashboard shows card, search works, history logged
  await page.getByTestId('nav-projects').click()
  await expect(page.getByTestId('project-card')).toHaveCount(1)
  await page.getByTestId('project-search').fill('zzz')
  await expect(page.getByTestId('project-card')).toHaveCount(0)
  await page.getByTestId('project-search').fill('গুলশান')
  await expect(page.getByTestId('project-card')).toHaveCount(1)
  await expect(page.getByTestId('recent-history')).toContainText('created')

  // trash + restore
  await page.getByTestId('project-card').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Move to Trash' }).click()
  await page.getByTestId('confirm-ok').click()
  await expect(page.getByTestId('project-card')).toHaveCount(0)
  await page.getByTestId('nav-trash').click()
  await expect(page.getByTestId('trash-row')).toHaveCount(1)
  await page.getByTestId('trash-restore').click()
  await expect(page.getByTestId('trash-row')).toHaveCount(0)

  // restart, data persists
  const { userData, dataDir } = rds
  await rds.app.close()
  const again = await launchApp({ userData, dataDir })
  await expect(again.page.getByTestId('project-card')).toHaveCount(1)
  await again.page.getByTestId('theme-toggle').click()
  await expect(again.page.locator('html')).toHaveClass(/dark/)
  await again.app.close()
  rds.app = again.app // fixture teardown closes this (already closed → no-op)
})
