import { describe, expect, it } from 'vitest'
import { applyBranding, defaultBrandKit, isBrandElement, parseBrandKit, refreshTitleBlock, removeBranding, titleBlockText, LOGO_POSITIONS, type BrandKit } from '@shared/brand'
import { emptyScene, parseScene } from '@shared/scene'
import { makeText } from '@shared/elements'
import { pageSizeMm } from '@shared/units'
import { memDb, tmpDir } from '../helpers/db'
import * as P from '@main/db/repos/projects'
import * as S from '@main/db/repos/spaces'
import * as B from '@main/db/repos/brand'
import { insertAsset } from '@main/db/repos/assets'
import { placeholderAsset } from '@main/library/store'
import { ensureDataFolder } from '@main/storage/dataFolder'
import { createHandlers } from '@main/ipc/handlers'

const kit = (p: Partial<BrandKit> = {}): BrandKit => ({ ...defaultBrandKit(), ...p })

describe('brand kit', () => {
  it('parses defaults and survives garbage', () => {
    expect(parseBrandKit(null).applyByDefault).toBe(true)
    expect(parseBrandKit('{bad').logoPosition).toBe('top-right')
    expect(parseBrandKit(JSON.stringify({ logoPosition: 'bottom-left', logoWidth: 50 })).logoWidth).toBe(50)
  })

  it('title block text skips empty fields, in field order', () => {
    expect(titleBlockText({ project: 'Gulshan', client: '', space: 'বসার ঘর', revision: 'R1' }, ['project', 'client', 'space', 'revision'])).toBe('PROJECT  Gulshan   ·   SPACE  বসার ঘর   ·   REV.  R1')
  })

  it('adds logo, title block, footer and watermark inside the page; re-applying does not duplicate', () => {
    const s = emptyScene(); s.title = { project: 'Gulshan', client: 'Mr. Rahman' }
    s.elements = [makeText({ text: 'user text' })]
    const k = kit({ logoAssetId: 'logo1', officeName: 'RDS', designer: 'Ittehad', footer: { enabled: true, text: 'Dhaka' }, watermark: { enabled: true, text: 'Draft', opacity: 0.1 } })
    const a = applyBranding(s, k, 2)
    const ids = a.elements.map((e) => e.id)
    expect(ids).toEqual(expect.arrayContaining(['brand-logo', 'brand-title-block', 'brand-rule', 'brand-office', 'brand-footer', 'brand-watermark']))
    expect(ids.at(-1)).toBe('brand-watermark') // watermark on top
    expect(a.title.designer).toBe('Ittehad')
    const page = pageSizeMm('portrait')
    for (const e of a.elements.filter((x) => isBrandElement(x) && x.id !== 'brand-watermark')) {
      expect(e.x).toBeGreaterThanOrEqual(0); expect(e.y).toBeGreaterThanOrEqual(0)
      expect(e.x + e.w).toBeLessThanOrEqual(page.w); expect(e.y + e.h).toBeLessThanOrEqual(page.h)
    }
    const logo = a.elements.find((e) => e.id === 'brand-logo')!
    expect(logo.segment).toBe('logo'); expect(logo.w / logo.h).toBeCloseTo(2)
    expect(parseScene(JSON.stringify(a)).error).toBeNull()
    const again = applyBranding(a, k, 2)
    expect(again.elements.length).toBe(a.elements.length)
    expect(removeBranding(again).elements.map((e) => (e.kind === 'text' ? e.text : ''))).toEqual(['user text'])
  })

  it('logo positions land in the right corners (landscape too)', () => {
    for (const o of ['portrait', 'landscape'] as const) {
      const page = pageSizeMm(o)
      for (const p of LOGO_POSITIONS) {
        const l = applyBranding(emptyScene(o), kit({ logoAssetId: 'x', logoPosition: p, titleBlock: { enabled: false, fields: [] } }), 1).elements.find((e) => e.id === 'brand-logo')!
        const cx = l.x + l.w / 2, cy = l.y + l.h / 2
        if (p.endsWith('left')) expect(cx).toBeLessThan(page.w / 3)
        if (p.endsWith('right')) expect(cx).toBeGreaterThan(page.w * 2 / 3)
        if (p.endsWith('center')) expect(cx).toBeCloseTo(page.w / 2)
        if (p.startsWith('top')) expect(cy).toBeLessThan(page.h / 4); else expect(cy).toBeGreaterThan(page.h * 3 / 4)
      }
    }
  })

  it('without a logo or title block only requested parts appear', () => {
    const a = applyBranding(emptyScene(), kit({ titleBlock: { enabled: false, fields: [] } }), null)
    expect(a.elements).toHaveLength(0)
  })

  it('refreshTitleBlock rewrites text only when present', () => {
    const s = emptyScene(); s.title = { project: 'A' }
    const a = applyBranding(s, kit(), null)
    a.title = { project: 'B' }
    const r = refreshTitleBlock(a, kit())
    expect(r.elements.find((e) => e.id === 'brand-title-block')).toMatchObject({ text: 'PROJECT  B' })
    expect(refreshTitleBlock(s, kit())).toBe(s)
  })

  it('repo: saves the kit and new boards get title + branding by default', () => {
    const db = memDb()
    const paths = ensureDataFolder(tmpDir())
    const logo = placeholderAsset('logo_test', { segment: 'logo', category: '', name: 'Office logo' }, '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"/>', paths)
    insertAsset(db, { ...logo, width: 200, height: 100 })
    expect(B.getBrandKit(db).logoAssetId).toBeNull()
    B.saveBrandKit(db, kit({ logoAssetId: 'logo_test', designer: 'Ittehad' }))
    expect(B.getBrandKit(db).designer).toBe('Ittehad')
    const p = P.createProject(db, { name: 'Gulshan', client: 'Mr. Rahman', style: 'Art Deco' })
    const sp = S.createSpace(db, { projectId: p.id, name: 'Living', roomType: 'Living' })
    const sc = B.initialScene(db, { spaceId: sp.id, name: 'v1' })
    expect(sc.title).toMatchObject({ project: 'Gulshan', client: 'Mr. Rahman', space: 'Living', style: 'Art Deco', designer: 'Ittehad', revision: 'R0' })
    expect(sc.elements.find((e) => e.id === 'brand-logo')?.w).toBeGreaterThan(0)
    B.saveBrandKit(db, kit({ applyByDefault: false }))
    expect(B.initialScene(db, { spaceId: sp.id, name: 'v2' }).elements).toHaveLength(0)
    // missing logo asset → branding without a logo
    B.saveBrandKit(db, kit({ logoAssetId: 'gone' }))
    expect(B.initialScene(db, { spaceId: sp.id, name: 'v3' }).elements.some((e) => e.id === 'brand-logo')).toBe(false)
  })

  it('ipc: boards:create uses the initial scene unless a scene is given', async () => {
    const db = memDb()
    const paths = ensureDataFolder(tmpDir())
    const h = createHandlers({ db, paths, readOnly: false } as never) as Required<ReturnType<typeof createHandlers>>
    await h['brand:save'](kit())
    const p = P.createProject(db, { name: 'X' })
    const sp = S.createSpace(db, { projectId: p.id, name: 'Kitchen', roomType: 'Kitchen' })
    const b = await h['boards:create']({ spaceId: sp.id, name: 'b' })
    expect(parseScene(b.sceneJson).scene.title.space).toBe('Kitchen')
    const given = JSON.stringify(emptyScene('landscape'))
    expect((await h['boards:create']({ spaceId: sp.id, name: 'c', sceneJson: given })).sceneJson).toBe(given)
    expect((await h['brand:get']()).applyByDefault).toBe(true)
  })
})
