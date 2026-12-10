import { test as base, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export interface AppHandle { app: ElectronApplication; page: Page; userData: string; dataDir: string }

export async function launchApp(dirs?: { userData: string; dataDir: string }, extraArgs: string[] = [], opts: { tour?: boolean } = {}): Promise<AppHandle> {
  const root = dirs ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'rds-e2e-'))
  const userData = dirs?.userData ?? path.join(root!, 'user')
  const dataDir = dirs?.dataDir ?? path.join(root!, 'data')
  // tests skip the first-launch tour unless they test it
  if (!opts.tour && !fs.existsSync(path.join(userData, 'config.json'))) { fs.mkdirSync(userData, { recursive: true }); fs.writeFileSync(path.join(userData, 'config.json'), JSON.stringify({ onboardingDone: true })) }
  const app = await electron.launch({
    args: [path.join(process.cwd(), 'out/main/index.js'), ...(process.platform === 'linux' ? ['--no-sandbox'] : []), ...extraArgs],
    env: { ...process.env, RDS_USER_DATA: userData, RDS_DATA_DIR: dataDir, RDS_E2E: '1', ELECTRON_ENABLE_LOGGING: '1' }
  })
  const page = await app.firstWindow()
  await page.waitForSelector('[data-testid="nav-projects"]')
  return { app, page, userData, dataDir }
}

export const test = base.extend<{ rds: AppHandle }>({
  rds: async ({}, use) => {
    const h = await launchApp()
    await use(h)
    await h.app.close()
  }
})
export { expect } from '@playwright/test'
