import type { VercelRequest } from '@vercel/node'

export const clientIp = (req: VercelRequest): string => {
  const forwarded = req.headers['x-forwarded-for']
  const first = typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : undefined
  return first === undefined || first === '' ? 'unknown' : first
}
