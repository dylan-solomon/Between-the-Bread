import { describe, it, expect } from 'vitest'
import type { Catalog } from '../imageNames'
import { processIngredientImages } from '../processIngredientImages'
import type { Deps } from '../processIngredientImages'
import type { FinishedImage } from '../finishImage'

type Entry = NonNullable<Catalog['bread']>[number]

const entry = (overrides: Partial<Entry> & Pick<Entry, 'slug'>): Entry => ({ enabled: true, is_trigger: false, ...overrides })

const catalog: Catalog = {
  bread: [entry({ slug: 'tortilla' })],
  protein: [entry({ slug: 'turkey' }), entry({ slug: 'lobster', enabled: false })],
  cheese: [entry({ slug: 'swiss' })],
}

const good: FinishedImage = { ok: true, full: Buffer.from('full'), small: Buffer.from('small') }

const setup = ({
  raw,
  alreadyFinished = [],
  results = {},
}: {
  raw: string[]
  alreadyFinished?: string[]
  results?: Record<string, FinishedImage>
}) => {
  const written: { name: string; full: string; small: string }[] = []
  const manifests: string[][] = []
  const lines: string[] = []
  const deps: Deps = {
    catalog,
    listRaw: () => Promise.resolve(raw),
    readRaw: (file) => Promise.resolve(Buffer.from(file)),
    finish: (image) => Promise.resolve(results[image.toString()] ?? good),
    write: (name, image) => {
      written.push({ name, full: image.full.toString(), small: image.small.toString() })
      return Promise.resolve()
    },
    listFinished: () => Promise.resolve([...alreadyFinished, ...written.map((image) => image.name)]),
    writeManifest: (names) => {
      manifests.push(names)
      return Promise.resolve()
    },
    log: (line) => {
      lines.push(line)
    },
  }
  return { deps, written, manifests, lines }
}

describe('processIngredientImages', () => {
  it('finishes each raw picture and saves it under the ingredient name', async () => {
    const { deps, written } = setup({ raw: ['Turkey.png', 'swiss.png'] })

    await processIngredientImages(deps)

    expect(written).toEqual([
      { name: 'turkey', full: 'full', small: 'small' },
      { name: 'swiss', full: 'full', small: 'small' },
    ])
  })

  it('rebuilds the list of ingredients with pictures from everything finished so far, in order', async () => {
    const { deps, manifests } = setup({ raw: ['turkey.png'], alreadyFinished: ['tortilla', 'swiss'] })

    await processIngredientImages(deps)

    expect(manifests).toEqual([['swiss', 'tortilla', 'turkey']])
  })

  it('skips pictures it cannot use and says why', async () => {
    const { deps, written, lines } = setup({
      raw: ['turky.png', 'swiss.png', 'turkey.png'],
      results: { 'swiss.png': { ok: false, reason: 'The background is not transparent.' } },
    })

    const summary = await processIngredientImages(deps)

    expect(written.map((image) => image.name)).toEqual(['turkey'])
    expect(lines).toContain('Not an ingredient name: turky.png')
    expect(lines).toContain('Skipped swiss.png: The background is not transparent.')
    expect(summary).toEqual({ finished: 1, skipped: 2 })
  })

  it('lists the pictures still to make, rollable ingredients first', async () => {
    const { deps, lines } = setup({ raw: ['turkey.png'] })

    await processIngredientImages(deps)

    expect(lines).toContain('Still needed for rollable ingredients (2): tortilla, swiss')
    expect(lines).toContain('Still needed for hidden ingredients (1): lobster')
  })
})
