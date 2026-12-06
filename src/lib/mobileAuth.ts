import jwt from 'jsonwebtoken'
import { NextRequest, NextResponse } from 'next/server'

/**
 * Off until the iOS app (roadmap phase 4). These routes still carry their own
 * copy of the lease rules, without ownership checks: move them to the shared
 * rules before turning this on.
 */
export const MOBILE_API_ENABLED: boolean = false

const SECRET = process.env.MOBILE_JWT_SECRET!

export function signMobileToken(userId: string): string {
  return jwt.sign({ userId }, SECRET, { expiresIn: '30d' })
}

export function getMobileUserId(request: NextRequest): string | null {
  if (!MOBILE_API_ENABLED) return null
  const auth = request.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) return null
  try {
    const payload = jwt.verify(auth.slice(7), SECRET) as { userId: string }
    return payload.userId
  } catch {
    return null
  }
}

export function unauthorized() {
  if (!MOBILE_API_ENABLED) return unavailable()
  return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
}

export function notFound(message = 'No encontrado') {
  return NextResponse.json({ error: message }, { status: 404 })
}

export function unavailable() {
  return NextResponse.json({ error: 'API móvil no disponible' }, { status: 503 })
}
