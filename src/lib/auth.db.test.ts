import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// Real logins against a real database. Set TEST_DATABASE_URL to run them.
const url = vi.hoisted(() => {
  const testUrl = process.env.TEST_DATABASE_URL
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED = testUrl || 'postgresql://disabled.invalid/none'
  process.env.NEXTAUTH_URL = 'http://localhost:3000'
  process.env.NEXTAUTH_SECRET = 'test-only-value-for-signing-sessions-0123456789'
  process.env.MOBILE_JWT_SECRET = 'test-only-value-for-mobile-tokens-0123456789'
  return testUrl
})

import { POST as mobileLogin } from '@/app/api/mobile/auth/login/route'
import { auth } from '@/lib/auth'
import { getMobileUserId } from '@/lib/mobileAuth'
import { prisma } from '@/lib/prisma'

const ORIGIN = 'http://localhost:3000'
const PASSWORD = 'una-clave-de-prueba'

describe.skipIf(!url)('login (database)', () => {
  let hash: string
  let userId: string
  let email: string
  let ip: string

  beforeAll(async () => {
    hash = await bcrypt.hash(PASSWORD, 4)
  })

  beforeEach(async () => {
    ip = randomUUID()
    email = `${randomUUID()}@test.mx`
    const user = await prisma.user.create({ data: { email } })
    userId = user.id
    await prisma.account.create({
      data: { userId, accountId: userId, providerId: 'credential', password: hash },
    })
  })

  afterAll(() => prisma.$disconnect())

  function request(path: string, body?: object, headers: Record<string, string> = {}) {
    return auth.handler(
      new Request(`${ORIGIN}/api/auth${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-forwarded-for': ip, ...headers },
        body: body ? JSON.stringify(body) : undefined,
      })
    )
  }
  const signIn = (password = PASSWORD, as = email) => request('/sign-in/email', { email: as, password })
  const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
  const userOf = async (cookie: string) =>
    (await auth.api.getSession({ headers: new Headers({ cookie }) }))?.user.id ?? null

  it('signs in with a bcrypt password and any capitals in the email', async () => {
    const res = await signIn(PASSWORD, email.toUpperCase())
    expect(res.status).toBe(200)
    expect(res.headers.getSetCookie()[0]).toMatch(/HttpOnly/i)
    expect(await userOf(cookieOf(res))).toBe(userId)
  })

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await signIn('otra')
    const unknown = await signIn(PASSWORD, 'nadie@test.mx')
    expect([wrong.status, unknown.status]).toEqual([401, 401])
    expect(await wrong.json()).toEqual(await unknown.json())
    expect(cookieOf(wrong)).toBe('')
  })

  it('blocks the sixth failed try, even with the right password', async () => {
    for (let i = 0; i < 5; i++) expect((await signIn('otra')).status).toBe(401)
    expect((await signIn()).status).toBe(429)
  })

  it('does not count successful logins toward the limit', async () => {
    for (let i = 0; i < 7; i++) expect((await signIn()).status).toBe(200)
  })

  it('ends the session on sign-out, also for a copied cookie', async () => {
    const cookie = cookieOf(await signIn())
    expect((await request('/sign-out', {}, { cookie })).status).toBe(200)
    expect(await userOf(cookie)).toBeNull()
  })

  // Requests from other sites are refused too, but Better Auth turns that check off in tests.
  it('rejects altered cookies', async () => {
    const cookie = cookieOf(await signIn())
    expect(await userOf(cookie)).toBe(userId)
    expect(await userOf(cookie.replace(/=./, '=#'))).toBeNull()
  })

  it('has no public signup or account changes', async () => {
    const signup = { name: 'X', email: `${randomUUID()}@test.mx`, password: PASSWORD }
    expect((await request('/sign-up/email', signup)).ok).toBe(false)
    expect(await prisma.user.count({ where: { email: signup.email } })).toBe(0)

    const cookie = cookieOf(await signIn())
    const change = { currentPassword: PASSWORD, newPassword: 'otra-clave-nueva' }
    expect((await request('/change-password', change, { cookie })).status).toBe(404)
    expect((await request('/update-user', { name: 'X' }, { cookie })).status).toBe(404)
  })

  it('keeps the mobile login working, with the same answers', async () => {
    const login = (body: object) =>
      mobileLogin(new NextRequest(`${ORIGIN}/api/mobile/auth/login`, { method: 'POST', body: JSON.stringify(body) }))

    const res = await login({ email, password: PASSWORD })
    const { token, user } = await res.json()
    expect(user).toEqual({ id: userId, name: null, email })
    const signed = new NextRequest(ORIGIN, { headers: { Authorization: `Bearer ${token}` } })
    expect(getMobileUserId(signed)).toBe(userId)

    expect((await login({ email, password: 'otra' })).status).toBe(401)
    expect((await login({ email: 'nadie@test.mx', password: PASSWORD })).status).toBe(401)
    expect((await login({ email })).status).toBe(400)
  })
})
