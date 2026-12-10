import { describe, expect, it } from 'vitest'
import { extractPalette, hexToRgb, isDark, normalizeHex, parseRgb, rgbToHex } from '@shared/palette'

describe('palette helpers', () => {
  it('parses and formats colours', () => {
    expect(normalizeHex('ABC')).toBe('#aabbcc'); expect(normalizeHex('#1F4D3A')).toBe('#1f4d3a'); expect(normalizeHex('xyz')).toBeNull()
    expect(parseRgb('rgb(31, 77, 58)')).toBe('#1f4d3a'); expect(parseRgb('31 77 58')).toBe('#1f4d3a'); expect(parseRgb('300,0,0')).toBeNull(); expect(parseRgb('nope')).toBeNull()
    expect(hexToRgb('#1f4d3a')).toEqual([31, 77, 58]); expect(rgbToHex(300, -1, 15.6)).toBe('#ff0010')
    expect(isDark('#1f4d3a')).toBe(true); expect(isDark('#f6f1ea')).toBe(false)
  })
  it('extracts distinct dominant colours, ignoring transparency', () => {
    const px: number[] = []
    for (let i = 0; i < 3000; i++) px.push(240, 235, 225, 255)
    for (let i = 0; i < 1500; i++) px.push(30, 77, 58, 255)
    for (let i = 0; i < 900; i++) px.push(200, 160, 90, 255)
    for (let i = 0; i < 3000; i++) px.push(255, 0, 0, 0)
    const p = extractPalette(new Uint8ClampedArray(px), 5)
    expect(p.slice(0, 3)).toEqual(['#f0ebe1', '#1e4d3a', '#c8a05a'])
  })
})
