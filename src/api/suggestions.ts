import { failureFrom } from '@/api/errors'

export const SUGGESTION_CATEGORIES = [
  { value: 'feature', label: 'A new feature' },
  { value: 'improvement', label: 'Improve something' },
  { value: 'bug', label: "Something's broken" },
  { value: 'sandwich_idea', label: 'An ingredient or sandwich idea' },
] as const

export type SuggestionCategory = (typeof SUGGESTION_CATEGORIES)[number]['value']

export const MIN_SUGGESTION_LENGTH = 10
export const MAX_SUGGESTION_LENGTH = 1000

export type SuggestionInput = {
  category: SuggestionCategory
  body: string
  email: string
  pagePath: string | null
  website: string
}

const SEND_FAILED = "Couldn't send your suggestion. Please try again."

const endpoint = (path: string): string => new URL(path, window.location.origin).toString()

const rejectionMessage = async (response: Response): Promise<string> => {
  const body = (await response.json().catch(() => ({}))) as { error?: { message?: unknown } }
  return typeof body.error?.message === 'string' ? body.error.message : SEND_FAILED
}

export const submitSuggestion = async ({
  suggestion,
  token,
}: {
  suggestion: SuggestionInput
  token: string | null
}): Promise<void> => {
  const response = await fetch(endpoint('/api/suggestions'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({
      category: suggestion.category,
      body: suggestion.body,
      email: suggestion.email,
      page_path: suggestion.pagePath,
      website: suggestion.website,
    }),
  })
  if (response.ok) return
  if (response.status === 429) throw await failureFrom(response, 'Suggestion')
  if (response.status === 400) throw new Error(await rejectionMessage(response))
  throw new Error(SEND_FAILED)
}
