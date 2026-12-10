import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import type { AdminSuggestion } from '@/api/admin'

const { mockUseAuth, mockFetchSuggestions, mockUpdateSuggestionStatus, mockDeleteSuggestion } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockFetchSuggestions: vi.fn(),
  mockUpdateSuggestionStatus: vi.fn(),
  mockDeleteSuggestion: vi.fn(),
}))

vi.mock('@/context/AuthContext', () => ({ useAuth: mockUseAuth }))
vi.mock('@/api/admin', () => ({
  fetchSuggestions: mockFetchSuggestions,
  updateSuggestionStatus: mockUpdateSuggestionStatus,
  deleteSuggestion: mockDeleteSuggestion,
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import SuggestionsPage from '@/pages/admin/SuggestionsPage'
import { accessibilityProblems } from '@/test/accessibility'

const suggestion = (overrides: Partial<AdminSuggestion> = {}): AdminSuggestion => ({
  id: 's1',
  category: 'feature',
  body: 'Add a dark mode please',
  email: null,
  user_id: null,
  username: null,
  page_path: null,
  status: 'new',
  created_at: '2026-12-09T15:30:00Z',
  updated_at: '2026-12-09T15:30:00Z',
  ...overrides,
})

const item = (text: string): HTMLElement => {
  const found = screen.getByText(text).closest('li')
  if (found === null) throw new Error(`No suggestion containing ${text}`)
  return found
}

beforeEach(() => {
  vi.resetAllMocks()
  mockUseAuth.mockReturnValue({ session: { access_token: 'token-abc' } })
  mockFetchSuggestions.mockResolvedValue([])
})

describe('SuggestionsPage', () => {
  it('lists every suggestion with its kind, sender, page and date', async () => {
    mockFetchSuggestions.mockResolvedValue([
      suggestion({ category: 'bug', body: 'The roll button sticks', username: 'breadfan', user_id: 'u1', page_path: '/sandwiches/reuben' }),
      suggestion({ id: 's2', category: 'sandwich_idea', body: 'Add a Cubano', email: 'fan@example.com' }),
      suggestion({ id: 's3', body: 'Dark mode please' }),
    ])
    render(<SuggestionsPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Suggestions' })).toBeInTheDocument()
    await screen.findByText('The roll button sticks')
    expect(mockFetchSuggestions).toHaveBeenCalledWith('token-abc', null)

    const bug = item('The roll button sticks')
    expect(within(bug).getByText("Something's broken")).toBeInTheDocument()
    expect(within(bug).getByText('@breadfan')).toBeInTheDocument()
    expect(within(bug).getByText('/sandwiches/reuben')).toBeInTheDocument()
    expect(within(bug).getByText(/Dec 9, 2026/)).toBeInTheDocument()

    const idea = item('Add a Cubano')
    expect(within(idea).getByText('An ingredient or sandwich idea')).toBeInTheDocument()
    expect(within(idea).getByRole('link', { name: 'fan@example.com' })).toHaveAttribute('href', 'mailto:fan@example.com')

    expect(within(item('Dark mode please')).getByText('Anonymous')).toBeInTheDocument()
  })

  it('says when there are no suggestions', async () => {
    render(<SuggestionsPage />)

    expect(await screen.findByText('No suggestions yet.')).toBeInTheDocument()
  })

  it('shows only suggestions with the chosen status', async () => {
    render(<SuggestionsPage />)
    await screen.findByText('No suggestions yet.')

    await userEvent.selectOptions(screen.getByLabelText('Show'), 'planned')

    await waitFor(() => { expect(mockFetchSuggestions).toHaveBeenLastCalledWith('token-abc', 'planned') })
    expect(await screen.findByText('No planned suggestions.')).toBeInTheDocument()
  })

  it('changes the status of a suggestion', async () => {
    mockFetchSuggestions.mockResolvedValue([suggestion()])
    mockUpdateSuggestionStatus.mockResolvedValue(suggestion({ status: 'planned' }))
    render(<SuggestionsPage />)
    await screen.findByText('Add a dark mode please')

    await userEvent.selectOptions(within(item('Add a dark mode please')).getByLabelText('Status'), 'planned')

    expect(mockUpdateSuggestionStatus).toHaveBeenCalledWith('token-abc', 's1', 'planned')
    await waitFor(() => { expect(within(item('Add a dark mode please')).getByLabelText('Status')).toHaveValue('planned') })
  })

  it('takes a suggestion out of a filtered list once its status no longer matches', async () => {
    mockFetchSuggestions.mockResolvedValue([suggestion()])
    mockUpdateSuggestionStatus.mockResolvedValue(suggestion({ status: 'done' }))
    render(<SuggestionsPage />)
    await screen.findByText('Add a dark mode please')
    await userEvent.selectOptions(screen.getByLabelText('Show'), 'new')
    await screen.findByText('Add a dark mode please')

    await userEvent.selectOptions(within(item('Add a dark mode please')).getByLabelText('Status'), 'done')

    await waitFor(() => { expect(screen.queryByText('Add a dark mode please')).not.toBeInTheDocument() })
  })

  it('keeps the old status and explains when the change fails', async () => {
    mockFetchSuggestions.mockResolvedValue([suggestion()])
    mockUpdateSuggestionStatus.mockRejectedValue(new Error('boom'))
    render(<SuggestionsPage />)
    await screen.findByText('Add a dark mode please')

    await userEvent.selectOptions(within(item('Add a dark mode please')).getByLabelText('Status'), 'declined')

    await waitFor(() => { expect(toast.error).toHaveBeenCalledWith('Failed to update the suggestion.') })
    expect(within(item('Add a dark mode please')).getByLabelText('Status')).toHaveValue('new')
  })

  it('deletes a suggestion after confirming', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mockFetchSuggestions.mockResolvedValue([suggestion(), suggestion({ id: 's2', body: 'Keep this one' })])
    mockDeleteSuggestion.mockResolvedValue({ id: 's1', deleted: true })
    render(<SuggestionsPage />)
    await screen.findByText('Add a dark mode please')

    await userEvent.click(within(item('Add a dark mode please')).getByRole('button', { name: 'Delete' }))

    expect(window.confirm).toHaveBeenCalledWith('Delete this suggestion? This cannot be undone.')
    expect(mockDeleteSuggestion).toHaveBeenCalledWith('token-abc', 's1')
    await waitFor(() => { expect(screen.queryByText('Add a dark mode please')).not.toBeInTheDocument() })
    expect(screen.getByText('Keep this one')).toBeInTheDocument()
  })

  it('keeps a suggestion when the delete is cancelled', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    mockFetchSuggestions.mockResolvedValue([suggestion()])
    render(<SuggestionsPage />)
    await screen.findByText('Add a dark mode please')

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    expect(mockDeleteSuggestion).not.toHaveBeenCalled()
    expect(screen.getByText('Add a dark mode please')).toBeInTheDocument()
  })

  it('explains when a delete fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mockFetchSuggestions.mockResolvedValue([suggestion()])
    mockDeleteSuggestion.mockRejectedValue(new Error('boom'))
    render(<SuggestionsPage />)
    await screen.findByText('Add a dark mode please')

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() => { expect(toast.error).toHaveBeenCalledWith('Failed to delete the suggestion.') })
    expect(screen.getByText('Add a dark mode please')).toBeInTheDocument()
  })

  it('explains when the list cannot be loaded', async () => {
    mockFetchSuggestions.mockRejectedValue(new Error('boom'))
    render(<SuggestionsPage />)

    await waitFor(() => { expect(toast.error).toHaveBeenCalledWith('Failed to load suggestions.') })
  })

  it('has no accessibility problems', async () => {
    mockFetchSuggestions.mockResolvedValue([suggestion(), suggestion({ id: 's2', body: 'Another', email: 'fan@example.com' })])
    render(<SuggestionsPage />)
    await screen.findByText('Another')

    expect(await accessibilityProblems(document.body)).toEqual([])
  })
})
