import sharp from 'sharp'

export type FinishedImage = { ok: true; full: Buffer; small: Buffer } | { ok: false; reason: string }

type Pixels = { data: Buffer; width: number; height: number }

type Bounds = { left: number; top: number; width: number; height: number }

const FULL_WIDTH = 600
const SMALL_WIDTH = 300
const SOLID_ALPHA = 24
const CHANNELS = 4

const alphaAt = (pixels: Pixels, x: number, y: number): number => pixels.data[(y * pixels.width + x) * CHANNELS + 3] ?? 0

const cornersAreClear = (pixels: Pixels): boolean =>
  [
    [0, 0],
    [pixels.width - 1, 0],
    [0, pixels.height - 1],
    [pixels.width - 1, pixels.height - 1],
  ].every(([x = 0, y = 0]) => alphaAt(pixels, x, y) < SOLID_ALPHA)

const indexes = (count: number): number[] => Array.from({ length: count }, (_, index) => index)

const solidBounds = (pixels: Pixels): Bounds | undefined => {
  const solidRows = indexes(pixels.height).filter((y) => indexes(pixels.width).some((x) => alphaAt(pixels, x, y) >= SOLID_ALPHA))
  const top = solidRows.at(0)
  const bottom = solidRows.at(-1)
  if (top === undefined || bottom === undefined) return undefined
  const solidColumns = indexes(pixels.width).filter((x) => solidRows.some((y) => alphaAt(pixels, x, y) >= SOLID_ALPHA))
  const left = solidColumns.at(0) ?? 0
  const right = solidColumns.at(-1) ?? pixels.width - 1
  return { left, top, width: right - left + 1, height: bottom - top + 1 }
}

const readPixels = async (image: Buffer): Promise<Pixels | undefined> => {
  try {
    const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { data, width: info.width, height: info.height }
  } catch {
    return undefined
  }
}

const toWebp = (pixels: Pixels, bounds: Bounds, width: number): Promise<Buffer> =>
  sharp(pixels.data, { raw: { width: pixels.width, height: pixels.height, channels: CHANNELS } })
    .extract(bounds)
    .resize({ width })
    .webp({ quality: 85, alphaQuality: 90 })
    .toBuffer()

export const finishImage = async (image: Buffer): Promise<FinishedImage> => {
  const pixels = await readPixels(image)
  if (pixels === undefined) return { ok: false, reason: 'The file is not a picture that can be read.' }
  const bounds = solidBounds(pixels)
  if (bounds === undefined) return { ok: false, reason: 'The picture is empty.' }
  if (!cornersAreClear(pixels)) return { ok: false, reason: 'The background is not transparent.' }
  const [full, small] = await Promise.all([toWebp(pixels, bounds, FULL_WIDTH), toWebp(pixels, bounds, SMALL_WIDTH)])
  return { ok: true, full, small }
}
