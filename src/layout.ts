import type { DynamicHue, FixedPreset } from './colours'

/** Paper dimensions in centimeters, shortest side first. */
export const papers = {
  A5: [14.8, 21], A4: [21, 29.7], A3: [29.7, 42], A2: [42, 59.4],
  Letter: [21.59, 27.94], Legal: [21.59, 35.56],
} as const

/** Output settings shared by the workspace and download handlers. */
export interface Settings {
  /** File type for the next download. */
  format: 'PDF' | 'PNG' | 'JPEG'
  /** Show the grid in the preview and include it in downloads. */
  gridEnabled: boolean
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
  /** Last fixed dot selected, even when the custom hex matches a preset. */
  fixedPreset: FixedPreset
  /** Last custom stroke colour in Fixed mode. */
  customColour: string
  /** Last custom hue in Dynamic mode, stored as a hex colour. */
  customHue: string
  /** Palette used for local contrast when the grid colour is dynamic. */
  dynamicHue: DynamicHue
  /** Adapt the stroke colour to the local image background. */
  highContrast: boolean
  /** Stroke width in image pixels. */
  weight: number
  /** Stroke opacity as a percentage. */
  opacity: number
  /** Extra weight for squared luma differences in Dynamic mode. */
  lumaWeight: number
}

/** Start with a landscape sheet and roughly twenty columns for image downloads. */
export function defaults(width: number): Settings {
  return {
    format: 'PDF', gridEnabled: true, shape: 'square', pixels: Math.max(1, Math.round(width / 20)),
    cm: 1, paper: 'A4', landscape: true, tiled: false, x: 0, y: 0,
    color: '#000000', fixedPreset: 'black', customColour: '#000000',
    highContrast: false, dynamicHue: 'auto', customHue: '#000000', weight: 2, opacity: 65, lumaWeight: 1,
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
  let error: '' | 'tooManyPages' | 'tooManyCells' = ''
  if (settings.format === 'PDF' && pages > 100) {
    error = 'tooManyPages'
  } else if (settings.gridEnabled && (1 + width / cell) * (1 + height / cell) > 40000) {
    error = 'tooManyCells'
  }
  return { pageWidth, pageHeight, fit, scale, cell, tileWidth, tileHeight, columns, rows, pages, error }
}

/** Enlarge the fitted image across sheets while keeping the printed cell size in centimeters. */
export function setPrintScale(settings: Settings, plan: ReturnType<typeof layout>, percent: number) {
  const pointsPerCell = settings.cm * 72 / 2.54
  settings.pixels = pointsPerCell / (plan.fit * percent / 100)
  settings.tiled = true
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
