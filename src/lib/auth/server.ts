import { createNeonAuth } from '@neon/auth/next/server'

const baseUrl = process.env.NEON_AUTH_BASE_URL
const secret = process.env.NEON_AUTH_COOKIE_SECRET

// createNeonAuth throws without a secret, which would fail builds that have no auth settings.
export const auth = baseUrl && secret ? createNeonAuth({ baseUrl, cookies: { secret } }) : null
