'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import AttentionPanel, { useAttentionQueue } from '@/components/desktop/AttentionPanel'
import ContractSheet, { type ContractSheetState } from '@/components/desktop/ContractSheet'
import { buildSummary, KpiTiles } from '@/components/desktop/DesktopHome'
import LeaseActionSheet, { type LeaseAction } from '@/components/leases/LeaseActionSheet'
import type { AttentionItem } from '@/lib/attentionQueue'
import type { DesktopKpi } from '@/lib/desktopKpis'

export type HomeOverviewData = {
  greeting: string
  dateLabel: string
  kpis: DesktopKpi[]
  attention: AttentionItem[]
  tenants: { id: string; fullName: string }[]
}

/**
 * The top of the phone home: the web home's greeting, Cartera and Vencimientos,
 * laid out for a phone. Same data, same queue (snoozes are shared per browser),
 * same sheets for renewing, editing, signing and ending leases.
 */
export default function MobileOverview({
  greeting,
  dateLabel,
  kpis,
  attention,
  tenants,
}: HomeOverviewData) {
  const router = useRouter()
  const { visible, snoozed, snooze, unsnooze } = useAttentionQueue(attention)
  const [sheet, setSheet] = useState<ContractSheetState>(null)
  const [leaseAction, setLeaseAction] = useState<LeaseAction | null>(null)

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[12.5px] text-text-secondary">{dateLabel}</p>
        <h1 className="mt-1 text-balance text-[28px] font-semibold leading-tight tracking-[-0.02em] text-text-primary">
          {greeting}
        </h1>
        <p className="mt-1.5 text-pretty text-[13.5px] text-text-secondary">
          {buildSummary(visible, snoozed.length, kpis)}
        </p>
      </div>

      <KpiTiles kpis={kpis} scroll />

      <AttentionPanel
        compact
        visible={visible}
        snoozed={snoozed}
        onSnooze={snooze}
        onUnsnooze={unsnooze}
        onOpenSheet={(item, mode) => setSheet({ mode, contract: item.contract })}
        onLeaseAction={setLeaseAction}
      />

      <LeaseActionSheet
        action={leaseAction}
        onClose={() => setLeaseAction(null)}
        // A reopened lease is edited on its property page.
        onDone={({ kind, lease }) => {
          const item = attention.find((i) => i.contract.contractId === lease.id)
          if (kind === 'reopen' && item) router.push(`/houses/${item.contract.houseId}?corregir=${lease.id}`)
        }}
      />
      <ContractSheet state={sheet} tenants={tenants} onClose={() => setSheet(null)} />
    </div>
  )
}
