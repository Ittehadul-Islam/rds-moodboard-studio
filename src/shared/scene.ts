import { z } from 'zod'

/** Segment = top-level grouping used for layers panel, PSD folders and PPTX groups. */
export const SEGMENTS = [
  'background', 'inspiration', 'palette', 'materials', 'furniture', 'lighting', 'decor', 'text', 'ornament', 'logo', 'branding', 'custom'
] as const
export type Segment = (typeof SEGMENTS)[number]

export const SEGMENT_LABEL: Record<Segment, string> = {
  background: 'Background', inspiration: 'Inspiration', palette: 'Palette', materials: 'Materials', furniture: 'Furniture',
  lighting: 'Lighting', decor: 'Decor', text: 'Text', ornament: 'Ornaments', logo: 'Logo', branding: 'Title Block', custom: 'Custom'
}

export const MaskSchema = z.enum(['none', 'rect', 'circle', 'arch'])
export type Mask = z.infer<typeof MaskSchema>

const ShadowSchema = z.object({ enabled: z.boolean(), blur: z.number(), offsetX: z.number(), offsetY: z.number(), opacity: z.number(), color: z.string() })
export type Shadow = z.infer<typeof ShadowSchema>

export const ItemMetaSchema = z.object({
  code: z.string().default(''),
  supplier: z.string().default(''),
  finish: z.string().default(''),
  notes: z.string().default(''),
  category: z.string().default(''), // e.g. materials/marble/floor
  colorTemp: z.enum(['', '2700K', '3000K', '4000K', '6000K']).default('')
})
export type ItemMeta = z.infer<typeof ItemMetaSchema>

const LabelSchema = z.object({
  visible: z.boolean().default(true),
  fontFamily: z.string().default('Montserrat'),
  fontSize: z.number().default(3.2), // mm
  color: z.string().default('#3b3530'),
  uppercase: z.boolean().default(true),
  /** label box width in mm, centred under the item; null = automatic (see labelWidth) */
  width: z.number().nullable().default(null)
})
export type ItemLabel = z.infer<typeof LabelSchema>

const Base = {
  id: z.string(),
  name: z.string(),
  segment: z.enum(SEGMENTS),
  x: z.number(), // mm, top-left before rotation
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
  rotation: z.number().default(0),
  opacity: z.number().min(0).max(1).default(1),
  locked: z.boolean().default(false),
  hidden: z.boolean().default(false),
  groupId: z.string().nullable().default(null),
  shadow: ShadowSchema.nullable().default(null)
}

export const ImageElementSchema = z.object({
  ...Base,
  kind: z.literal('image'),
  assetId: z.string(),
  mask: MaskSchema.default('none'),
  radius: z.number().default(0),
  /** crop rectangle in source-image fractions (0..1) */
  crop: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).nullable().default(null),
  meta: ItemMetaSchema.default(ItemMetaSchema.parse({})),
  label: LabelSchema.default(LabelSchema.parse({ visible: false })),
  glow: z.boolean().default(false)
})
export const TextElementSchema = z.object({
  ...Base,
  kind: z.literal('text'),
  text: z.string(),
  fontFamily: z.string(),
  fontSize: z.number(), // mm
  fontStyle: z.enum(['normal', 'bold', 'italic', 'bold italic']).default('normal'),
  align: z.enum(['left', 'center', 'right']).default('left'),
  color: z.string(),
  letterSpacing: z.number().default(0),
  lineHeight: z.number().default(1.2)
})
export const ShapeElementSchema = z.object({
  ...Base,
  kind: z.literal('shape'),
  shape: z.enum(['rect', 'ellipse', 'line', 'arch']),
  fill: z.string(),
  stroke: z.string().default(''),
  strokeWidth: z.number().default(0),
  radius: z.number().default(0)
})
export const SwatchElementSchema = z.object({
  ...Base,
  kind: z.literal('swatch'),
  color: z.string(),
  shape: z.enum(['circle', 'rect']).default('circle'),
  showHex: z.boolean().default(true),
  colorName: z.string().default(''),
  showName: z.boolean().default(true)
})
export const OrnamentElementSchema = z.object({
  ...Base,
  kind: z.literal('ornament'),
  ornament: z.string(), // key into ornament library (SVG paths)
  color: z.string()
})
export const ElementSchema = z.discriminatedUnion('kind', [
  ImageElementSchema, TextElementSchema, ShapeElementSchema, SwatchElementSchema, OrnamentElementSchema
])
export type ImageElement = z.infer<typeof ImageElementSchema>
export type TextElement = z.infer<typeof TextElementSchema>
export type ShapeElement = z.infer<typeof ShapeElementSchema>
export type SwatchElement = z.infer<typeof SwatchElementSchema>
export type OrnamentElement = z.infer<typeof OrnamentElementSchema>
export type BoardElement = z.infer<typeof ElementSchema>

export const GroupSchema = z.object({ id: z.string(), name: z.string() })

/** A template slot as stored on the board (so placing/replacing items can target it later). */
export const SlotRecSchema = z.object({
  id: z.string(),
  role: z.string(),
  /** custom section key for role "custom" */
  key: z.string().optional(),
  x: z.number(), y: z.number(), w: z.number(), h: z.number(),
  mask: MaskSchema.optional(),
  label: z.boolean().optional(),
  radius: z.number().optional()
})
export type SlotRec = z.infer<typeof SlotRecSchema>
export const PaletteAreaSchema = z.object({ x: z.number(), y: z.number(), w: z.number(), d: z.number(), shape: z.enum(['circle', 'rect']), hex: z.boolean(), names: z.boolean().optional() })
export type PaletteArea = z.infer<typeof PaletteAreaSchema>
export const LayoutSchema = z.object({ slots: z.array(SlotRecSchema), palette: PaletteAreaSchema.nullable() })
export type Layout = z.infer<typeof LayoutSchema>
export const CustomSectionSchema = z.object({ key: z.string(), name: z.string() })
export type CustomSection = z.infer<typeof CustomSectionSchema>

export const SCENE_SCHEMA_VERSION = 1
export const SceneSchema = z.object({
  schemaVersion: z.literal(SCENE_SCHEMA_VERSION),
  orientation: z.enum(['portrait', 'landscape']),
  background: z.string().default('#f5f0e8'),
  elements: z.array(ElementSchema).default([]),
  groups: z.array(GroupSchema).default([]),
  title: z.object({
    project: z.string(), client: z.string(), space: z.string(), style: z.string(), date: z.string(), designer: z.string(), revision: z.string()
  }).partial().default({}),
  templateId: z.string().nullable().default(null),
  /** slots + palette area of the applied template (null = free layout, or a board made before slots were stored) */
  layout: LayoutSchema.nullable().default(null),
  /** user-added custom sections the template makes room for */
  customSections: z.array(CustomSectionSchema).default([])
})
export type Scene = z.infer<typeof SceneSchema>

export function emptyScene(orientation: 'portrait' | 'landscape' = 'portrait'): Scene {
  return SceneSchema.parse({ schemaVersion: SCENE_SCHEMA_VERSION, orientation })
}

/**
 * Parse scene JSON defensively. If some elements are invalid (e.g. made by a newer version), only those are
 * dropped and `error` says how many; unreadable JSON yields an empty scene + error flag.
 */
export function parseScene(json: string): { scene: Scene; error: string | null } {
  try {
    const raw: unknown = JSON.parse(json)
    const res = SceneSchema.safeParse(raw)
    if (res.success) return { scene: res.data, error: null }
    if (raw && typeof raw === 'object' && Array.isArray((raw as { elements?: unknown }).elements)) {
      const els = (raw as { elements: unknown[] }).elements
      const ok = els.filter((e) => ElementSchema.safeParse(e).success)
      const salvaged = SceneSchema.safeParse({ ...raw, elements: ok })
      if (salvaged.success) return { scene: salvaged.data, error: `${els.length - ok.length} element(s) could not be read` }
    }
    return { scene: emptyScene(), error: res.error.message }
  } catch (e) {
    return { scene: emptyScene(), error: (e as Error).message }
  }
}
