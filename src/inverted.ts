// Convert sRGB bytes to linear light once, outside the pixel loop.
const linear = Array.from({ length: 256 }, (_, byte) => {
  const value = byte / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
})

function luminance(r: number, g: number, b: number) {
  return 0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b]
}

/** Invert RGB in place. Pick black or white if the inverse has less than 3:1 contrast. */
export function invertPixels(data: Uint8ClampedArray) {
  for (let i = 0; i < data.length; i += 4) {
    // The preview and printed output show transparent pixels against white.
    const alpha = data[i + 3] / 255
    const r = 255 - Math.round((255 - data[i]) * alpha)
    const g = 255 - Math.round((255 - data[i + 1]) * alpha)
    const b = 255 - Math.round((255 - data[i + 2]) * alpha)
    const source = luminance(r, g, b) + 0.05
    const opposite = luminance(255 - r, 255 - g, 255 - b) + 0.05
    if (Math.max(source, opposite) < 3 * Math.min(source, opposite)) {
      const ink = source / 0.05 >= 1.05 / source ? 0 : 255
      data[i] = data[i + 1] = data[i + 2] = ink
    } else {
      data[i] = 255 - r
      data[i + 1] = 255 - g
      data[i + 2] = 255 - b
    }
    data[i + 3] = 255
  }
}

/** Build a stroke texture aligned to the original image, independent of grid geometry. */
export function invertedInk(image: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Cannot prepare the inverted grid.')
  ctx.drawImage(image, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  invertPixels(pixels.data)
  ctx.putImageData(pixels, 0, 0)
  return canvas
}
