import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ok, err } from '../_lib/response.js'
import { authenticateAdminRequest } from '../_lib/adminAuth.js'
import { SUGGESTION_COLUMNS, isSuggestionStatus } from '../_lib/suggestionStatus.js'

type SuggestionRow = { user_id: string | null } & Record<string, unknown>
type ProfileRow = { id: string; username: string | null }

const usernamesFor = async (client: SupabaseClient, rows: SuggestionRow[]): Promise<Map<string, string | null>> => {
  const ids = [...new Set(rows.flatMap((row) => (row.user_id === null ? [] : [row.user_id])))]
  if (ids.length === 0) return new Map()
  const { data } = await client.from('profiles').select('id, username').in('id', ids)
  return new Map(((data ?? []) as ProfileRow[]).map((profile) => [profile.id, profile.username]))
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.status(405).json(err('METHOD_NOT_ALLOWED', 'Method not allowed.', 405))
    return
  }

  const auth = await authenticateAdminRequest(req, res)
  if (auth === null) return

  const status: unknown = req.query.status
  if (status !== undefined && !isSuggestionStatus(status)) {
    res.status(400).json(err('INVALID_INPUT', 'status must be new, planned, done or declined.', 400))
    return
  }

  const base = auth.supabase
    .from('feature_suggestions')
    .select(SUGGESTION_COLUMNS)
    .order('created_at', { ascending: false })
  const { data, error } = await (status === undefined ? base : base.eq('status', status))

  if (error !== null) {
    res.status(500).json(err('INTERNAL_ERROR', 'Failed to fetch suggestions.', 500))
    return
  }

  const rows = data as SuggestionRow[]
  const usernames = await usernamesFor(auth.supabase, rows)
  res.status(200).json(ok(rows.map((row) => ({
    ...row,
    username: row.user_id === null ? null : usernames.get(row.user_id) ?? null,
  }))))
}
