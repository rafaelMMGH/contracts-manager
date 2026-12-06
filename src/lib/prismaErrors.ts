import { Prisma } from '@prisma/client'

/** The database refused a delete because other records still point to this one. */
export function isForeignKeyError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003'
}
