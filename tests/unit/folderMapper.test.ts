import { describe, expect, it } from 'vitest'
import { isImageFile, mapPath, nameFromFile } from '@shared/folderMapper'
import { categoryLabel, exportFolder, findCategory, LIBRARY, setCustomSegments, slug } from '@shared/taxonomy'

describe('folder → category mapping', () => {
  it('maps the documented examples', () => {
    expect(mapPath('Furniture/Sofa/Modern/curved.png')).toMatchObject({ segment: 'furniture', category: 'sofa', style: 'Modern', confidence: 3 })
    expect(mapPath('Materials/Marble/Floor/carrara.jpg')).toMatchObject({ segment: 'materials', category: 'marble', subcategory: 'floor', confidence: 3 })
  })
  it('"Other"/"Custom" folders fall back as before; custom segments map by their own names', () => {
    setCustomSegments([])
    expect(mapPath('Other/x.png')).toMatchObject({ segment: 'inspiration', category: 'hero' })
    expect(mapPath('Custom/x.png')).toMatchObject({ segment: 'inspiration', category: 'hero' })
    setCustomSegments([{ key: 'sanitary-ware', name: 'Sanitary Ware' }])
    expect(mapPath('Others/x.png')).toMatchObject({ segment: 'inspiration', category: 'hero' })
    expect(mapPath('Sanitary Ware/Modern/wc.png')).toMatchObject({ segment: 'custom', category: 'sanitary-ware', style: 'Modern' })
    setCustomSegments([])
  })
  it('handles missing segment folder, plurals, aliases, case, underscores', () => {
    expect(mapPath('tiles/kitchen_backsplash/x.jpg')).toMatchObject({ segment: 'materials', category: 'tiles', subcategory: 'kitchen-backsplash' })
    expect(mapPath('LIGHTS/Pendants/3000K/p.png')).toMatchObject({ segment: 'lighting', category: 'pendant', attrs: { colorTemp: '3000K' } })
    expect(mapPath('Decor/Plants/a.webp')).toMatchObject({ segment: 'decor', category: 'planter-indoor-plant' })
    expect(mapPath('Furniture/Couch/x.png')).toMatchObject({ segment: 'furniture', category: 'sofa' })
    expect(mapPath('Materials/Handles/Knob/Rose Gold/h.png')).toMatchObject({ category: 'handles', subcategory: 'knob', attrs: { color: 'Rose Gold' } })
    expect(mapPath('Materials/Marble/Feature Wall/Nero Marquina/m.jpg')).toMatchObject({ subcategory: 'feature-wall', attrs: { type: 'Nero Marquina' } })
    expect(mapPath('Fabrics/Velvet/Sofa/v.jpg')).toMatchObject({ category: 'fabrics', subcategory: 'velvet', attrs: { place: 'Sofa' } })
    expect(mapPath('Logos/rds.svg')).toMatchObject({ segment: 'logo', category: 'logo' })
    expect(mapPath('Lighting/l.png')).toMatchObject({ segment: 'lighting', category: 'chandelier', confidence: 1 })
  })
  it('falls back and reports unmatched folders', () => {
    const m = mapPath('Random Stuff/2024/photo.jpg')
    expect(m).toMatchObject({ segment: 'inspiration', category: 'hero', confidence: 0, unmatched: ['Random Stuff', '2024'] })
    expect(mapPath('x.png', 'decor').segment).toBe('decor')
    expect(mapPath('Furniture/Sofa/Weird/x.png').unmatched).toEqual(['Weird'])
  })
  it('names, extensions, taxonomy helpers', () => {
    expect(nameFromFile('C:\\lib\\calacatta_gold-polished.JPG')).toBe('Calacatta Gold Polished')
    expect(nameFromFile('___.png')).toBe('Untitled')
    expect(nameFromFile('বসার_ঘর.png')).toBe('বসার ঘর')
    expect(isImageFile('a.JPEG')).toBe(true); expect(isImageFile('a.gif')).toBe(false)
    expect(slug('Dining Table & Chairs')).toBe('dining-table-and-chairs')
    expect(categoryLabel('materials', 'tiles', 'floor')).toBe('Tiles · Floor')
    expect(categoryLabel('furniture', 'nope')).toBe('nope')
    expect(exportFolder('materials', 'tiles')).toEqual(['Materials', 'Tiles'])
    expect(exportFolder('furniture', 'sofa')).toEqual(['Furniture'])
    expect(exportFolder('text', '')).toEqual([])
    expect(findCategory('materials', 'glass')?.subs.length).toBe(6)
    // every segment has categories, every category key unique within its segment
    for (const s of LIBRARY) expect(new Set(s.categories.map((c) => c.key)).size).toBe(s.categories.length)
  })
})
