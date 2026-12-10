import { describe, it, expect } from 'vitest'
import type { Catalog } from '../imageNames'
import { matchRawFiles, missingImages, requiredImages } from '../imageNames'

type Entry = NonNullable<Catalog['bread']>[number]

const entry = (overrides: Partial<Entry> & Pick<Entry, 'slug'>): Entry => ({ enabled: true, is_trigger: false, ...overrides })

const catalog: Catalog = {
  bread: [entry({ slug: 'sourdough' }), entry({ slug: 'tortilla' })],
  protein: [entry({ slug: 'turkey' }), entry({ slug: 'lobster', enabled: false })],
  cheese: [entry({ slug: 'swiss' }), entry({ slug: 'no-cheese' })],
  toppings: [entry({ slug: 'chefs-pick-a', is_trigger: true })],
}

describe('requiredImages', () => {
  it('needs a top and a bottom for bread with a lid, and one picture for everything else', () => {
    expect(requiredImages(catalog).map((image) => image.name)).toEqual([
      'sourdough-top',
      'sourdough-bottom',
      'tortilla',
      'turkey',
      'lobster',
      'swiss',
    ])
  })

  it('marks hidden ingredients so the rollable ones can be made first', () => {
    const lobster = requiredImages(catalog).find((image) => image.name === 'lobster')

    expect(lobster).toMatchObject({ slug: 'lobster', category: 'protein', rollable: false })
  })
})

describe('matchRawFiles', () => {
  it('accepts pictures named after an ingredient, ignoring capitals and the file type', () => {
    const result = matchRawFiles({ files: ['Turkey.PNG', 'sourdough-top.png', 'swiss.webp'], catalog })

    expect(result.accepted).toEqual([
      { file: 'Turkey.PNG', name: 'turkey' },
      { file: 'sourdough-top.png', name: 'sourdough-top' },
      { file: 'swiss.webp', name: 'swiss' },
    ])
    expect(result.unknown).toEqual([])
  })

  it('lists pictures whose names match nothing, including bread missing its top or bottom', () => {
    const result = matchRawFiles({ files: ['turky.png', 'sourdough.png', 'no-cheese.png'], catalog })

    expect(result.accepted).toEqual([])
    expect(result.unknown).toEqual(['turky.png', 'sourdough.png', 'no-cheese.png'])
  })

  it('skips hidden system files and anything that is not a picture', () => {
    const result = matchRawFiles({ files: ['.DS_Store', 'notes.txt', 'turkey.png'], catalog })

    expect(result.accepted).toEqual([{ file: 'turkey.png', name: 'turkey' }])
    expect(result.unknown).toEqual(['notes.txt'])
  })
})

describe('missingImages', () => {
  it('lists the pictures still to make, rollable ingredients separately from hidden ones', () => {
    expect(missingImages({ catalog, available: ['sourdough-top', 'turkey'] })).toEqual({
      rollable: ['sourdough-bottom', 'tortilla', 'swiss'],
      hidden: ['lobster'],
    })
  })
})
