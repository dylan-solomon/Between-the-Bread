export const SUGGESTION_STATUSES = ['new', 'planned', 'done', 'declined'] as const

export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number]

export const isSuggestionStatus = (value: unknown): value is SuggestionStatus =>
  typeof value === 'string' && (SUGGESTION_STATUSES as readonly string[]).includes(value)

export const SUGGESTION_COLUMNS = 'id, category, body, email, user_id, page_path, status, created_at, updated_at'
