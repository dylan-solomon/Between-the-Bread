import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { finishImage } from './finishImage'
import type { Catalog } from './imageNames'
import { processIngredientImages } from './processIngredientImages'

const ROOT = resolve(import.meta.dirname, '../..')
const RAW_DIR = resolve(ROOT, 'ingredient-art')
const FULL_DIR = resolve(ROOT, 'public/ingredients')
const SMALL_DIR = resolve(FULL_DIR, 'small')
const MANIFEST_PATH = resolve(ROOT, 'src/data/ingredientImages.json')
const INGREDIENTS_PATH = resolve(ROOT, 'src/data/ingredients.json')

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const isCatalogEntry = (value: unknown): boolean =>
  isRecord(value) && typeof value.slug === 'string' && typeof value.enabled === 'boolean' && typeof value.is_trigger === 'boolean'

const isCatalog = (value: unknown): value is Catalog =>
  isRecord(value) && Object.values(value).every((list) => Array.isArray(list) && list.every(isCatalogEntry))

const loadCatalog = async (): Promise<Catalog> => {
  const data: unknown = JSON.parse(await readFile(INGREDIENTS_PATH, 'utf8'))
  const ingredients = isRecord(data) ? data.ingredients : undefined
  if (!isCatalog(ingredients)) throw new Error(`Could not read the ingredient list in ${INGREDIENTS_PATH}`)
  return ingredients
}

const main = async (): Promise<void> => {
  await Promise.all([mkdir(RAW_DIR, { recursive: true }), mkdir(SMALL_DIR, { recursive: true })])
  const summary = await processIngredientImages({
    catalog: await loadCatalog(),
    listRaw: async () => (await readdir(RAW_DIR)).sort(),
    readRaw: (file) => readFile(resolve(RAW_DIR, file)),
    finish: finishImage,
    write: async (name, image) => {
      await Promise.all([
        writeFile(resolve(FULL_DIR, `${name}.webp`), image.full),
        writeFile(resolve(SMALL_DIR, `${name}.webp`), image.small),
      ])
    },
    listFinished: async () =>
      (await readdir(FULL_DIR)).filter((file) => file.endsWith('.webp')).map((file) => file.replace(/\.webp$/, '')),
    writeManifest: (names) => writeFile(MANIFEST_PATH, `${JSON.stringify(names, null, 2)}\n`),
    log: (line) => {
      console.log(line)
    },
  })
  console.log(`Finished ${String(summary.finished)}, skipped ${String(summary.skipped)}.`)
  if (summary.skipped > 0) process.exitCode = 1
}

void main()
