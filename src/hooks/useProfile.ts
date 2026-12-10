import { useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import type { DietaryTag } from '@/types'

export type UserProfile = {
  display_name: string | null
  dietary_filters: DietaryTag[]
  smart_mode_default: boolean
  double_protein: boolean
  double_cheese: boolean
  cost_context: 'retail' | 'restaurant'
  is_admin: boolean
}

type UseProfileResult = {
  profile: UserProfile | null
  loading: boolean
}

export const useProfile = (): UseProfileResult => {
  const { user, session, loading: authLoading } = useAuth()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const userId = user?.id ?? null
  const accessToken = session?.access_token ?? null

  useEffect(() => {
    if (authLoading || userId === null || accessToken === null) return

    const state = { cancelled: false }

    const fetchProfile = async () => {
      const res = await fetch('/api/profile', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const loaded = res.ok
        ? (await res.json() as { data: { profile: UserProfile } }).data.profile
        : null
      if (state.cancelled) return

      if (loaded !== null) setProfile(loaded)
      setLoadedFor(userId)
    }

    void fetchProfile()
    return () => { state.cancelled = true }
  }, [authLoading, userId, accessToken])

  const fetching = userId !== null && loadedFor !== userId

  return {
    profile,
    loading: authLoading || fetching,
  }
}
