import { test } from './fixtures'
import { createProjectWithBoard } from './helpers'
test.skip(!process.env.SHOTS, 'screenshots only on demand')
test('template screens', async ({ rds }) => {
  const { page } = rds
  await page.setViewportSize({ width: 1600, height: 1100 })
  await createProjectWithBoard(page, 'E2E Project', { branding: true })
  await page.getByTestId('sec-theme').getByRole('button').first().click()
  for (const th of ['Art Deco', 'Modern Classic', 'Modern Natural', 'Minimal', 'Japandi', 'Contemporary']) {
    await page.evaluate(() => { const b = (window as never as { __rds: { useBoard: { getState: () => { scene: { elements: { id: string }[] }; replaceScene: (s: unknown, l: string) => void } } } }).__rds.useBoard.getState(); b.replaceScene({ ...b.scene, elements: b.scene.elements.filter((e) => e.id.startsWith('brand-')) }, 'clear') })
    await page.getByTestId(`theme-${th}`).click()
    if (th === 'Art Deco') await page.screenshot({ path: '.tmp/m4-dialog.png' })
    await page.getByTestId('theme-apply').click()
    await page.waitForTimeout(1500)
    await page.getByTestId('canvas-wrap').screenshot({ path: `.tmp/m4-${th.replace(/ /g, '_')}.png` })
  }
})
