import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockCreateClient, mockRpc, mockInsert, mockGetUser } = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
  mockRpc: vi.fn(),
  mockInsert: vi.fn(),
  mockGetUser: vi.fn(),
}))

vi.mock('@supabase/supabase-js', () => ({ createClient: mockCreateClient }))

import handler from '../suggestions.js'
import { errorOf, makeReq, makeRes } from '../_lib/__tests__/supabaseMock.js'

const validBody = (overrides: Record<string, unknown> = {}) => ({
  category: 'feature',
  body: 'Please add a dark mode for late-night sandwich planning.',
  ...overrides,
})

const submit = async (body: unknown, headers: Record<string, string> = { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }) => {
  const res = makeRes()
  await handler(makeReq({ method: 'POST', body, headers }), res)
  return res
}

const inserted = (): Record<string, unknown> => mockInsert.mock.calls[0][0] as Record<string, unknown>

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('SUPABASE_URL', 'https://test.supabase.co')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
  mockCreateClient.mockReturnValue({
    rpc: mockRpc,
    from: () => ({ insert: mockInsert }),
    auth: { getUser: mockGetUser },
  })
  mockRpc.mockResolvedValue({ data: true, error: null })
  mockInsert.mockResolvedValue({ error: null })
  mockGetUser.mockResolvedValue({ data: { user: null }, error: { message: 'bad token' } })
})

describe('POST /api/suggestions', () => {
  it('saves a suggestion from a visitor who is not signed in', async () => {
    const res = await submit(validBody({ email: 'fan@example.com', page_path: '/sandwiches/reuben' }))

    expect(res._status).toBe(201)
    expect(inserted()).toEqual({
      category: 'feature',
      body: 'Please add a dark mode for late-night sandwich planning.',
      email: 'fan@example.com',
      user_id: null,
      page_path: '/sandwiches/reuben',
    })
  })

  it('uses the server key so the private table can be written', async () => {
    await submit(validBody())

    expect(mockCreateClient).toHaveBeenCalledWith('https://test.supabase.co', 'service-key')
  })

  it.each(['feature', 'improvement', 'bug', 'sandwich_idea'])('accepts the %s type', async (category) => {
    const res = await submit(validBody({ category }))

    expect(res._status).toBe(201)
  })

  it('rejects an unknown type', async () => {
    const res = await submit(validBody({ category: 'complaint' }))

    expect(res._status).toBe(400)
    expect(errorOf(res).code).toBe('INVALID_INPUT')
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('trims the idea before saving it', async () => {
    await submit(validBody({ body: '   Add a printable shopping list.   ' }))

    expect(inserted().body).toBe('Add a printable shopping list.')
  })

  it.each([
    ['missing', undefined],
    ['too short once trimmed', '   too short    '],
    ['over 1000 characters', 'a'.repeat(1001)],
    ['not text', 42],
  ])('rejects an idea that is %s', async (_label, body) => {
    const res = await submit(validBody({ body }))

    expect(res._status).toBe(400)
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('accepts an idea of exactly 1000 characters', async () => {
    const res = await submit(validBody({ body: 'a'.repeat(1000) }))

    expect(res._status).toBe(201)
  })

  it('treats a blank email as no email', async () => {
    await submit(validBody({ email: '   ' }))

    expect(inserted().email).toBeNull()
  })

  it('trims the email', async () => {
    await submit(validBody({ email: '  fan@example.com ' }))

    expect(inserted().email).toBe('fan@example.com')
  })

  it.each(['not-an-email', 'a@b', `${'a'.repeat(250)}@x.co`, 7])('rejects the email %s', async (email) => {
    const res = await submit(validBody({ email }))

    expect(res._status).toBe(400)
    expect(errorOf(res).message).toMatch(/email/i)
  })

  it.each([
    ['a full address', 'https://evil.example/page'],
    ['too long', `/${'a'.repeat(200)}`],
    ['not text', 3],
  ])('ignores a page that is %s', async (_label, page_path) => {
    const res = await submit(validBody({ page_path }))

    expect(res._status).toBe(201)
    expect(inserted().page_path).toBeNull()
  })

  it('rejects a request with no body', async () => {
    const res = await submit(undefined)

    expect(res._status).toBe(400)
  })

  it('attaches the account of a signed-in person and does not keep an email', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null })

    await submit(validBody({ email: 'fan@example.com' }), { authorization: 'Bearer user-token' })

    expect(mockGetUser).toHaveBeenCalledWith('user-token')
    expect(inserted()).toMatchObject({ user_id: 'user-1', email: null })
  })

  it('still saves the suggestion when the sign-in has expired', async () => {
    const res = await submit(validBody(), { authorization: 'Bearer old-token' })

    expect(res._status).toBe(201)
    expect(inserted().user_id).toBeNull()
  })

  it('limits each address to 3 suggestions an hour', async () => {
    await submit(validBody())

    expect(mockRpc).toHaveBeenCalledWith('hit_rate_limit', {
      p_bucket: 'suggestions',
      p_subject: '203.0.113.7',
      p_limit: 3,
      p_window_seconds: 3600,
    })
  })

  it('refuses a suggestion over the limit', async () => {
    mockRpc.mockResolvedValue({ data: false, error: null })

    const res = await submit(validBody())

    expect(res._status).toBe(429)
    expect(errorOf(res).code).toBe('RATE_LIMITED')
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('does not store the address with the suggestion', async () => {
    await submit(validBody())

    expect(JSON.stringify(inserted())).not.toContain('203.0.113.7')
  })

  it('pretends to accept a bot that fills the hidden field, but saves nothing', async () => {
    const res = await submit(validBody({ website: 'http://spam.example' }))

    expect(res._status).toBe(201)
    expect(mockInsert).not.toHaveBeenCalled()
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('reports a failure to save', async () => {
    mockInsert.mockResolvedValue({ error: { message: 'boom' } })

    const res = await submit(validBody())

    expect(res._status).toBe(500)
  })

  it('reports missing server configuration', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')

    const res = await submit(validBody())

    expect(res._status).toBe(500)
    expect(errorOf(res).code).toBe('CONFIG_ERROR')
  })

  it('only accepts POST', async () => {
    const res = makeRes()
    await handler(makeReq({ method: 'GET' }), res)

    expect(res._status).toBe(405)
  })
})
