import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ok, err } from '../../_lib/response.js'
import { authenticateAdminRequest } from '../../_lib/adminAuth.js'
import { SUGGESTION_COLUMNS, isSuggestionStatus } from '../../_lib/suggestionStatus.js'

const notFound = (res: VercelResponse): void => {
  res.status(404).json(err('NOT_FOUND', 'Suggestion not found.', 404))
}

const updateStatus = async (client: SupabaseClient, id: string, req: VercelRequest, res: VercelResponse): Promise<void> => {
  const status: unknown = (req.body as { status?: unknown } | undefined)?.status
  if (!isSuggestionStatus(status)) {
    res.status(400).json(err('INVALID_INPUT', 'status must be new, planned, done or declined.', 400))
    return
  }

  const { data, error } = await client
    .from('feature_suggestions')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(SUGGESTION_COLUMNS)
    .single()

  if (error !== null) {
    notFound(res)
    return
  }

  res.status(200).json(ok(data))
}

const deleteSuggestion = async (client: SupabaseClient, id: string, res: VercelResponse): Promise<void> => {
  const { data, error } = await client.from('feature_suggestions').delete().eq('id', id).select('id')

  if (error !== null) {
    res.status(500).json(err('INTERNAL_ERROR', 'Failed to delete suggestion.', 500))
    return
  }

  if (data.length === 0) {
    notFound(res)
    return
  }

  res.status(200).json(ok({ id, deleted: true }))
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'PATCH' && req.method !== 'DELETE') {
    res.status(405).json(err('METHOD_NOT_ALLOWED', 'Method not allowed.', 405))
    return
  }

  const auth = await authenticateAdminRequest(req, res)
  if (auth === null) return

  const id = typeof req.query.id === 'string' ? req.query.id : ''

  if (req.method === 'PATCH') {
    await updateStatus(auth.supabase, id, req, res)
    return
  }

  await deleteSuggestion(auth.supabase, id, res)
}
