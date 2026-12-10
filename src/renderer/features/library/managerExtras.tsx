import type { ReactNode } from 'react'
import { Download, Upload } from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import { Tip } from '@renderer/components/ui/misc'
import { exportLibraryFile, importLibraryFile } from '@renderer/features/backup/backup'

/** Library Manager header: share the office library between PCs as a .rdslib file. */
export const libraryManagerExtras: { headerButtons?: () => ReactNode } = {
  headerButtons: () => (
    <>
      <Tip label="Add items from a .rdslib file (duplicates are skipped)"><Button variant="ghost" data-testid="lib-import-rdslib" onClick={() => void importLibraryFile()}><Upload />Import .rdslib</Button></Tip>
      <Tip label="Save your imported items, palettes and brand kit as one file"><Button variant="ghost" data-testid="lib-export-rdslib" onClick={() => void exportLibraryFile()}><Download />Export .rdslib</Button></Tip>
    </>
  )
}
