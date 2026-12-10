import { test, expect } from './fixtures'
import { FIX, createProjectWithBoard, mockOpenDialog, scene } from './helpers'

test('brand kit, theme suggestions, templates with auto-arrange, title block', async ({ rds }) => {
  const { page, app } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })

  // Brand kit in Settings: upload logo, office name, footer → saved, applied to new boards
  await page.getByTestId('nav-settings').click()
  await expect(page.getByTestId('brand-kit')).toBeVisible()
  await mockOpenDialog(app, [FIX('office-logo.png')])
  await page.getByTestId('brand-upload-logo').click()
  await expect(page.locator('[data-testid="brand-logo-option"].border-brass')).toHaveCount(1)
  await page.getByTestId('brand-office').fill('RDS Architects')
  await page.getByTestId('brand-save').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Brand kit saved' })).toBeVisible()
  await page.getByTestId('nav-projects').click()
  await createProjectWithBoard(page, 'Gulshan Residence', { branding: true })
  let s = await scene(page)
  expect(s.title).toMatchObject({ project: 'Gulshan Residence', revision: 'R0' })
  expect(s.elements.map((e) => e.id)).toEqual(expect.arrayContaining(['brand-logo', 'brand-title-block', 'brand-office']))

  // Theme: Art Deco → dialog → apply everything
  await page.getByTestId('sec-theme').getByRole('button').first().click()
  await page.getByTestId('theme-Art Deco').click()
  await expect(page.getByTestId('theme-dialog')).toBeVisible()
  await page.getByTestId('theme-apply').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Art Deco applied' })).toBeVisible()
  s = await scene(page)
  expect(s.templateId).toBe('art-deco-collage')
  expect(s.title.style).toBe('Art Deco')
  expect(s.background).toBe('#f3ede2')
  expect(s.elements.filter((e) => e.kind === 'swatch')).toHaveLength(5)
  const suggested = s.elements.filter((e) => e.kind === 'image' && e.segment !== 'logo')
  expect(suggested.length).toBeGreaterThanOrEqual(10) // empty slots filled from the library
  expect(s.elements.some((e) => e.id === 'brand-logo')).toBe(true) // branding survives

  // Template switch: re-arranges the same items
  await page.getByTestId('sec-template').getByRole('button').first().click()
  await page.getByTestId('tpl-modern-natural').click()
  await page.getByTestId('confirm-ok').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Modern Natural applied' })).toBeVisible()
  s = await scene(page)
  expect(s.templateId).toBe('modern-natural')
  const ids = new Set(s.elements.map((e) => e.id))
  for (const e of suggested) expect(ids.has(e.id)).toBe(true)
  expect(s.elements.filter((e) => e.name.startsWith('tpl:') && e.kind === 'text').some((e) => e.kind === 'text' && e.text === 'Elegance')).toBe(true)
  // one undo reverts the whole template
  await page.keyboard.press('Control+z')
  expect((await scene(page)).templateId).toBe('art-deco-collage')

  // Title block editing keeps branding text in step
  await page.keyboard.press('Escape')
  await page.getByTestId('title-client').fill('Mr. Rahman')
  s = await scene(page)
  const tb = s.elements.find((e) => e.id === 'brand-title-block')
  expect(tb && tb.kind === 'text' ? tb.text : '').toContain('CLIENT  Mr. Rahman')
  await page.getByTestId('remove-brand').click()
  expect((await scene(page)).elements.some((e) => e.id.startsWith('brand-'))).toBe(false)
  await page.getByTestId('apply-brand').click()
  await expect.poll(async () => (await scene(page)).elements.some((e) => e.id === 'brand-logo')).toBe(true)
})
