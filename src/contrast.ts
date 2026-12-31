import { hueDegrees, swatches, type DynamicHue } from './colours'

/** Normalized RGB channels, with the transfer function specified by the caller. */
export type RGB = readonly [number, number, number]

function decode(value: number) {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

const linear = Array.from({ length: 256 }, (_, byte) => decode(byte / 255))

function encode(channel: number) {
  return channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055
}

function kernel(sigma: number) {
  const radius = Math.ceil(3 * sigma)
  return Array.from({ length: 2 * radius + 1 }, (_, i) =>
    Math.exp(-0.5 * ((i - radius) / sigma) ** 2))
}

/** Sample visible pixels in a Gaussian window, weighting partial coverage by alpha. */
export function createSampler(source: Pick<ImageData, 'data' | 'width' | 'height'>, weight: number) {
  const { data, width, height } = source
  const weights = kernel(Math.max(1, weight))
  const radius = (weights.length - 1) / 2

  // Consecutive grid pixels share most of their Gaussian window. Cache horizontal
  // sums only for requested columns and keep at most one window of rows.
  const rows = Array.from({ length: Math.min(height, weights.length) }, () => ({
    y: -1, sums: new Float64Array(width * 4),
  }))

  let centre = -1
  const activeRows: typeof rows = []

  function prepareRows(y: number) {
    centre = y
    for (let dy = -radius; dy <= radius; dy++) {
      const index = Math.min(height - 1, Math.max(0, y + dy))
      const row = rows[index % rows.length]
      if (row.y !== index) {
        row.y = index
        row.sums.fill(-1)
      }
      activeRows[dy + radius] = row
    }
  }

  function horizontal(x: number, row: (typeof rows)[number]) {
    const { sums, y } = row
    const i = 4 * x
    if (sums[i + 3] >= 0) return sums

    let red = 0, green = 0, blue = 0, total = 0
    for (let dx = -radius; dx <= radius; dx++) {
      const column = Math.min(width - 1, Math.max(0, x + dx))
      const index = (y * width + column) * 4
      const coverage = data[index + 3]
      if (coverage === 0) continue
      const w = weights[dx + radius] * coverage
      red += linear[data[index]] * w
      green += linear[data[index + 1]] * w
      blue += linear[data[index + 2]] * w
      total += w
    }
    sums[i] = red
    sums[i + 1] = green
    sums[i + 2] = blue
    sums[i + 3] = total
    return sums
  }

  return (x: number, y: number): RGB => {
    if (centre !== y) prepareRows(y)
    const i = 4 * x
    let red = 0, green = 0, blue = 0, total = 0
    for (let dy = -radius; dy <= radius; dy++) {
      const sums = horizontal(x, activeRows[dy + radius])
      const w = weights[dy + radius]
      red += sums[i] * w
      green += sums[i + 1] * w
      blue += sums[i + 2] * w
      total += sums[i + 3] * w
    }
    if (total === 0) return [0, 0, 0]
    return [red / total, green / total, blue / total]
  }
}

/** Limits in HSL space for the search in maximum-contrast.md. */
export interface ContrastOptions {
  /** Search all hues, a specific hue or only neutral tones. Defaults to dynamic. */
  mode?: 'dynamic' | 'fixed_hue' | 'grayscale'
  /** Hue in degrees, required for fixed_hue and wrapped modulo 360. */
  hue?: number
  /** Inclusive saturation bounds, defaulting to 0 and 1. Greyscale forces zero. */
  saturation?: readonly [number, number]
  /** Inclusive lightness bounds, defaulting to 0 and 1. */
  lightness?: readonly [number, number]
}

const black: RGB = [0, 0, 0]
const white: RGB = [1, 1, 1]
// Table order decides ties, including mid-grey at zero luma weight.
const cube: readonly RGB[] = [black, white, [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 0, 1]]

function hsl(hue: number, saturation: number, lightness: number): RGB {
  const amplitude = saturation * Math.min(lightness, 1 - lightness)
  function channel(offset: number) {
    const sector = (offset + hue / 30) % 12
    return lightness - amplitude * Math.max(-1, Math.min(sector - 3, 9 - sector, 1))
  }
  return [channel(0), channel(8), channel(4)]
}

function candidates({ mode = 'dynamic', hue, saturation = [0, 1], lightness = [0, 1] }: ContrastOptions) {
  const [lo, hi] = lightness
  const [s0, s1] = mode === 'grayscale' ? [0, 0] : saturation
  if (!(0 <= lo && lo <= hi && hi <= 1 && 0 <= s0 && s0 <= s1 && s1 <= 1)) {
    throw new RangeError('Expected ordered HSL bounds between 0 and 1.')
  }
  if (mode === 'grayscale') {
    const grey: RGB = [lo, lo, lo]
    return lo === hi ? [grey] : [grey, [hi, hi, hi] as const]
  }

  const full = s0 === 0 && s1 === 1 && lo === 0 && hi === 1
  let hues: number[]
  if (mode === 'fixed_hue') {
    if (hue === undefined || !Number.isFinite(hue)) throw new RangeError('Expected a finite hue in degrees.')
    const angle = ((hue % 360) + 360) % 360
    if (full) return [black, white, hsl(angle, 1, 0.5)]
    hues = [angle]
  } else if (mode === 'dynamic') {
    if (full) return cube
    hues = [0, 60, 120, 180, 240, 300]
  } else {
    throw new RangeError('Unknown contrast mode.')
  }

  // The HSL lightness slope changes at 0.5. Each other interval needs only its endpoints.
  const levels = new Set([lo, Math.max(lo, Math.min(hi, 0.5)), hi])
  const saturations = new Set([s0, s1])
  const palette: RGB[] = []
  for (const angle of hues) {
    for (const sat of saturations) {
      for (const level of levels) {
        // Neutral tones repeat across hues. Keep their first occurrence.
        if ((sat === 0 || level === 0 || level === 1) && angle !== hues[0]) continue
        if ((level === 0 || level === 1) && sat !== s0) continue
        palette.push(hsl(angle, sat, level))
      }
    }
  }
  return palette
}

function contrastSearch(sigma: number, options: ContrastOptions) {
  if (!Number.isFinite(sigma) || sigma < 0) throw new RangeError('Expected a finite nonnegative luma weight.')
  const palette = candidates(options)

  // Compare encoded channels directly, keeping the original candidate on a tie.
  return (r: number, g: number, b: number): RGB => {
    if (!(r >= 0 && r <= 1 && g >= 0 && g <= 1 && b >= 0 && b <= 1)) {
      throw new RangeError('Expected normalized sRGB channels.')
    }
    let bestScore = -1
    let best = palette[0]
    for (const ink of palette) {
      const dr = r - ink[0]
      const dg = g - ink[1]
      const db = b - ink[2]
      const dy = (299 * dr + 587 * dg + 114 * db) / 1000
      const score = dr * dr + dg * dg + db * db + sigma * (dy * dy)
      if (score > bestScore) {
        bestScore = score
        best = ink
      }
    }
    return best
  }
}

/**
 * Return the first highest-scoring normalized sRGB colour for a normalized sRGB background.
 * The finite nonnegative sigma adds weight to squared BT.601 luma differences.
 */
export function maximumContrast(r: number, g: number, b: number, sigma: number, options: ContrastOptions = {}): RGB {
  return contrastSearch(sigma, options)(r, g, b)
}

function gridOptions(hue: DynamicHue, customHue: string): ContrastOptions {
  if (hue === 'auto') return { mode: 'dynamic' }
  const degrees = hueDegrees(hue === 'custom' ? customHue : swatches[hue])
  if (degrees === undefined) return { mode: 'grayscale' }
  return { mode: 'fixed_hue', hue: degrees, saturation: [0.6, 1], lightness: [0.2, 0.8] }
}

function byte(value: number) {
  return Math.round(value * 255)
}

/** Precompute the grid palette and choose packed sRGB strokes from linear-light samples. */
export function createColourLookup(lumaWeight: number, hue: DynamicHue = 'auto', customHue: string = swatches.black) {
  const choose = contrastSearch(lumaWeight, gridOptions(hue, customHue))
  return ([r, g, b]: RGB) => {
    const ink = choose(encode(r), encode(g), encode(b))
    return (byte(ink[0]) << 16) | (byte(ink[1]) << 8) | byte(ink[2])
  }
}

/** Select and Gaussian-smooth stroke colours while preserving the mask's edge coverage. */
export function paintStrokes(
  mask: ImageData,
  sample: ReturnType<typeof createSampler>,
  choose: ReturnType<typeof createColourLookup>,
  weight: number,
) {
  const { width, height, data } = mask
  const selected = data.slice()
  const ink = createSampler({ data: selected, width, height }, weight)
  for (let y = 0; y < height; y++) {
    for (let x = 0, i = y * width * 4; x < width; x++, i += 4) {
      if (data[i + 3] === 0) continue
      const colour = choose(sample(x, y))
      selected[i] = colour >> 16
      selected[i + 1] = (colour >> 8) & 255
      selected[i + 2] = colour & 255
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0, i = y * width * 4; x < width; x++, i += 4) {
      if (data[i + 3] === 0) continue
      const [r, g, b] = ink(x, y)
      data[i] = byte(encode(r))
      data[i + 1] = byte(encode(g))
      data[i + 2] = byte(encode(b))
    }
  }
}
