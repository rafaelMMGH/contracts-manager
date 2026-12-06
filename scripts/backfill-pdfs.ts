/**
 * Stores a PDF for every signed lease that has none (signed before PDFs were
 * kept). Run once after the lease_signing migration; safe to repeat.
 *   DATABASE_URL=... npm run db:backfill-pdfs
 */
import { PrismaClient } from '@prisma/client'
import { storeDocument } from '../src/lib/contractDocument'

const prisma = new PrismaClient()

async function main() {
  const pending = await prisma.contract.findMany({
    where: { status: { not: 'DRAFT' }, documents: { none: {} } },
    select: { id: true },
  })
  for (const { id } of pending) await storeDocument(prisma, id, true)
  console.log(`PDFs stored: ${pending.length}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
