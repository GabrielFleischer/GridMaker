import { gridPath } from './grid'
import { layout, tile, type Settings } from './layout'

/** Format an error for the console and diagnostics panel, redacting local and remote URLs. */
export function describeError(error: unknown) {
  const reason = error instanceof Error || error instanceof DOMException
    ? error.name + ': ' + error.message
    : String(error)
  return reason.replace(/(?:blob:|data:|https?:\/\/|file:\/\/)[^\s]+/gi, '[URL]').slice(0, 400)
}

/** Draw the original image at source resolution with an optional white background. */
export function sourceCanvas(image: HTMLImageElement, white: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Use a smaller image to fit the browser canvas.')
  if (white) {
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.drawImage(image, 0, 0)
  return ctx
}

/** Encode a rendered canvas for download or use as a transparent grid layer. */
export function encode(canvas: HTMLCanvasElement, jpeg: boolean): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('The browser could not export this image. Try a smaller image.'))
    }, jpeg ? 'image/jpeg' : 'image/png', 0.95)
  })
}

function drawGrid(ctx: CanvasRenderingContext2D, settings: Settings) {
  const { width, height } = ctx.canvas
  const plan = layout(width, height, settings)
  ctx.strokeStyle = settings.color
  ctx.lineWidth = settings.weight
  ctx.stroke(new Path2D(gridPath(width, height, plan.cell, settings)))
}

async function printFile(ctx: CanvasRenderingContext2D, settings: Settings) {
  const { PDFDocument, rgb, pushGraphicsState, popGraphicsState, rectangle, clip,
    endPath } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  // Composite the full High Contrast grid once so every sheet uses the same colours.
  const composite = settings.gridEnabled && settings.highContrast
  const bytes = await (await encode(ctx.canvas, !composite)).arrayBuffer()
  const image = await (composite ? doc.embedPng(bytes) : doc.embedJpg(bytes))
  const { width, height } = image
  const plan = layout(width, height, settings)
  const { scale, pageWidth, pageHeight } = plan
  const channel = (start: number) => parseInt(settings.color.slice(start, start + 2), 16) / 255
  const color = rgb(channel(1), channel(3), channel(5))

  for (let index = 0; index < plan.pages; index++) {
    const page = doc.addPage([pageWidth, pageHeight])
    const area = tile(plan, width, height, index)
    const x = area.left
    const y = pageHeight - area.top
    // PDF coordinates start at the bottom left. Clip before drawing the full image.
    page.pushOperators(pushGraphicsState(),
      rectangle(x, y - area.height * scale, area.width * scale, area.height * scale),
      clip(), endPath())
    page.drawImage(image, {
      x: x - area.x * scale, y: y - (height - area.y) * scale,
      width: width * scale, height: height * scale,
    })
    if (settings.gridEnabled && !settings.highContrast) {
      const offset = { ...settings, x: settings.x - area.x, y: settings.y - area.y }
      page.drawSvgPath(gridPath(area.width, area.height, plan.cell, offset), {
        x, y, scale, borderColor: color, borderWidth: settings.weight,
        borderOpacity: settings.opacity / 100,
      })
    }
    page.pushOperators(popGraphicsState())
  }
  return new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' })
}

/** Download a snapshot of the current editor settings and decoded image. */
export async function download(image: HTMLImageElement, filename: string, settings: Settings, overlay?: Blob) {
  const ctx = sourceCanvas(image, settings.format !== 'PNG')
  if (settings.gridEnabled && settings.opacity > 0) {
    ctx.globalAlpha = settings.opacity / 100
    if (settings.highContrast) {
      if (!overlay) throw new Error('Missing High Contrast overlay.')
      const layer = new Image()
      layer.src = URL.createObjectURL(overlay)
      try {
        await layer.decode()
        ctx.drawImage(layer, 0, 0)
      } finally {
        URL.revokeObjectURL(layer.src)
      }
    } else if (settings.format !== 'PDF') {
      drawGrid(ctx, settings)
    }
  }
  const file = settings.format === 'PDF' ? await printFile(ctx, settings) :
    await encode(ctx.canvas, settings.format === 'JPEG')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = filename.replace(/\.[^.]+$/, '') + '-grid.' + settings.format.toLowerCase()
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
