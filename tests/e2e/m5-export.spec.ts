import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect } from './fixtures'
import { createProjectWithBoard, scene } from './helpers'
import { validatePdf, validatePptx, validatePsd, validateRaster } from '../../src/shared/export/validate'
import { readPsd } from 'ag-psd'

test('exports all 5 formats at A3 and validates them', async ({ rds }) => {
  test.setTimeout(240_000)
  const { page, app } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })
  await createProjectWithBoard(page, 'Export Test', { branding: true })
  // build a board with a template + suggested items + Bangla text
  await page.getByTestId('sec-theme').getByRole('button').first().click()
  await page.getByTestId('theme-Modern Classic').click()
  await page.getByTestId('theme-apply').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'applied' })).toBeVisible()
  await page.getByTestId('sec-elements').getByRole('button').first().click()
  await page.getByTestId('text-preset-4').click() // Bangla
  const s = await scene(page)
  const visible = s.elements.filter((e) => !e.hidden)
  expect(visible.length).toBeGreaterThan(30)

  const out = process.env.SHOTS ? path.join(process.cwd(), '.tmp/export') : fs.mkdtempSync(path.join(os.tmpdir(), 'rds-export-'))
  fs.mkdirSync(out, { recursive: true })
  const times: Record<string, number> = {}
  for (const fmt of ['pdf', 'png', 'jpeg', 'psd', 'pptx'] as const) {
    const file = path.join(out, `board.${fmt === 'jpeg' ? 'jpg' : fmt}`)
    await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = (async () => ({ canceled: false, filePath: f })) as typeof dialog.showSaveDialog }, file)
    await page.getByTestId('export-open').click()
    await page.getByTestId(`export-format-${fmt}`).click()
    const t0 = Date.now()
    await page.getByTestId('export-go').click()
    await expect(page.getByTestId('export-result')).toBeVisible({ timeout: 120_000 })
    times[fmt] = Date.now() - t0
    await expect(page.getByTestId('check-fail')).toHaveCount(0)
    await expect(page.getByTestId('export-open-folder')).toBeVisible()
    await page.keyboard.press('Escape')
    expect(fs.existsSync(file)).toBe(true)
  }
  // independent re-validation of the files on disk
  const read = (f: string): Uint8Array => new Uint8Array(fs.readFileSync(path.join(out, f)))
  expect((await validatePdf(read('board.pdf'), { pages: 1 })).ok).toBe(true)
  expect(validateRaster(read('board.png'), { type: 'png', width: 3508, height: 4961 }).ok).toBe(true)
  expect(validateRaster(read('board.jpg'), { type: 'jpeg', width: 3508, height: 4961 }).ok).toBe(true)
  const psd = readPsd(read('board.psd'), { skipLayerImageData: true, skipCompositeImageData: true, skipThumbnail: true })
  expect(psd.width).toBe(3508)
  const groups = (psd.children ?? []).filter((l) => l.children).map((l) => l.name)
  expect(groups).toEqual(expect.arrayContaining(['Materials', 'Palette', 'Title Block', 'Text']))
  const names = JSON.stringify(psd.children)
  for (const e of visible.filter((x) => x.kind === 'image').slice(0, 5)) expect(names).toContain(JSON.stringify(e.name)) // layer name = item name
  expect((validatePsd(read('board.psd'), { width: 3508, height: 4961, layers: [], groups: [] })).checks.find((c) => c.name === 'canvas size')!.ok).toBe(true)
  const pp = await validatePptx(read('board.pptx'), { slides: 1, objects: [0], widthMm: 297, heightMm: 420 })
  expect(pp.checks.find((c) => c.name === 'slide size')!.ok).toBe(true)
  for (const [f, ms] of Object.entries(times)) expect(ms, `${f} export time`).toBeLessThan(20_000)
  fs.mkdirSync(path.join(process.cwd(), '.tmp'), { recursive: true })
  fs.writeFileSync(path.join(process.cwd(), '.tmp/export-times.json'), JSON.stringify(times))

  // project export: a second (landscape) board → 2-page PDF with mixed orientation
  const route = await page.evaluate(() => (window as unknown as { __rds: { useUi: { getState: () => { route: { boardId: string; projectId: string } } } } }).__rds.useUi.getState().route)
  await page.evaluate(async (r) => {
    const rds = (window as unknown as { rds: { invoke: (c: string, ...a: unknown[]) => Promise<{ spaceId: string }> } }).rds
    const b = await rds.invoke('boards:get', r.boardId)
    await rds.invoke('boards:create', { spaceId: b.spaceId, name: 'Landscape option', orientation: 'landscape' })
    ;(window as unknown as { __rds: { useUi: { getState: () => { navigate: (x: unknown) => void } } } }).__rds.useUi.getState().navigate({ name: 'project', projectId: r.projectId })
  }, route)
  const projFile = path.join(out, 'project.pdf')
  await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = (async () => ({ canceled: false, filePath: f })) as typeof dialog.showSaveDialog }, projFile)
  await page.getByTestId('project-export').click()
  await page.getByTestId('export-format-pdf').click()
  await expect(page.getByTestId('export-scope-project')).toBeChecked()
  await page.getByTestId('export-go').click()
  await expect(page.getByTestId('export-result')).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId('check-fail')).toHaveCount(0)
  const pv = await validatePdf(read('project.pdf'), { pages: 2 })
  expect(pv.ok, JSON.stringify(pv)).toBe(true)
  expect(pv.checks.find((c) => c.name === 'A3 page size')!.detail).toContain('420.0×297.0')
})
