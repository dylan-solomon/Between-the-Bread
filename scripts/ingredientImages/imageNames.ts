import type { CategorySlug, Ingredient } from '../../src/types'
import { FLAT_BREAD_SLUGS, NO_CHEESE_SLUG } from '../../src/utils/sandwichLayers'

export type Catalog = Partial<Record<CategorySlug, Pick<Ingredient, 'slug' | 'enabled' | 'is_trigger'>[]>>

export type RequiredImage = { name: string; slug: string; category: CategorySlug; rollable: boolean }

export type MatchedFile = { file: string; name: string }

const PICTURE_FILE = /^(.+)\.(png|webp|jpe?g)$/i

const isCategory = (key: string): key is CategorySlug =>
  ['bread', 'protein', 'cheese', 'toppings', 'condiments', 'chefs-special'].includes(key)

const namesFor = (category: CategorySlug, slug: string): string[] =>
  category === 'bread' && !FLAT_BREAD_SLUGS.has(slug) ? [`${slug}-top`, `${slug}-bottom`] : [slug]

export const requiredImages = (catalog: Catalog): RequiredImage[] =>
  Object.entries(catalog).flatMap(([category, ingredients]) =>
    isCategory(category)
      ? ingredients
          .filter((ingredient) => !ingredient.is_trigger && ingredient.slug !== NO_CHEESE_SLUG)
          .flatMap((ingredient) =>
            namesFor(category, ingredient.slug).map((name) => ({
              name,
              slug: ingredient.slug,
              category,
              rollable: ingredient.enabled,
            })),
          )
      : [],
  )

export const matchRawFiles = ({ files, catalog }: { files: string[]; catalog: Catalog }): { accepted: MatchedFile[]; unknown: string[] } => {
  const known = new Set(requiredImages(catalog).map((image) => image.name))
  const visible = files.filter((file) => !file.startsWith('.'))
  const nameOf = (file: string): string | undefined => {
    const base = PICTURE_FILE.exec(file)?.[1]?.toLowerCase()
    return base !== undefined && known.has(base) ? base : undefined
  }
  return {
    accepted: visible.flatMap((file) => {
      const name = nameOf(file)
      return name === undefined ? [] : [{ file, name }]
    }),
    unknown: visible.filter((file) => nameOf(file) === undefined),
  }
}

export const missingImages = ({ catalog, available }: { catalog: Catalog; available: string[] }): { rollable: string[]; hidden: string[] } => {
  const done = new Set(available)
  const missing = requiredImages(catalog).filter((image) => !done.has(image.name))
  return {
    rollable: missing.filter((image) => image.rollable).map((image) => image.name),
    hidden: missing.filter((image) => !image.rollable).map((image) => image.name),
  }
}
