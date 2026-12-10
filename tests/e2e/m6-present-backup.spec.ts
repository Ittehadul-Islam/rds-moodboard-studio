import type { ElectronApplication } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect, launchApp } from './fixtures'
import { FIX, createProjectWithBoard, mockOpenDialog } from './helpers'

const mockSave = async (app: ElectronApplication, f: string): Promise<void> => {
  await app.evaluate(({ dialog }, file) => { dialog.showSaveDialog = (async () => ({ canceled: false, filePath: file })) as typeof dialog.showSaveDialog }, f)
}

test('presentation mode, .rdsmood backup/import (incl. file association) and .rdslib sync', async ({ rds }) => {
  test.setTimeout(180_000)
  const { page, app } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })
  await createProjectWithBoard(page, 'Banani Duplex')
  // board 1 content: a library image we import + a text
  await page.getByTestId('sec-furniture').getByRole('button').first().click()
  await page.getByTestId('cat-furniture-accent-chair').click()
  await mockOpenDialog(app, [FIX('chair.png')])
  await page.getByTestId('picker-import').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Imported 1 image' })).toBeVisible()
  await page.locator('[data-testid="asset-tile"][title^="Chair"]').click()
  await page.keyboard.press('Escape')
  const ids = await page.evaluate(async () => {
    const w = window as unknown as { rds: { invoke: (c: string, ...a: unknown[]) => Promise<{ id: string; spaceId: string }> }; __rds: { useUi: { getState: () => { route: { boardId: string; projectId: string } } } } }
    const r = w.__rds.useUi.getState().route
    const b = await w.rds.invoke('boards:get', r.boardId)
    const b2 = await w.rds.invoke('boards:create', { spaceId: b.spaceId, name: 'Option B', orientation: 'landscape' })
    return { projectId: r.projectId, b1: r.boardId, b2: b2.id }
  })

  // Presentation from the editor starts at the current board
  await page.getByTestId('present-open').click()
  await expect(page.getByTestId('present-slide')).toHaveAttribute('data-board', ids.b1)
  await expect(page.getByTestId('present-counter')).toHaveText('2 / 3')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('present-slide')).toHaveAttribute('data-board', ids.b2)
  await page.keyboard.press('ArrowRight') // stays on last
  await expect(page.getByTestId('present-counter')).toHaveText('3 / 3')
  await page.keyboard.press('Home')
  await expect(page.getByTestId('present-cover')).toContainText('Banani Duplex')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('editor')).toBeVisible()
  // …and from the project header, starting at the cover
  await page.evaluate((pid) => (window as unknown as { __rds: { useUi: { getState: () => { navigate: (r: unknown) => void } } } }).__rds.useUi.getState().navigate({ name: 'project', projectId: pid }), ids.projectId)
  await page.getByTestId('project-present').click()
  await expect(page.getByTestId('present-cover')).toBeVisible()
  await page.getByTestId('present-next').click()
  await expect(page.getByTestId('present-slide')).toBeVisible()
  await page.getByTestId('present-exit').click()
  await expect(page.getByTestId('project-backup')).toBeVisible()

  // Back up as .rdsmood
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rds-backup-'))
  const backup = path.join(dir, 'Banani Duplex.rdsmood')
  await mockSave(app, backup)
  await page.getByTestId('project-backup').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Project backed up' })).toContainText('2 moodboard(s)')
  expect(fs.statSync(backup).size).toBeGreaterThan(1000)

  // Import into the same PC → a renamed copy
  await page.getByTestId('nav-projects').click()
  await mockOpenDialog(app, [backup])
  await page.getByTestId('import-project').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Imported “Banani Duplex (imported)”' })).toBeVisible()
  await expect(page.getByTestId('project-backup')).toBeVisible()

  // Library: export .rdslib, re-import (all duplicates)
  await page.getByTestId('nav-library').click()
  const lib = path.join(dir, 'office.rdslib')
  await mockSave(app, lib)
  await page.getByTestId('lib-export-rdslib').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Library exported' })).toContainText('1 item(s)')
  await mockOpenDialog(app, [lib])
  await page.getByTestId('lib-import-rdslib').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Library imported' })).toContainText('0 new item(s), 1 duplicate(s)')

  // Another PC opens the .rdsmood by double-click (file association)
  const other = await launchApp(undefined, [backup])
  try {
    await expect(other.page.getByTestId('confirm-ok')).toBeVisible()
    await other.page.getByTestId('confirm-ok').click()
    await expect(other.page.getByTestId('toast-success').filter({ hasText: 'Imported “Banani Duplex”' })).toContainText('1 new image(s)')
    await other.page.getByTestId('project-present').click()
    await expect(other.page.getByTestId('present-cover')).toContainText('2 moodboards')
    await other.page.keyboard.press('ArrowRight')
    await expect(other.page.getByTestId('present-slide')).toHaveAttribute('data-board', ids.b1)
  } finally { await other.app.close() }
})
