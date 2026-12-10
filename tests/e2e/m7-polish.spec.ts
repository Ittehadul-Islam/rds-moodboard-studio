import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect, launchApp } from './fixtures'
import { FIX, createProjectWithBoard, mockOpenDialog, scene } from './helpers'

test('first-launch onboarding tour: steps, back, finish, never again, replay from Settings', async () => {
  const h = await launchApp(undefined, [], { tour: true })
  const { page, app } = h
  try {
    await expect(page.getByTestId('tour')).toBeVisible()
    await expect(page.getByTestId('tour')).toContainText('Welcome to RDS Moodboard Studio')
    await page.getByTestId('tour-next').click()
    await expect(page.getByTestId('tour')).toContainText('Start a project')
    await page.getByTestId('tour-back').click()
    await expect(page.getByTestId('tour')).toContainText('Step 1 of 6')
    for (let i = 0; i < 5; i++) await page.getByTestId('tour-next').click()
    await page.getByTestId('tour-next').click() // "Get started"
    await expect(page.getByTestId('tour')).toHaveCount(0)
  } finally { await app.close() }
  // relaunch with the same profile → no tour
  const h2 = await launchApp({ userData: h.userData, dataDir: h.dataDir }, [], { tour: true })
  try {
    await expect(h2.page.getByTestId('nav-projects')).toBeVisible()
    await h2.page.waitForTimeout(600)
    await expect(h2.page.getByTestId('tour')).toHaveCount(0)
    await h2.page.getByTestId('nav-settings').click()
    await h2.page.getByTestId('replay-tour').click()
    await expect(h2.page.getByTestId('tour')).toBeVisible()
    await h2.page.getByTestId('tour-skip').click()
    await expect(h2.page.getByTestId('tour')).toHaveCount(0)
  } finally { await h2.app.close() }
})

test('offline background removal, fully offline run, missing image + Bangla export', async ({ rds }) => {
  test.setTimeout(180_000)
  const { page, app, dataDir } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })
  await createProjectWithBoard(page, 'বনানী ডুপ্লেক্স — Long project name for the Chairman presentation 2027')
  // import a white-backdrop JPG with "Remove bg" on → stored as PNG with alpha
  await page.getByTestId('sec-furniture').getByRole('button').first().click()
  await page.getByTestId('cat-furniture-side-table').click()
  await page.getByText('Remove bg').click()
  await mockOpenDialog(app, [FIX('side-table-white.jpg')])
  await page.getByTestId('picker-import').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Imported 1 image' })).toBeVisible()
  const asset = await page.evaluate(async () => {
    const w = window as unknown as { rds: { invoke: (c: string, ...a: unknown[]) => Promise<{ items: { name: string; mime: string; fileRel: string }[] }> } }
    return (await w.rds.invoke('assets:list', { search: 'side table white' })).items[0]!
  })
  expect(asset.mime).toBe('image/png')
  const png = fs.readFileSync(path.join(dataDir, 'library', asset.fileRel))
  expect(png[25]).toBe(6) // colour type RGBA
  await page.locator('[data-testid="asset-tile"][title^="Side Table White"]').click()
  await page.keyboard.press('Escape')

  // a library item whose file then disappears (e.g. shared drive offline)
  await page.getByTestId('cat-furniture-accent-chair').click()
  await mockOpenDialog(app, [FIX('chair.png')])
  await page.getByTestId('picker-import').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Imported 1 image' })).toBeVisible()
  await page.locator('[data-testid="asset-tile"][title^="Chair"]').click()
  await page.keyboard.press('Escape')
  const chair = await page.evaluate(async () => {
    const w = window as unknown as { rds: { invoke: (c: string, ...a: unknown[]) => Promise<{ items: { fileRel: string; previewRel: string }[] }> } }
    return (await w.rds.invoke('assets:list', { search: 'chair' })).items[0]!
  })
  for (const rel of [chair.fileRel, chair.previewRel].filter(Boolean)) fs.rmSync(path.join(dataDir, 'library', rel), { force: true })
  expect((await scene(page)).elements.length).toBeGreaterThanOrEqual(2)

  // Bangla text element
  await page.getByTestId('sec-elements').getByRole('button').first().click()
  await page.getByTestId('text-preset-4').click()
  expect((await scene(page)).elements.some((e) => e.kind === 'text' && /[\u0980-\u09FF]/.test(e.text))).toBe(true)

  // export PDF + PNG: both succeed, validators pass
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rds-m7-'))
  for (const fmt of ['pdf', 'png'] as const) {
    const file = path.join(out, `board.${fmt}`)
    await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = (async () => ({ canceled: false, filePath: f })) as typeof dialog.showSaveDialog }, file)
    await page.getByTestId('export-open').click()
    await page.getByTestId(`export-format-${fmt}`).click()
    await page.getByTestId('export-go').click()
    await expect(page.getByTestId('export-result')).toBeVisible({ timeout: 120_000 })
    await expect(page.getByTestId('check-fail')).toHaveCount(0)
    await page.keyboard.press('Escape')
    expect(fs.statSync(file).size).toBeGreaterThan(10_000)
  }

  // nothing tried to reach the internet during the whole session
  const blocked = await page.evaluate(() => (window as unknown as { rds: { invoke: (c: string) => Promise<string[]> } }).rds.invoke('app:blockedRequests'))
  expect(blocked).toEqual([])
})

test('edits made right before closing the window are saved (flush on close)', async () => {
  const h = await launchApp()
  await h.page.setViewportSize({ width: 1600, height: 1000 })
  await createProjectWithBoard(h.page, 'Flush test')
  const boardId = await h.page.evaluate(() => (window as unknown as { __rds: { useUi: { getState: () => { route: { boardId: string } } } } }).__rds.useUi.getState().route.boardId)
  await h.page.getByTestId('sec-elements').getByRole('button').first().click()
  await h.page.getByTestId('text-preset-0').click()
  const n = (await scene(h.page)).elements.length
  await h.app.close() // well inside the 1.5 s autosave debounce
  const h2 = await launchApp({ userData: h.userData, dataDir: h.dataDir })
  try {
    const saved = await h2.page.evaluate(async (id) => {
      const b = await (window as unknown as { rds: { invoke: (c: string, ...a: unknown[]) => Promise<{ sceneJson: string }> } }).rds.invoke('boards:get', id)
      return (JSON.parse(b.sceneJson) as { elements: unknown[] }).elements.length
    }, boardId)
    expect(saved).toBe(n)
  } finally { await h2.app.close() }
})
