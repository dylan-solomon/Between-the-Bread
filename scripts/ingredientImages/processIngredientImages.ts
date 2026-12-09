import { matchRawFiles, missingImages } from './imageNames'
import type { Catalog, MatchedFile } from './imageNames'
import type { FinishedImage } from './finishImage'

export type Deps = {
  catalog: Catalog
  listRaw: () => Promise<string[]>
  readRaw: (file: string) => Promise<Buffer>
  finish: (image: Buffer) => Promise<FinishedImage>
  write: (name: string, image: { full: Buffer; small: Buffer }) => Promise<void>
  listFinished: () => Promise<string[]>
  writeManifest: (names: string[]) => Promise<void>
  log: (line: string) => void
}

export type Summary = { finished: number; skipped: number }

const finishOne = async (deps: Deps, matched: MatchedFile): Promise<boolean> => {
  const result = await deps.finish(await deps.readRaw(matched.file))
  if (!result.ok) {
    deps.log(`Skipped ${matched.file}: ${result.reason}`)
    return false
  }
  await deps.write(matched.name, result)
  deps.log(`Finished ${matched.name}`)
  return true
}

const finishInTurn = (deps: Deps, files: MatchedFile[]): Promise<boolean[]> =>
  files.reduce<Promise<boolean[]>>(
    async (done, matched) => [...(await done), await finishOne(deps, matched)],
    Promise.resolve([]),
  )

const stillNeeded = (label: string, names: string[]): string =>
  `Still needed for ${label} ingredients (${String(names.length)}): ${names.length === 0 ? 'none' : names.join(', ')}`

export const processIngredientImages = async (deps: Deps): Promise<Summary> => {
  const { accepted, unknown } = matchRawFiles({ files: await deps.listRaw(), catalog: deps.catalog })
  unknown.forEach((file) => {
    deps.log(`Not an ingredient name: ${file}`)
  })
  const outcomes = await finishInTurn(deps, accepted)
  const finishedNames = [...new Set(await deps.listFinished())].sort()
  await deps.writeManifest(finishedNames)
  const missing = missingImages({ catalog: deps.catalog, available: finishedNames })
  deps.log(stillNeeded('rollable', missing.rollable))
  deps.log(stillNeeded('hidden', missing.hidden))
  const finished = outcomes.filter((ok) => ok).length
  return { finished, skipped: unknown.length + outcomes.length - finished }
}
