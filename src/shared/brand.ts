import { z } from 'zod'
import type { BoardElement, Scene } from './scene'
import { makeImage, makeShape, makeText } from './elements'
import { fitContain } from './geometry'
import { pageSizeMm } from './units'

export const LOGO_POSITIONS = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'] as const
export type LogoPosition = (typeof LOGO_POSITIONS)[number]
export const TITLE_FIELDS = ['project', 'client', 'space', 'style', 'date', 'designer', 'revision'] as const
export type TitleField = (typeof TITLE_FIELDS)[number]
export const TITLE_FIELD_LABEL: Record<TitleField, string> = { project: 'Project', client: 'Client', space: 'Space', style: 'Style', date: 'Date', designer: 'Designer', revision: 'Rev.' }

export const BrandKitSchema = z.object({
  officeName: z.string().default(''),
  logoAssetId: z.string().nullable().default(null),
  logoPosition: z.enum(LOGO_POSITIONS).default('top-right'),
  logoWidth: z.number().min(10).max(120).default(38), // mm
  titleBlock: z.object({ enabled: z.boolean().default(true), fields: z.array(z.enum(TITLE_FIELDS)).default([...TITLE_FIELDS]) }).default({ enabled: true, fields: [...TITLE_FIELDS] }),
  designer: z.string().default(''),
  footer: z.object({ enabled: z.boolean().default(false), text: z.string().default('') }).default({ enabled: false, text: '' }),
  watermark: z.object({ enabled: z.boolean().default(false), text: z.string().default('CONFIDENTIAL'), opacity: z.number().min(0.02).max(0.5).default(0.08) }).default({ enabled: false, text: 'CONFIDENTIAL', opacity: 0.08 }),
  font: z.string().default('Montserrat'),
  ink: z.string().default('#2b2622'),
  accent: z.string().default('#a8834f'),
  applyByDefault: z.boolean().default(true)
})
export type BrandKit = z.infer<typeof BrandKitSchema>
export const defaultBrandKit = (): BrandKit => BrandKitSchema.parse({})
export const parseBrandKit = (json: string | null | undefined): BrandKit => {
  try { return BrandKitSchema.parse(json ? JSON.parse(json) : {}) } catch { return defaultBrandKit() }
}

export const BRAND_PREFIX = 'brand-'
export const isBrandElement = (e: { id: string }): boolean => e.id.startsWith(BRAND_PREFIX)
const MARGIN = 10
const BAND = 13 // mm, height reserved for the title block at the page bottom

/** Title block line, e.g. "PROJECT  Gulshan Residence  ·  CLIENT  Mr. Rahman  ·  …" (empty fields are skipped). */
export function titleBlockText(title: Scene['title'], fields: readonly TitleField[]): string {
  return fields.filter((f) => (title[f] ?? '').trim()).map((f) => `${TITLE_FIELD_LABEL[f].toUpperCase()}  ${title[f]!.trim()}`).join('   ·   ')
}

/**
 * Strip previous brand elements and add the office branding: logo, title block, footer, watermark.
 * Brand elements carry ids prefixed "brand-" so they can be refreshed or removed as a unit.
 */
export function applyBranding(scene: Scene, kit: BrandKit, logoAspect: number | null, logoName = 'Office logo'): Scene {
  const { w: W, h: H } = pageSizeMm(scene.orientation)
  const title = { ...scene.title, designer: scene.title.designer || kit.designer || undefined }
  const out: BoardElement[] = []
  const bottomBand = kit.titleBlock.enabled
  if (kit.watermark.enabled && kit.watermark.text.trim()) {
    const size = Math.min(W, H) / Math.max(6, kit.watermark.text.length) * 1.4
    const len = Math.hypot(W, H) * 0.8
    const ang = Math.atan2(H, W)
    const cx = W / 2 - (len / 2) * Math.cos(ang) + (size / 2) * Math.sin(ang), cy = H / 2 - (len / 2) * Math.sin(ang) - (size / 2) * Math.cos(ang)
    out.push(makeText({ id: `${BRAND_PREFIX}watermark`, name: 'Watermark', segment: 'branding', text: kit.watermark.text.toUpperCase(), x: cx, y: cy, w: len, h: size * 1.3, rotation: (ang * 180) / Math.PI, fontFamily: kit.font, fontSize: size, fontStyle: 'bold', align: 'center', color: kit.ink, opacity: kit.watermark.opacity, letterSpacing: size * 0.15, locked: true }))
  }
  if (kit.titleBlock.enabled) {
    out.push(makeShape('line', { id: `${BRAND_PREFIX}rule`, name: 'Title block rule', segment: 'branding', x: MARGIN, y: H - BAND, w: W - 2 * MARGIN, h: 0.25, fill: kit.accent }))
    out.push(makeText({ id: `${BRAND_PREFIX}title-block`, name: 'Title block', segment: 'branding', text: titleBlockText(title, kit.titleBlock.fields), x: MARGIN, y: H - BAND + 2.5, w: W - 2 * MARGIN - (kit.officeName ? 60 : 0), h: 5, fontFamily: kit.font, fontSize: 2.4, color: kit.ink, letterSpacing: 0.25 }))
    if (kit.officeName) out.push(makeText({ id: `${BRAND_PREFIX}office`, name: 'Office name', segment: 'branding', text: kit.officeName.toUpperCase(), x: W - MARGIN - 60, y: H - BAND + 2.5, w: 60, h: 5, fontFamily: kit.font, fontSize: 2.4, fontStyle: 'bold', align: 'right', color: kit.accent, letterSpacing: 0.5 }))
  }
  if (kit.footer.enabled && kit.footer.text.trim()) {
    out.push(makeText({ id: `${BRAND_PREFIX}footer`, name: 'Footer', segment: 'branding', text: kit.footer.text, x: MARGIN, y: H - (bottomBand ? 6.5 : 9), w: W - 2 * MARGIN, h: 4, fontFamily: kit.font, fontSize: 2.1, align: 'center', color: kit.ink, opacity: 0.75 }))
  }
  if (kit.logoAssetId) {
    const { w, h } = fitContain(logoAspect ?? 2, 1, kit.logoWidth, kit.logoWidth * 0.6)
    const [v, hz] = kit.logoPosition.split('-') as ['top' | 'bottom', 'left' | 'center' | 'right']
    const x = hz === 'left' ? MARGIN : hz === 'right' ? W - MARGIN - w : (W - w) / 2
    const y = v === 'top' ? MARGIN * 0.6 : H - MARGIN * 0.6 - h - (bottomBand ? BAND : 0)
    out.push(makeImage(kit.logoAssetId, logoName, 'logo', { id: `${BRAND_PREFIX}logo`, x, y, w, h, label: { visible: false, fontFamily: kit.font, fontSize: 2.6, color: kit.ink, uppercase: true, width: null } }))
  }
  const rest = scene.elements.filter((e) => !isBrandElement(e))
  const wm = out.filter((e) => e.id === `${BRAND_PREFIX}watermark`)
  const bg = rest.filter((e) => e.segment === 'background')
  const fg = rest.filter((e) => e.segment !== 'background')
  return { ...scene, title, elements: [...bg, ...fg, ...out.filter((e) => !wm.includes(e)), ...wm] }
}

export const removeBranding = (scene: Scene): Scene => ({ ...scene, elements: scene.elements.filter((e) => !isBrandElement(e)) })

/** Keep the title-block text in step with the board's title fields. */
export function refreshTitleBlock(scene: Scene, kit: BrandKit): Scene {
  if (!scene.elements.some((e) => e.id === `${BRAND_PREFIX}title-block`)) return scene
  const text = titleBlockText(scene.title, kit.titleBlock.fields)
  return { ...scene, elements: scene.elements.map((e) => (e.id === `${BRAND_PREFIX}title-block` && e.kind === 'text' ? { ...e, text } : e)) }
}
