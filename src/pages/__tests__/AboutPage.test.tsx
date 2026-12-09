import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AboutPage from '@/pages/AboutPage'
import { AuthProvider } from '@/context/AuthContext'
import { accessibilityProblems } from '@/test/accessibility'

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
      signInWithPassword: vi.fn(), signUp: vi.fn(), signInWithOAuth: vi.fn(), signOut: vi.fn(),
    },
  },
}))

const renderPage = () =>
  render(
    <MemoryRouter>
      <AuthProvider>
        <AboutPage />
      </AuthProvider>
    </MemoryRouter>,
  )

describe('AboutPage', () => {
  it('invites readers to suggest a feature', () => {
    renderPage()
    expect(screen.getByText(/Have an idea to make Between the Bread better\?/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Suggest a feature' })).toHaveAttribute('href', '/suggest?from=%2Fabout')
  })

  it('renders the About Between the Bread heading', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'About Between the Bread' })).toBeInTheDocument()
  })

  it('renders the core mission statement', () => {
    renderPage()
    expect(screen.getByText(/The world needs more unpredictable sandwiches/)).toBeInTheDocument()
  })

  it('renders the belief statements', () => {
    renderPage()
    expect(screen.getByText(/Every ingredient deserves a moment between the bread/)).toBeInTheDocument()
    expect(screen.getByText(/No flavor combination should feel too safe/)).toBeInTheDocument()
    expect(screen.getByText(/Culinary destiny is better when randomized/)).toBeInTheDocument()
  })

  it('renders the closing call to action', () => {
    renderPage()
    expect(screen.getByText(/Generate boldly/)).toBeInTheDocument()
    expect(screen.getByText(/The bread is waiting/)).toBeInTheDocument()
  })
})

describe('accessibility', () => {
  it('has no accessibility problems', async () => {
    renderPage()
    await screen.findByRole('heading', { level: 1 })

    expect(await accessibilityProblems(document.body)).toEqual([])
  })
})
