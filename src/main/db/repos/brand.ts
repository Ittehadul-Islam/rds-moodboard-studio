import type { DB } from '../connection'
import { BrandKitSchema, applyBranding, parseBrandKit, type BrandKit } from '@shared/brand'
import { emptyScene, type Scene } from '@shared/scene'
import type { BoardInput } from '@shared/types'
import { nowIso } from '../util'
import { getProject } from './projects'
import { getSpace } from './spaces'
import { getAsset } from './assets'

export function getBrandKit(db: DB): BrandKit {
  const r = db.prepare("SELECT data_json FROM brand_kit WHERE id='default'").get() as { data_json: string } | undefined
  return parseBrandKit(r?.data_json)
}
export function saveBrandKit(db: DB, kit: BrandKit): BrandKit {
  const k = BrandKitSchema.parse(kit)
  db.prepare(`INSERT INTO brand_kit (id,data_json,updated_at) VALUES ('default',?,?)
    ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json, updated_at=excluded.updated_at`).run(JSON.stringify(k), nowIso())
  return k
}

/** Starting scene for a new board: title fields from project/space, office brand kit if "apply by default". */
export function initialScene(db: DB, input: BoardInput): Scene {
  const scene = emptyScene(input.orientation ?? 'portrait')
  const space = getSpace(db, input.spaceId)
  const project = space ? getProject(db, space.projectId) : null
  const kit = getBrandKit(db)
  scene.title = {
    project: project?.name, client: project?.client, space: space?.name, style: input.theme || project?.style || undefined,
    date: new Date().toISOString().slice(0, 10), designer: kit.designer || undefined, revision: 'R0'
  }
  for (const k of Object.keys(scene.title) as (keyof Scene['title'])[]) if (!scene.title[k]) delete scene.title[k]
  if (!kit.applyByDefault) return scene
  const logo = kit.logoAssetId ? getAsset(db, kit.logoAssetId) : null
  return applyBranding(scene, logo ? kit : { ...kit, logoAssetId: null }, logo && logo.height ? logo.width / logo.height : null, logo?.name)
}
