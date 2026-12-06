import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { documentInclude, renderContractPdf } from '@/lib/contractDocument'
import { prisma } from '@/lib/prisma'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const session = await getServerSession(authOptions)
  if (!session) return new NextResponse('No autorizado', { status: 401 })
  const userId = session.user.id

  const contract = await prisma.contract.findFirst({
    // The property and tenant must be this user's too, not just the contract.
    where: { id, userId, house: { userId, owner: { userId } }, tenant: { userId } },
    include: documentInclude,
  })
  if (!contract) return new NextResponse('Contrato no encontrado', { status: 404 })

  // ?version=<id>: an earlier PDF, replaced by a correction.
  const version = request.nextUrl.searchParams.get('version')

  // Signed: the stored PDF, whatever changed since. Draft or being corrected: a fresh one.
  const signed = contract.status !== 'DRAFT' && !contract.reopenedAt
  const stored = signed || version
    ? await prisma.contractDocument.findFirst({
        where: { contractId: id, ...(version ? { id: version } : {}) },
        orderBy: { createdAt: 'desc' },
        select: { pdf: true },
      })
    : null
  if (version && !stored) return new NextResponse('Contrato no encontrado', { status: 404 })
  const pdf = stored?.pdf ?? (await renderContractPdf(contract, signed))

  // Header values must be plain ASCII: "LÓPEZ" → "LOPEZ".
  const tenantName = contract.tenant.fullName
    .normalize('NFD')
    .replace(/[^\w ]/g, '')
    .toUpperCase()
    .replace(/ +/g, '_')

  return new NextResponse(pdf as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="CONTRATO_${tenantName}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
