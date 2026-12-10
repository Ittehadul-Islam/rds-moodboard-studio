import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './app/App'
import { wireLibrary } from './features/library/wireEditor'
import { wireExport } from './features/export/wireExport'

wireLibrary()
wireExport()

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

// Test/diagnostic hook (read-only use in E2E tests).
import { useBoard } from './stores/boardStore'
import { useView } from './stores/viewStore'
import { useUi } from './stores/uiStore'
;(window as unknown as { __rds: unknown }).__rds = { useBoard, useView, useUi }
