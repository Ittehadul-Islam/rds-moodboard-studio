import { create } from 'zustand'

/** Bumped whenever the library changes so open pickers/managers refetch. */
export const useLibraryEvents = create<{ version: number; bump: () => void }>((set, get) => ({ version: 0, bump: () => set({ version: get().version + 1 }) }))
