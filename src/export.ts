import { invertedInk } from './inverted'
import { gridPath } from './grid'
import { layout, tile, type Settings } from './layout'

function sourceCanvas(image: HTMLImageElement, white: boolean) {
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

function encode(canvas: HTMLCanvasElement, jpeg: boolean): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('The browser could not export this image. Try a smaller image.'))
    }, jpeg ? 'image/jpeg' : 'image/png', 0.95)
  })
}

function drawGrid(ctx: CanvasRenderingContext2D, image: HTMLImageElement, settings: Settings) {
  const { width, height } = ctx.canvas
  const plan = layout(width, height, settings)
  ctx.globalAlpha = settings.opacity / 100
  if (settings.inverted) {
    const pattern = ctx.createPattern(invertedInk(image), 'no-repeat')
    if (!pattern) throw new Error('Could not create the grid pattern.')
    ctx.strokeStyle = pattern
  } else {
    ctx.strokeStyle = settings.color
  }
  ctx.lineWidth = settings.weight
  ctx.stroke(new Path2D(gridPath(width, height, plan.cell, settings)))
}

async function printFile(ctx: CanvasRenderingContext2D, settings: Settings) {
  const { PDFDocument, rgb, pushGraphicsState, popGraphicsState, rectangle, clip,
    endPath } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  // Inverted lines depend on each source pixel. Composite once before cropping sheets.
  const composite = settings.gridEnabled && settings.inverted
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
    if (settings.gridEnabled && !settings.inverted) {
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
export async function download(image: HTMLImageElement, filename: string, settings: Settings) {
  const ctx = sourceCanvas(image, settings.format !== 'PNG')
  if (settings.gridEnabled && (settings.format !== 'PDF' || settings.inverted)) {
    drawGrid(ctx, image, settings)
  }
  const file = settings.format === 'PDF' ? await printFile(ctx, settings) :
    await encode(ctx.canvas, settings.format === 'JPEG')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = filename.replace(/\.[^.]+$/, '') + '-grid.' + settings.format.toLowerCase()
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
