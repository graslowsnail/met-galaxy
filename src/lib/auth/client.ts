'use client'

import { createAuthClient } from '@neon/auth/next'

export const authClient = createAuthClient()

const fetchOptions = { timeout: 5000 }

/** A signed token that tells the game service who is playing, or null for a guest. */
export async function authToken() {
  try {
    const { data } = await authClient.getSession({ fetchOptions })
    if (!data) return null
    return (await authClient.token({ fetchOptions })).data?.token ?? null
  } catch {
    return null
  }
}
