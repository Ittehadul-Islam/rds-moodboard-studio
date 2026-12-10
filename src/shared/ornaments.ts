/** Decorative dividers / ornaments drawn as vector paths (viewBox units). Original line-art, no third-party assets. */
export interface Ornament { key: string; name: string; vb: [number, number]; d: string; stroke?: boolean }

export const ORNAMENTS: Ornament[] = [
  { key: 'line-diamond', name: 'Line · Diamond', vb: [200, 12], stroke: true, d: 'M0 6H88 M112 6H200 M100 1L105 6L100 11L95 6Z' },
  { key: 'line-dots', name: 'Line · Dots', vb: [200, 12], stroke: true, d: 'M0 6H84 M116 6H200 M92 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M98 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M104 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0' },
  { key: 'flourish', name: 'Flourish', vb: [200, 24], stroke: true, d: 'M0 12H70 C80 12 84 4 92 4 C98 4 100 10 100 12 C100 10 102 4 108 4 C116 4 120 12 130 12 H200 M100 12 C96 16 96 20 100 22 C104 20 104 16 100 12' },
  { key: 'deco-fan', name: 'Art Deco Fan', vb: [120, 70], stroke: true, d: 'M60 68 L4 30 A60 60 0 0 1 116 30 Z M60 68 L24 14 M60 68 L42 6 M60 68 L60 4 M60 68 L78 6 M60 68 L96 14 M18 40 A48 48 0 0 1 102 40 M32 50 A34 34 0 0 1 88 50' },
  { key: 'deco-border', name: 'Art Deco Border', vb: [300, 40], stroke: true, d: 'M0 30H110 L120 20 L130 30 L140 10 L150 2 L160 10 L170 30 L180 20 L190 30 H300 M0 36H300 M140 10 H160 M130 30 H170' },
  { key: 'arch-frame', name: 'Arch Frame', vb: [100, 140], stroke: true, d: 'M4 138 V50 A46 46 0 0 1 96 50 V138 Z M12 138 V52 A38 38 0 0 1 88 52 V138' },
  { key: 'sunburst', name: 'Sunburst', vb: [100, 100], stroke: true, d: 'M50 30a20 20 0 1 0 0.01 0 M50 2V22 M50 78V98 M2 50H22 M78 50H98 M16 16L30 30 M70 70L84 84 M84 16L70 30 M30 70L16 84 M30 6L38 26 M70 6L62 26 M94 30L74 38 M94 70L74 62 M70 94L62 74 M30 94L38 74 M6 70L26 62 M6 30L26 38' },
  { key: 'quote', name: 'Quote Mark', vb: [60, 44], d: 'M4 44V26C4 12 10 4 24 0L26 6C18 9 15 14 15 22H26V44Z M34 44V26C34 12 40 4 54 0L56 6C48 9 45 14 45 22H56V44Z' },
  { key: 'leaf', name: 'Leaf Sprig', vb: [120, 40], stroke: true, d: 'M2 38 C40 30 80 20 118 2 M30 31 C28 22 34 14 42 12 C42 22 38 28 30 31 M54 24 C52 14 58 7 66 5 C67 15 62 21 54 24 M78 16 C77 7 83 1 90 0 C91 9 86 14 78 16 M40 28 C48 34 58 34 64 30 C56 26 48 26 40 28 M66 20 C74 26 84 25 90 20 C82 17 74 17 66 20' },
  { key: 'corner', name: 'Corner Ornament', vb: [60, 60], stroke: true, d: 'M2 58 V2 H58 M8 58 V8 H58 M2 20 C14 20 20 14 20 2 M8 30 C22 30 30 22 30 8' }
]

export const ornamentByKey = (k: string): Ornament => ORNAMENTS.find((o) => o.key === k) ?? ORNAMENTS[0]!
