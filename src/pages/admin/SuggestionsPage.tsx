import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { deleteSuggestion, fetchSuggestions, updateSuggestionStatus } from '@/api/admin'
import type { AdminSuggestion, SuggestionStatus } from '@/api/admin'
import { SUGGESTION_CATEGORIES } from '@/api/suggestions'

const STATUSES: readonly { value: SuggestionStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'planned', label: 'Planned' },
  { value: 'done', label: 'Done' },
  { value: 'declined', label: 'Declined' },
]

const isStatus = (value: string): value is SuggestionStatus => STATUSES.some((status) => status.value === value)

const categoryLabel = (value: string): string =>
  SUGGESTION_CATEGORIES.find((category) => category.value === value)?.label ?? value

const formatDate = (iso: string): string =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })

const selectClass = 'rounded-md border border-neutral-300 bg-white px-2 py-1 text-sm text-neutral-800'

function Sender({ suggestion }: { suggestion: AdminSuggestion }) {
  if (suggestion.username !== null) return <span>@{suggestion.username}</span>
  if (suggestion.email !== null)
    return (
      <a href={`mailto:${suggestion.email}`} className="text-primary hover:underline">
        {suggestion.email}
      </a>
    )
  return <span>{suggestion.user_id === null ? 'Anonymous' : 'Signed-in user'}</span>
}

export default function SuggestionsPage() {
  const { session } = useAuth()
  const [filter, setFilter] = useState<SuggestionStatus | null>(null)
  const [items, setItems] = useState<AdminSuggestion[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (session === null) return
    setLoading(true)
    fetchSuggestions(session.access_token, filter)
      .then(setItems)
      .catch(() => { toast.error('Failed to load suggestions.') })
      .finally(() => { setLoading(false) })
  }, [session, filter])

  const handleStatus = async (id: string, status: SuggestionStatus) => {
    if (session === null) return
    try {
      const updated = await updateSuggestionStatus(session.access_token, id, status)
      setItems((previous) =>
        filter !== null && updated.status !== filter
          ? previous.filter((existing) => existing.id !== id)
          : previous.map((existing) => (existing.id === id ? { ...existing, status: updated.status } : existing)),
      )
    } catch {
      toast.error('Failed to update the suggestion.')
    }
  }

  const handleDelete = async (id: string) => {
    if (session === null) return
    if (!window.confirm('Delete this suggestion? This cannot be undone.')) return
    try {
      await deleteSuggestion(session.access_token, id)
      setItems((previous) => previous.filter((existing) => existing.id !== id))
      toast.success('Suggestion deleted.')
    } catch {
      toast.error('Failed to delete the suggestion.')
    }
  }

  const emptyMessage = filter === null ? 'No suggestions yet.' : `No ${filter} suggestions.`

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-neutral-900">Suggestions</h1>

      <div className="mt-4 flex items-center gap-2">
        <label htmlFor="suggestion-filter" className="text-sm text-neutral-600">
          Show
        </label>
        <select
          id="suggestion-filter"
          value={filter ?? 'all'}
          onChange={(event) => { setFilter(isStatus(event.target.value) ? event.target.value : null) }}
          className={selectClass}
        >
          <option value="all">All</option>
          {STATUSES.map((status) => (
            <option key={status.value} value={status.value}>
              {status.label}
            </option>
          ))}
        </select>
      </div>

      {loading && <p className="mt-4 text-sm text-neutral-500">Loading...</p>}

      {!loading && items.length === 0 && <p className="mt-6 text-center text-sm text-neutral-500">{emptyMessage}</p>}

      {!loading && items.length > 0 && (
        <ul className="mt-4 divide-y divide-neutral-200">
          {items.map((suggestion) => (
            <li key={suggestion.id} className="flex items-start gap-4 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  {categoryLabel(suggestion.category)}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-neutral-800">{suggestion.body}</p>
                <p className="mt-2 flex flex-wrap gap-x-2 text-xs text-neutral-500">
                  <Sender suggestion={suggestion} />
                  {suggestion.page_path !== null && (
                    <>
                      <span aria-hidden="true">&middot;</span>
                      <span>{suggestion.page_path}</span>
                    </>
                  )}
                  <span aria-hidden="true">&middot;</span>
                  <span>{formatDate(suggestion.created_at)}</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <select
                  aria-label="Status"
                  value={suggestion.status}
                  onChange={(event) => {
                    if (isStatus(event.target.value)) void handleStatus(suggestion.id, event.target.value)
                  }}
                  className={selectClass}
                >
                  {STATUSES.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => { void handleDelete(suggestion.id) }}
                  className="rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
