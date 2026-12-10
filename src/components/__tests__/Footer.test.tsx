import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Footer from '@/components/Footer'
import { accessibilityProblems } from '@/test/accessibility'

const renderFooter = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Footer />
    </MemoryRouter>,
  )

describe('Footer', () => {
  it('renders the site name', () => {
    renderFooter()
    expect(screen.getByText('Between the Bread')).toBeInTheDocument()
  })

  it('renders a Generator link to the home page', () => {
    renderFooter()
    expect(screen.getByRole('link', { name: 'Generator' })).toHaveAttribute('href', '/')
  })

  it('renders a Blog link', () => {
    renderFooter()
    expect(screen.getByRole('link', { name: 'Blog' })).toHaveAttribute('href', '/blog')
  })

  it('renders a Sandwiches link to the encyclopedia', () => {
    renderFooter()
    expect(screen.getByRole('link', { name: 'Sandwiches' })).toHaveAttribute('href', '/sandwiches')
  })

  it('renders a Community link to the leaderboard', () => {
    renderFooter()
    expect(screen.getByRole('link', { name: 'Community' })).toHaveAttribute('href', '/community')
  })

  it('renders an About link', () => {
    renderFooter()
    expect(screen.getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about')
  })

  it('renders a Privacy Policy link', () => {
    renderFooter()
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy')
  })

  it('renders a Terms of Service link', () => {
    renderFooter()
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute(
      'href',
      '/terms',
    )
  })

  it('links to Suggest a feature, saying which page the visitor was on', () => {
    renderFooter('/sandwiches/reuben?sort=new')
    expect(screen.getByRole('link', { name: 'Suggest a feature' })).toHaveAttribute(
      'href',
      '/suggest?from=%2Fsandwiches%2Freuben',
    )
  })

  it('links to Suggest a feature plainly from the suggest page itself', () => {
    renderFooter('/suggest?from=%2Fblog')
    expect(screen.getByRole('link', { name: 'Suggest a feature' })).toHaveAttribute('href', '/suggest')
  })

  it('renders a copyright notice', () => {
    renderFooter()
    expect(screen.getByText(/© 2026 Between the Bread/)).toBeInTheDocument()
  })

  it('renders a contentinfo landmark', () => {
    renderFooter()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
  })
})

describe('accessibility', () => {
  it('has no accessibility problems', async () => {
    renderFooter()
    await screen.findByRole('contentinfo')

    expect(await accessibilityProblems(document.body)).toEqual([])
  })
})
