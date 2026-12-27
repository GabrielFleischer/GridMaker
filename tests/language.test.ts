import { describe, expect, it } from 'vitest'
import { resolveLanguage } from '../src/language'

describe('language selection', () => {
  it.each([
    ['fr-CH', 'fr'], ['de-AT', 'de'], ['it-CH', 'it'], ['es-MX', 'es'], ['en-US', 'en'],
  ])('matches %s by language', (tag, expected) => {
    expect(resolveLanguage('auto', [tag])).toBe(expected)
  })

  it('follows the browser preference order and ignores unsupported languages', () => {
    expect(resolveLanguage('auto', ['nl', 'FR-ca', 'es'])).toBe('fr')
    expect(resolveLanguage('auto', ['en-GB', 'it'])).toBe('en')
  })

  it('falls back to British English when no preference matches', () => {
    expect(resolveLanguage('auto', [])).toBe('en')
    expect(resolveLanguage('auto', ['ja-JP'])).toBe('en')
  })

  it('honours a manual choice and ignores an obsolete stored value', () => {
    expect(resolveLanguage('es', ['fr'])).toBe('es')
    expect(resolveLanguage('obsolete', ['de'])).toBe('de')
  })
})
