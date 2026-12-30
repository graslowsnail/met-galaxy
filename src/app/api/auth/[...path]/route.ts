import { auth } from '@/lib/auth/server'

const unavailable = () => Response.json({ error: 'Sign-in is not configured' }, { status: 503 })

export const { GET, POST } = auth?.handler() ?? { GET: unavailable, POST: unavailable }
