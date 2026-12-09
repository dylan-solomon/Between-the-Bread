import { useCallback, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { captureFeatureSuggested } from '@/analytics/events'
import {
  MAX_SUGGESTION_LENGTH,
  MIN_SUGGESTION_LENGTH,
  SUGGESTION_CATEGORIES,
  submitSuggestion,
} from '@/api/suggestions'
import type { SuggestionCategory } from '@/api/suggestions'
import { SITE_URL } from '@/data/site'

const SEND_FAILED = "Couldn't send your suggestion. Please try again."

const inputClass =
  'mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900 shadow-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary'

const pagePathFrom = (value: string | null): string | null =>
  value !== null && value.startsWith('/') && !value.startsWith('//') ? value : null

export default function SuggestPage() {
  const { session } = useAuth()
  const [searchParams] = useSearchParams()
  const [category, setCategory] = useState<SuggestionCategory>('feature')
  const [body, setBody] = useState('')
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (body.trim().length < MIN_SUGGESTION_LENGTH) {
      setError(`Please write at least ${String(MIN_SUGGESTION_LENGTH)} characters.`)
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await submitSuggestion({
        suggestion: {
          category,
          body,
          email: session === null ? email : '',
          pagePath: pagePathFrom(searchParams.get('from')),
          website,
        },
        token: session?.access_token ?? null,
      })
      captureFeatureSuggested({ category, signedIn: session !== null })
      setSent(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : SEND_FAILED)
    } finally {
      setSubmitting(false)
    }
  }

  const focusThanks = useCallback((heading: HTMLHeadingElement | null) => {
    heading?.focus()
  }, [])

  const startOver = () => {
    setBody('')
    setCategory('feature')
    setSent(false)
  }

  return (
    <div className="mx-auto max-w-[560px] px-4 py-12">
      <Helmet>
        <title>Suggest a feature | Between the Bread</title>
        <meta name="description" content="Tell us what would make Between the Bread better." />
        <link rel="canonical" href={`${SITE_URL}/suggest`} />
      </Helmet>

      <h1 className="font-display text-3xl font-bold text-neutral-900">Suggest a feature</h1>

      {sent ? (
        <div className="mt-6">
          <h2 ref={focusThanks} tabIndex={-1} className="font-display text-xl font-semibold text-neutral-900 focus:outline-none">Thanks for your idea!</h2>
          <p className="mt-2 text-neutral-600">We read every suggestion, and the good ones end up on the site.</p>
          <button
            type="button"
            onClick={startOver}
            className="mt-6 rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-800 hover:bg-neutral-100"
          >
            Send another idea
          </button>
        </div>
      ) : (
        <>
          <p className="mt-4 text-neutral-600">We read every suggestion. Tell us what would make the site better.</p>

          {error !== null && (
            <div role="alert" className="mt-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 space-y-6" noValidate>
            <fieldset>
              <legend className="text-sm font-medium text-neutral-700">What kind of idea is it?</legend>
              <div className="mt-2 space-y-2">
                {SUGGESTION_CATEGORIES.map((option) => (
                  <label key={option.value} className="flex items-center gap-2 text-sm text-neutral-800">
                    <input
                      type="radio"
                      name="category"
                      value={option.value}
                      checked={category === option.value}
                      onChange={() => { setCategory(option.value) }}
                      className="h-4 w-4 accent-primary"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="suggestion-body" className="block text-sm font-medium text-neutral-700">
                Your idea
              </label>
              <textarea
                id="suggestion-body"
                value={body}
                onChange={(event) => { setBody(event.target.value) }}
                maxLength={MAX_SUGGESTION_LENGTH}
                rows={6}
                aria-describedby="suggestion-count"
                className={inputClass}
              />
              <p id="suggestion-count" className="mt-1 text-right text-xs text-neutral-500">
                {body.length} / {MAX_SUGGESTION_LENGTH}
              </p>
            </div>

            {session === null && (
              <div>
                <label htmlFor="suggestion-email" className="block text-sm font-medium text-neutral-700">
                  Email (optional, only if you&apos;d like a reply)
                </label>
                <input
                  id="suggestion-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => { setEmail(event.target.value) }}
                  className={inputClass}
                />
              </div>
            )}

            <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <label htmlFor="suggestion-website">Website</label>
              <input
                id="suggestion-website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(event) => { setWebsite(event.target.value) }}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary/90 disabled:opacity-50"
            >
              Send suggestion
            </button>
          </form>
        </>
      )}
    </div>
  )
}
