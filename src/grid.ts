import { defineHex, Orientation } from 'honeycomb-grid'
import type { Settings } from './layout'

function wrap(value: number, period: number) {
  return ((value % period) + period) % period
}

/** Build a single stroke path in image pixels, including partial cells at the edges. */
export function gridPath(width: number, height: number, size: number,
  grid: Pick<Settings, 'shape' | 'x' | 'y'>): string {
  const lines: string[] = []
  if (grid.shape === 'square') {
    for (let x = wrap(grid.x, size); x <= width; x += size) {
      lines.push(`M${x} 0V${height}`)
    }
    for (let y = wrap(grid.y, size); y <= height; y += size) {
      lines.push(`M0 ${y}H${width}`)
    }
  } else {
    const flat = grid.shape === 'flat'
    const Hex = defineHex({
      dimensions: size / Math.sqrt(3),
      orientation: flat ? Orientation.FLAT : Orientation.POINTY,
    })
    const origin = new Hex()
    const stepX = origin.width * (flat ? 0.75 : 1)
    const stepY = origin.height * (flat ? 1 : 0.75)
    const shiftX = wrap(grid.x, stepX * 2)
    const shiftY = wrap(grid.y, stepY * 2)
    // Each cell owns three consecutive edges. Include neighbors outside the crop.
    for (let row = -3; row <= height / stepY + 2; row++) {
      for (let col = -3; col <= width / stepX + 2; col++) {
        const hex = new Hex({ row, col })
        const points = hex.corners.slice(0, 4).map(({ x, y }) =>
          (x + shiftX).toFixed(4) + ' ' + (y + shiftY).toFixed(4))
        lines.push('M' + points.join('L'))
      }
    }
  }
  return lines.join('')
}
