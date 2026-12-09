import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SUGGESTION_CATEGORIES, submitSuggestion } from '@/api/suggestions'
import { TooManyRequestsError } from '@/api/errors'

const respondWith = (body: unknown, init: { ok?: boolean; status?: number } = {}) => {
  vi.mocked(fetch).mockResolvedValue({
    ok: init.ok ?? true,
    status: init.status ?? 201,
    json: () => Promise.resolve(body),
  } as unknown as Response)
}

const sent = (): { url: unknown; init: RequestInit } => {
  const [url, init] = vi.mocked(fetch).mock.calls[0]
  return { url, init: init ?? {} }
}

const sentJson = (): unknown => {
  const { body } = sent().init
  return JSON.parse(typeof body === 'string' ? body : '')
}

const suggestion = {
  category: 'feature' as const,
  body: 'Add a dark mode please',
  email: 'fan@example.com',
  pagePath: '/sandwiches',
  website: '',
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
  Object.defineProperty(window, 'location', { value: { origin: 'https://betweenbread.co' }, configurable: true })
})

describe('SUGGESTION_CATEGORIES', () => {
  it('offers the four kinds of idea in order', () => {
    expect(SUGGESTION_CATEGORIES.map((category) => category.label)).toEqual([
      'A new feature',
      'Improve something',
      "Something's broken",
      'An ingredient or sandwich idea',
    ])
    expect(SUGGESTION_CATEGORIES.map((category) => category.value)).toEqual(['feature', 'improvement', 'bug', 'sandwich_idea'])
  })
})

describe('submitSuggestion', () => {
  it('sends the suggestion to the server', async () => {
    respondWith({ data: { received: true } })

    await submitSuggestion({ suggestion, token: null })

    expect(sent().url).toBe('https://betweenbread.co/api/suggestions')
    expect(sent().init.method).toBe('POST')
    expect(sentJson()).toEqual({
      category: 'feature',
      body: 'Add a dark mode please',
      email: 'fan@example.com',
      page_path: '/sandwiches',
      website: '',
    })
    expect(sent().init.headers).not.toHaveProperty('Authorization')
  })

  it('includes the sign-in token when there is one', async () => {
    respondWith({ data: { received: true } })

    await submitSuggestion({ suggestion, token: 'user-token' })

    expect(sent().init.headers).toMatchObject({ Authorization: 'Bearer user-token' })
  })

  it('passes on the explanation for a rejected suggestion', async () => {
    respondWith({ error: { code: 'INVALID_INPUT', message: 'Enter a valid email address, or leave it blank.' } }, { ok: false, status: 400 })

    await expect(submitSuggestion({ suggestion, token: null })).rejects.toThrow('Enter a valid email address, or leave it blank.')
  })

  it('reports being over the limit', async () => {
    respondWith({ error: { code: 'RATE_LIMITED', message: 'Please try again in an hour.' } }, { ok: false, status: 429 })

    await expect(submitSuggestion({ suggestion, token: null })).rejects.toBeInstanceOf(TooManyRequestsError)
  })

  it('gives a general message when the server fails', async () => {
    respondWith({}, { ok: false, status: 500 })

    await expect(submitSuggestion({ suggestion, token: null })).rejects.toThrow("Couldn't send your suggestion. Please try again.")
  })
})
