/** Shared sRGB colours for fixed strokes and dynamic hue selection. */
export const swatches = {
  white: '#ffffff',
  black: '#000000',
  green: '#39ff14',
  blue: '#00bfff',
  pink: '#ff1493',
} as const

const sharedPresets = ['green', 'blue', 'pink', 'custom'] as const

/** Fixed choices in display order. */
export const fixedPresets = ['white', 'black', ...sharedPresets] as const
/** Dynamic choices in display order. White restricts the ink to greys. */
export const dynamicHues = ['auto', 'white', ...sharedPresets] as const

/** A solid swatch or the user's last custom colour. */
export type FixedPreset = typeof fixedPresets[number]
/** Dynamic grid colour selected in the picker. */
export type DynamicHue = typeof dynamicHues[number]

/** Extract the HSL hue in degrees from a six-digit hex colour. Neutral colours have no hue. */
export function hueDegrees(hex: string): number | undefined {
  const value = parseInt(hex.slice(1), 16)
  const red = value >> 16
  const green = (value >> 8) & 255
  const blue = value & 255
  const maximum = Math.max(red, green, blue)
  const range = maximum - Math.min(red, green, blue)
  if (range === 0) return undefined

  if (maximum === red) return (60 * (green - blue) / range + 360) % 360
  if (maximum === green) return 120 + 60 * (blue - red) / range
  return 240 + 60 * (red - green) / range
}
