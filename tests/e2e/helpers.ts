import type { Page } from '@playwright/test'
import type { Scene } from '../../src/shared/scene'

export async function scene(page: Page): Promise<Scene> {
  return page.evaluate(() => (window as unknown as { __rds: { useBoard: { getState: () => { scene: Scene } } } }).__rds.useBoard.getState().scene)
}
export async function boardState<T>(page: Page, f: string): Promise<T> {
  return page.evaluate((expr) => {
    const st = (window as unknown as { __rds: { useBoard: { getState: () => unknown } } }).__rds.useBoard.getState()
    return new Function('s', `return ${expr}`)(st) as T
  }, f)
}

export async function createProjectWithBoard(page: Page, name = 'E2E Project'): Promise<void> {
  await page.getByTestId('new-project').click()
  await page.getByTestId('project-name').fill(name)
  await page.getByTestId('project-save').click()
  await page.getByTestId('add-space').click()
  await page.getByTestId('room-Living').click()
  await page.getByTestId('space-save').click()
  await page.getByTestId('new-board').click()
  await page.getByTestId('editor').waitFor()
}
