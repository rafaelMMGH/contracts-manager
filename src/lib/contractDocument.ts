import { createElement, type ReactElement } from 'react'
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer'
import type { Prisma } from '@prisma/client'
import { ContractPDF } from '@/lib/contractPdf'
import { leaseToday } from '@/lib/leaseRules'

export const documentInclude = {
  house: { include: { owner: true } },
  tenant: true,
} as const

type PrintableContract = Prisma.ContractGetPayload<{ include: typeof documentInclude }>

/** Builds the PDF from today's data. `reconstructed`: see ContractData.reconstructedOn. */
export async function renderContractPdf(c: PrintableContract, reconstructed = false): Promise<Buffer> {
  const { house, tenant } = c
  const element = createElement(ContractPDF, {
    data: {
      ownerName: house.owner.name,
      ownerAddress: house.owner.address,
      tenantName: tenant.fullName,
      houseAddress: `${house.street} #${house.number}, ${house.colony}, ${house.city}, ${house.state}`,
      houseType: house.propertyType,
      rentPrice: Number(c.rentPrice),
      depositPrice: Number(c.depositPrice),
      startDate: c.startDate,
      startDateDay: c.startDateDay,
      deadline: c.deadline,
      expirationDate: c.expirationDate,
      witnessName: c.witnessName,
      witness2Name: c.witness2Name,
      // A draft is printed to be signed today.
      signingDate: c.status === 'DRAFT' ? leaseToday() : c.signingDate,
      signingCity: `${house.city}, ${house.state}`,
      reconstructedOn: reconstructed ? new Date() : undefined,
    },
  }) as unknown as ReactElement<DocumentProps>
  return renderToBuffer(element)
}

/** Stores the PDF of a signed lease as its current version. */
export async function storeDocument(db: Prisma.TransactionClient, contractId: string, reconstructed = false) {
  const contract = await db.contract.findUniqueOrThrow({
    where: { id: contractId },
    include: documentInclude,
  })
  return db.contractDocument.create({
    data: {
      contractId,
      pdf: await renderContractPdf(contract, reconstructed),
      signedOn: contract.signingDate,
      reconstructed,
      // Not the database default: it repeats within a transaction, and the newest PDF is the current one.
      createdAt: new Date(),
    },
    select: { id: true },
  })
}
