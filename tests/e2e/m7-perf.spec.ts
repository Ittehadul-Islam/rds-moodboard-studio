import fs from 'node:fs'
import path from 'node:path'
import { test, expect } from './fixtures'
import { createProjectWithBoard, scene } from './helpers'

test('performance: 80-item board stays smooth while dragging', async ({ rds }) => {
  test.setTimeout(120_000)
  const { page } = rds
  await page.setViewportSize({ width: 1600, height: 1000 })
  await createProjectWithBoard(page, 'Perf')
  // 80 library items (mix of segments) placed in a grid
  await page.evaluate(async () => {
    const w = window as unknown as { rds: { invoke: (c: string, ...a: unknown[]) => Promise<{ items: { id: string; name: string; segment: string; width: number; height: number }[] }> }; __rds: { useBoard: { getState: () => { add: (e: unknown[], l: string) => void } } } }
    const page = await w.rds.invoke('assets:list', { limit: 80 })
    const els = page.items.map((a, i) => ({
      id: `perf${i}`, name: a.name, segment: a.segment, kind: 'image', assetId: a.id, x: 10 + (i % 8) * 34, y: 20 + Math.floor(i / 8) * 38, w: 30, h: 30, rotation: 0, opacity: 1,
      locked: false, hidden: false, groupId: null, shadow: i % 3 === 0 ? { enabled: true, blur: 6, offsetX: 1, offsetY: 2, opacity: 0.25, color: '#000000' } : null,
      mask: i % 4 === 0 ? 'circle' : 'none', radius: 0, crop: null, meta: { code: '', supplier: '', finish: '', notes: '', category: a.segment, colorTemp: '' },
      label: { visible: true, fontFamily: 'Montserrat', fontSize: 2.4, color: '#3b3530', uppercase: true, width: null }, glow: false
    }))
    w.__rds.useBoard.getState().add(els, 'perf')
  })
  expect((await scene(page)).elements).toHaveLength(80)
  await page.waitForTimeout(1500) // images decode
  const node = await page.evaluate(() => {
    const st = (window as unknown as { Konva: { stages: { findOne: (s: string) => { getClientRect: () => { x: number; y: number; width: number; height: number } } }[] } }).Konva.stages[0]!
    const r = st.findOne('#perf27').getClientRect()
    const c = document.querySelector('[data-testid="canvas-wrap"] canvas')!.getBoundingClientRect()
    return { x: c.left + r.x + r.width / 2, y: c.top + r.y + r.height / 2 }
  })
  const diag = await page.evaluate(async () => {
    const st = (window as unknown as { Konva: { stages: { findOne: (s: string) => { draw: () => void; isCached?: () => boolean } ; find: (s: string) => { isCached: () => boolean }[] }[] } }).Konva.stages[0]!
    const layer = st.findOne('.content')
    const t0 = performance.now(); for (let i = 0; i < 20; i++) layer.draw(); const drawMs = (performance.now() - t0) / 20
    let frames = 0; const f0 = performance.now()
    await new Promise<void>((res) => { const loop = (): void => { frames++; if (performance.now() - f0 < 1000) requestAnimationFrame(loop); else res() }; requestAnimationFrame(loop) })
    const cached = st.find('.element').filter((n) => n.isCached()).length
    return { drawMs, idleFps: frames, cached }
  })
  fs.mkdirSync(path.join(process.cwd(), '.tmp'), { recursive: true })
  fs.writeFileSync(path.join(process.cwd(), '.tmp/perf-diag.json'), JSON.stringify(diag))
  await page.evaluate(() => {
    const w = window as unknown as { __fps: { frames: number; t0: number; on: boolean } }
    w.__fps = { frames: 0, t0: performance.now(), on: true }
    const loop = (): void => { if (!w.__fps.on) return; w.__fps.frames++; requestAnimationFrame(loop) }
    requestAnimationFrame(loop)
  })
  await page.mouse.move(node.x, node.y)
  await page.mouse.down()
  const steps = 90
  for (let i = 1; i <= steps; i++) await page.mouse.move(node.x + i * 3, node.y + Math.sin(i / 8) * 40)
  await page.mouse.up()
  const fps = await page.evaluate(() => { const w = window as unknown as { __fps: { frames: number; t0: number; on: boolean } }; w.__fps.on = false; return (w.__fps.frames * 1000) / (performance.now() - w.__fps.t0) })
  const moved = (await scene(page)).elements.find((e) => e.id === 'perf27')!
  expect(moved.x).toBeGreaterThan(10 + 3 * 34 + 20)
  fs.mkdirSync(path.join(process.cwd(), '.tmp'), { recursive: true })
  fs.writeFileSync(path.join(process.cwd(), '.tmp/perf-drag.json'), JSON.stringify({ fps: Math.round(fps), items: 80, ...diag }))
  expect(fps).toBeGreaterThan(45)
})
