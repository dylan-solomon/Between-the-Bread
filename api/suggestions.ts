import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@supabase/supabase-js'
import { ok, err } from './_lib/response.js'
import { clientIp } from './_lib/clientIp.js'
import { isPlainObject } from './_lib/fieldChecks.js'

const CATEGORIES = ['feature', 'improvement', 'bug', 'sandwich_idea'] as const
const MIN_BODY_LENGTH = 10
const MAX_BODY_LENGTH = 1000
const MAX_EMAIL_LENGTH = 254
const MAX_PAGE_PATH_LENGTH = 200
const SUGGESTIONS_PER_HOUR = 3
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Category = (typeof CATEGORIES)[number]

type Suggestion = {
  category: Category
  body: string
  email: string | null
  page_path: string | null
}

type Parsed = { ok: true; value: Suggestion } | { ok: false; message: string }

const isCategory = (value: unknown): value is Category =>
  typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value)

const parseEmail = (value: unknown): { ok: true; value: string | null } | { ok: false } => {
  if (value === undefined || value === null) return { ok: true, value: null }
  if (typeof value !== 'string') return { ok: false }
  const email = value.trim()
  if (email === '') return { ok: true, value: null }
  return email.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(email) ? { ok: true, value: email } : { ok: false }
}

const parsePagePath = (value: unknown): string | null =>
  typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && value.length <= MAX_PAGE_PATH_LENGTH
    ? value
    : null

const parseSuggestion = (input: Record<string, unknown>): Parsed => {
  if (!isCategory(input.category)) return { ok: false, message: 'Choose what kind of idea this is.' }
  const body = typeof input.body === 'string' ? input.body.trim() : ''
  if (body.length < MIN_BODY_LENGTH || body.length > MAX_BODY_LENGTH)
    return { ok: false, message: `Your idea must be between ${String(MIN_BODY_LENGTH)} and ${String(MAX_BODY_LENGTH)} characters.` }
  const email = parseEmail(input.email)
  if (!email.ok) return { ok: false, message: 'Enter a valid email address, or leave it blank.' }
  return { ok: true, value: { category: input.category, body, email: email.value, page_path: parsePagePath(input.page_path) } }
}

const isHoneypotFilled = (input: Record<string, unknown>): boolean =>
  typeof input.website === 'string' && input.website.trim() !== ''

const signedInUserId = async (req: VercelRequest, client: SupabaseClient): Promise<string | null> => {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return null
  const { data, error } = await client.auth.getUser(header.slice(7))
  return error === null ? data.user.id : null
}

const withinRateLimit = async (req: VercelRequest, client: SupabaseClient): Promise<boolean> => {
  const response = await client.rpc('hit_rate_limit', {
    p_bucket: 'suggestions',
    p_subject: clientIp(req),
    p_limit: SUGGESTIONS_PER_HOUR,
    p_window_seconds: 3600,
  })
  return response.error !== null || response.data !== false
}

const accepted = (res: VercelResponse): void => {
  res.status(201).json(ok({ received: true }))
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json(err('METHOD_NOT_ALLOWED', 'Method not allowed.', 405))
    return
  }

  const url = process.env.SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) {
    res.status(500).json(err('CONFIG_ERROR', 'Missing Supabase configuration.', 500))
    return
  }

  const input: unknown = req.body
  if (!isPlainObject(input)) {
    res.status(400).json(err('INVALID_INPUT', 'Request body must be an object.', 400))
    return
  }

  if (isHoneypotFilled(input)) {
    accepted(res)
    return
  }

  const parsed = parseSuggestion(input)
  if (!parsed.ok) {
    res.status(400).json(err('INVALID_INPUT', parsed.message, 400))
    return
  }

  const client = createClient(url, serviceRoleKey)

  if (!(await withinRateLimit(req, client))) {
    res.status(429).json(err('RATE_LIMITED', 'You have sent a lot of suggestions. Please try again in an hour.', 429))
    return
  }

  const userId = await signedInUserId(req, client)
  const { error } = await client.from('feature_suggestions').insert({
    ...parsed.value,
    email: userId === null ? parsed.value.email : null,
    user_id: userId,
  })

  if (error !== null) {
    res.status(500).json(err('INTERNAL_ERROR', 'Failed to save your suggestion.', 500))
    return
  }

  accepted(res)
}
