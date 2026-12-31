import { describe, expect, it } from 'vitest'
import { swatches } from '../src/colours'
import { createColourLookup, createSampler, maximumContrast, paintStrokes, type RGB } from '../src/contrast'

function image(width: number, height: number, value: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      data[i] = data[i + 1] = data[i + 2] = value(x, y)
      data[i + 3] = 255
    }
  }
  return { data, width, height, colorSpace: 'srgb' } as ImageData
}

function linear(byte: number) {
  return byte <= 10 ? byte / 3294.6 : ((byte / 255 + 0.055) / 1.055) ** 2.4
}

function referenceAverage(source: ImageData, x: number, y: number, sigma: number) {
  const radius = Math.ceil(sigma * 3)
  let sum = 0
  let total = 0
  for (let i = -radius; i <= radius; i++) {
    for (let j = -radius; j <= radius; j++) {
      const col = Math.max(0, Math.min(source.width - 1, x + i))
      const row = Math.max(0, Math.min(source.height - 1, y + j))
      const weight = Math.exp(-(i * i + j * j) / (2 * sigma * sigma))
      sum += weight * linear(source.data[4 * (row * source.width + col)])
      total += weight
    }
  }
  return sum / total
}

describe('local Gaussian stroke sampling', () => {
  it.each([
    ['checkerboard', (x: number, y: number) => (x + y) % 2 * 255],
    ['edge', (x: number) => x < 7 ? 0 : 255],
    ['noise', (x: number, y: number) => (x * 83 + y * 47) % 256],
  ] as const)('matches a direct two-dimensional Gaussian for %s', (_, value) => {
    const source = image(15, 17, value)
    for (const width of [0.5, 2, 3.5]) {
      const sample = createSampler(source, width)
      for (const [x, y] of [[0, 0], [7, 8], [14, 16]]) {
        const expected = referenceAverage(source, x, y, Math.max(1, width))
        for (const channel of sample(x, y)) expect(channel).toBeCloseTo(expected, 10)
      }
    }
  })

  it('reuses Gaussian rows safely across jumps and partial coverage', () => {
    const source = image(15, 34, (x, y) => (x * 25 + y * 33) % 256)
    const opaque = createSampler(source, 1)
    for (const y of [0, 1, 19, 33, 13, 0]) {
      const expected = referenceAverage(source, 4, y, 1)
      expect(opaque(4, y)[0]).toBeCloseTo(expected, 10)
    }

    const edge = image(3, 1, x => x === 0 ? 255 : 0)
    edge.data[3] = 128
    edge.data[11] = 0
    const left = 128 * (Math.exp(-0.5) + Math.exp(-2) + Math.exp(-4.5))
    expect(createSampler(edge, 1)(1, 0)[0]).toBeCloseTo(left / (left + 255), 10)
    edge.data.fill(0)
    expect(createSampler(edge, 1)(1, 0)).toEqual([0, 0, 0])
  })

  it('averages in linear light and reduces the influence of an isolated pixel', () => {
    const source = image(15, 15, (x, y) => x === 7 && y === 7 ? 255 : 0)
    const narrow = createSampler(source, 1)(7, 7)[0]
    const wide = createSampler(source, 2)(7, 7)[0]
    expect(narrow).toBeCloseTo(0.159, 3)
    expect(wide).toBeLessThan(narrow)
    expect(createSampler(image(1, 1, () => 128), 10)(0, 0)[0]).toBeCloseTo(linear(128), 10)
  })

  it('samples once per covered pixel and preserves partial coverage at the edges', () => {
    const mask = image(1000, 1000, () => 0)
    const onLine = (n: number) => n % 100 === 0 || n % 100 === 99
    for (let i = 0; i < 1000000; i++) {
      const covered = onLine(i % 1000) || onLine(Math.floor(i / 1000))
      mask.data[i * 4 + 3] = covered ? 255 : 0
    }
    mask.data[3] = 96
    let calls = 0
    paintStrokes(mask, () => {
      calls++
      return [0, 0, 0]
    }, () => 0xff8040, 1)
    expect(calls).toBe(39600)
    expect([...mask.data.slice(0, 4)]).toEqual([255, 128, 64, 96])
    expect([...mask.data.slice(4004, 4008)]).toEqual([0, 0, 0, 0])
  })
})

describe('maximum contrast in encoded sRGB', () => {
  it.each([0, 1, 10, Number.MAX_VALUE])('swaps black and white at weight %s', sigma => {
    expect(maximumContrast(0, 0, 0, sigma)).toEqual([1, 1, 1])
    expect(maximumContrast(1, 1, 1, sigma, { mode: 'grayscale' })).toEqual([0, 0, 0])
  })

  it('keeps the first candidate on ties and visits the RGB cube in reference order', () => {
    expect(maximumContrast(0.5, 0.5, 0.5, 0)).toEqual([0, 0, 0])
    expect(maximumContrast(0.5, 0.5, 0, 0)).toEqual([1, 1, 1])
    expect(maximumContrast(0.5, 0, 1, 0)).toEqual([0, 1, 0])
  })

  it('switches from cyan to white at the documented luma threshold over red', () => {
    const threshold = 1 / (0.701 ** 2 - 0.402 ** 2)
    expect(maximumContrast(1, 0, 0, threshold - 0.001)).toEqual([0, 1, 1])
    expect(maximumContrast(1, 0, 0, threshold + 0.001)).toEqual([1, 1, 1])
  })

  it('forces neutral endpoints for greyscale and ignores hue and saturation', () => {
    const options = { mode: 'grayscale', hue: 120, saturation: [0.9, 1], lightness: [0.2, 0.8] } as const
    expect(maximumContrast(0, 0, 0, 1, options)).toEqual([0.8, 0.8, 0.8])
    expect(maximumContrast(1, 1, 1, 1, options)).toEqual([0.2, 0.2, 0.2])
    expect(maximumContrast(0.5, 0.5, 0.5, 0, { mode: 'grayscale' })).toEqual([0, 0, 0])
  })

  it('keeps orange visible with the editor bounds and wraps the hue', () => {
    const orange = { mode: 'fixed_hue', hue: 30 } as const
    expect(maximumContrast(0, 0, 0, 1, orange)).toEqual([1, 1, 1])
    for (const hue of [30, 390, -330]) {
      const ink = maximumContrast(0, 0, 0, 1, {
        ...orange, hue, saturation: [0.6, 1], lightness: [0.2, 0.8],
      })
      expect(ink[0]).toBeCloseTo(1, 12)
      expect(ink[1]).toBeCloseTo(0.8, 12)
      expect(ink[2]).toBeCloseTo(0.6, 12)
    }
  })

  it('checks the lightness midpoint and respects equal endpoints', () => {
    const fixed = { mode: 'fixed_hue', hue: 0, saturation: [1, 1], lightness: [0.2, 0.8] } as const
    expect(maximumContrast(0, 1, 1, 0, fixed)).toEqual([1, 0, 0])
    expect(maximumContrast(0, 1, 1, 0, { ...fixed, lightness: [0.25, 0.25] })).toEqual([0.5, 0, 0])
    expect(maximumContrast(1, 0, 0, 0, { saturation: [1, 1], lightness: [0.25, 0.25] })).toEqual([0, 0.5, 0.5])
  })

  it('rejects invalid channels, luma weights, modes, bounds and missing hues', () => {
    for (const value of [-1, NaN, Infinity, -Infinity]) {
      expect(() => maximumContrast(0, 0, 0, value)).toThrow(RangeError)
      expect(() => maximumContrast(0, value, 0, 1)).toThrow(RangeError)
    }
    expect(() => maximumContrast(1.01, 0, 0, 0)).toThrow(RangeError)
    expect(() => maximumContrast(0, 0, 0, 1, { mode: 'bad' as 'dynamic' })).toThrow(RangeError)
    expect(() => maximumContrast(0, 0, 0, 1, { mode: 'fixed_hue' })).toThrow(RangeError)
    expect(() => maximumContrast(0, 0, 0, 1, { mode: 'fixed_hue', hue: NaN })).toThrow(RangeError)
    expect(() => maximumContrast(0, 0, 0, 1, { saturation: [0.7, 0.2] })).toThrow(RangeError)
    expect(() => maximumContrast(0, 0, 0, 1, { lightness: [0, Infinity] })).toThrow(RangeError)
  })
})

describe('Dynamic grid colours', () => {
  it('encodes linear samples before scoring and uses the configured luma weight', () => {
    const automatic = createColourLookup(1)
    expect(automatic([linear(120), linear(120), linear(120)])).toBe(0xffffff)
    expect(automatic([linear(135), linear(135), linear(135)])).toBe(0)
    expect(automatic([1, 0, 0])).toBe(0x00ffff)
    expect(createColourLookup(4)([1, 0, 0])).toBe(0xffffff)
  })

  it('uses only the hue of preset and custom colours, with neutral custom colours in greyscale', () => {
    const black: RGB = [0, 0, 0]
    expect(createColourLookup(1, 'custom', '#ff8000')(black)).toBe(0xffcc99)
    for (const hex of ['#000000', '#888888', '#ffffff']) {
      const choose = createColourLookup(1, 'custom', hex)
      expect(choose(black)).toBe(0xffffff)
      expect(choose([1, 1, 1])).toBe(0)
    }
    for (const preset of ['pink', 'green', 'blue'] as const) {
      const choose = createColourLookup(1, preset)
      const custom = createColourLookup(1, 'custom', swatches[preset])
      expect(choose(black)).toBe(custom(black))
      expect(choose([1, 1, 1])).toBe(custom([1, 1, 1]))
      expect(choose(black)).not.toBe(0xffffff)
      expect(choose([1, 1, 1])).not.toBe(0)
    }
  })

  it('chooses the stroke from the whole Gaussian neighbourhood around an isolated pixel', () => {
    const source = image(15, 15, (x, y) => x === 7 && y === 7 ? 255 : 0)
    const mask = image(15, 15, () => 0)
    mask.data.fill(0)
    const offset = 4 * (15 * 7 + 7)
    mask.data[offset + 3] = 128
    const choose = createColourLookup(1)
    const sample = createSampler(source, 2)
    paintStrokes(mask, sample, choose, 2)
    const expected = choose(sample(7, 7))
    expect(expected).not.toBe(choose([1, 1, 1]))
    expect([...mask.data.slice(offset, offset + 4)]).toEqual([expected >> 16, (expected >> 8) & 255, expected & 255, 128])
  })

  it.each(['auto', 'white', 'pink', 'custom'] as const)('smooths %s transitions while preserving thin edges', hue => {
    const source = image(256, 3, x => x)
    const mask = image(256, 3, () => 0)
    for (let x = 0; x < 256; x++) {
      mask.data[4 * x + 3] = 0
      mask.data[4 * (512 + x) + 3] = 0
    }
    const choose = createColourLookup(1, hue, '#ff8000')
    paintStrokes(mask, createSampler(source, 2), choose, 2)
    const line = mask.data.slice(256 * 4, 512 * 4)
    const strokes = new Set<number>()
    for (let i = 0; i < line.length; i += 4) {
      strokes.add((line[i] << 16) | (line[i + 1] << 8) | line[i + 2])
      expect(line[i + 3]).toBe(255)
      if (hue === 'white') expect(line[i]).toBe(line[i + 2])
    }
    expect(strokes.size).toBeGreaterThan(6)
    for (let i = 4; i < line.length; i++) {
      expect(Math.abs(line[i] - line[i - 4])).toBeLessThanOrEqual(55)
    }
    expect(mask.data.slice(0, 256 * 4).every(value => value === 0)).toBe(true)
  })
})
