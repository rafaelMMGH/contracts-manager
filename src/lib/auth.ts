import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { APIError, createAuthMiddleware } from 'better-auth/api'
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

function limiterFor(ctx: { body?: { email?: unknown }; headers?: Headers }) {
  return loginLimiter(String(ctx.body?.email ?? ''), clientIp(ctx.headers))
}

export const auth = betterAuth({
  baseURL: process.env.NEXTAUTH_URL ?? vercelOrigins[0],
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
  disabledPaths: ['/change-password', '/update-user', '/verify-password'],
  session: { expiresIn: 30 * DAY, updateAge: DAY },
  // Logins have their own limit, below, shared by every server instance.
  rateLimit: { customRules: { [SIGN_IN]: false } },
  advanced: {
    useSecureCookies: onVercel || undefined,
    database: { generateId: false },
  },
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
