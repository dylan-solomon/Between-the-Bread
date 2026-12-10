import { describe, it, expect } from 'vitest'
import sharp from 'sharp'
import { finishImage } from '../finishImage'

type Box = { left: number; top: number; width: number; height: number; alpha?: number }

const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 }
const MUSTARD = { r: 220, g: 170, b: 30 }

const cutout = async ({ width, height, boxes }: { width: number; height: number; boxes: Box[] }): Promise<Buffer> => {
  const pieces = await Promise.all(
    boxes.map(async (box) => ({
      input: await sharp({
        create: { width: box.width, height: box.height, channels: 4, background: { ...MUSTARD, alpha: box.alpha ?? 1 } },
      })
        .png()
        .toBuffer(),
      left: box.left,
      top: box.top,
    })),
  )
  return sharp({ create: { width, height, channels: 4, background: CLEAR } }).composite(pieces).png().toBuffer()
}

const onWhite = (width: number, height: number): Promise<Buffer> =>
  sharp({ create: { width, height, channels: 3, background: { r: 255, g: 255, b: 255 } } }).png().toBuffer()

const finished = async (image: Buffer) => {
  const result = await finishImage(image)
  if (!result.ok) throw new Error(`Expected a finished picture, got: ${result.reason}`)
  return { full: await sharp(result.full).metadata(), small: await sharp(result.small).metadata() }
}

describe('finishImage', () => {
  it('cuts away the empty space and makes a 600px-wide WebP that keeps its transparency', async () => {
    const image = await cutout({
      width: 1536,
      height: 1024,
      boxes: [
        { left: 200, top: 400, width: 1200, height: 150 },
        { left: 200, top: 550, width: 600, height: 150 },
      ],
    })

    const { full } = await finished(image)

    expect(full).toMatchObject({ format: 'webp', width: 600, height: 150, hasAlpha: true })
  })

  it('also makes a 300px-wide copy for pages that show many small sandwiches', async () => {
    const image = await cutout({ width: 1536, height: 1024, boxes: [{ left: 200, top: 400, width: 1200, height: 300 }] })

    const { small } = await finished(image)

    expect(small).toMatchObject({ format: 'webp', width: 300, height: 75 })
  })

  it('ignores a faint haze around the ingredient when cutting away the empty space', async () => {
    const image = await cutout({
      width: 1536,
      height: 1024,
      boxes: [
        { left: 0, top: 0, width: 1536, height: 1024, alpha: 0.03 },
        { left: 200, top: 400, width: 1200, height: 300 },
      ],
    })

    const { full } = await finished(image)

    expect(full).toMatchObject({ width: 600, height: 150 })
  })

  it('turns away a picture with a solid background', async () => {
    const result = await finishImage(await onWhite(1536, 1024))

    expect(result).toEqual({ ok: false, reason: 'The background is not transparent.' })
  })

  it('turns away a picture with nothing in it', async () => {
    const result = await finishImage(await cutout({ width: 400, height: 300, boxes: [] }))

    expect(result).toEqual({ ok: false, reason: 'The picture is empty.' })
  })

  it('turns away a file that is not a picture', async () => {
    const result = await finishImage(Buffer.from('not an image'))

    expect(result).toEqual({ ok: false, reason: 'The file is not a picture that can be read.' })
  })
})
