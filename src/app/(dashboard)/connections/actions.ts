'use server'

import { revalidatePath } from 'next/cache'
import { disconnect } from '@/lib/mcp/connections'
import { requireUserId } from '@/lib/requireUserId'

export async function disconnectApp(clientId: string) {
  await disconnect(await requireUserId(), clientId)
  revalidatePath('/connections')
}
