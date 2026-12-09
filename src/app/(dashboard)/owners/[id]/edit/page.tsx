import { redirect } from 'next/navigation'

/** Old edit page: editing now opens over the list. Keeps saved links working. */
export default async function EditOwnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  redirect(`/owners?editar=${id}`)
}
