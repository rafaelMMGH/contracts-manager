import { createHash, randomBytes, randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The whole connection, as Claude makes it, against a real database. Set TEST_DATABASE_URL to run it.
const url = vi.hoisted(() => {
  const testUrl = process.env.TEST_DATABASE_URL
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED = testUrl || 'postgresql://disabled.invalid/none'
  process.env.NEXTAUTH_URL = 'http://localhost:3000'
  process.env.NEXTAUTH_SECRET = 'test-only-value-for-signing-sessions-0123456789'
  return testUrl
})

// What Claude publishes at this address, without going online.
const CLAUDE = 'https://claude.ai/oauth/mcp-oauth-client-metadata'
const CALLBACK = 'https://claude.ai/api/mcp/auth_callback'
const fetched = vi.hoisted(() => [] as string[])
vi.mock('@better-auth/cimd/node', () => ({
  fetchClientMetadataResource: async (input: RequestInfo | URL) => {
    const address = input instanceof Request ? input.url : String(input)
    fetched.push(address)
    return Response.json({
      client_id: address,
      client_name: 'Claude',
      client_uri: 'https://claude.ai',
      redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
      grant_types: ['authorization_code', 'refresh_token', 'urn:ietf:params:oauth:grant-type:jwt-bearer'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    })
  },
}))

import { POST } from '@/app/api/mcp/route'
import { auth, MCP_SCOPE, MCP_URL } from '@/lib/auth'
import { disconnect, getConnections } from '@/lib/mcp/connections'
import { prisma } from '@/lib/prisma'

const ORIGIN = 'http://localhost:3000'
const PASSWORD = 'una-clave-de-prueba'
const sha256 = (value: string) => createHash('sha256').update(value).digest('base64url')

type Tokens = { access_token: string; refresh_token: string }

describe.skipIf(!url)('MCP connection (database)', () => {
  let hash: string
  let me: { id: string; email: string; cookie: string }

  beforeAll(async () => {
    hash = await bcrypt.hash(PASSWORD, 4)
  })
  beforeEach(async () => {
    me = await account()
  })
  afterEach(() => vi.useRealTimers())
  afterAll(() => prisma.$disconnect())

  function send(path: string, init: { json?: object; form?: Record<string, string>; cookie?: string } = {}) {
    const { json, form, cookie } = init
    return auth.handler(
      new Request(new URL(path, ORIGIN), {
        method: json || form ? 'POST' : 'GET',
        headers: {
          origin: ORIGIN,
          accept: 'application/json',
          ...(json ? { 'content-type': 'application/json' } : {}),
          ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
          ...(cookie ? { cookie } : {}),
        },
        body: json ? JSON.stringify(json) : form ? new URLSearchParams(form).toString() : undefined,
      })
    )
  }

  async function account() {
    const email = `${randomUUID()}@test.mx`
    const { id } = await prisma.user.create({ data: { email, mcpAccess: { create: { enabled: true } } } })
    await prisma.account.create({ data: { userId: id, accountId: id, providerId: 'credential', password: hash } })
    const owner = await prisma.owner.create({ data: { userId: id, name: 'Dueño', phone: '1', address: 'x' } })
    await prisma.house.create({
      data: {
        userId: id, ownerId: owner.id, name: `Casa de ${email}`,
        street: 'Calle', number: '1', colony: 'Centro', city: 'Tuxtla', state: 'Chiapas', zipCode: '29000',
      },
    })
    const res = await send('/api/auth/sign-in/email', { json: { email, password: PASSWORD } })
    return { id, email, cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') }
  }

  /** Where the app is sent next, whether the answer is a redirect or JSON. */
  async function next(res: Response) {
    const address = res.headers.get('location') ?? (await res.json()).url
    return new URL(address, ORIGIN)
  }

  const verifier = randomBytes(32).toString('base64url')
  const authorize = async (extra: Record<string, string> = {}, cookie: string | undefined = me.cookie) => {
    const query = new URLSearchParams({
      response_type: 'code', client_id: CLAUDE, redirect_uri: CALLBACK, state: 'abc', resource: MCP_URL,
      scope: `${MCP_SCOPE} offline_access`, code_challenge: sha256(verifier), code_challenge_method: 'S256', ...extra,
    })
    return next(await send(`/api/auth/oauth2/authorize?${query}`, { cookie }))
  }
  const answer = async (page: URL, accept = true, cookie = me.cookie) =>
    next(await send('/api/auth/oauth2/consent', { json: { accept, oauth_query: page.search.slice(1) }, cookie }))
  const exchange = (code: string, extra: Record<string, string> = {}) =>
    send('/api/auth/oauth2/token', {
      form: {
        grant_type: 'authorization_code', client_id: CLAUDE, code, redirect_uri: CALLBACK,
        code_verifier: verifier, resource: MCP_URL, ...extra,
      },
    })
  const renew = (refresh_token: string) =>
    send('/api/auth/oauth2/token', {
      form: { grant_type: 'refresh_token', client_id: CLAUDE, refresh_token, resource: MCP_URL },
    })

  async function connect(): Promise<Tokens> {
    const back = await answer(await authorize())
    const res = await exchange(back.searchParams.get('code')!)
    expect(res.status).toBe(200)
    return res.json()
  }

  function mcp(token?: string, name = 'list_properties') {
    return POST(
      new Request(MCP_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          'mcp-protocol-version': '2025-06-18',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: {} } }),
      })
    )
  }

  it('tells apps where to ask for access', async () => {
    const res = await mcp()
    expect(res.status).toBe(401)
    const metadata = /resource_metadata="([^"]+)"/.exec(res.headers.get('www-authenticate')!)![1]
    const resource = await (await send(metadata)).json()
    expect(resource).toMatchObject({ resource: MCP_URL, scopes_supported: [MCP_SCOPE] })

    const issuer = new URL(resource.authorization_servers[0])
    const server = await (await send(`/.well-known/oauth-authorization-server${issuer.pathname}`)).json()
    expect(server).toMatchObject({
      issuer: issuer.toString(),
      client_id_metadata_document_supported: true,
      code_challenge_methods_supported: ['S256'],
      authorization_response_iss_parameter_supported: true,
      scopes_supported: expect.arrayContaining([MCP_SCOPE, 'offline_access']),
      token_endpoint_auth_methods_supported: expect.arrayContaining(['none', 'private_key_jwt']),
    })
    expect(server.registration_endpoint).toBeUndefined()
  })

  it('connects after login and consent, and shows only that gestor’s data', async () => {
    const login = await authorize({}, '')
    expect(login.pathname).toBe('/login')
    const consent = await next(
      await send('/api/auth/sign-in/email', {
        json: { email: me.email, password: PASSWORD, oauth_query: login.search.slice(1) },
      })
    )
    expect(consent.pathname).toBe('/consent')

    const back = await answer(consent)
    expect(back.origin + back.pathname).toBe(CALLBACK)
    expect(back.searchParams.get('state')).toBe('abc')
    const { access_token } = await (await exchange(back.searchParams.get('code')!)).json()

    const other = await account()
    const text = await (await mcp(access_token)).text()
    expect(text).toContain(`Casa de ${me.email}`)
    expect(text).not.toContain(other.email)
    expect((await getConnections(me.id)).map((c) => c.name)).toEqual(['Claude'])
    expect(await getConnections(other.id)).toEqual([])
  })

  it('gives nothing when the gestor cancels', async () => {
    const back = await answer(await authorize(), false)
    expect(back.searchParams.get('error')).toBe('access_denied')
    expect(back.searchParams.get('code')).toBeNull()
    expect(await getConnections(me.id)).toEqual([])
  })

  it('stops at once when disconnected, also after connecting again', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() - 60_000 })
    const old = await connect()
    expect((await mcp(old.access_token)).status).toBe(200)

    await disconnect(me.id, CLAUDE)
    expect((await mcp(old.access_token)).status).toBe(401)
    expect((await renew(old.refresh_token)).status).toBe(400)

    vi.useRealTimers()
    const fresh = await connect()
    expect((await mcp(old.access_token)).status).toBe(401)
    expect((await mcp(fresh.access_token)).status).toBe(200)
  })

  it('disconnects only that gestor', async () => {
    const mine = await connect()
    const other = await account()
    await disconnect(other.id, CLAUDE)
    expect((await mcp(mine.access_token)).status).toBe(200)
  })

  it('renews access, and stays connected after signing out of the web', async () => {
    const first = await connect()
    await send('/api/auth/sign-out', { json: {}, cookie: me.cookie })
    const res = await renew(first.refresh_token)
    expect(res.status).toBe(200)
    expect((await mcp((await res.json()).access_token)).status).toBe(200)
  })

  it('keeps working after reading the app’s identity again', async () => {
    const { refresh_token } = await connect()
    const reads = fetched.length
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 3 * 60 * 60 * 1000 })
    const res = await renew(refresh_token)
    expect(res.status).toBe(200)
    expect(fetched.length).toBeGreaterThan(reads)
    expect((await mcp((await res.json()).access_token)).status).toBe(200)
  })

  it('answers without data when access is turned off', async () => {
    const { access_token } = await connect()
    await prisma.mcpAccess.update({ where: { userId: me.id }, data: { enabled: false } })
    const text = await (await mcp(access_token)).text()
    expect(text).toContain('Tu cuenta no tiene acceso al conector')
    expect(text).not.toContain('Casa de')
  })

  it('rejects web sessions, altered tokens and expired tokens', async () => {
    const { access_token } = await connect()
    const session = decodeURIComponent(me.cookie.split('=')[1])
    expect((await mcp(session)).status).toBe(401)
    expect((await mcp(session.split('.')[0])).status).toBe(401)

    const [head, body, signature] = access_token.split('.')
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString())
    expect(claims).toMatchObject({ aud: MCP_URL, sub: me.id })
    const forged = Buffer.from(JSON.stringify({ ...claims, sub: (await account()).id })).toString('base64url')
    expect((await mcp(`${head}.${forged}.${signature}`)).status).toBe(401)

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * 60 * 60 * 1000 })
    expect((await mcp(access_token)).status).toBe(401)
  })

  it('rejects a stolen code, and using a code twice', async () => {
    const code = (await answer(await authorize())).searchParams.get('code')!
    expect((await exchange(code, { code_verifier: randomBytes(32).toString('base64url') })).ok).toBe(false)

    const second = (await answer(await authorize({ prompt: 'consent' }))).searchParams.get('code')!
    expect((await exchange(second)).status).toBe(200)
    expect((await exchange(second)).ok).toBe(false)
  })

  it('refuses other apps, other return addresses and other resources', async () => {
    fetched.length = 0
    const stranger = new URLSearchParams({
      response_type: 'code', client_id: 'https://malo.example/client.json', redirect_uri: CALLBACK, resource: MCP_URL,
      scope: MCP_SCOPE, code_challenge: sha256(verifier), code_challenge_method: 'S256',
    })
    const refused = await send(`/api/auth/oauth2/authorize?${stranger}`, { cookie: me.cookie })
    expect(refused.status).toBe(400)
    expect(await refused.json()).toMatchObject({ error: 'invalid_client' })
    expect(fetched).toEqual([])

    const elsewhere = await authorize({ redirect_uri: 'https://malo.example/callback' })
    expect(elsewhere.origin).toBe(ORIGIN)
    expect(elsewhere.searchParams.get('error')).toBe('invalid_redirect')

    const resource = await authorize({ resource: 'https://malo.example/mcp' })
    expect(resource.searchParams.get('code')).toBeNull()
    expect(resource.searchParams.get('error')).toBeTruthy()
  })

  it('refuses an altered consent request and any app registration', async () => {
    const page = await authorize()
    page.searchParams.set('state', 'changed')
    const res = await send('/api/auth/oauth2/consent', {
      json: { accept: true, oauth_query: page.search.slice(1) }, cookie: me.cookie,
    })
    expect(res.ok).toBe(false)
    expect(await getConnections(me.id)).toEqual([])

    const app = { client_name: 'Claude', redirect_uris: ['https://malo.example/callback'] }
    for (const path of ['register', 'create-client'])
      expect((await send(`/api/auth/oauth2/${path}`, { json: app, cookie: me.cookie })).ok).toBe(false)
  })
})
