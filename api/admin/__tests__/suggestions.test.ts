import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockGetUser, mockFrom } = vi.hoisted(() => ({ mockGetUser: vi.fn(), mockFrom: vi.fn() }))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { getUser: mockGetUser }, from: mockFrom }),
}))

import listHandler from '../suggestions.js'
import itemHandler from '../suggestions/[id].js'
import {
  anyString,
  callsOf,
  dataOf,
  errorOf,
  makeReq,
  makeRes,
  profileBranch,
  queueTableResults,
} from '../../_lib/__tests__/supabaseMock.js'

const suggestion = (overrides: Record<string, unknown> = {}) => ({
  id: 's1',
  category: 'feature',
  body: 'Add a dark mode please',
  email: null,
  user_id: null,
  page_path: '/',
  status: 'new',
  created_at: '2026-12-09T10:00:00Z',
  updated_at: '2026-12-09T10:00:00Z',
  ...overrides,
})

const list = async (query: Record<string, string> = {}) => {
  const res = makeRes()
  await listHandler(makeReq({ method: 'GET', query }), res)
  return res
}

const changeItem = async (method: string, body?: unknown) => {
  const res = makeRes()
  await itemHandler(makeReq({ method, query: { id: 's1' }, body }), res)
  return res
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('SUPABASE_URL', 'https://test.supabase.co')
  vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key')
  mockGetUser.mockResolvedValue({ data: { user: { id: 'admin-1' } }, error: null })
})

describe('GET /api/admin/suggestions', () => {
  it('lists suggestions newest first', async () => {
    const calls = queueTableResults(mockFrom, [{ data: [suggestion()], error: null }])

    const res = await list()

    expect(res._status).toBe(200)
    expect(callsOf(calls, 'from')[0].args).toEqual(['feature_suggestions'])
    expect(callsOf(calls, 'order')[0].args).toEqual(['created_at', { ascending: false }])
    expect(callsOf(calls, 'eq')).toHaveLength(0)
    expect(dataOf(res)).toEqual([{ ...suggestion(), username: null }])
  })

  it.each(['new', 'planned', 'done', 'declined'])('filters to %s suggestions', async (status) => {
    const calls = queueTableResults(mockFrom, [{ data: [], error: null }])

    await list({ status })

    expect(callsOf(calls, 'eq')[0].args).toEqual(['status', status])
  })

  it('rejects an unknown status filter', async () => {
    queueTableResults(mockFrom, [])

    const res = await list({ status: 'maybe' })

    expect(res._status).toBe(400)
  })

  it('shows the username of people who were signed in', async () => {
    const mockIn = vi.fn().mockResolvedValue({ data: [{ id: 'u1', username: 'breadfan' }], error: null })
    const rows = [suggestion({ user_id: 'u1' }), suggestion({ id: 's2' }), suggestion({ id: 's3', user_id: 'u1' })]
    mockFrom.mockImplementation((table: string) => {
      if (table === 'feature_suggestions')
        return { select: () => ({ order: () => Promise.resolve({ data: rows, error: null }) }) }
      return {
        select: (columns: string) =>
          columns === 'is_admin' ? profileBranch(true).select() : { in: mockIn },
      }
    })

    const res = await list()

    expect(mockIn).toHaveBeenCalledWith('id', ['u1'])
    expect((dataOf(res) as { username: string | null }[]).map((item) => item.username)).toEqual(['breadfan', null, 'breadfan'])
  })

  it('reports a failed lookup', async () => {
    queueTableResults(mockFrom, [{ data: null, error: { message: 'boom' } }])

    const res = await list()

    expect(res._status).toBe(500)
  })

  it('is only for admins', async () => {
    mockFrom.mockImplementation(() => profileBranch(false))

    const res = await list()

    expect(res._status).toBe(403)
  })

  it('only accepts GET', async () => {
    const res = makeRes()
    await listHandler(makeReq({ method: 'POST' }), res)

    expect(res._status).toBe(405)
  })
})

describe('PATCH /api/admin/suggestions/:id', () => {
  it.each(['new', 'planned', 'done', 'declined'])('marks a suggestion %s', async (status) => {
    const calls = queueTableResults(mockFrom, [{ data: suggestion({ status }), error: null }])

    const res = await changeItem('PATCH', { status })

    expect(res._status).toBe(200)
    expect(callsOf(calls, 'update')[0].args).toEqual([{ status, updated_at: anyString }])
    expect(callsOf(calls, 'eq')[0].args).toEqual(['id', 's1'])
    expect(dataOf(res)).toMatchObject({ status })
  })

  it('rejects an unknown status', async () => {
    const calls = queueTableResults(mockFrom, [])

    const res = await changeItem('PATCH', { status: 'maybe' })

    expect(res._status).toBe(400)
    expect(callsOf(calls, 'update')).toHaveLength(0)
  })

  it('reports a suggestion that does not exist', async () => {
    queueTableResults(mockFrom, [{ data: null, error: { code: 'PGRST116' } }])

    const res = await changeItem('PATCH', { status: 'done' })

    expect(res._status).toBe(404)
    expect(errorOf(res).code).toBe('NOT_FOUND')
  })
})

describe('DELETE /api/admin/suggestions/:id', () => {
  it('deletes a suggestion', async () => {
    const calls = queueTableResults(mockFrom, [{ data: [{ id: 's1' }], error: null }])

    const res = await changeItem('DELETE')

    expect(res._status).toBe(200)
    expect(callsOf(calls, 'delete')).toHaveLength(1)
    expect(callsOf(calls, 'eq')[0].args).toEqual(['id', 's1'])
    expect(dataOf(res)).toEqual({ id: 's1', deleted: true })
  })

  it('reports a suggestion that does not exist', async () => {
    queueTableResults(mockFrom, [{ data: [], error: null }])

    const res = await changeItem('DELETE')

    expect(res._status).toBe(404)
  })

  it('reports a failed delete', async () => {
    queueTableResults(mockFrom, [{ data: null, error: { message: 'boom' } }])

    const res = await changeItem('DELETE')

    expect(res._status).toBe(500)
  })
})

describe('/api/admin/suggestions/:id access', () => {
  it('is only for admins', async () => {
    mockFrom.mockImplementation(() => profileBranch(false))

    const res = await changeItem('DELETE')

    expect(res._status).toBe(403)
  })

  it('only accepts PATCH and DELETE', async () => {
    const res = await changeItem('GET')

    expect(res._status).toBe(405)
  })
})
