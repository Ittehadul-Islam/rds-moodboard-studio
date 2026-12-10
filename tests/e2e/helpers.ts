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

/** Turn the default brand kit off so older specs see a bare page (M4 tests branding explicitly). */
export async function disableDefaultBranding(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const rds = (window as unknown as { rds: { invoke: (c: string, ...a: unknown[]) => Promise<Record<string, unknown>> } }).rds
    const kit = await rds.invoke('brand:get')
    await rds.invoke('brand:save', { ...kit, applyByDefault: false })
  })
}

export async function createProjectWithBoard(page: Page, name = 'E2E Project', opts: { branding?: boolean } = {}): Promise<void> {
  if (!opts.branding) await disableDefaultBranding(page)
  await page.getByTestId('new-project').click()
  await page.getByTestId('project-name').fill(name)
  await page.getByTestId('project-save').click()
  await page.getByTestId('add-space').click()
  await page.getByTestId('room-Living').click()
  await page.getByTestId('space-save').click()
  await page.getByTestId('new-board').click()
  await page.getByTestId('editor').waitFor()
}

import type { ElectronApplication } from '@playwright/test'
import path from 'node:path'
export const FIX = (...p: string[]): string => path.join(process.cwd(), 'tests/fixtures', ...p)

/** Make the next native open-file/folder dialog return these paths. */
export async function mockOpenDialog(app: ElectronApplication, paths: string[]): Promise<void> {
  await app.evaluate(({ dialog }, ps) => {
    dialog.showOpenDialog = (async () => ({ canceled: ps.length === 0, filePaths: ps })) as typeof dialog.showOpenDialog
  }, paths)
}

/** Simulate dropping files (as browser File objects) onto an element. */
export async function dropFiles(page: Page, selector: string, files: { name: string; mime: string; b64: string }[]): Promise<void> {
  await page.evaluate(({ selector, files }) => {
    const dt = new DataTransfer()
    for (const f of files) dt.items.add(new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.mime }))
    const el = document.querySelector(selector)!
    const r = el.getBoundingClientRect()
    const opts = { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }
    el.dispatchEvent(new DragEvent('dragover', opts)); el.dispatchEvent(new DragEvent('drop', opts))
  }, { selector, files })
}

export async function pasteFile(page: Page, file: { name: string; mime: string; b64: string }): Promise<void> {
  await page.evaluate((f) => {
    const dt = new DataTransfer()
    dt.items.add(new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.mime }))
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  }, file)
}

import fs from 'node:fs'
export const fileArg = (p: string, mime: string): { name: string; mime: string; b64: string } => ({ name: path.basename(p), mime, b64: fs.readFileSync(p).toString('base64') })
