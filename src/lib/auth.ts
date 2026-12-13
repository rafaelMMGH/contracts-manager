import { cimd } from '@better-auth/cimd'
import { fetchClientMetadataResource } from '@better-auth/cimd/node'
import { mcp } from '@better-auth/mcp'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { jwt } from 'better-auth/plugins'
import bcrypt from 'bcryptjs'
import { prisma } from './prisma'
import { clientIp, loginLimiter } from './loginLimit'

const SIGN_IN = '/sign-in/email'
const DAY = 60 * 60 * 24

const onVercel = process.env.VERCEL === '1'
/** Previews and the production domain differ from NEXTAUTH_URL. */
const vercelOrigins = [
  process.env.VERCEL_URL,
  process.env.VERCEL_BRANCH_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
].flatMap((host) => (host ? [`https://${host}`] : []))

const baseURL = process.env.NEXTAUTH_URL ?? vercelOrigins[0] ?? 'http://localhost:3000'

/** The connector's address. Its tokens are valid there and nowhere else. */
export const MCP_URL = new URL('/api/mcp', baseURL).toString()
export const MCP_SCOPE = 'portfolio:read'

/** Only these apps can ask for access. Each publishes its identity on its own site. */
const APP_ORIGINS = ['https://claude.ai', 'https://chatgpt.com']

function limiterFor(ctx: { body?: { email?: unknown }; headers?: Headers }) {
  return loginLimiter(String(ctx.body?.email ?? ''), clientIp(ctx.headers))
}

export const auth = betterAuth({
  baseURL,
  secret: process.env.NEXTAUTH_SECRET,
  trustedOrigins: vercelOrigins,
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  emailAndPassword: {
    enabled: true,
    // Accounts are created by hand; there is no public signup.
    disableSignUp: true,
    password: {
      hash: (password) => bcrypt.hash(password, 12),
      verify: ({ hash, password }) => bcrypt.compare(password, hash),
    },
  },
  // No screen uses these yet.
  disabledPaths: ['/change-password', '/update-user', '/verify-password', '/token'],
  session: { expiresIn: 30 * DAY, updateAge: DAY },
  // Logins have their own limit, below, shared by every server instance.
  rateLimit: { customRules: { [SIGN_IN]: false } },
  advanced: {
    useSecureCookies: onVercel || undefined,
    database: { generateId: false },
  },
  plugins: [
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      resource: MCP_URL,
      loginPage: '/login',
      consentPage: '/consent',
      scopes: [MCP_SCOPE, 'offline_access'],
      // Prisma lists can't be null, which is what Better Auth saves if this is left out.
      resources: [{ identifier: MCP_URL, name: 'Contratos', allowedScopes: [MCP_SCOPE, 'offline_access'] }],
      grantTypes: ['authorization_code', 'refresh_token'],
      // Apps come only from APP_ORIGINS; nobody registers or edits one here.
      clientPrivileges: () => false,
      resourcePrivileges: () => false,
      // All gestores reach us from the same few Claude and ChatGPT servers.
      rateLimit: { token: { window: 60, max: 300 } },
    }),
    cimd({
      fetchClientMetadataResource,
      metadataProfile: 'mcp-2026-07-28',
      isMetadataDocumentUrlAllowed: (url) => APP_ORIGINS.includes(new URL(url).origin),
    }),
  ],
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_IN) return
      if (!(await limiterFor(ctx).allow())) throw new APIError('TOO_MANY_REQUESTS')
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path === SIGN_IN && ctx.context.newSession) await limiterFor(ctx).succeeded()
    }),
  },
})
