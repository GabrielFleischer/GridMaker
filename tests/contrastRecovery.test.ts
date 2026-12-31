import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive, ref, shallowRef } from 'vue'
import { defaults } from '../src/layout'
import { useContrast } from '../src/useContrast'
import { describeError } from '../src/export'

describe('High Contrast diagnostics and recovery', () => {
  const image = shallowRef({ naturalWidth: 40, naturalHeight: 24,
    src: 'blob:private-image', alt: 'private.png' } as HTMLImageElement)
  const settings = { ...defaults(40), highContrast: true }

  function mockCanvas(toBlob: (done: BlobCallback) => void) {
    const pixels = { width: 1, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255]) }
    const canvas = { getContext: vi.fn(), toBlob }
    canvas.getContext.mockReturnValue({
      canvas, fillRect() {}, drawImage() {}, clearRect() {}, stroke() {},
      getImageData: () => pixels, putImageData() {},
    })
    vi.stubGlobal('document', { createElement: () => canvas })
    vi.stubGlobal('Path2D', class {})
    return canvas
  }

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('retains the error name and message while removing image URLs', () => {
    const error = new DOMException('Failed on blob:https://example.org/private-image', 'DataCloneError')
    expect(describeError(error)).toBe('DataCloneError: Failed on [URL]')
    expect(describeError(new Error('Invalid data:image/png;base64,ABCD'))).toBe('Error: Invalid [URL]')
  })

  it('keeps only the most recent overlay and composites opacity edits immediately', async () => {
    vi.useFakeTimers()
    const inputs = reactive({ ...settings })
    const encodes: BlobCallback[] = []
    mockCanvas(done => { encodes.push(done) })

    const scope = effectScope()
    const state = scope.run(() => useContrast(image, inputs, ref(10)))!
    try {
      await vi.runAllTimersAsync()
      inputs.lumaWeight = 3
      inputs.lumaWeight = 4
      await nextTick()
      await vi.runAllTimersAsync()
      expect(encodes).toHaveLength(2)
      expect(state.pending.value).toBe(true)

      const latest = new Blob(['new'])
      encodes[1](latest)
      await nextTick()
      encodes[0](new Blob(['old']))
      await nextTick()
      expect(state.overlay.value?.blob).toBe(latest)
      expect(state.pending.value).toBe(false)

      inputs.opacity = 40
      await nextTick()
      await vi.runAllTimersAsync()
      expect(encodes).toHaveLength(2)
      expect(state.pending.value).toBe(false)
      inputs.opacity = 0
      expect(state.overlay.value).toBeUndefined()
      expect(state.pending.value).toBe(false)
    } finally {
      scope.stop()
    }
  })

  it('reports a canvas failure and renders after retry', async () => {
    vi.useFakeTimers()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const canvas = mockCanvas(done => done(new Blob(['overlay'])))
    canvas.getContext.mockReturnValueOnce(null)

    const scope = effectScope()
    const state = scope.run(() => useContrast(image, settings, ref(10)))!
    try {
      await vi.runAllTimersAsync()
      expect(state.failed.value).toBe(true)
      expect(state.diagnostics.value).toContain('Canvas / allocate canvas')
      expect(state.diagnostics.value).toContain('40×24')
      expect(state.diagnostics.value).not.toContain('private')
      expect(log).toHaveBeenCalledOnce()

      state.retry()
      await vi.runAllTimersAsync()
      expect(state.diagnostics.value).toBe('')
      expect(state.pending.value).toBe(false)
      expect(state.overlay.value?.blob).toBeInstanceOf(Blob)
    } finally {
      scope.stop()
    }
  })
})
