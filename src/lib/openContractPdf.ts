export const contractPdfHref = (contractId: string) => `/api/contracts/${contractId}/pdf`

/** The browser shows the PDF in its own tab. Call it from a click, or it counts as a pop-up. */
export function openContractPdf(contractId: string) {
  window.open(contractPdfHref(contractId), '_blank', 'noopener,noreferrer')
}
