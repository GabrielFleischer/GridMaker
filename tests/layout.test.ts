import { describe, expect, it } from 'vitest'
import { defaults, layout, setPrintScale, tile } from '../src/layout'
import { gridPath } from '../src/grid'

describe('grid geometry', () => {
  it('wraps negative offsets and includes partial squares', () => {
    const grid = { ...defaults(100), x: -4, y: 23 }
    expect(gridPath(24, 18, 10, grid)).toBe('M6 0V18M16 0V18M0 3H24M0 13H24')
  })

  it.each(['flat', 'pointy'] as const)('spans 30 pixels across opposite %s hex edges', shape => {
    const grid = { ...defaults(100), shape }
    const path = gridPath(100, 100, 30, grid)
    const vertices = path.split('M').slice(1).flatMap(line => line.split('L'))
    const centers = vertices.map(vertex => vertex.split(' ').map(Number))
    const axis = shape === 'flat' ? 1 : 0
    const distances = centers.filter(point => Math.abs(point[1 - axis]) < 10)
      .map(point => point[axis])
    expect(distances).toContain(15)
    expect(distances).toContain(-15)
    const period = 30 * Math.sqrt(3)
    const shift = shape === 'flat' ? { x: period } : { y: period }
    expect(gridPath(100, 100, 30, { ...grid, ...shift })).toBe(path)
  })

  it('measures pixels independently of the PDF orientation', () => {
    const grid = { ...defaults(800), format: 'PNG' as const, pixels: 50 }
    const plan = layout(800, 600, grid)
    expect(plan.cell).toBe(50)
    grid.landscape = false
    expect(layout(800, 600, grid).cell).toBe(50)
  })

  it('rejects excessive grid density', () => {
    const grid = defaults(1000)
    grid.format = 'PNG'
    grid.pixels = 1
    expect(layout(1000, 1000, grid).error).toMatch(/cell size/)
    grid.gridEnabled = false
    expect(layout(1000, 1000, grid).error).toBe('')
  })

  it('keeps sheet boundaries and the page limit when the grid is off', () => {
    const grid = defaults(1536)
    setPrintScale(grid, layout(1536, 1024, grid), 200)
    const tiled = layout(1536, 1024, grid)
    grid.gridEnabled = false
    expect(layout(1536, 1024, grid)).toEqual(tiled)
    setPrintScale(grid, tiled, 1100)
    expect(layout(1536, 1024, grid).error).toMatch(/100 pages/)
  })
})

describe('print layout', () => {
  it('fits, centers and sizes cells in PDF points', () => {
    const grid = { ...defaults(1000), cm: 1 }
    const plan = layout(1000, 500, grid)
    const area = tile(plan, 1000, 500, 0)
    expect(plan.pages).toBe(1)
    expect(plan.cell * plan.scale).toBeCloseTo(72 / 2.54)
    expect(area.left).toBeCloseTo(72 / 2.54)
    expect(area.top * 2 + 500 * plan.scale).toBeCloseTo(plan.pageHeight)
    grid.landscape = false
    const portrait = layout(1000, 500, grid)
    expect(portrait.pageHeight).toBe(plan.pageWidth)
    expect(portrait.pageWidth).toBe(plan.pageHeight)
  })

  it('starts tiling at double the fitted size and keeps the printed grid size', () => {
    const grid = defaults(1536)
    const fit = layout(1536, 1024, grid)
    setPrintScale(grid, fit, 200)
    const tiled = layout(1536, 1024, grid)
    expect([tiled.columns, tiled.rows]).toEqual([2, 2])
    expect(tiled.scale).toBeCloseTo(fit.scale * 2)
    expect(tiled.cell * tiled.scale).toBeCloseTo(72 / 2.54)
    setPrintScale(grid, tiled, 300)
    expect(layout(1536, 1024, grid).pages).toBe(9)
    grid.tiled = false
    expect(layout(1536, 1024, grid).pages).toBe(1)
  })

  it('keeps the grid aligned when crossing a sheet boundary', () => {
    const grid = { ...defaults(3000), tiled: true, pixels: 100, cm: 1, x: 10 }
    const plan = layout(3000, 2300, grid)
    expect([plan.columns, plan.rows]).toEqual([2, 2])
    const first = tile(plan, 3000, 2300, 0)
    const next = tile(plan, 3000, 2300, 1)
    expect(next.x).toBeCloseTo(2770)
    expect(next.x).toBe(first.width)
    expect(next.x + next.width).toBeCloseTo(3000)
    expect(tile(plan, 3000, 2300, 2).y).toBeCloseTo(1900)
    expect(plan.cell).toBe(100)
    expect(layout(2770, 1900, grid).pages).toBe(1)
    expect(layout(30000, 30000, grid).error).toMatch(/100 pages/)
  })
})
