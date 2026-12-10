import { test, expect } from './fixtures'
import { FIX, boardState, createProjectWithBoard, mockOpenDialog, scene } from './helpers'
import { THEME_DEFS } from '../../src/shared/themes'
import type { Scene } from '../../src/shared/scene'

type Box = { x: number; y: number; w: number; h: number }
const inside = (e: Box, s: Box): boolean => { const cx = e.x + e.w / 2, cy = e.y + e.h / 2; return cx >= s.x && cx <= s.x + s.w && cy >= s.y && cy <= s.y + s.h }
const images = (s: Scene): Extract<Scene['elements'][number], { kind: 'image' }>[] => s.elements.filter((e): e is Extract<Scene['elements'][number], { kind: 'image' }> => e.kind === 'image')

test('feedback round 1: fill template slots, palette replace, replace-with, delete imports, custom segments', async ({ rds }) => {
  const { page, app } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })
  await createProjectWithBoard(page)
  await page.getByTestId('sec-template').getByRole('button').first().click()
  await page.getByTestId('tpl-art-deco-collage').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'applied' })).toBeVisible()
  let s = await scene(page)
  expect(s.layout?.slots.length).toBeGreaterThan(5)
  const nImages = images(s).length

  // 1. a material picked from the library goes into the template's materials slot (replacing a sample), no dragging
  await page.getByTestId('cat-materials-marble').click()
  await page.getByTestId('picker-search').fill('nero')
  await page.getByTestId('asset-tile').first().click()
  s = await scene(page)
  const nero = images(s).find((e) => e.name === 'Nero Marquina Marble')!
  expect(nero).toBeTruthy()
  expect(images(s)).toHaveLength(nImages)
  expect(s.layout!.slots.some((sl) => inside(nero, sl))).toBe(true)
  await expect(page.getByTestId('toast-info').or(page.getByTestId('toast-success')).filter({ hasText: /Replaced|Placed in/ }).first()).toBeVisible()
  await page.keyboard.press('Escape')

  // 1b. a palette replaces the board palette in its own area
  await page.getByTestId('sec-palette').getByRole('button').first().click()
  await page.getByTestId('palette-preset').selectOption('Japandi')
  await page.getByTestId('palette-to-board').click()
  s = await scene(page)
  const sw = s.elements.filter((e) => e.kind === 'swatch')
  const japandi = THEME_DEFS.find((t) => t.name === 'Japandi')!.palette
  expect(sw.map((e) => (e.kind === 'swatch' ? e.color.toLowerCase() : ''))).toEqual(japandi.map((p) => p.hex.toLowerCase()))
  const pa = s.layout!.palette!
  for (const e of sw) expect(e.y).toBeGreaterThanOrEqual(pa.y - 1)

  // 3. Replace with… keeps the element (id, slot) and swaps the item
  await boardState(page, `s.select(['${nero.id}'])`)
  await page.getByTestId('element-replace').click()
  await expect(page.getByTestId('picker-replace-banner')).toBeVisible()
  await page.locator('[data-testid="asset-tile"]:not([title^="Nero"])').first().click()
  await expect(page.getByTestId('asset-picker')).toBeHidden()
  s = await scene(page)
  const swapped = s.elements.find((e) => e.id === nero.id)!
  expect(swapped.name).not.toBe('Nero Marquina Marble')
  expect({ x: swapped.x, y: swapped.y, w: swapped.w, h: swapped.h }).toEqual({ x: nero.x, y: nero.y, w: nero.w, h: nero.h })

  // 4. a custom segment: create, import into it, place → the page gains a section without leaving the template
  await page.getByTestId('sec-custom').getByRole('button').first().click()
  await page.getByTestId('custom-segment-new').click()
  await page.getByTestId('prompt-input').fill('Sanitary Ware')
  await page.getByTestId('confirm-ok').click()
  await expect(page.getByTestId('asset-picker')).toBeVisible()
  await mockOpenDialog(app, [FIX('chair.png')])
  await page.getByTestId('picker-import').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Imported 1 image' })).toBeVisible()
  await expect(page.getByTestId('asset-tile')).toHaveCount(1)
  await page.getByTestId('asset-tile').first().click()
  s = await scene(page)
  expect(s.customSections).toEqual([{ key: 'sanitary-ware', name: 'Sanitary Ware' }])
  expect(s.templateId).toBe('art-deco-collage')
  expect(s.elements.some((e) => e.id === 'tpl-c-sanitary-ware' && e.kind === 'text')).toBe(true)
  const wc = images(s).find((e) => e.segment === 'custom')!
  const cslots = s.layout!.slots.filter((sl) => sl.role === 'custom')
  expect(cslots.some((sl) => inside(wc, sl))).toBe(true)
  await expect(page.getByTestId('custom-onpage-sanitary-ware')).toHaveClass(/bg-brass/)

  // 2. remove a mistaken import (whole batch) and a single tile
  await mockOpenDialog(app, [FIX('oak-floor.jpg'), FIX('side-table-white.jpg')])
  await page.getByTestId('picker-import').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Imported 2 images' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('asset-tile')).toHaveCount(3)
  await page.getByTestId('picker-recent-imports').click()
  await page.getByTestId('import-batch').first().getByTestId('import-batch-remove').click()
  await page.getByTestId('confirm-ok').click()
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Removed 2 items' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+s') // usage is recorded on save
  await expect(page.getByTestId('toast-success').filter({ hasText: 'Saved' }).first()).toBeVisible()
  await page.getByTestId('cat-custom-sanitary-ware').click()
  await expect(page.getByTestId('asset-tile')).toHaveCount(1)
  await page.getByTestId('asset-tile').first().hover()
  await page.getByTestId('tile-delete').first().click()
  await expect(page.getByText('Used on 1 moodboard')).toBeVisible()
  await page.getByTestId('confirm-ok').click()
  await expect(page.getByTestId('asset-tile')).toHaveCount(0)
  await page.keyboard.press('Escape')

  // remove the section again → the template's own composition returns
  await page.getByTestId('custom-onpage-sanitary-ware').click()
  await page.getByTestId('confirm-ok').click()
  s = await scene(page)
  expect(s.customSections).toEqual([])
  expect(s.elements.some((e) => e.id === 'tpl-c-sanitary-ware')).toBe(false)
  expect(s.layout!.slots.some((sl) => sl.role === 'custom')).toBe(false)
})
