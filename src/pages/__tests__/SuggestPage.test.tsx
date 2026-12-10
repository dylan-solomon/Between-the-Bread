import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { AuthProvider } from '@/context/AuthContext'
import { accessibilityProblems } from '@/test/accessibility'

const { mockGetSession, mockFeatureSuggested } = vi.hoisted(() => ({
  mockGetSession: vi.fn(),
  mockFeatureSuggested: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: mockGetSession,
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
      signInWithPassword: vi.fn(), signUp: vi.fn(), signInWithOAuth: vi.fn(), signOut: vi.fn(),
    },
  },
}))

vi.mock('@/analytics/events', () => ({ captureFeatureSuggested: mockFeatureSuggested }))

import SuggestPage from '@/pages/SuggestPage'

const IDEA = 'Let me save a shopping list for my sandwich.'

const renderPage = (path = '/suggest') =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <SuggestPage />
        </AuthProvider>
      </MemoryRouter>
    </HelmetProvider>,
  )

const respondWith = (body: unknown, init: { ok?: boolean; status?: number } = {}) => {
  vi.mocked(fetch).mockResolvedValue({
    ok: init.ok ?? true,
    status: init.status ?? 201,
    json: () => Promise.resolve(body),
  } as unknown as Response)
}

const sentBody = (): Record<string, unknown> => {
  const body = vi.mocked(fetch).mock.calls[0][1]?.body
  return JSON.parse(typeof body === 'string' ? body : '') as Record<string, unknown>
}

const sentHeaders = (): Record<string, string> =>
  (vi.mocked(fetch).mock.calls[0][1]?.headers ?? {}) as Record<string, string>

const signedOut = () => { mockGetSession.mockResolvedValue({ data: { session: null }, error: null }) }

const signedIn = () => {
  mockGetSession.mockResolvedValue({
    data: { session: { access_token: 'user-token', user: { id: 'user-1', email: 'fan@example.com' } } },
    error: null,
  })
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
  mockFeatureSuggested.mockReset()
  signedOut()
  respondWith({ data: { received: true } })
})

describe('SuggestPage', () => {
  it('is titled Suggest a feature', async () => {
    renderPage()

    expect(screen.getByRole('heading', { level: 1, name: 'Suggest a feature' })).toBeInTheDocument()
    await waitFor(() => { expect(document.title).toBe('Suggest a feature | Between the Bread') })
  })

  it('offers the four kinds of idea, starting with a new feature', () => {
    renderPage()

    const choices = screen.getAllByRole('radio')
    expect(choices.map((choice) => choice.getAttribute('value'))).toEqual(['feature', 'improvement', 'bug', 'sandwich_idea'])
    expect(screen.getByRole('radio', { name: 'A new feature' })).toBeChecked()
    expect(screen.getByRole('radio', { name: "Something's broken" })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'An ingredient or sandwich idea' })).toBeInTheDocument()
  })

  it('counts the characters typed', async () => {
    renderPage()
    expect(screen.getByText('0 / 1000')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Your idea'), 'Dark mode')

    expect(screen.getByText('9 / 1000')).toBeInTheDocument()
  })

  it('sends the idea with the page it came from and thanks the visitor', async () => {
    renderPage('/suggest?from=%2Fsandwiches%2Freuben')

    await userEvent.click(screen.getByRole('radio', { name: 'Improve something' }))
    await userEvent.type(screen.getByLabelText('Your idea'), IDEA)
    await userEvent.type(screen.getByLabelText(/email/i), 'fan@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send suggestion' }))

    expect(await screen.findByRole('heading', { name: 'Thanks for your idea!' })).toBeInTheDocument()
    expect(vi.mocked(fetch).mock.calls[0][0]).toMatch(/\/api\/suggestions$/)
    expect(sentBody()).toEqual({
      category: 'improvement',
      body: IDEA,
      email: 'fan@example.com',
      page_path: '/sandwiches/reuben',
      website: '',
    })
    expect(sentHeaders()).not.toHaveProperty('Authorization')
  })

  it('moves focus to the thank-you message so screen readers announce it', async () => {
    renderPage()

    await userEvent.type(screen.getByLabelText('Your idea'), IDEA)
    await userEvent.click(screen.getByRole('button', { name: 'Send suggestion' }))

    expect(await screen.findByRole('heading', { name: 'Thanks for your idea!' })).toHaveFocus()
  })

  it('sends no page when the visitor came straight here', async () => {
    renderPage()

    await userEvent.type(screen.getByLabelText('Your idea'), IDEA)
    await userEvent.click(screen.getByRole('button', { name: 'Send suggestion' }))

    await screen.findByRole('heading', { name: 'Thanks for your idea!' })
    expect(sentBody().page_path).toBeNull()
  })

  it('records the kind of idea in analytics, never the text', async () => {
    renderPage()

    await userEvent.click(screen.getByRole('radio', { name: "Something's broken" }))
    await userEvent.type(screen.getByLabelText('Your idea'), IDEA)
    await userEvent.click(screen.getByRole('button', { name: 'Send suggestion' }))

    await screen.findByRole('heading', { name: 'Thanks for your idea!' })
    expect(mockFeatureSuggested).toHaveBeenCalledWith({ category: 'bug', signedIn: false })
  })

  it('asks for a longer idea before sending', async () => {
    renderPage()

    await userEvent.type(screen.getByLabelText('Your idea'), 'Too short')
    await userEvent.click(screen.getByRole('button', { name: 'Send suggestion' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Please write at least 10 characters.')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('stops at 1000 characters', () => {
    renderPage()

    expect(screen.getByLabelText('Your idea')).toHaveAttribute('maxLength', '1000')
  })

  it('shows the explanation when the server turns the idea down', async () => {
    respondWith({ error: { code: 'INVALID_INPUT', message: 'Enter a valid email address, or leave it blank.' } }, { ok: false, status: 400 })
    renderPage()

    await userEvent.type(screen.getByLabelText('Your idea'), IDEA)
    await userEvent.click(screen.getByRole('button', { name: 'Send suggestion' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid email address, or leave it blank.')
    expect(screen.getByLabelText('Your idea')).toHaveValue(IDEA)
    expect(mockFeatureSuggested).not.toHaveBeenCalled()
  })

  it('explains when the visitor has sent too many', async () => {
    respondWith({ error: { code: 'RATE_LIMITED', message: 'You have sent a lot of suggestions. Please try again in an hour.' } }, { ok: false, status: 429 })
    renderPage()

    await userEvent.type(screen.getByLabelText('Your idea'), IDEA)
    await userEvent.click(screen.getByRole('button', { name: 'Send suggestion' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Please try again in an hour.')
  })

  it('lets the visitor send another idea', async () => {
    renderPage()

    await userEvent.type(screen.getByLabelText('Your idea'), IDEA)
    await userEvent.click(screen.getByRole('button', { name: 'Send suggestion' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Send another idea' }))

    expect(screen.getByLabelText('Your idea')).toHaveValue('')
  })

  it('does not ask a signed-in person for their email and links the idea to their account', async () => {
    signedIn()
    renderPage()

    await waitFor(() => { expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument() })
    await userEvent.type(screen.getByLabelText('Your idea'), IDEA)
    await userEvent.click(screen.getByRole('button', { name: 'Send suggestion' }))

    await screen.findByRole('heading', { name: 'Thanks for your idea!' })
    expect(sentHeaders()).toMatchObject({ Authorization: 'Bearer user-token' })
    expect(sentBody().email).toBe('')
    expect(mockFeatureSuggested).toHaveBeenCalledWith({ category: 'feature', signedIn: true })
  })

  it('hides the bot trap from people and screen readers', () => {
    renderPage()

    expect(screen.queryByRole('textbox', { name: /website/i })).not.toBeInTheDocument()
  })

  it('has no accessibility problems', async () => {
    const { container } = renderPage()

    expect(await accessibilityProblems(container)).toEqual([])
  })

  it('has no accessibility problems after sending', async () => {
    const { container } = renderPage()
    await userEvent.type(screen.getByLabelText('Your idea'), IDEA)
    await userEvent.click(screen.getByRole('button', { name: 'Send suggestion' }))
    await screen.findByRole('heading', { name: 'Thanks for your idea!' })

    expect(await accessibilityProblems(container)).toEqual([])
  })
})
