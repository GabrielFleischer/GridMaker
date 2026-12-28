import { describe, expect, it } from 'vitest'
import { invertPixels } from '../src/inverted'

describe('inverted grid ink', () => {
  it('inverts each colour independently along a stroke', () => {
    const pixels = new Uint8ClampedArray([
      0, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 255, 12, 36, 70, 255,
    ])
    invertPixels(pixels)
    expect([...pixels]).toEqual([
      255, 255, 255, 255, 0, 0, 0, 255, 0, 255, 255, 255, 243, 219, 185, 255,
    ])
  })

  it('chooses a contrasting stroke where inversion would blend into grey', () => {
    const pixels = new Uint8ClampedArray([110, 110, 110, 255, 128, 128, 128, 255])
    invertPixels(pixels)
    expect([...pixels]).toEqual([255, 255, 255, 255, 0, 0, 0, 255])
  })

  it('accounts for the white background under transparent pixels', () => {
    const pixels = new Uint8ClampedArray([0, 0, 0, 0, 255, 0, 0, 64])
    invertPixels(pixels)
    expect([...pixels]).toEqual([0, 0, 0, 255, 0, 64, 64, 255])
  })
})
