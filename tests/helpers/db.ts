import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { openDatabase, type DB } from '@main/db/connection'

export function memDb(): DB { return openDatabase(':memory:') }
export function tmpDir(prefix = 'rds-test-'): string { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)) }
