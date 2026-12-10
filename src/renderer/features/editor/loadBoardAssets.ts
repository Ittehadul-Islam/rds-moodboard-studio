import type { Scene } from '@shared/scene'

/** Prefetch asset records referenced by the scene into the asset store (implemented with the library, M3). */
export let loadBoardAssets: (scene: Scene) => Promise<void> = async () => {}
export function setLoadBoardAssets(f: (scene: Scene) => Promise<void>): void { loadBoardAssets = f }
