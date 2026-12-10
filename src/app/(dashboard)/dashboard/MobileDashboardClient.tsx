'use client'

import MobileHome, {
  type MobileOwnerOption,
} from '@/components/mobile/MobileHome'
import MobileOverview, { type HomeOverviewData } from '@/components/mobile/MobileOverview'
import type { MobileHouseDto } from '@/components/mobile/types'

type MobileDashboardClientProps = {
  userId: string
  houses: MobileHouseDto[]
  owners: MobileOwnerOption[]
  /** Greeting, Cartera and Vencimientos: the same data as the web home. */
  home: HomeOverviewData
}

export default function MobileDashboardClient({
  userId,
  houses,
  owners,
  home,
}: MobileDashboardClientProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col md:hidden">
      <MobileHome
        userId={userId}
        houses={houses}
        owners={owners}
        overview={<MobileOverview {...home} />}
      />
    </div>
  )
}
