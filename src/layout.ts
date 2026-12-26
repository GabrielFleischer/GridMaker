/** Paper dimensions in centimeters, shortest side first. */
export const papers = {
  A5: [14.8, 21], A4: [21, 29.7], A3: [29.7, 42], A2: [42, 59.4],
  Letter: [21.59, 27.94], Legal: [21.59, 35.56],
} as const

/** Output settings shared by the workspace and download handlers. */
export interface Settings {
  /** File type for the next download. */
  format: 'PDF' | 'PNG' | 'JPEG'
  /** Grid shape and hexagon orientation. */
  shape: 'square' | 'flat' | 'pointy'
  /** Cell size in source pixels for raster files and tiled prints. */
  pixels: number
  /** Printed cell size between opposite edges. */
  cm: number
  /** Page format before rotation. */
  paper: keyof typeof papers
  /** Whether the longer paper edge is horizontal. */
  landscape: boolean
  /** Whether to preserve the source grid across sheets. */
  tiled: boolean
  /** Horizontal grid displacement in image pixels. */
  x: number
  /** Vertical grid displacement in image pixels. */
  y: number
  /** Hexadecimal RGB stroke color. */
  color: string
  /** Stroke width in image pixels. */
  weight: number
  /** Stroke opacity as a percentage. */
  opacity: number
  /** Include a labeled ruler on the image. */
  bar: boolean
}

/** Start with a landscape sheet and roughly twenty columns for image downloads. */
export function defaults(width: number): Settings {
  return {
    format: 'PDF', shape: 'square', pixels: Math.max(1, Math.round(width / 20)),
    cm: 1, paper: 'A4', landscape: true, tiled: false, x: 0, y: 0,
    color: '#ffffff', weight: 2, opacity: 65, bar: true,
  }
}

/** Convert image coordinates to points on sheets with a 1 cm margin. */
export function layout(width: number, height: number, settings: Settings) {
  const [short, long] = papers[settings.paper]
  const pt = 72 / 2.54
  const pageWidth = (settings.landscape ? long : short) * pt
  const pageHeight = (settings.landscape ? short : long) * pt
  const usableWidth = pageWidth - 2 * pt
  const usableHeight = pageHeight - 2 * pt
  const fit = Math.min(usableWidth / width, usableHeight / height)
  const scale = settings.tiled ? settings.cm * pt / settings.pixels : fit
  const cell = settings.format === 'PDF' ? settings.cm * pt / scale : settings.pixels
  const tileWidth = usableWidth / scale
  const tileHeight = usableHeight / scale
  const columns = Math.max(1, Math.ceil(width / tileWidth - 1e-9))
  const rows = Math.max(1, Math.ceil(height / tileHeight - 1e-9))
  const pages = columns * rows
  let error = ''
  if (settings.format === 'PDF' && pages > 100) {
    error = 'This layout exceeds 100 pages. Reduce the cell size or choose larger paper.'
  } else if ((1 + width / cell) * (1 + height / cell) > 40000) {
    error = 'Increase the cell size to keep the grid under 40,000 cells.'
  }
  return { pageWidth, pageHeight, scale, cell, tileWidth, tileHeight, columns, rows, pages, error }
}

/** Position a sheet's image crop in source pixels and its top left corner in PDF points. */
export function tile(plan: ReturnType<typeof layout>, width: number, height: number, index: number) {
  const x = index % plan.columns * plan.tileWidth
  const y = Math.floor(index / plan.columns) * plan.tileHeight
  return {
    x, y,
    width: Math.min(width - x, plan.tileWidth),
    height: Math.min(height - y, plan.tileHeight),
    left: (plan.pageWidth - Math.min(width, plan.tileWidth) * plan.scale) / 2,
    top: (plan.pageHeight - Math.min(height, plan.tileHeight) * plan.scale) / 2,
  }
}

/** Size a ruler to fit the first tile and label its length in output units. */
export function ruler(width: number, height: number, plan: ReturnType<typeof layout>, settings: Settings) {
  if (!settings.bar) return
  const pdf = settings.format === 'PDF'
  const area = tile(plan, width, height, 0)
  const unit = pdf ? plan.cell / settings.cm : 1
  const max = area.width / unit * 0.18
  const power = 10 ** Math.floor(Math.log10(max))
  const value = (max >= 5 * power ? 5 : max >= 2 * power ? 2 : 1) * power
  const font = Math.min(area.width / 58, area.height / 16)
  const length = value * unit
  const label = Number(value.toPrecision(4)) + (pdf ? ' cm' : ' px')
  const box = length + font * 2
  return { length, label, font, x: font, y: area.height - font * 4, box }
}
