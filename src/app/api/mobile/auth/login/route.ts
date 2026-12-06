import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { MOBILE_API_ENABLED, signMobileToken, unavailable } from '@/lib/mobileAuth'

export async function POST(request: NextRequest) {
  if (!MOBILE_API_ENABLED) return unavailable()

  const body = await request.json()
  const { email, password } = body

  if (!email || !password) {
    return NextResponse.json({ error: 'Email y contraseña requeridos' }, { status: 400 })
  }

  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || !user.password) {
    return NextResponse.json({ error: 'Credenciales incorrectas' }, { status: 401 })
  }

  const valid = await bcrypt.compare(password, user.password)
  if (!valid) {
    return NextResponse.json({ error: 'Credenciales incorrectas' }, { status: 401 })
  }

  const token = signMobileToken(user.id)
  return NextResponse.json({
    token,
    user: { id: user.id, name: user.name, email: user.email },
  })
}
