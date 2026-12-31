import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import { createColourLookup, createSampler, paintStrokes } from './contrast'
import { describeError, encode, sourceCanvas } from './export'
import { gridPath } from './grid'
import type { Settings } from './layout'

/** A completed layer with a temporary offset while the user moves the grid. */
export interface Overlay {
  /** Transparent strokes at source resolution. */
  blob: Blob
  /** Horizontal offset in source pixels. */
  x: number
  /** Vertical offset in source pixels. */
  y: number
}

/** Paint High Contrast on the editor canvas and share the result with downloads. */
export function useContrast(image: Ref<HTMLImageElement | undefined>, settings: Settings,
  cell: Ref<number>) {
  // The preview and export apply opacity to the finished overlay.
  const visible = computed(() => settings.gridEnabled && settings.highContrast && settings.opacity > 0)
  const target = computed(() => {
    const source = image.value
    if (!source || !visible.value || !cell.value) return
    const { weight, x, y, shape, dynamicHue, customHue, lumaWeight } = settings
    return { source, weight, x, y, shape, dynamicHue, customHue, lumaWeight, cell: cell.value }
  })
  const completed = shallowRef<{ job: NonNullable<typeof target.value>, blob: Blob }>()
  const overlay = computed((): Overlay | undefined => {
    const result = completed.value
    const job = target.value
    if (!result || !job || result.job.source !== job.source || result.job.dynamicHue !== job.dynamicHue) return
    if (result.job.customHue !== job.customHue || result.job.lumaWeight !== job.lumaWeight) return
    return { blob: result.blob, x: settings.x - result.job.x, y: settings.y - result.job.y }
  })
  const pending = computed(() => !!target.value && completed.value?.job !== target.value)
  const diagnostics = ref('')
  const failed = computed(() => !!diagnostics.value)
  const attempts = ref(0)
  const choose = computed(() => createColourLookup(settings.lumaWeight, settings.dynamicHue, settings.customHue))
  let canvas: { ctx: CanvasRenderingContext2D, pixels: ImageData } | undefined

  watch([target, attempts], ([job], [previous], onCleanup) => {
    if (job?.source !== previous?.source) {
      canvas = undefined
      completed.value = undefined
    }
    diagnostics.value = ''
    if (!job) return

    // Let a burst of pointer events settle before sampling at the new position.
    let cancelled = false
    const timer = setTimeout(async () => {
      const { source, shape, cell, weight } = job
      const { naturalWidth: width, naturalHeight: height } = source
      let stage = 'allocate canvas'
      try {
        if (!canvas) {
          const ctx = sourceCanvas(source, true)
          stage = 'read source pixels'
          canvas = { ctx, pixels: ctx.getImageData(0, 0, width, height) }
        }

        stage = 'paint strokes'
        const { ctx, pixels } = canvas
        ctx.clearRect(0, 0, width, height)
        ctx.lineWidth = weight
        ctx.stroke(new Path2D(gridPath(width, height, cell, job)))
        const mask = ctx.getImageData(0, 0, width, height)
        paintStrokes(mask, createSampler(pixels, weight), choose.value, weight)
        ctx.putImageData(mask, 0, 0)
        stage = 'encode overlay'
        const blob = await encode(ctx.canvas, false)
        if (!cancelled) completed.value = { job, blob }
      } catch (error) {
        if (cancelled) return
        canvas = undefined
        diagnostics.value = `${width}×${height} · ${shape} · ${job.dynamicHue} · cell ${cell.toFixed(2)} px · line ${weight} px · opacity ${settings.opacity}% · luma ${job.lumaWeight}\nCanvas / ${stage}: ${describeError(error)}`
        console.error('[Grid Maker] High Contrast failed\n' + diagnostics.value)
      }
    }, 50)
    onCleanup(() => {
      cancelled = true
      clearTimeout(timer)
    })
  }, { immediate: true })

  /** Try rendering the current overlay again after a canvas error. */
  function retry() {
    attempts.value++
  }

  return { overlay, pending, failed, diagnostics, retry }
}
