import { gridPath } from './grid'
import { layout, ruler, tile, type Settings } from './layout'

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

function raster(ctx: CanvasRenderingContext2D, settings: Settings) {
  const { width, height } = ctx.canvas
  const plan = layout(width, height, settings)
  ctx.globalAlpha = settings.opacity / 100
  ctx.strokeStyle = settings.color
  ctx.lineWidth = settings.weight
  ctx.stroke(new Path2D(gridPath(width, height, plan.cell, settings)))
  const bar = ruler(width, height, plan, settings)
  if (bar) {
    const { x, y, font, length, label, box } = bar
    ctx.globalAlpha = 1
    ctx.fillStyle = 'rgba(0,0,0,.75)'
    ctx.fillRect(x, y, box, 3 * font)
    ctx.fillStyle = 'white'
    ctx.font = `bold ${font}px sans-serif`
    ctx.textAlign = 'center'
    ctx.fillText(label, x + box / 2, y + 1.35 * font)
    ctx.translate(x + font, y + 2 * font)
    ctx.strokeStyle = 'white'
    ctx.lineWidth = font / 8
    ctx.stroke(new Path2D(`M0 0v${font / 2}M0 ${font / 4}h${length}M${length} 0v${font / 2}`))
  }
  return encode(ctx.canvas, settings.format === 'JPEG')
}

async function printFile(ctx: CanvasRenderingContext2D, settings: Settings) {
  const { PDFDocument, rgb, pushGraphicsState, popGraphicsState, rectangle, clip,
    endPath, StandardFonts } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.HelveticaBold)
  const bytes = await (await encode(ctx.canvas, true)).arrayBuffer()
  const image = await doc.embedJpg(bytes)
  const { width, height } = image
  const plan = layout(width, height, settings)
  const { scale, pageWidth, pageHeight } = plan
  const bar = ruler(width, height, plan, settings)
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
    const offset = { ...settings, x: settings.x - area.x, y: settings.y - area.y }
    page.drawSvgPath(gridPath(area.width, area.height, plan.cell, offset), {
      x, y, scale, borderColor: color, borderWidth: settings.weight,
      borderOpacity: settings.opacity / 100,
    })
    if (bar && index === 0) {
      const left = x + bar.x * scale
      const top = y - bar.y * scale
      const size = bar.font * scale
      const white = rgb(1, 1, 1)
      page.drawRectangle({ x: left, y: top - 3 * size, width: bar.box * scale,
        height: 3 * size, color: rgb(0, 0, 0), opacity: 0.75 })
      page.drawText(bar.label, {
        x: left + (bar.box * scale - font.widthOfTextAtSize(bar.label, size)) / 2,
        y: top - 1.35 * size, font, size, color: white,
      })
      page.drawSvgPath(`M0 0v0.5M0 0.25h${bar.length / bar.font}M${bar.length / bar.font} 0v0.5`,
        { x: left + size, y: top - 2 * size, scale: size, borderWidth: 0.125, borderColor: white })
    }
    page.pushOperators(popGraphicsState())
  }
  return new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' })
}

/** Download a snapshot of the current editor settings and decoded image. */
export async function download(image: HTMLImageElement, filename: string, settings: Settings) {
  const ctx = sourceCanvas(image, settings.format !== 'PNG')
  const file = settings.format === 'PDF' ? await printFile(ctx, settings) : await raster(ctx, settings)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = filename.replace(/\.[^.]+$/, '') + '-grid.' + settings.format.toLowerCase()
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
